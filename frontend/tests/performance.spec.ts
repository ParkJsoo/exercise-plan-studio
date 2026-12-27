import { expect, test } from '@playwright/test';
import { blankMember, emptyPlan, finalizePlan, makeExercise, reviewPlan, seoulDate, type FinalizedPlan } from '../src/studio/model';
import { addDays } from '../src/studio/dates';
import { comparePerformance, nextPeriod } from '../src/studio/nextPeriod';
import { reopenAfterCorrection, restoreDraft } from '../src/studio/restoreDraft';
import { editableDose, performanceProblem, type ActualDose, type PerformanceEntry } from '../src/studio/performance';
import { decodeWorkspace, loadWorkspace, saveWorkspace, serializeWorkspace, type SavedWorkspace } from '../src/studio/storage';

function approved(date=seoulDate()){
  const fact={status:'confirmed' as const,source:'합성 확인',confirmedAt:date,value:'실내 맨몸 활동 확인'};
  const member={...blankMember(),age:43,daysPerWeek:2,minutes:30,activity:'산책',experience:'맨몸 스쿼트 경험',
    equipment:['맨몸'],information:fact,health:{...fact,value:'현재 불편 없음'},
    restrictions:{...fact,status:'not_applicable' as const,value:''}};
  const plan=emptyPlan(member,date,1);
  plan.sessions=[{id:'s1',title:'첫 회차',date,exercises:['squat','walk','cool-down'].map(id=>makeExercise(id))}];
  return finalizePlan(member,plan,reviewPlan(member,plan),'합성 확인자');
}
function record(snapshot:FinalizedPlan,performedOn=snapshot.plan.startDate,index=0):PerformanceEntry{
  const session=snapshot.plan.sessions[index];
  return {finalId:snapshot.id,sessionId:session.id,source:'reported',performedOn,
    rows:session.exercises.map(ex=>({exerciseId:ex.id,state:'asPlanned'}))};
}
function workspace(snapshot:FinalizedPlan):SavedWorkspace{
  const {plan,member}=snapshot;
  return {version:1,setup:{mode:'new',source:'',startDate:plan.startDate,weeks:plan.weeks},
    member,plan,finals:[{snapshot,body:null}],body:null,bodyRevision:0};
}

test('새 기록을 저장·복원해도 기존 확정본과 초안은 바뀌지 않으며 수행을 추정하지 않는다',()=>{
  const f=approved(), original=structuredClone(f), data=workspace(f);
  expect(decodeWorkspace(data).performances).toBeUndefined();
  expect(decodeWorkspace({...data,performances:[]}).performances).toEqual([]);
  const actual=record(f);
  actual.rows[0]={...actual.rows[0],state:'changed',dose:{sets:1,reps:6,restSeconds:0}};
  actual.rows[1]={...actual.rows[1],state:'changed',dose:{minutes:2.5}};
  actual.rows[2].state='skipped';
  data.performances=[actual];
  const serialized=serializeWorkspace(data);
  const restored=loadWorkspace({getItem:()=>serialized})!;
  expect(restored.performances).toEqual([actual]);
  expect(restored.finals[0].snapshot).toEqual(original);
  expect(restored.plan).toEqual(original.plan);
  expect(Object.isFrozen(restored.finals[0].snapshot.plan)).toBe(true);
  actual.rows[0].state='stopped';
  expect(restored.performances![0].rows[0].state).toBe('changed');
  expect(f).toEqual(original);
});

test('서울 기준 확정일, 계획 기간 양 끝과 오늘을 대조하고 실제 수행일 변경을 허용한다',()=>{
  const f=structuredClone(approved('2024-03-04'));
  f.confirmedAt='2024-03-04T15:00:00.000Z';
  const check=(day:string,today='2024-03-10')=>performanceProblem([record(f,day)],[{snapshot:f}],today);
  expect(check('2024-03-04')).toBeTruthy();
  expect(check('2024-03-05')).toBeUndefined();
  expect(check('2024-03-10')).toBeUndefined();
  expect(check('2024-03-10','2024-03-09')).toBeTruthy();
  expect(check('2024-03-11','2024-03-11')).toBeTruthy();
  f.confirmedAt='2024-02-28T00:00:00Z';
  expect(check('2024-03-03')).toBeTruthy();
  expect(check('2024-03-04')).toBeUndefined();
  expect(check('2024-02-30')).toBeTruthy();
  f.confirmedAt='2024-02-30T00:00:00Z';
  expect(check('2024-03-08')).toBeTruthy();
});

test('전체 운동을 식별자로 한 번씩 연결하고 회차 중복, 알 수 없는 출처와 빈 행을 거절한다',()=>{
  const f=approved(), data=workspace(f), entry=record(f);
  entry.source='observed';
  entry.rows.reverse();
  entry.rows[1].state='stopped';
  expect(performanceProblem([entry],data.finals)).toBeUndefined();
  for(const bad of [
    {...entry,sessionId:'다른 회차'},{...entry,finalId:'다른 판'},{...entry,source:'plan'},
    {...entry,rows:[]},{...entry,rows:entry.rows.slice(1)},
    {...entry,rows:[entry.rows[0],entry.rows[0],entry.rows[2]]},
    {...entry,rows:[...entry.rows.slice(1),{...entry.rows[0],exerciseId:'다른 운동'}]},
    {...entry,rows:[...entry.rows.slice(1),{...entry.rows[0],state:'unknown'}]},
  ]){
    expect(performanceProblem([bad as PerformanceEntry],data.finals)).toBeTruthy();
    expect(()=>decodeWorkspace({...data,performances:[bad]})).toThrow();
  }
  expect(performanceProblem([entry,entry],data.finals)).toContain('같은 회차');
  expect(performanceProblem([entry],[...data.finals,...data.finals])).toBeTruthy();
  const duplicate=structuredClone(f);
  duplicate.plan.sessions.push(duplicate.plan.sessions[0]);
  expect(performanceProblem([entry],[{snapshot:duplicate}])).toBeTruthy();
});

test('같은 날짜의 주운동이 다른 회차나 판에 중복되면 막고 공통 정리 동작은 제외한다',()=>{
  const f=structuredClone(approved('2024-03-04'));
  f.confirmedAt='2024-03-04T00:00:00Z';
  const first=record(f);
  f.plan.sessions.push({id:'s2',date:'2024-03-06',title:'둘째 회차',
    exercises:[makeExercise('bridge'),makeExercise('cool-down')]});
  const sameDay=record(f,'2024-03-04',1);
  const compare=()=>performanceProblem([first,sameDay],[{snapshot:f}],'2024-03-10');
  expect(compare()).toBeUndefined();
  const second=f.plan.sessions[1].exercises[0];
  second.cardId='custom';
  second.name='맨몸  스쿼트';
  expect(compare()).toContain('같은 날');
  sameDay.rows[0].state='skipped';
  expect(compare()).toBeUndefined();
  sameDay.rows[0].state='stopped';
  expect(compare()).toContain('같은 날');
  second.cardId='squat';
  second.name='다른 표기';
  expect(compare()).toContain('같은 날');
  sameDay.performedOn='2024-03-05';
  expect(compare()).toBeUndefined();
  const newer={...f,id:'다음 판'};
  expect(performanceProblem([first,record(newer)],[{snapshot:f},{snapshot:newer}],'2024-03-10')).toContain('같은 날');
});

test('단순 실행량만 수정하고 처방·좌우·별도 시간·승인된 시작 분량은 단순 수치로 바꾸지 않는다',()=>{
  const squat=makeExercise('squat'), walk=makeExercise('walk');
  expect(editableDose(squat)).toEqual({sets:2,reps:8,restSeconds:60});
  expect(editableDose(walk)).toEqual({minutes:5});
  for(const ex of [makeExercise('warm-up'),{...squat,orderId:'처방'},{...squat,blockMinutes:4},
    {...squat,startBinding:{cardId:'squat',equipmentKey:'A'}},{...squat,sideDose:{}},
    {...squat,reps:null},{...squat,minutes:2},{...walk,restSeconds:30}]){
    expect(editableDose(ex)).toBeUndefined();
  }
});

test('분량을 변경한 운동만 맞는 단위의 실제 값을 받고 계획보다 많이 수행한 사실도 보존한다',()=>{
  const f=approved(), entry=record(f);
  const check=()=>performanceProblem([entry],[{snapshot:f}]);
  const dose={sets:2,reps:7,restSeconds:0};
  for(const state of ['asPlanned','skipped','stopped'] as const){
    entry.rows[0]={...entry.rows[0],state,dose};
    expect(check()).toBeTruthy();
  }
  for(const invalid of [undefined,editableDose(f.plan.sessions[0].exercises[0]),{minutes:2},
    {...dose,sets:0},{...dose,sets:1.5},{...dose,reps:0},{...dose,reps:Infinity},
    {...dose,restSeconds:-1},{...dose,restSeconds:0.1},{...dose,minutes:2}]){
    entry.rows[0]={...entry.rows[0],state:'changed',dose:invalid};
    expect(check()).toBeTruthy();
  }
  entry.rows[0].dose=dose;
  for(const invalid of [dose,{minutes:NaN},{minutes:0},{minutes:5},{minutes:Infinity},{minutes:-2}]){
    entry.rows[1]={...entry.rows[1],state:'changed',dose:invalid};
    expect(check()).toBeTruthy();
  }
  entry.rows[1].dose={minutes:37};
  expect(check()).toBeUndefined();
  entry.rows[2]={...entry.rows[2],state:'changed',dose:{minutes:3}};
  expect(check()).toBeTruthy();
});

test('미허용 필드나 확정판 연결 변조는 저장 전 거절하며 과거 형식은 현재 규칙으로 재승인하지 않는다',()=>{
  const f=approved(), data=workspace(f), entry=record(f);
  const valid=serializeWorkspace(data);
  let saved=valid;
  const store={setItem:(_key:string,v:string)=>{saved=v;}} as Storage;
  for(const change of [
    (e:PerformanceEntry)=>Object.assign(e,{raw:'남기지 않을 원문'}),
    (e:PerformanceEntry)=>Object.assign(e.rows[0],{memo:'미허용 메모'}),
    (e:PerformanceEntry)=>{e.rows[1]={...e.rows[1],state:'changed',dose:{minutes:1,raw:'미허용'} as ActualDose};},
  ]){
    const bad=structuredClone(entry);
    change(bad);
    expect(()=>saveWorkspace(store,{...data,performances:[bad]})).toThrow();
    expect(saved).toBe(valid);
  }
  const changed=structuredClone({...data,performances:[entry]});
  changed.finals[0].snapshot.plan.sessions[0].exercises[0].reps=40;
  expect(()=>decodeWorkspace(changed)).toThrow();
  const legacy=structuredClone({...data,performances:[entry]});
  legacy.finals[0].snapshot.review.policyVersion='과거 판본';
  legacy.finals[0].snapshot.review.key='이전 형식';
  expect(decodeWorkspace(legacy).performances).toEqual([entry]);
});

test('확인자가 없거나 당시 검토에서 확정이 차단된 과거 판은 수행 기록의 근거로 쓰지 않는다',()=>{
  const f=structuredClone(approved()), data=workspace(f), entry=record(f);
  f.review.policyVersion='과거 판본';
  f.review.key='이전 형식';
  f.confirmedBy=' ';
  expect(decodeWorkspace(data).performances).toBeUndefined();
  expect(performanceProblem([entry],data.finals)).toBeTruthy();
  expect(()=>decodeWorkspace({...data,performances:[entry]})).toThrow();
  f.confirmedBy='합성 확인자';
  f.review.findings.push({id:'required',status:'unknown',blocking:true,title:'확인 필요',detail:'확정 보류'});
  expect(performanceProblem([entry],data.finals)).toBeTruthy();
  expect(()=>decodeWorkspace({...data,performances:[entry]})).toThrow();
});

test('최근에 건너뛴 운동으로 옛 기록을 갱신하지 않으며 최근 수행도 다른 날의 분량을 바꾸지 않는다',()=>{
  const f=structuredClone(approved('2026-11-08'));
  f.confirmedAt='2026-11-07T16:00:00Z';
  f.plan.weeks=8;
  const today='2026-12-27';
  f.plan.sessions.push({...structuredClone(f.plan.sessions[0]),id:'s2',date:today});
  const old=record(f);
  old.rows[1]={exerciseId:old.rows[1].exerciseId,state:'changed',dose:{minutes:3}};
  const recent=record(f,today,1);
  const entries=[old,recent];
  const compare=()=>comparePerformance(f,entries,today);
  expect(compare().reason).toBe('');
  expect(compare().changes[0].selectable).toBe(false);
  recent.rows[0].state='skipped';
  recent.rows[1].state='skipped';
  expect(compare().reason).toContain('28일');
});

test('명시적으로 선택한 변경만 다음 회차에 반영하며 별도 지시, 중복, 증량과 지난 선택은 제외한다',()=>{
  const f=structuredClone(approved()), today=f.plan.startDate, entry=record(f);
  entry.rows[0]={exerciseId:entry.rows[0].exerciseId,state:'changed',dose:{sets:1,reps:6,restSeconds:90}};
  entry.rows[1]={exerciseId:entry.rows[1].exerciseId,state:'changed',dose:{minutes:6}};
  const changes=()=>comparePerformance(f,[entry],today).changes;
  const [reduce,increase]=changes();
  const make=(chosen:typeof reduce[])=>nextPeriod(f,[entry],today,addDays(today,7),chosen);
  expect(make([]).sessions[0].exercises[0].sets).toBe(2);
  const next=make([reduce]);
  expect(next.sessions[0].exercises[0]).toMatchObject({sets:1,reps:6,restSeconds:90});
  expect(next.sessions[0].id).not.toBe(f.plan.sessions[0].id);
  expect(()=>make([reduce,reduce])).toThrow();
  expect(()=>make([increase])).toThrow();
  entry.rows[0].dose={sets:1,reps:6,restSeconds:30};
  expect(()=>make([reduce])).toThrow();
  expect(changes()[0].selectable).toBe(false);
  entry.rows[1].dose={minutes:3};
  const prior=changes()[1];
  expect(prior.selectable).toBe(true);
  f.plan.sessions[0].exercises[1].instructions='평지에서 5분 동안 걸으세요.';
  expect(changes()[1].selectable).toBe(false);
  expect(()=>make([prior])).toThrow();
  f.plan.sessions[0].exercises[1].instructions=makeExercise('walk').instructions;
  f.plan.sessions[0].exercises[2].instructions='5분 걷기를 마친 뒤 가볍게 정리합니다.';
  expect(changes()[1].selectable).toBe(false);
  f.plan.sessions[0].exercises[2].instructions=makeExercise('cool-down').instructions;
  f.plan.sessions[0].title='오 분 걷기';
  expect(changes()[1].selectable).toBe(false);
});

test('저장한 초안보다 새로운 확정판이 있으면 이전 조정 연결을 해제한 채 이력을 보존한다',()=>{
  const f=approved(), data=workspace(f), today=f.plan.startDate;
  data.performances=[record(f)];
  data.plan=nextPeriod(f,data.performances,today,addDays(today,7),[]);
  data.setup.startDate=data.plan.startDate;
  data.continuation={draftId:data.plan.id,finalId:f.id};
  expect(restoreDraft(data,[]).continuation).toEqual(data.continuation);
  const second=finalizePlan(f.member,data.plan,reviewPlan(f.member,data.plan),'확인자');
  const {continuation,restoredFinals}=restoreDraft(data,[...data.finals,{snapshot:second,body:null}]);
  expect(continuation).toBeUndefined();
  expect(decodeWorkspace({...data,continuation,finals:restoredFinals}).finals).toHaveLength(2);
});

test('기록 정정 중 재활 지시가 달라졌다면 이전 원문 대조를 이어받지 않는다',()=>{
  const f=structuredClone(approved());
  f.plan.origin='imported';
  f.plan.sourceConfirmed=true;
  const current={...f.member,rehab:{status:'unknown' as const,protocol:'',version:'',source:'',stage:'',
    functionalStatus:'',restrictions:'',progression:'',confirmedBy:'',confirmedAt:'',allowed:[]}};
  const restored=reopenAfterCorrection(f,current);
  expect(restored.sourceConfirmed).toBe(false);
  expect(restored.sourceComparedWithOrders).toBe(false);
  expect(f.plan.sourceConfirmed).toBe(true);
  expect(reopenAfterCorrection(f,f.member).sourceConfirmed).toBe(true);
});
