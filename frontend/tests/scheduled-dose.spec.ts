import { expect,test } from '@playwright/test';
import {
  alternativeObstacle,applyAlternative,blankMember,editPlan,generatePlan,makeExercise,
  proposeAlternatives,reviewPlan,type AlternativeRequest,type Member,type Session,
} from '../src/studio/model';

const start='2026-12-14';
const fact={status:'confirmed' as const,confirmedAt:start,source:'합성',value:'일정 확인'};
const walk=(s:Session)=>s.exercises.find(e=>e.cardId==='walk')!;
const cut=(s:Session,targetMinutes=25):AlternativeRequest=>({
  scope:'session',objective:'shorten_session',sessionId:s.id,targetMinutes,keepVolume:'sets',
  reason:'시간 조정',goal:'세트 유지',
});
function example() {
  const member:Member={...blankMember(),age:35,goal:'fitness',daysPerWeek:2,minutes:45,equipment:['맨몸'],
    experience:'맨몸 운동 경험',activity:'일상 이동',information:fact,health:fact,
    restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{aerobicCardId:'walk',maxResistanceSets:null,maxAerobicMinutes:null,familiarResistanceIds:[]}};
  const plan=generatePlan(member,start,3);
  return {member,plan,session:plan.sessions[2]};
}

for(const field of ['진행 안내','회차명','다른 운동의 수행 설명','걷기의 조절 안내']) {
  test(field+'의 고정 시간을 자동 단축에서 제외하고 직접 편집 뒤에도 다시 대조한다',()=>{
    const {member,plan,session}=example();
    if(field==='진행 안내')plan.progression='2주차부터 걷기는 20분으로 유지하세요.';
    else if(field==='회차명')session.title='걷기 20분 유지';
    else if(field==='다른 운동의 수행 설명')session.exercises[1].instructions='같은 회차에서 걷기는 20분으로 유지하세요.';
    else walk(session).adjustment='걷기는 반드시 20분으로 진행하세요.';
    expect(reviewPlan(member,plan).findings.filter(f=>f.blocking)).toEqual([]);
    expect(walk(plan.sessions[2]).minutes).toBe(20);
    expect(proposeAlternatives(member,plan,cut(session))).toEqual([]);
    expect(alternativeObstacle(member,plan,cut(session))).toContain('32분 54초');
    const [other]=proposeAlternatives(member,plan,{...cut(session,30),keepVolume:'aerobic'});
    const otherPlan=applyAlternative(member,plan,other);
    expect(reviewPlan(member,otherPlan).findings.filter(f=>f.blocking)).toEqual([]);
    expect(walk(otherPlan.sessions[2]).minutes).toBe(20);

    const edited=editPlan(plan,draft=>{walk(draft.sessions[2]).minutes=12.1});
    const review=reviewPlan(member,edited);
    expect(review.findings.filter(f=>f.blocking)).toMatchObject([{
      title:'안내와 유산소 실행 시간 대조',detail:expect.stringContaining('12분 6초'),
      sessionId:session.id,exerciseId:walk(session).id,
    }]);
    const fixed=editPlan(edited,d=>{walk(d.sessions[2]).minutes=20});
    expect(reviewPlan(member,fixed).findings.filter(f=>f.blocking)).toEqual([]);
    expect(fixed.sessions).toEqual(plan.sessions);
  });
}

test('지정한 주차·요일·날짜만 시간 고정 대상에 포함하고 원문 대조 대기 상태로 돌아가는 단축도 보호한다',()=>{
  const {member,plan}=example();
  plan.origin='imported';
  for(const [line,locked] of [
    ['2주차부터 걷기 20분으로 진행합니다.',[2,3,4,5]],
    ['두 번째 주에는 걷기 20분을 반드시 하세요.',[2,3]],
    ['1~2주차 걷기 20분 유지',[0,1,2,3]],
    ['2주간 걷기 20분 유지',[0,1,2,3]],
    ['2주차 동안 매회 걷기 20분',[2,3]],
    ['2주차부터 걷기 20분 유지 후 상태 확인',[2,3,4,5]],
    ['2주차 월요일과 목요일 걷기 20분 유지',[2,3]],
    ['2주차 2회차 걷기 20분 유지',[3]],
    ['2주차 월요일 걷기 20분 고정',[2]],
    ['12월 21일 걷기 20분 유지',[2]],
    ['2026-12-21 점심 식사 후 걷기 20분을 실시하세요.',[2]],
  ] as const) {
    plan.progression=line;
    const protectedIndices=plan.sessions.flatMap((s,i)=>proposeAlternatives(member,plan,cut(s)).length?[]:[i]);
    expect(protectedIndices,line).toEqual(locked);
  }
});

test('쉼표로 나열한 주차·동작에 각각 해당하는 시간만 적용한다',()=>{
  const {member,plan,session}=example();
  plan.progression='2주차 걷기 20분, 3주차 걷기 10분';
  expect(reviewPlan(member,plan).findings.filter(f=>f.blocking).map(f=>f.sessionId))
    .toEqual(plan.sessions.slice(4).map(s=>s.id));
  for(const s of plan.sessions.slice(4))walk(s).minutes=10;
  expect(reviewPlan(member,plan).findings.filter(f=>f.blocking)).toEqual([]);
  expect(proposeAlternatives(member,plan,cut(session))).toEqual([]);
  member.equipment.push('자전거');
  plan.progression='2주차 걷기 20분, 자전거 5분';
  const cycle={...makeExercise('cycle'),minutes:5};
  session.exercises.splice(-1,0,cycle);
  plan.sessions[0].exercises.splice(-1,0,{...makeExercise('cycle'),minutes:6});
  expect(reviewPlan(member,plan).findings.filter(f=>f.blocking)).toEqual([]);
  expect(proposeAlternatives(member,plan,cut(session,37))).toEqual([]);
  cycle.minutes=4;
  expect(reviewPlan(member,plan).findings.some(f=>f.blocking)).toBe(true);
});

test('조건·과거·상한·부정·검토·다른 동작 안내는 걷기 시간 변경을 막지 않는다',()=>{
  const {member,plan,session}=example();
  for(const line of ['불편하면 걷기 20분으로 유지하세요.','지난주 걷기 20분 유지','걷기는 최대 20분으로 유지하세요.',
    '걷기 20분 이내로 진행하세요.','걷기 20분을 유지하지 마세요.','걷기 20분 유지 여부를 검토하세요.',
    '걷기 20분으로 유지할까요?','실내 자전거 20분 유지','3주차부터 걷기 20분 유지',
    '무리가 없을 때 걷기 20분 유지','걷기 20분 유지하고 싶으면 상담하세요.','주간 걷기 20분 유지']) {
    plan.progression=line;
    const [option]=proposeAlternatives(member,plan,cut(session));
    expect(option,line).toBeDefined();
    const optionPlan=applyAlternative(member,plan,option);
    expect(reviewPlan(member,optionPlan).findings.filter(f=>f.blocking)).toEqual([]);
    expect(walk(optionPlan.sessions[2]).minutes).toBeCloseTo(12.1);
  }
});

test('한 회차에서 지시한 동작만 보존하며 다른 동작은 줄이고 유산소 총 시간은 합산한다',()=>{
  const {member,plan,session}=example();
  member.equipment.push('자전거');
  session.exercises.splice(-1,0,{...makeExercise('cycle'),minutes:10});
  session.title='걷기 20분 유지';
  const [option]=proposeAlternatives(member,plan,cut(session,39));
  const optionPlan=applyAlternative(member,plan,option);
  expect(reviewPlan(member,optionPlan).findings.filter(f=>f.blocking)).toEqual([]);
  const shorter=optionPlan.sessions[2];
  expect(walk(shorter).minutes).toBe(20);
  expect(shorter.exercises.find(e=>e.cardId==='cycle')?.minutes).toBeCloseTo(5.6);
  session.title='고정식 자전거 10분 고정';
  const [walkOnly]=proposeAlternatives(member,plan,cut(session,39));
  const walkOnlyPlan=applyAlternative(member,plan,walkOnly);
  expect(reviewPlan(member,walkOnlyPlan).findings.filter(f=>f.blocking)).toEqual([]);
  expect(walk(walkOnlyPlan.sessions[2]).minutes).toBeCloseTo(15.6);
  session.title='유산소 총 30분 유지';
  expect(proposeAlternatives(member,plan,cut(session,39))).toEqual([]);
  expect(reviewPlan(member,plan).findings.filter(f=>f.blocking)).toEqual([]);
  session.title='걷기 20분 6초 유지';
  expect(reviewPlan(member,plan).findings.some(f=>f.blocking)).toBe(true);
  walk(session).minutes=20.1;
  expect(reviewPlan(member,plan).findings.filter(f=>f.blocking)).toEqual([]);
});

test('한글로 쓴 회차, 분씩 나눈 주차와 운동 후 반응 확인을 구분한다',()=>{
  for(const cue of ['2주차 첫 회차 걷기 20분, 두 번째 회차 걷기 10분',
    '2주차 걷기 20분씩, 3주차 걷기 10분씩','2주차부터 걷기 20분으로 유지한 후 상태 확인']){
    const {member,plan,session}=example();
    plan.progression=cue;
    if(cue.includes('첫 회차'))walk(plan.sessions[3]).minutes=10;
    if(cue.includes('3주차'))for(const s of plan.sessions.slice(4))walk(s).minutes=10;
    expect(reviewPlan(member,plan).findings.filter(f=>f.blocking)).toEqual([]);
    expect(proposeAlternatives(member,plan,cut(session)),cue).toEqual([]);
    expect(proposeAlternatives(member,plan,cut(plan.sessions[0])),cue).toHaveLength(1);
    walk(session).minutes=12.1;
    expect(reviewPlan(member,plan).findings.some(f=>f.blocking),cue).toBe(true);
  }
});
