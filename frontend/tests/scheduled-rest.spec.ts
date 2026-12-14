import { expect,test } from '@playwright/test';
import { blankMember,editPlan,finalizePlan,generatePlan,makeExercise,proposeAlternatives,reviewPlan,
  type Member,type Plan,type Session } from '../src/studio/model';
import { projectPlan } from '../src/studio/handoutDocument';

const squat=(s:Session)=>s.exercises.find(e=>e.cardId==='squat')!;
function example(){
  const fact={status:'confirmed' as const,value:'환경 확인',source:'합성 기록',confirmedAt:'2026-12-14'};
  const member:Member={...blankMember(),goal:'strength',age:40,experience:'맨몸 운동 시연',activity:'규칙적 운동',
    information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
    equipment:['맨몸'],daysPerWeek:2,minutes:45,recentSessions:2,recentResistanceDays:2,recentWeekEnd:fact.confirmedAt,
    trainingProfile:{familiarOnly:true,familiarResistanceIds:['squat'],maxResistanceSets:null,maxAerobicMinutes:null,aerobicCardId:null}};
  const plan=generatePlan(member,fact.confirmedAt,3);
  const confirm=(p:Plan)=>finalizePlan(member,p,reviewPlan(member,p),'합성');
  const blocks=(p:Plan)=>reviewPlan(member,p).findings.filter(f=>f.blocking);
  const options=(p:Plan,i:number)=>proposeAlternatives(member,p,{scope:'session',sessionId:p.sessions[i].id,
    reason:'이용 시간',goal:'시간 단축',keepVolume:'aerobic',targetMinutes:7});
  return {member,plan,confirm,blocks,options};
}

test('주차별 세트 사이 휴식과 실행표를 대조하고, 일치하는 주차의 고정 지시만 보호한다',()=>{
  const {member,plan,confirm,blocks,options}=example();
  const p=editPlan(plan,d=>{d.progression='2주차부터 맨몸 스쿼트는 세트 사이 휴식을 30초로 유지하세요.';});
  const issues=blocks(p);
  expect(issues.map(f=>f.sessionId)).toEqual(p.sessions.slice(2).map(s=>s.id));
  expect(issues[0]).toMatchObject({exerciseId:squat(p.sessions[2]).id,detail:expect.stringContaining('120초')});
  expect(()=>finalizePlan(member,p,{...reviewPlan(member,p),findings:[]},'합성')).toThrow(/충돌/);
  const corrected=editPlan(p,d=>{for(const s of d.sessions.slice(2))squat(s).restSeconds=30;});
  const book=projectPlan(confirm(corrected),null,1).plan!;
  expect(book.progression).toBe(p.progression);
  expect(book.sessions.map(s=>s.rows[1].rest)).toEqual(['120초','120초','30초','30초','30초','30초']);
  expect(options(corrected,0).length).toBeGreaterThan(0);
  expect(options(corrected,2)).toEqual([]);
});

test('휴식을 병기한 세트·반복과 휴식값을 각각 대조한다',()=>{
  const {plan,confirm,blocks}=example();
  for(const text of ['맨몸 스쿼트 4세트 × 10회 · 휴식 30초','맨몸 스쿼트 4세트 × 6회, 휴식 120초',
    '맨몸 스쿼트 2세트 × 10회; 휴식 120초','맨몸 스쿼트 2세트 × 6회 · 휴식 30초',
    '맨몸 스쿼트 2세트 × 6회 (휴식 1분 30초)','맨몸 스쿼트 2세트 × 6회로 진행하고 세트 사이에 30초만 쉬세요.']){
    plan.progression=text;
    expect(blocks(plan),text).toHaveLength(6);
    expect(()=>confirm(plan),text).toThrow(/충돌/);
  }
  plan.progression='1주차 맨몸 스쿼트 2세트 × 6회, 휴식 2분, 2주차 맨몸 스쿼트 2세트 × 6회, 휴식 90초';
  expect(blocks(plan).map(f=>f.sessionId)).toEqual(plan.sessions.slice(2,4).map(s=>s.id));
});

test('운동명을 생략한 행 자체와 다른 행에 운동명을 쓴 지시만 해당 동작에 연결한다',()=>{
  const {member,plan,blocks}=example();
  member.trainingProfile!.familiarResistanceIds.push('bridge');
  const s=plan.sessions[2],ex=squat(s);
  const bridge=makeExercise('bridge');
  bridge.restSeconds=30;
  s.exercises.splice(2,0,bridge);
  for(const k of ['instructions','adjustment','intensity','purpose','load'] as const){
    const original=ex[k];
    for(const line of ['세트 간 휴식은 30초로 고정하세요.','세트 사이에 30초씩만 쉬세요.','세트 사이 3분씩 쉬세요.',
      '세트 사이 휴식 없이 진행하세요.','휴식 30초','2세트 × 6회 · 휴식 30초']){
      ex[k]=line;
      expect(blocks(plan),k+line).toMatchObject([{exerciseId:ex.id}]);
    }
    ex[k]='힙 브리지는 세트 사이 30초씩 쉬세요.';
    expect(blocks(plan)).toEqual([]);
    ex[k]=original;
  }
  bridge.instructions='맨몸 스쿼트 세트 사이에는 30초만 쉬세요.';
  expect(blocks(plan)).toMatchObject([{exerciseId:ex.id}]);
  bridge.instructions='세트 사이에는 30초만 쉬세요.';
  expect(blocks(plan)).toEqual([]);
  s.title='맨몸 스쿼트 세트 간 휴식 120초, 힙 브리지 휴식 2분';
  expect(blocks(plan)).toMatchObject([{exerciseId:bridge.id}]);
});

test('동일 시간, 과거 기록, 부정, 조건, 다른 운동과 다른 종류의 휴식은 충돌로 보지 않는다',()=>{
  const {plan,confirm}=example();
  for(const line of ['맨몸 스쿼트 2세트 × 6회 · 휴식 120초','맨몸 스쿼트는 세트 간 휴식 2분으로 유지하세요.',
    '맨몸 스쿼트 세트 사이 1분 30초에서 2분으로 바꿀지 확인하세요.','지난주 맨몸 스쿼트 세트 사이 30초 휴식',
    '맨몸 스쿼트 세트 사이에 30초씩 쉬었습니다.','맨몸 스쿼트는 휴식 30초로 진행하지 마세요.',
    '맨몸 스쿼트 세트 간 휴식 30초가 가능할까요?','맨몸 스쿼트 휴식은 최소 30초입니다.',
    '힘들면 맨몸 스쿼트는 세트 간 휴식 180초로 조정하세요.','힙 브리지 세트 간 휴식 30초',
    '맨몸 스쿼트 후 다음 운동 전에 30초 휴식','맨몸 스쿼트 세트 사이 휴식 90~120초']){
    plan.progression=line;
    squat(plan.sessions[2]).instructions=line;
    expect(()=>confirm(plan),line).not.toThrow();
  }
});

test('1세트는 설정 휴식과 실제 세트 사이 휴식을 구분하되 세트 수는 계속 대조한다',()=>{
  const {plan,confirm,blocks}=example();
  const s=plan.sessions[0],ex=squat(s);
  ex.sets=1;
  ex.instructions='세트 사이 휴식 없이 진행하세요.';
  const row=projectPlan(confirm(plan),null,1).plan!.sessions[0].rows[1];
  expect(row).toMatchObject({singleSet:true,rest:'120초'});
  ex.instructions='맨몸 스쿼트 2세트 × 6회 · 휴식 120초';
  expect(blocks(plan)).toMatchObject([{exerciseId:ex.id}]);
  ex.sets=2;ex.restSeconds=0;
  ex.instructions='세트 사이 휴식 없이 진행하세요.';
  expect(()=>confirm(plan)).not.toThrow();
});

test('회차에 쓴 다음 주 휴식은 해당 회차를 기준으로 같은 운동에만 적용한다',()=>{
  const {plan,blocks,confirm,options}=example();
  const s=plan.sessions[1];
  const ex=squat(s);
  ex.adjustment='다음 주부터 휴식 30초로 진행하세요.';
  expect(blocks(plan).map(f=>f.sessionId)).toEqual(plan.sessions.slice(2).map(row=>row.id));
  ex.adjustment='다음 주 맨몸 스쿼트는 휴식 30초로 진행하세요.';
  expect(blocks(plan).map(f=>f.sessionId)).toEqual(plan.sessions.slice(2,4).map(row=>row.id));
  ex.adjustment='2주차 세트 간 휴식 30초';
  for(const row of plan.sessions.slice(2,4))squat(row).restSeconds=30;
  expect(()=>confirm(plan)).not.toThrow();
  expect(options(plan,2)).toEqual([]);
  expect(options(plan,4).length).toBeGreaterThan(0);
});

test('조사와 강조가 붙은 다음 주 지시도 지정한 주차에만 적용한다',()=>{
  const {plan,blocks}=example();
  const ex=squat(plan.sessions[0]);
  for(const [line,end] of [
    ['다음 주에는 세트 간 휴식 30초로 유지하세요.',4],
    ['다음 주부터는 휴식 30초로 진행하세요.',6],
    ['2주차에는 휴식 30초로 유지하세요.',4],
  ] as const){
    ex.instructions=line;
    expect(blocks(plan).map(f=>f.sessionId),line).toEqual(plan.sessions.slice(2,end).map(s=>s.id));
  }
});

test('고정 휴식 뒤 다음 세트 수행·상태 확인·조건부 중단은 앞 지시를 취소하지 않는다',()=>{
  const {plan,blocks,confirm}=example();
  const ex=squat(plan.sessions[2]);
  for(const line of ['세트 사이에는 반드시 30초씩 쉬세요.',
    '맨몸 스쿼트 2세트 × 6회 · 휴식 30초 (통증 시 중단)',
    '맨몸 스쿼트는 세트 사이에 30초씩 쉬고 다음 세트를 진행하세요.',
    '맨몸 스쿼트 세트 사이 30초 휴식 후 상태를 확인하세요.',
    '맨몸 스쿼트는 2세트 실시, 세트 사이 30초씩 쉬세요.']){
    ex.instructions=line;
    expect(blocks(plan),line).toMatchObject([{exerciseId:ex.id}]);
    expect(()=>confirm(plan),line).toThrow(/충돌/);
    ex.instructions=line.replace('30초','120초');
    expect(()=>confirm(plan),line).not.toThrow();
  }
  for(const line of ['금지 사항: 맨몸 스쿼트 세트 사이 휴식 30초','금지: 세트 간 휴식 30초',
    '맨몸 스쿼트 세트 사이 30초 휴식 후 상태를 확인했습니다.',
    '맨몸 스쿼트 세트 사이에 30초씩 쉬고 다음 세트를 진행하지 마세요.']){
    ex.instructions=line;
    expect(()=>confirm(plan),line).not.toThrow();
  }
});

test('휴식을 고정하지 않은 보충 설명이 앞의 명시한 세트 수를 지우지 않는다',()=>{
  const {plan,blocks}=example();
  for(const line of ['맨몸 스쿼트 4세트 × 10회, 휴식은 편한 만큼','맨몸 스쿼트 4세트 × 6회; 휴식은 최소 60초',
    '맨몸 스쿼트 2세트 × 10회 · 세트 간 휴식은 충분히','맨몸 스쿼트는 4세트 실시, 세트 사이 휴식은 충분히',
    '맨몸 스쿼트는 4세트 × 10회 진행, 휴식은 편한 만큼','맨몸 스쿼트는 4세트 × 10회로 진행, 휴식은 최소 60초']){
    plan.progression=line;
    expect(blocks(plan),line).toHaveLength(6);
    plan.progression=line.replace('4세트','2세트').replace('10회','6회');
    expect(blocks(plan),line).toEqual([]);
  }
});
