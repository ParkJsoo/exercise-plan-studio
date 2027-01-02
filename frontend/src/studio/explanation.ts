import { metricName, type Metric } from './bodyMeasurement';
import { confirmed, type BodyMeasurement, type Draft } from './bodyRows';

// Fixed texts, calculation and citations ship together. Bump on a rule or source change.
export const edition = '2027-01-02.1';
export type Review = { sheet: string; revision: number; edition: string };

export function currentReport(draft: Draft, review: Review | null) {
  if (!review || review.sheet !== draft.sheet || review.revision !== draft.revision ||
      review.edition !== edition) return null;
  return confirmed(draft);
}

const guide = 'https://inbody.com/kr/ko/blog/209701';
const sources = {
  fat: {
    title: '인바디 · 항목별 해석 가이드',
    location: '2026-06-26 · 근육-지방 분석, BMI와 체지방률',
    url: guide,
    scope: '체중과 체지방량, 비율의 정의를 참고했어요. 개인의 정상 범위나 감량 목표를 정하는 기준으로 쓰지 않아요.',
  },
  agreement: {
    title: 'Oliver 외 · 체성분 측정법 비교',
    location: '2026 · 체계적 문헌고찰 초록, PMID 41718193',
    url: 'https://pubmed.ncbi.nlm.nih.gov/41718193/',
    scope: '체중이 안정된 건강한 성인 대상 연구 12편에서 전기저항을 이용한 체지방률 추정치와 4구획법 결과는 개인별로 차이가 있었어요. 내 결과의 오차나 270S 보정값은 알 수 없어요.',
  },
  muscle: {
    title: '인바디 · 항목별 해석 가이드',
    location: '2026-06-26 · 근육-지방 분석, 자주 묻는 질문 2',
    url: guide,
    scope: '골격근량의 정의를 참고했어요. 지방을 뺀 몸의 무게인 제지방량에는 뼈와 장기 등도 포함돼요.',
  },
  performance: {
    title: '강동구보건소 · 체력검사와 운동처방',
    location: '2025-10-15 · 내용, 이용절차',
    url: 'https://health.gangdong.go.kr/health/site/main/content/GD00020040',
    scope: '체성분 외에 다리 근력과 악력 등을 따로 측정하는 한 기관의 사례예요. 개인의 운동 중량을 계산하는 공식은 제공하지 않아요.',
  },
  visceral: {
    title: '인바디 · 영문 결과지 용어 해설',
    location: '2027-01-02 확인 · InBody270, Visceral Fat Level',
    url: 'https://qr.inbody.com/ri/270/adult',
    scope: '내장지방레벨의 일반적인 뜻만 참고했어요. 다른 모델인 270의 수치 기준은 270S에 적용하지 않아요.',
  },
  sheet: {
    title: '인바디 · InBody270S',
    location: '2027-01-02 확인 · Result, 체성분결과지',
    url: 'https://inbody.com/kr/ko/products/category/body-composition/2',
    scope: '한국어 체성분결과지의 항목과 위치를 확인했어요. 다른 기종이나 출력 설정에 그대로 적용할 수 없어요.',
  },
} as const;

export const questions = {
  ratio: '체지방량과 체지방률은 왜 다른가요?',
  skeletalMuscle: '골격근량으로 들 수 있는 무게를 알 수 있나요?',
  visceral: '내장지방레벨은 무슨 뜻인가요?',
  weight: '체중에는 무엇이 포함되나요?',
  fatMass: '체지방량은 무슨 뜻인가요?',
  fatPercent: '체지방률은 무슨 뜻인가요?',
  height: '키는 어디에 표시되나요?',
};
export type Question = keyof typeof questions;

const single = {
  weight: { meaning: '지방과 근육, 뼈, 수분 등을 모두 포함한 몸의 무게예요.', evidence: [sources.fat] },
  height: { meaning: '결과지 상단에 적힌 검사 당시의 신장이에요.', evidence: [sources.sheet] },
  fatMass: { meaning: '몸속 지방의 추정 무게예요.', evidence: [sources.fat] },
  fatPercent: { meaning: '체중에서 지방이 차지하는 비율이에요.', evidence: [sources.fat, sources.agreement] },
  skeletalMuscle: {
    meaning: '몸을 움직이는 골격근의 추정 무게예요.',
    evidence: [sources.muscle, sources.performance],
  },
};

// Round the displayed masses once, half up, to the precision of the printed
// percentage. Integer thousandths avoid binary floating point ties (e.g. 6.25).
function compareRatio(weight: string, mass: string, printed: string) {
  const thousandths = (raw: string) => Math.round(Number(raw) * 1000);
  const digits = printed.split('.')[1]?.length ?? 0;
  const scale = 10 ** digits;
  const numerator = thousandths(mass) * 100 * scale;
  const denominator = thousandths(weight);
  const rounded = Math.floor((2 * numerator + denominator) / (2 * denominator));
  // Overlapping rounding intervals need not imply sensible point estimates.
  if (Number(mass) >= Number(weight) || rounded <= 0 || rounded >= 100 * scale) return null;
  const result = (rounded / scale).toFixed(digits);
  return {
    formula: `${mass} ÷ ${weight} × 100 ${numerator === rounded * denominator ? '=' : '≈'} ${result}%`,
    matches: Number(result) === Number(printed),
  };
}

// Use only the confirmed rows of one current report. Never retain an answer
// or use a derived number in place of a report entry.
export function explain(report: BodyMeasurement, question: Question) {
  if (question === 'visceral') return {
    kind: 'unsupported', rows: [], evidence: [sources.sheet, sources.visceral],
    text: '내장지방레벨은 배 속 장기 주변의 지방을 기기가 추정해 단계로 표시한 항목이에요. 여기서는 개인의 레벨을 해석하거나 다른 수치로 환산하지 않아요. 검사한 곳에 해당 기기의 표시 기준을 문의하세요.',
  } as const;

  const required: Metric[] = question === 'ratio' ? ['weight', 'fatMass', 'fatPercent'] : [question];
  const rows = report.values.filter(row => required.includes(row.metric));
  const missing = required.filter(id => !rows.some(row => row.metric === id));
  if (missing.length) {
    const conflict = missing.some(id => report.blocked.has(id));
    const units = missing.filter(id => report.wrongUnit.includes(id));
    const unchecked = missing.filter(id => !report.blocked.has(id) && !units.includes(id));
    const names = (ids: Metric[]) => ids.map(metricName).join(' · ');
    return {
      kind: conflict ? 'conflict' : units.length ? 'unit' : 'missing', rows, evidence: [],
      text: [
        conflict && `표시 자릿수를 고려해도 수치가 서로 맞지 않아요. 원본에서 ${names([...report.blocked])} 항목을 함께 대조해 주세요.`,
        units.length && `${names(units)} 단위를 지원하지 않아요. 임의로 환산하지 마세요.`,
        unchecked.length && `원본에서 ${names(unchecked)} 항목을 확인해 주세요.`,
      ].filter(Boolean).join(' '),
    } as const;
  }

  if (question === 'ratio') {
    const [weight, mass, printed] = required.map(id => rows.find(row => row.metric === id)!.value);
    const calculation = compareRatio(weight, mass, printed);
    if (!calculation) return {
      kind: 'precision', rows, evidence: [],
      text: '표시된 숫자로는 지방의 비율을 설명하기 어려워요. 체중과 체지방량, 체지방률의 소수 자릿수와 단위를 원본에서 다시 확인해 주세요.',
    } as const;
    return {
      kind: 'ratio', rows, calculation, evidence: [sources.fat, sources.agreement],
      text: `검사 당시 체중 ${weight} kg 중 지방의 추정 무게가 ${mass} kg이에요. 그 무게가 체중에서 차지하는 비율은 결과지에 ${printed}%로 표시돼요.`,
    } as const;
  }

  const { meaning, evidence } = single[question];
  return {
    kind: 'single', rows, evidence,
    text: meaning,
    limit: question === 'skeletalMuscle'
      ? '이 수치만으로 근력이나 반복 횟수, 들 수 있는 중량을 정할 수 없어요. 실제로 어떤 동작을 얼마나 할 수 있는지는 따로 확인해야 해요.'
      : undefined,
  } as const;
}
