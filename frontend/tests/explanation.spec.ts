import { expect, test } from '@playwright/test';
import { changeDate, changeRow, checkDate, emptyDraft, type Draft } from '../src/studio/bodyRows';
import { currentReport, edition, explain } from '../src/studio/explanation';

function fixture(weight = '72.0', mass = '18.0', percent = '25.0') {
  let draft = checkDate(changeDate(emptyDraft(), '2025-01-05'), true);
  for (const [metric, value] of [['skeletalMuscle','28.0'], ['weight',weight], ['fatMass',mass],
    ['fatPercent',percent]] as const) {
    draft = changeRow(changeRow(draft, metric, { value }), metric, { checked: true });
  }
  return draft;
}
const review = ({ sheet, revision }: Draft) => ({ sheet, revision, edition });
const report = (draft: Draft) => currentReport(draft, review(draft))!;

test('검사일·지면·입력 판·설명 판이 유효할 때만 설명에 진입한다', () => {
  const draft = fixture();
  const ticket = review(draft);
  expect(currentReport(draft, null)).toBeNull();
  expect(currentReport(fixture(), ticket)).toBeNull();
  expect(currentReport(changeRow(draft, 'fatMass', { value: '18' }), ticket)).toBeNull();
  expect(currentReport(draft, { ...ticket, edition: 'old' })).toBeNull();
  expect(report(checkDate(draft, false))).toBeNull();
  expect(report({ ...draft, date: { ...draft.date, value: '2099-01-05' } })).toBeNull();
  expect(report(draft).measuredOn).toBe('2025-01-05');
});

for (const [weight, mass, percent, result, matches] of [
  ['72.0','18.0','25.0','= 25.0%',true], ['80.0','24.0','30.0','= 30.0%',true],
  ['59.1','21.5','36.3','≈ 36.4%',false], ['72','18','24','= 25%',false],
  ['80.0','5.0','6.3','≈ 6.3%',true], ['80.00','5.00','6.250','= 6.250%',true],
] as const) {
  test('체지방률 계산과 표시값 분리 ' + percent, () => {
    const current = report(fixture(weight, mass, percent));
    const answer = explain(current, 'ratio');
    if (answer.kind !== 'ratio') throw Error(answer.kind);
    expect(answer.rows.map(row => row.value)).toEqual([weight, mass, percent]);
    expect(answer.calculation).toEqual({ formula: mass + ' ÷ ' + weight + ' × 100 ' + result, matches });
    expect(answer.evidence.map(item => item.url)).toEqual(['https://inbody.com/kr/ko/blog/209701',
      'https://pubmed.ncbi.nlm.nih.gov/41718193/']);
    expect(explain(current, 'skeletalMuscle')).toEqual(explain(report(fixture()), 'skeletalMuscle'));
  });
}

test('미확인·누락·상충·단위 오류에서 계산과 인용을 제외하고 독립 항목을 유지한다', () => {
  const draft = fixture();
  for (const [input, kind] of [
    [changeRow(draft, 'fatMass', { checked: false }), 'missing'],
    [changeRow(draft, 'fatPercent', { value: '' }), 'missing'],
    [changeRow(draft, 'weight', { unit: 'lb' }), 'unit'],
    [fixture('72.0','18.0','24.0'), 'conflict'],
  ] as const) {
    const current = report(input);
    const answer = explain(current, 'ratio');
    expect(answer.kind).toBe(kind);
    expect(answer.evidence).toEqual([]);
    expect(answer).not.toHaveProperty('calculation');
    expect(explain(current, 'skeletalMuscle')).toMatchObject({ kind: 'single', limit: expect.stringContaining('중량') });
  }
  const partial = report(changeRow(draft, 'skeletalMuscle', { checked: false }));
  expect(explain(partial, 'ratio').kind).toBe('ratio');
  expect(explain(partial, 'skeletalMuscle').kind).toBe('missing');
  expect(explain(partial, 'visceral')).toMatchObject({ kind: 'unsupported', rows: [] });
});

test('반올림 구간이 겹쳐도 부분이 전체 이상으로 계산되면 보류한다', () => {
  const draft = changeRow(fixture('50', '50.3', '99.7'), 'skeletalMuscle', { value: '' });
  let current = draft;
  for (const id of ['weight','fatMass','fatPercent'] as const) current = changeRow(current, id, { checked: true });
  const answer = explain(report(current), 'ratio');
  expect(answer.kind).toBe('precision');
  expect(answer.rows.map(row => row.value)).toEqual(['50', '50.3', '99.7']);
  expect(answer).not.toHaveProperty('calculation');
});

test('표시 질량으로 계산한 비율이 0으로 반올림되면 보류한다', () => {
  expect(explain(report(fixture('80', '0.399', '1')), 'ratio').kind).toBe('precision');
});

test('한 항목을 물어봐도 상충 원인을 단정하지 않고 함께 대조할 항목을 알린다', () => {
  const current = report(fixture('72.0', '18.0', '24.0'));
  expect(explain(current, 'weight').text).toContain('체중 · 체지방량 · 체지방률');
});
