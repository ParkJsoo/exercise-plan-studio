import {expect,test} from '@playwright/test';
import {blankMember,generatePlan,reviewPlan,finalizePlan,daysBetween,totals,type Member,type Session} from '../src/studio/model';
import {doseOptions} from '../src/studio/resistanceDose';

const start='2027-03-01';
const pool=['squat','bridge','push-up','band-row','bird-dog'];
function setup(days:number[],ids=pool):Member{
  const fact={value:'현장 동작과 장소 확인',status:'confirmed' as const,source:'합성 기록',confirmedAt:'2026-12-10'};
  return {...blankMember(),age:43,goal:'strength',equipment:['맨몸','덤벨'],daysPerWeek:days.length,minutes:35,
    activity:'일상 이동',experience:'직접 수행 확인',information:fact,health:fact,
    restrictions:{...fact,status:'not_applicable',value:''},availableWeekdays:days,
    trainingProfile:{familiarOnly:true,familiarResistanceIds:ids.map(id=>id==='band-row'?'dumbbell-row':id),
      aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
}
const lifts=(s:Session)=>s.exercises.filter(e=>e.kind==='resistance');
const purposes=(s:Session)=>lifts(s).map(e=>e.purpose);

test('한 번의 운동일에도 기본 분할 밖의 확인 운동과 시작량을 반영한다',()=>{
  const m=setup([4],['bridge','push-up']);
  m.trainingProfile!.familiarOnly=false;
  const before=generatePlan(m,start,1);
  expect(lifts(before.sessions[0]).map(e=>e.cardId)).toEqual(expect.arrayContaining(['bridge','push-up']));
  const dose={sets:1,reps:7,restSeconds:93};
  m.trainingProfile!.resistanceRecords=[{cardId:'bridge',equipmentKey:doseOptions(m,'bridge')[0].key,
    agreementOnly:true,observed:{sets:null,reps:null,restSeconds:null},performedOn:'',source:'',start:dose}];
  const plan=generatePlan(m,start,3);
  for(const session of plan.sessions)expect(lifts(session)[0]).toMatchObject({cardId:'bridge',...dose});
  finalizePlan(m,plan,reviewPlan(m,plan),'합성 검토');
});

for(const days of [[2,3,4],[1,7],[2,4,6]])test('주간 분배 · '+days.join('/')+' 운동일과 목적을 보존하고 주 경계까지 분산한다',()=>{
  const count=days.length===2?4:5;
  const m=setup(days,pool.slice(0,count));
  m.goal=days.length===2?'strength':'hypertrophy';
  const p=generatePlan(m,start,3);
  for(const [i,s] of p.sessions.entries()){
    const prior=p.sessions[i-1];
    expect(lifts(s).length).toBeGreaterThan(0);
    if(prior && daysBetween(prior.date,s.date)===1)
      expect(purposes(prior).filter(p=>purposes(s).includes(p))).toEqual([]);
  }
  for(let w=0;w<3;w++){
    const week=p.sessions.slice(w*days.length,(w+1)*days.length);
    expect(new Set(week.flatMap(purposes)).size).toBe(count);
    expect(totals(week).sets).toBe(days.length===2 ? 8 : days[1]===3 ? 16 : 18);
  }
  finalizePlan(m,p,reviewPlan(m,p),'합성 검토');
});

test('여러 날 · 같은 확인 목록을 반복하며 번갈아 가능한 하체 두 목적을 모두 놓치지 않는다',()=>{
  const m=setup([1,3],['push-up','dumbbell-row','bird-dog']);
  m.trainingProfile!.familiarOnly=false;
  const plan=generatePlan(m,start,3);
  for(let i=0;i<6;i+=2){
    const week=plan.sessions.slice(i,i+2).flatMap(lifts);
    expect(week.map(e=>e.cardId)).toEqual(expect.arrayContaining(['goblet-squat','bridge','push-up','dumbbell-row','bird-dog']));
  }
});

for(const only of [true,false])test('이틀에 나눌 수 있는 합의를 첫날에 몰지 않는다 · 확인 목록 한정 '+only,()=>{
  const ids=only?pool.slice(0,3):pool;
  const m=setup([5,6],ids);
  m.trainingProfile!.familiarOnly=only;
  m.minutes=only?11:25;
  m.trainingProfile!.resistanceRecords=m.trainingProfile!.familiarResistanceIds.map((cardId,i)=>({
    cardId,equipmentKey:doseOptions(m,cardId)[0].key,agreementOnly:true,
    observed:{sets:null,reps:null,restSeconds:null},performedOn:'',source:'',
    start:{sets:2,reps:8,restSeconds:60+i}}));
  const p=generatePlan(m,start,3);
  for(let w=0;w<3;w++){
    const week=p.sessions.slice(w*2,w*2+2);
    expect(new Set(week.flatMap(purposes)).size).toBe(ids.length);
    expect(totals(week).sets).toBe(ids.length*2);
  }
  finalizePlan(m,p,reviewPlan(m,p),'합성 검토');
});

for(const days of [[5,6],[3,5]])test('8분 두 회차에 합의한 동작을 하나씩 배치 · '+days.join('/'),()=>{
  const m=setup(days,['squat','bridge']);
  m.minutes=8;
  m.trainingProfile!.resistanceRecords=m.trainingProfile!.familiarResistanceIds.map(cardId=>({
    cardId,equipmentKey:doseOptions(m,cardId)[0].key,agreementOnly:true,
    observed:{sets:null,reps:null,restSeconds:null},performedOn:'',source:'',
    start:{sets:2,reps:6,restSeconds:60}}));
  const p=generatePlan(m,start,2);
  expect(p.sessions.map(s=>lifts(s).length)).toEqual([1,1,1,1]);
  expect(p.sessions.slice(0,2).flatMap(lifts).map(e=>e.cardId).sort()).toEqual(['bridge','squat']);
  finalizePlan(m,p,reviewPlan(m,p),'합성 검토');
  expect(()=>generatePlan({...m,minutes:7},start,2)).toThrow(/시작량/);
});

for(const longest of ['squat','bridge','push-up'])test('길게 합의한 종목이 하루를 채우면 다음 날 공간은 그대로 둔다 · '+longest,()=>{
  const m=setup([1,2],['squat','bridge','push-up']);
  m.minutes=11;
  m.trainingProfile!.resistanceRecords=m.trainingProfile!.familiarResistanceIds.map(cardId=>({
    cardId,equipmentKey:doseOptions(m,cardId)[0].key,agreementOnly:true,
    observed:{sets:null,reps:null,restSeconds:null},performedOn:'',source:'',
    start:{sets:cardId===longest?4:2,reps:8,restSeconds:60}}));
  const p=generatePlan(m,start,2);
  expect(p.sessions.map(s=>lifts(s).length).sort()).toEqual([1,1,2,2]);
  expect(p.sessions.map(s=>totals([s]).sets)).toEqual([4,4,4,4]);
  finalizePlan(m,p,reviewPlan(m,p),'합성 검토');
});

test('교대하는 하체를 포함해 연속 이틀에도 밀기와 당기기를 모두 둔다',()=>{
  const m=setup([1,2],['push-up','dumbbell-row']);
  m.trainingProfile!.familiarOnly=false;
  const p=generatePlan(m,start,4);
  for(let i=0;i<8;i+=2)expect(p.sessions.slice(i,i+2).flatMap(lifts).map(e=>e.cardId).sort())
    .toEqual(['bridge','dumbbell-row','goblet-squat','push-up']);
});

test('주 경계의 교대 하체가 달라도 첫 주부터 네 목적의 분량을 균등하게 배치한다',()=>{
  const m=setup([1,7],['push-up','dumbbell-row']);
  m.trainingProfile!.familiarOnly=false;
  const p=generatePlan(m,start,3);
  expect([0,2,4].map(i=>totals(p.sessions.slice(i,i+2)).sets)).toEqual([8,8,8]);
});

test('최근 횟수와 분리한 복귀량 · 주차로 올리지 않고 명시한 시작량은 보존한다',()=>{
  const m=setup([2,4],['squat','bridge','push-up']);
  Object.assign(m,{goal:'fitness',recentSessions:0,recentWeekEnd:'2026-12-09',preferredDaysPerWeek:2});
  for(const n of [0,1,2,3]){
    m.recentSessions=n;
    const plan=generatePlan(m,start,3);
    for(let i=0;i<6;i+=2)expect(totals(plan.sessions.slice(i,i+2))).toMatchObject(
      n<2?{sets:6,aerobicMinutes:20}:{sets:12,aerobicMinutes:40});
  }
  m.recentSessions=0;
  Object.assign(m.trainingProfile!,{aerobicCardId:'walk',startAerobicMinutes:16});
  expect(totals(generatePlan(m,start,1).sessions)).toMatchObject({sets:6,aerobicMinutes:32});
});

test('같은 목적밖에 없을 때 다른 이름으로 바꿔도 둘째 날은 한 세트로 시작한다',()=>{
  for(const days of [[1,2],[1,3]]){
    const m=setup(days,['push-up','wall-push']);m.goal='hypertrophy';
    const p=generatePlan(m,start,1);
    expect(lifts(p.sessions[0])[0].cardId).not.toBe(lifts(p.sessions[1])[0].cardId);
    expect(totals(p.sessions).sets).toBe(days[1]===2?3:4);
  }
});

test('수행 이력과 합의 구분 · 기록 초과를 보류하고 수정·재합의·중복을 재대조한다',()=>{
  const m=setup([2,5],['push-up']);
  const row={cardId:'push-up',equipmentKey:doseOptions(m,'push-up')[0].key,
    performedOn:'2026-12-08',source:'합성 기록',observed:{sets:1,reps:3,restSeconds:131},start:null};
  m.trainingProfile!.resistanceRecords=[row];
  const plan=generatePlan(m,start,2);
  expect(totals(plan.sessions).sets).toBe(4);
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toMatchObject([{status:'unknown',memberField:'resistanceRecords'}]);
  expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).toThrow();
  for(const s of plan.sessions)lifts(s)[0].reps=3;
  finalizePlan(m,plan,reviewPlan(m,plan),'합성');
  plan.sessions[0].exercises.push({...lifts(plan.sessions[0])[0],id:'second'});
  expect(()=>finalizePlan(m,plan,reviewPlan(m,plan),'합성')).toThrow();
  Object.assign(row,{start:{sets:1,reps:4,restSeconds:129}});
  const next=generatePlan(m,start,2);
  finalizePlan(m,next,reviewPlan(m,next),'합성');
  expect(lifts(next.sessions[0])[0]).toMatchObject({sets:1,reps:4,restSeconds:129});
  expect(lifts(plan.sessions[0])[0].reps).toBe(3);
});

test('주간 증가는 단위별로 다시 대조하고 복원하면 증가 의견도 사라진다',()=>{
  const m=setup([1,4],['squat','bridge']);m.goal='fitness';
  const p=generatePlan(m,start,2);
  const changes=()=>reviewPlan(m,p).findings.filter(f=>f.title.includes('운동량 증가'));
  expect(changes()).toHaveLength(0);
  const s=p.sessions[2],lift=lifts(s)[0],walk=s.exercises.find(e=>e.kind==='aerobic')!;
  lift.sets!++;lift.reps!++;walk.minutes!++;
  const result=changes();
  expect(result).toHaveLength(1);
  expect(result[0].blocking).toBe(false);
  for(const text of ['8 → 9세트','8 → 9회','40 → 41분'])expect(result[0].detail).toContain(text);
  lift.sets!--;lift.reps!--;walk.minutes!--;
  expect(changes()).toHaveLength(0);
});

test('미완성·출처 누락·확인 뒤의 기록을 0회로 계산하거나 확정을 막지 않는다',()=>{
  const m=setup([2],['squat']);
  const record={cardId:'squat',equipmentKey:doseOptions(m,'squat')[0].key,performedOn:'2026-12-08',
    source:'합성',observed:{sets:1,reps:2,restSeconds:90},start:null};
  for(const patch of [{source:''},{performedOn:'2026-12-11'},{performedOn:''},
    {observed:{sets:null,reps:null,restSeconds:null}},{equipmentKey:'old'},{cardId:'push-up'}]){
    m.trainingProfile!.resistanceRecords=[{...record,...patch}];
    const p=generatePlan(m,start,1);
    expect(totals(p.sessions).sets).toBe(2);
    finalizePlan(m,p,reviewPlan(m,p),'합성 검토');
  }
});

test('주간 반복 증가를 수기 이름의 공백으로 놓치지 않는다',()=>{
  const m=setup([2],['squat']);
  const p=generatePlan(m,start,2);
  Object.assign(lifts(p.sessions[1])[0],{cardId:'custom',name:'맨몸 스쿼트 ',reps:12});
  expect(reviewPlan(m,p).findings.some(f=>f.detail.includes('6 → 12회'))).toBe(true);
});

test('복귀 주간 유산소가 최근 1회인 같은 조건보다 많아지지 않는다',()=>{
  for(let n=1;n<=7;n++){
    const m=setup(Array.from({length:n},(_,i)=>i+1),['squat']);
    Object.assign(m,{goal:'fitness',recentWeekEnd:'2026-12-09',preferredDaysPerWeek:n});
    const minutes=(recentSessions:number)=>totals(generatePlan({...m,recentSessions},start,1).sessions).aerobicMinutes;
    expect(minutes(0)).toBeLessThanOrEqual(Math.min(20,minutes(1)));
  }
});

test('같은 주간 총량에서 일부 종목 세트만 늘면 총량 증가와 나눠 검토한다',()=>{
  const m=setup([2,3,4]);m.goal='hypertrophy';
  const p=generatePlan(m,start,2);
  const result=reviewPlan(m,p).findings.filter(f=>f.title.includes('종목별 세트 분배'));
  expect(result).toHaveLength(1);
  expect(result[0].blocking).toBe(false);
  expect(result[0].detail).toContain('전체 16세트 유지');
  expect(result[0].detail).toContain('2 → 4세트');
  const s=p.sessions.find(s=>s.id===result[0].sessionId)!;
  expect(lifts(s).some(ex=>result[0].detail.includes(ex.name+' 2 → 4세트'))).toBe(true);
  m.inventory={weekly:['기본','기본','기본'],places:['기본','다른 장소'].map(id=>({id,name:id,complete:true,items:[]}))};
  for (const session of p.sessions.slice(3))session.placeId='기본';
  expect(reviewPlan(m,p).findings.some(f=>f.title.includes('종목별 세트 분배'))).toBe(true);
  for (const session of p.sessions.slice(3))session.placeId='다른 장소';
  expect(reviewPlan(m,p).findings.some(f=>f.title.includes('종목별 세트 분배'))).toBe(false);
});
