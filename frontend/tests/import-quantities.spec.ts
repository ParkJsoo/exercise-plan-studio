import { expect, test } from '@playwright/test';
import { readPlanText } from '../src/studio/importer';
import { externalIntensity, invalidRpeIntensity } from '../src/studio/importIntensity';
import { blankMember, editPlan, finalizePlan, reviewPlan, type Member } from '../src/studio/model';
import { projectPlan } from '../src/studio/handoutDocument';

const start = '2026-12-30';
const fact = (value: string) => ({status:'confirmed' as const,source:'합성 면담',confirmedAt:'2026-12-10',value});
const member: Member = {
  ...blankMember(),age:34,goal:'fitness',experience:'실내 걷기와 맨몸 운동 경험',activity:'일상 산책',
  daysPerWeek:2,minutes:30,equipment:['맨몸'],information:fact('실내 맨몸 운동 가능'),health:fact('현재 증상 없음'),
  restrictions:{...fact(''),status:'not_applicable'},
  trainingProfile:{familiarResistanceIds:[],aerobicCardId:null,maxAerobicMinutes:10,maxResistanceSets:null},
};
function reviewImported(heading: string, intensity='강도: RPE 0~10 중 4') {
  const line = heading+'; 휴식 0초; '+intensity+'; 수행: 정해진 범위에서 수행; 부하: 추가 중량 없음; 조절: 불편하면 중단';
  const text = start+'\n'+line;
  const imported = readPlanText(text,member,start,1);
  const plan = editPlan(imported.plan,draft=>{
    draft.sourceConfirmed = true;
    draft.sessions[0].exercises[0].purpose = '본운동';
  });
  const exercise = plan.sessions[0].exercises[0];
  expect(plan.sourceText).toBe(text);
  expect(exercise.sourceQuote).toBe(line);
  const review = reviewPlan(member,plan);
  return {exercise,notices:imported.notices,review,finish:()=>finalizePlan(member,plan,review,'합성 확인자')};
}

test('세트·반복과 시간의 혼합을 한 단위로 줄여 확정하지 않는다',()=>{
  for (const heading of ['걷기 2세트 3회 총 20분','걷기 20분씩 2회 3세트','걷기 2세트 10회 20분',
    '맨몸 스쿼트 2세트 8회 총 40분','걷기 2세트 3회 120초',
    '맨몸 스쿼트 2세트 8회; 총 40분','걷기 10분; 반복 2회','걷기 10분 | 반복: 2회']) {
    const {exercise,notices,finish} = reviewImported(heading);
    expect(exercise,heading).toMatchObject({minutes:null,sets:null,reps:null,restSeconds:0});
    expect(notices.join(' ')).toContain('세트·반복과 시간');
    expect(finish,heading).toThrow();
  }
  expect(reviewImported('걷기 20분').review.findings.some(f=>f.blocking && f.title.includes('유산소 시간 상한'))).toBe(true);
  expect(reviewImported('걷기 10분').finish().plan.sessions[0].exercises[0].minutes).toBe(10);
});

test('복수 숫자·수식·반복 구간 일부를 단일 실행 시간으로 채우지 않는다',()=>{
  for (const dose of ['15 또는 20분','15 내지 20분','13분 아니면 16','13 아니면 16분','13 혹은    16분','13분; 아니면 16',
    '8분, 아니면 16','13 아니면: 8분','8분 (아니면 16)','8분 아니면 (16)','13, 아니면:  8분','13분이나 16','13분이 아니라 16','13분; 아니면: 16','8분 말고 9','8분 대신 9','8분 아니고 9','15 / 20분','15 / 20 분','1 5분','2 x 10분',
    '3× 10분','10분씩 3번','1 / 2분','10분 × 2','15~20분','10분씩 3회','1시간 10분',
    '3라운드 각 10분','10분씩, 3라운드','10분씩(3번)','10분씩 총 2번','10분; 총 2번','10분; × 2','10분 또는 15','10분 × 2라운드']) {
    const {exercise,notices,finish} = reviewImported('걷기 '+dose);
    expect(exercise.minutes,dose).toBeNull();
    expect(notices.join(' ')).toContain('비웠습니다');
    expect(finish,dose).toThrow();
  }
  for (const source of ['맨몸 스쿼트 2 또는 3세트 8회','맨몸 스쿼트 2 아니면 3세트 8회','맨몸 스쿼트 2세트 8회 아니면 10','맨몸 스쿼트 2세트 8 / 10회',
    '맨몸 스쿼트 2세트 × 8회 × 3라운드','맨몸 스쿼트 2세트 8회 또는 10']) {
    const {exercise,notices,finish} = reviewImported(source);
    expect(exercise.sets === null || exercise.reps === null,source).toBe(true);
    expect(notices.join(' ')).toContain('비웠습니다');
    expect(finish,source).toThrow();
  }
});

test('운동 빈도·세트 곱셈·독립된 휴식·주의 문구는 운동 시간 수식과 구분한다',()=>{
  const read = (line:string)=>readPlanText(line,member,start,1).plan.sessions[0].exercises[0];
  expect(read('걷기 주 3회, 1회당 1.5분; 휴식 1분; 주의: 20분 초과 금지'))
    .toMatchObject({minutes:1.5,restSeconds:60,sets:null,reps:null});
  expect(read('맨몸 스쿼트 2세트 × 8회 세트 사이 휴식 1분; 수행: 3초에 걸쳐 일어남'))
    .toMatchObject({minutes:null,sets:2,reps:8,restSeconds:60});
  expect(reviewImported('맨몸 스쿼트 2세트 × 8회').finish().plan.sessions[0].exercises[0])
    .toMatchObject({sets:2,reps:8});
  expect(read('걷기 10분; 부하: 2 x 1kg; 비고: 15 또는 20분'))
    .toMatchObject({minutes:10,sets:null,reps:null});
});

test('척도와 목표 강도를 각각 읽어 확정판의 회원용 운동 행에도 함께 보존한다',()=>{
  for (const [description,expected] of [
    ['척도: RPE 0~10; 강도: 4','RPE 0~10 · 4'],
    ['강도: 4 | 척도：RPE 0~10','4 · RPE 0~10'],
    ['강도: RPE 0~10 중 4','RPE 0~10 중 4'],
    ['강도: RPE 0~10 중 4, HRmax 60~70%','RPE 0~10 중 4, HRmax 60~70%'],
    ['강도: RPE 0~10 중 5, 1RM 60-70%','RPE 0~10 중 5, 1RM 60-70%'],
    ['강도: HRmax 70%','HRmax 70%'],
  ]) {
    const {exercise,finish}=reviewImported('걷기 10분',description);
    expect(exercise.intensity).toBe(expected);
    expect(projectPlan(finish(),null,1).plan!.sessions[0].rows[0].intensity).toBe(expected);
  }
});

test('외부 척도는 인용만 보존하고 다른 목표값을 자동으로 채우지 않는다',()=>{
  for(const text of ['강도: Borg CR10 12','강도: 13 | 척도：RPE 6~20','강도: 보그 0~10 중 4',
    '강도: 4점; Borg CR10','강도: 4점|척도 Borg CR10','강도: 4점; 기준: CR10',
    '강도: 13/20 | 척도: 6~20','강도: 13점 (보통) | 척도: 6~20',
    '강도: 13점 | 척도: 6~20점','강도: 13점 (6~20)','강도: C.R.10 13',
    '강도: CR‑10 중 3','강도: RPE 6∼20 중 12','강도: RPE 6-20 중 20','강도: RPE 6~20 중 6']){
    const {exercise,notices,finish}=reviewImported('걷기 10분',text);
    expect(exercise.sourceQuote).toContain(text);
    expect(exercise.intensity).toBe('');
    expect(notices.join(' ')).toContain('외부 척도');
    expect(finish).toThrow();
  }
});

test('시간·부하 단위와 노력도 범위를 구분한다',()=>{
  for(const value of ['6~20kg 중 10kg','6~20분간 대화 가능한 정도의 노력','HRR 6~20%'])
    expect(externalIntensity(value),value).toBe(false);
  expect(invalidRpeIntensity('자체 노력도 0∼10 중 4')).toBe(false);
  for (const text of ['주의: CR10 사용 금지','Borg CR10은 제외','기존 분량: 6~20회'])
    expect(reviewImported('걷기 10분','강도: 대화 가능한 속도; '+text).exercise.intensity).toBe('대화 가능한 속도');
});

test('척도 단독, 척도 범위 밖 수치와 중복 강도는 원문에서 재확인한다',()=>{
  for (const value of ['4점','자체 노력도 0~10 중 8 bpm','자체 노력도 0~10 중 5sec','자체 노력도 11','노력도 0〜10 중 12','자체 노력도 0∼10 중 14','RPE 0~10 중 14','RPE 6~20 중 3','RPE 10~10 중 4','RPE 0~10',
    'RPE 0~10, HRmax 70%','RPE 6~20 중 18~21','자각적 노력 0~10 중 11',
    'RPE 0~10 중 −1','RPE 0~10 중 − 1','RPE 0~10 중 - 1','0~10 중 −1','0~10 중 −.5','RPE 0~10 중 −.5','RPE 0~10 중 − .5']) {
    expect(invalidRpeIntensity(value),value).toBe(true);
    expect(reviewImported('걷기 10분','강도: '+value).finish,value).toThrow();
  }
  for (const intensity of ['강도: RPE 0~10 중 3; 강도: RPE 0~10 중 9','강도: 3 강도: 8',
    '척도: RPE 0~10; 강도: 14','척도: RPE 0~10; 강도: ']) {
    const {exercise,notices,finish} = reviewImported('걷기 10분',intensity);
    expect(exercise.intensity,intensity).toBe('');
    expect(notices.join(' ')).toContain('강도와 척도');
    expect(finish,intensity).toThrow();
  }
  for (const valid of ['RPE 0~10 중 0','RPE 10 (0–10)',
    'RPE 0~10 중 3-4','RPE 0~10 중 4, HRmax 70%','자각적 노력은 가볍게','대화 가능한 속도','2회 여유']) {
    expect(invalidRpeIntensity(valid),valid).toBe(false);
  }
});

test('한글 반복 구간도 한 구간의 시간으로 확정하지 않고 독립된 휴식과 원문을 보존한다',()=>{
  for (const dose of ['10분씩 두 번','10분씩 2번','10분씩 두 차례','10분씩 2차례','10분씩 하루 세 번',
    '10분씩두번','두 번 각 10분','두 구간 각 10분','10분씩(두 바퀴)','10분씩; 총 두 번',
    '10분 | 반복: 세 라운드','10분씩 두 세트','10분씩 두 회','10분 반','10분 반씩','10분씩 네번','10분씩 열두 번',
    '10분; 30초 쉬고 두 번 반복','10분; 1분 휴식 후 두 번 반복']) {
    const {exercise,notices,finish}=reviewImported('걷기 '+dose);
    expect(exercise,dose).toMatchObject({minutes:null,sets:null,reps:null,restSeconds:0});
    expect(notices.join(' '),dose).toContain('비웠습니다');
    expect(finish,dose).toThrow();
  }
  for(const heading of ['걷기 10분; 메모: 두 번 대조','걷기 10분; 수행: 두 번 숨 쉬기','걷기 두 번째 10분','걷기 10분 반대 방향으로 걷기','걷기 10분 반듯한 자세로']) {
    expect(reviewImported(heading).exercise.minutes,heading).toBe(10);
  }
});

test('대체 분량에서 마지막 단위를 생략해도 독립된 휴식과 원문은 유지한다',()=>{
  const line='걷기 13분 아니면 16; 휴식 1분';
  const {plan,notices}=readPlanText(line,member,start,1);
  expect(plan.sessions[0].exercises[0]).toMatchObject({minutes:null,restSeconds:60,sourceQuote:line});
  expect(plan.sourceConfirmed).toBe(false);
  expect(notices.join(' ')).toContain('비웠습니다');
});

test('분량이 아닌 별도 경사와 간격의 선택지는 운동량에 섞지 않는다',()=>{
  const first=(line:string)=>readPlanText(line,member,start,1).plan.sessions[0].exercises[0];
  expect(first('걷기 8분; 경사 1이나 2%; 휴식 1분')).toMatchObject({minutes:8,restSeconds:60});
  expect(first('맨몸 스쿼트 2세트 8회; 발 간격 20이나 30cm')).toMatchObject({sets:2,reps:8});
});
