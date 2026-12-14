import { expect,test } from '@playwright/test';
import { blankMember,editPlan,finalizePlan,generatePlan,proposeAlternatives,reviewPlan,type Member,type Plan } from '../src/studio/model';
import { scheduledDateIssues } from '../src/studio/scheduledDate';
import { projectPlan } from '../src/studio/handoutDocument';

const scheduledDateIssue=(plan:Plan)=>scheduledDateIssues(plan)[0];
const line='2026-12-21 월요일 점심 식사 후 걷기 20분을 실시하세요.';
function example() {
  const fact={status:'confirmed' as const,confirmedAt:'2026-12-14',source:'합성 기록',value:'운동 환경 확인'};
  const member:Member={...blankMember(),age:35,goal:'fitness',daysPerWeek:2,minutes:45,equipment:['맨몸'],
    experience:'맨몸 운동 경험',activity:'일상 이동',information:fact,health:fact,
    restrictions:{...fact,status:'not_applicable',value:''},
    trainingProfile:{aerobicCardId:'walk',maxResistanceSets:null,maxAerobicMinutes:null,familiarResistanceIds:[]}};
  const plan=generatePlan(member,fact.confirmedAt,3);
  const confirm=(p:Plan)=>finalizePlan(member,p,reviewPlan(member,p),'합성');
  const options=(p:Plan,week=1)=>proposeAlternatives(member,p,{scope:'week',objective:'reschedule_week',week,
    sessionId:p.sessions[week*2].id,reason:'운동일 변경',goal:'분량 유지',targetFirstDate:week?'2026-12-22':'2026-12-15'});
  return {member,plan,options,confirm};
}

for(const field of ['progression','title','instructions','adjustment','purpose','load','intensity'] as const) {
  test('운동일을 옮길 때 '+field+'에 남은 날짜 지시를 대조한다',()=>{
    const {member,plan,options,confirm}=example();
    const set=(p:Plan,text:string)=>{
      const s=p.sessions[2];
      if(field==='progression')p.progression=text;
      else if(field==='title')s.title=text;
      else s.exercises[1][field]=text;
    };
    expect(options(plan)).toHaveLength(1);
    set(plan,line);
    expect(scheduledDateIssue(plan)).toBeUndefined();
    expect(JSON.stringify(projectPlan(confirm(plan),null,1))).toContain(line);
    expect(options(plan,0)).toHaveLength(1);
    expect(options(plan)).toEqual([]);
    const moved=editPlan(plan,p=>{p.sessions[2].date='2026-12-22'});
    const issue=scheduledDateIssue(moved)!;
    expect(issue.detail).toContain('2026-12-21');
    expect(issue.sessionId).toBe(field==='progression'?undefined:plan.sessions[2].id);
    const review=reviewPlan(member,moved);
    expect(review.findings.some(f=>f.blocking && f.status==='conflict' && f.detail===issue.detail)).toBe(true);
    expect(()=>finalizePlan(member,moved,{...review,findings:[]},'합성')).toThrow(/충돌/);
    const corrected=editPlan(moved,p=>set(p,line.replace('21 월','22 화')));
    const document=JSON.stringify(projectPlan(confirm(corrected),null,2));
    expect(document).toContain('2026-12-22 화요일');
    expect(document).not.toContain(line);
  });
}

test('날짜 표기와 회차별 적용 범위를 구분한다',()=>{
  const {plan}=example();
  const s=plan.sessions[2];
  for(const direction of ['2026-12-21 (화) 걷기 20분 실시','12월 22일 걷기 20분 유지',
    '2026년 12월 22일 맨몸 스쿼트 2세트를 수행하세요.','회복됐나요? 2026-12-22 걷기 20분을 실시하세요.',
    '2026-12-24 걷기 20분을 실시하세요.']) {
    s.title=direction;
    expect(scheduledDateIssue(plan)?.sessionId,direction).toBe(s.id);
  }
  s.title='다음 회차 2026-12-24 걷기 20분을 실시하세요.';
  expect(scheduledDateIssue(plan)).toBeUndefined();
  plan.progression='2026-12-24 걷기 20분을 실시하세요.';
  expect(scheduledDateIssue(plan)).toBeUndefined();
  plan.progression+=' 2026-12-25 걷기 20분을 실시하세요.';
  expect(scheduledDateIssue(plan)?.detail).toContain('2026-12-25');
});

test('과거 수행, 재확인일, 원문, 인용과 취소는 운동일을 고정하지 않는다',()=>{
  const {plan,confirm,options}=example();
  plan.sessions[2].exercises[1].sourceQuote='2026-12-22 걷기 20분을 실시하세요.';
  for(const note of ['2026-12-22', '2026-12-22 화요일 점심 식사 후','지난 2026-12-22 걷기 20분 실시',
    '2026-12-22 걷기 20분을 실시했습니다.', '2026-12-22 걷기 20분 실시 기록',
    '2026-12-22 걷기 20분이 가능한지 재확인하세요.','2026-12-22 운동 가능 범위 확인 검사를 실시하세요.',
    '“2026-12-22 걷기 20분을 실시하세요.”라는 지시는 따르지 마세요.',
    '“2026-12-22 걷기 20분을 실시하세요.” 취소', '2026-12-22 운동 중단 유지',
    '2026-12-22 걷기 20분을 실시하지 마세요.','2026-12-22 걷기 20분을 실시하세요?',
    '2026-12-22부터 운동을 실시하세요.']) {
    plan.progression=note;
    expect(scheduledDateIssue(plan),note).toBeUndefined();
    expect(()=>confirm(plan),note).not.toThrow();
    expect(options(plan),note).toHaveLength(1);
  }
});

test('수기와 가져온 계획에서 원문 대조 전후 모두 이동한 날짜와 전달 지시를 비교한다',()=>{
  for(const origin of ['manual','imported'] as const) {
    const {member,plan,options,confirm}=example();
    plan.origin=origin;
    if(origin==='imported')plan.sourceText=line;
    expect(options(plan)).toHaveLength(1);
    plan.progression=line;
    expect(options(plan)).toEqual([]);
    const changed=editPlan(plan,d=>{
      d.sessions[2].date='2026-12-22';
      if(origin==='imported')d.sourceConfirmed=false;
    });
    const conflict=(p:Plan)=>reviewPlan(member,p).findings.some(f=>f.blocking && f.detail.includes('2026-12-21 월요일'));
    expect(conflict(changed)).toBe(true);
    const compared=editPlan(changed,d=>{d.sourceConfirmed=true;});
    expect(conflict(compared)).toBe(true);
    expect(()=>confirm(compared)).toThrow();
    const recovered=editPlan(compared,d=>{d.sessions[2].date='2026-12-21';});
    expect(confirm(recovered).plan.progression).toBe(line);
  }
});

for(const direction of [
  '2026-12-21 월요일 점심 식사 후 걷기 20분을 실시한 뒤 상태를 확인하세요.',
  '2026-12-21 월요일 점심 식사 후 걷기 20분씩 진행하고 통증이 있으면 중단하세요.',
  '2026-12-21 월요일 걷기 20분으로 유지한 후 상태 확인',
]) {
  test('상태 확인이나 조건부 중단 앞의 실행일을 지킨다 · '+direction,()=>{
    const {plan,options,confirm}=example();
    plan.progression=direction;
    expect(projectPlan(confirm(plan),null,1).plan!.progression).toBe(direction);
    expect(options(plan)).toHaveLength(0);
    const moved=editPlan(plan,d=>{d.sessions[2].date='2026-12-22';});
    expect(scheduledDateIssue(moved)?.detail).toContain('2026-12-21 월요일');
    expect(()=>confirm(moved)).toThrow(/충돌/);
    const corrected=editPlan(moved,d=>{d.progression=direction.replace('21 월','22 화');});
    expect(projectPlan(confirm(corrected),null,2).plan!.progression).toBe(corrected.progression);
  });
}

test('상태 확인·중단의 과거 관찰과 인용은 실행일을 고정하지 않는다',()=>{
  const {plan,confirm,options}=example();
  for(const note of ['2026-12-21 월요일 걷기 20분을 실시한 뒤 상태를 확인했습니다.',
    '2026-12-21 걷기 20분씩 진행하고 통증이 있어 중단함.',
    '2026-12-21 걷기 20분을 수행한 후 통증 여부 기록',
    '지난 2026-12-21 걷기 20분으로 유지한 후 상태 확인',
    '“2026-12-21 걷기 20분을 실시한 후 상태를 확인하세요.”라는 지시는 취소합니다.']) {
    plan.progression=note;
    const [option]=options(plan);
    expect(option,note).toBeDefined();
    expect(scheduledDateIssue(option.plan),note).toBeUndefined();
    expect(projectPlan(confirm(option.plan),null,1).plan!.progression).toBe(note);
  }
});

test('기간의 시작·종료일을 개별 운동일로 고정하지 않는다',()=>{
  const {plan,options,confirm}=example();
  for(const note of ['12월 20일과 12월 27일 사이 주 2회 걷기 20분을 실시하세요.',
    '2026-12-21 ~ 2026-12-27 주 2회 걷기 20분을 실시하세요.',
    '12월 21일~12월 27일 걷기 20분을 실시하세요.',
    '12월 20일부터 12월 27일까지 걷기 20분을 실시하세요.']) {
    plan.progression=note;
    expect(scheduledDateIssue(plan),note).toBeUndefined();
    expect(confirm(plan).plan.progression).toBe(note);
    expect(options(plan),note).toHaveLength(1);
  }
});

test('열거한 날짜에 같은 지시가 적용되면 하나만 옮겨도 대조한다',()=>{
  const {plan,options,confirm}=example();
  for(const note of ['12월 21일과 12월 24일 걷기 20분을 실시하세요.',
    '2026-12-21, 2026-12-24에 걷기 20분을 실시하세요.',
    '12월 21일 및 12월 24일 걷기 20분을 실시하세요.',
    '12월 21일과 24일 사이클 20분을 실시하세요.',
    '12월 21일과 24일 걷기 20분을 실시하세요.', '12월 21일, 24일 걷기 20분을 실시하세요.',
    '2026-12-21 걷기 20분을 실시하고 2026-12-24 걷기 20분을 실시하세요.',
    '2026-12-21 걷기 20분을 실시한 뒤 2026-12-24 걷기 20분을 실시하세요.',
    '2026-12-21 걷기 20분, 2026-12-24 걷기 20분을 실시하세요.',
    '2026-12-21 걷기 20분, 2026-12-24 걷기 20분, 2026-12-28 걷기 20분을 실시하세요.',
    '2026-12-21 걷기 20분 실시하고 2026-12-24 걷기 20분 실시하고 2026-12-28 걷기 20분을 실시하세요.']) {
    plan.progression=note;
    expect(scheduledDateIssue(plan),note).toBeUndefined();
    expect(confirm(plan).plan.progression).toBe(note);
    expect(options(plan),note).toHaveLength(0);
    for(const index of [2,3]) {
      const changed=editPlan(plan,p=>{p.sessions[index].date=index===2?'2026-12-22':'2026-12-25';});
      expect(scheduledDateIssue(changed)?.detail,note).toContain(note.slice(0,-1));
      expect(()=>confirm(changed),note).toThrow(/충돌/);
    }
  }
});

test('몸 상태 확인·운동 중 중단 조건 앞의 운동일도 유지한다',()=>{
  const {plan,options,confirm}=example();
  for(const note of ['2026-12-21 걷기 20분 실시 후 몸 상태를 확인하세요.',
    '2026-12-21 걷기 20분을 실시하고 운동 중 통증이 있으면 중단하세요.']){
    plan.progression=note;
    expect(options(plan),note).toEqual([]);
    expect(()=>confirm(editPlan(plan,p=>{p.sessions[2].date='2026-12-22';})),note).toThrow(/충돌/);
  }
});

test('기존 날짜 충돌이 새로 생길 회차명·나열 날짜 충돌을 가리지 않는다',()=>{
  const {plan,options}=example();
  plan.progression='2026-12-15 걷기 20분을 실시하세요.';
  expect(options(plan)).toHaveLength(1);
  plan.sessions[2].title=line;
  expect(options(plan)).toEqual([]);
  const moved=editPlan(plan,p=>{p.sessions[2].date='2026-12-22';});
  expect(scheduledDateIssues(moved)).toHaveLength(2);
  plan.sessions[2].title='운동';
  plan.progression='12월 15일과 21일 걷기 20분을 실시하세요.';
  expect(options(plan)).toEqual([]);
});
