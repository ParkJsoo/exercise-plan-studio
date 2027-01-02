import { emptyResponse } from '../src/studio/trainingResponse';
import {expect,test} from '@playwright/test';
import {alternativeObstacle,blankMember,generatePlan,reviewPlan,daysBetween,totals,type Member,type Session} from '../src/studio/model';
import {doseOptions} from '../src/studio/resistanceDose';

const start='2026-12-14';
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
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toEqual([]);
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
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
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
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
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
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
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
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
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
  for(const s of plan.sessions)expect(lifts(s)[0]).toMatchObject({sets:1,reps:3,restSeconds:131});
  lifts(plan.sessions[0])[0].reps=6;
  expect(reviewPlan(m,plan).findings.filter(f=>f.blocking)).toMatchObject([{status:'unknown',memberField:'resistanceRecords'}]);
  for(const s of plan.sessions)lifts(s)[0].reps=3;
  const current=reviewPlan(m,plan);
  expect(current.findings.filter(f=>f.blocking)).toEqual([]);
  plan.sessions[0].exercises.push({...lifts(plan.sessions[0])[0],id:'second'});
  expect(reviewPlan(m,plan).findings.some(f=>f.blocking)).toBe(true);
  Object.assign(row,{start:{sets:1,reps:4,restSeconds:129}});
  const next=generatePlan(m,start,2);
  expect(reviewPlan(m,next).findings.filter(f=>f.blocking)).toEqual([]);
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

test('미완성·출처 누락·확인 뒤의 기록을 0회로 계산하거나 계획 생성을 막지 않는다',()=>{
  const m=setup([2],['squat']);
  const record={cardId:'squat',equipmentKey:doseOptions(m,'squat')[0].key,performedOn:'2026-12-08',
    source:'합성',observed:{sets:1,reps:2,restSeconds:90},start:null};
  for(const patch of [{source:''},{performedOn:'2026-12-11'},{performedOn:''},
    {observed:{sets:null,reps:null,restSeconds:null}},{equipmentKey:'old'},{cardId:'push-up'}]){
    m.trainingProfile!.resistanceRecords=[{...record,...patch}];
    const p=generatePlan(m,start,1);
    expect(totals(p.sessions).sets).toBe(2);
    expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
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

test('목표별 분량 · 같은 기구 기록과 다른 반응 및 빈도 상태를 구분한다',()=>{
  const person={...setup([2,5],['squat']),recentSessions:2,recentResistanceDays:2,recentWeekEnd:'2026-12-10'};
  const first=(m:Member)=>lifts(generatePlan(m,start,1).sessions[0])[0];
  const strength=first(person);
  expect(strength).toMatchObject({sets:2,reps:6,restSeconds:120});
  const size=first({...person,goal:'hypertrophy'});
  expect(size).toMatchObject({sets:2,reps:10,restSeconds:90});
  expect(size.intensity).not.toEqual(strength.intensity);
  expect(size.load).not.toEqual(strength.load);
  for (const changed of [{recentSessions:undefined,recentResistanceDays:undefined,recentWeekEnd:undefined},{health:blankMember().health},
    {recentSessions:1,recentResistanceDays:1,preferredDaysPerWeek:2}]) {
    const e=first({...person,...changed});
    expect(e.restSeconds).toBe(60);
    expect(e.intensity).not.toContain('근력');
  }
  const row={cardId:'squat',equipmentKey:doseOptions(person,'squat')[0].key,source:'직접 확인',performedOn:'2026-12-08',
    observed:{sets:2,reps:4,restSeconds:142},start:null};
  person.trainingProfile!.resistanceRecords=[row];
  expect(first({...person,goal:'hypertrophy'})).toMatchObject(row.observed);
  person.trainingProfile!.resistanceRecords=[{...row,response:emptyResponse(),observed:{...row.observed,restSeconds:60}}];
  expect(first(person)).toMatchObject({restSeconds:120,intensity:strength.intensity});
  person.trainingProfile!.resistanceRecords=[{...row,start:{sets:1,reps:5,restSeconds:83}}];
  expect(first(person)).toMatchObject({sets:1,reps:5,restSeconds:83});
});

test('목표별 분량 · 짧은 회차에서도 합의한 유산소와 첫 운동을 지키고 바뀐 종목에 부하 안내를 옮기지 않는다',async()=>{
  const {applyExercisePatch}=await import('../src/studio/exerciseEdit');
  const m=setup([2,5],['squat','push-up','dumbbell-row']);
  Object.assign(m,{minutes:28,recentSessions:2,recentResistanceDays:2,recentWeekEnd:'2026-12-10'});
  Object.assign(m.trainingProfile!,{aerobicCardId:'walk',startAerobicMinutes:14});
  const p=generatePlan(m,start,1);
  const s=p.sessions[0],e=lifts(s)[0];
  expect(totals([s])).toMatchObject({sets:5,aerobicMinutes:14});
  expect(totals([s]).minutes).toBeLessThanOrEqual(28);
  expect(e.sets).toBe(2);
  expect(lifts(s).every(ex=>ex.restSeconds===120)).toBe(true);
  e.intensity='담당자 직접 입력';
  e.purpose='몸통 조절';
  applyExercisePatch(p,s.id,e.id,{kind:'aerobic'});
  expect(e).toMatchObject({load:'',intensity:'담당자 직접 입력'});
});

test('근력 일수 미입력 때 확인한 동작은 목표별 휴식과 기술만 비교하고 여유를 가정하지 않는다',()=>{
  const m={...setup([2,5],['bridge']),recentSessions:2,recentWeekEnd:'2026-12-10'};
  for(const goal of ['strength','hypertrophy'] as const){
    const person={...m,goal};
    const p=generatePlan(person,start,1);
    const e=lifts(p.sessions[0])[0];
    expect(e.restSeconds).toBe(goal==='strength'?120:90);
    expect(e.intensity).toContain('자세');
    expect(e.intensity).not.toContain('여유');
    expect(reviewPlan(person,p).findings.some(f=>!f.blocking && f.memberField==='recentResistanceDays')).toBe(true);
    const introductory=generatePlan({...person,recentResistanceDays:0,preferredDaysPerWeek:2},start,1);
    expect(lifts(introductory.sessions[0])[0]).toMatchObject({sets:1,restSeconds:60});
  }
});

test('시간이 빠듯해도 고정한 시작량을 유지하며 나머지 목적 간 추가 세트를 분산한다',()=>{
  const m=setup([1,3,5],['chair-squat','bridge','push-up']);
  Object.assign(m,{goal:'hypertrophy',equipment:['맨몸','의자'],minutes:13,recentSessions:3,recentWeekEnd:'2026-12-10'});
  const fixed={sets:2,reps:8,restSeconds:124};
  m.trainingProfile!.resistanceRecords=[{cardId:'chair-squat',equipmentKey:doseOptions(m,'chair-squat')[0].key,
    performedOn:'2026-12-09',source:'합성 확인',observed:fixed,start:fixed}];
  const p=generatePlan(m,start,2);
  for(const s of p.sessions){
    expect(lifts(s).find(e=>e.cardId==='chair-squat')).toMatchObject(fixed);
    expect(totals([s]).minutes).toBeLessThanOrEqual(13);
  }
  for(const week of [p.sessions.slice(0,3),p.sessions.slice(3)]){
    const count=(id:string)=>week.flatMap(lifts).filter(e=>e.cardId===id).reduce((sum,e)=>sum+e.sets!,0);
    expect(Math.abs(count('bridge')-count('push-up'))).toBeLessThanOrEqual(1);
    expect(count('bridge')+count('push-up')).toBeGreaterThanOrEqual(9);
  }
});

test('목적값을 생략한 기본 대안도 미보유 장비와 유지할 시간·가능 요일을 안내한다',()=>{
  const m=setup([1,5],['bridge','squat']);
  const p=generatePlan(m,start,1);
  const s=p.sessions[0];
  const base={sessionId:s.id,goal:'조건 대조',reason:'합성 요청'};
  expect(alternativeObstacle(m,p,{...base,scope:'exercise',exerciseId:lifts(s)[0].id,targetEquipment:'밴드'})).toContain('밴드');
  expect(alternativeObstacle(m,p,{...base,scope:'session',targetMinutes:5,minAerobicMinutes:6})).toContain('최소 6분');
  expect(alternativeObstacle(m,p,{...base,scope:'week',week:0,targetFirstDate:'2026-12-15'})).toContain('요일');
});

test('최근 근력 일수 정정 뒤 이전 자동 여유 기준을 재확인하되 직접 쓴 강도는 유지한다',()=>{
  const m={...setup([1,4],['bridge','push-up']),recentSessions:2,recentWeekEnd:'2026-12-10',recentResistanceDays:2};
  const p=generatePlan(m,start,1);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  for(const days of [undefined,0,1]){
    const edited={...m,recentResistanceDays:days};
    const r=reviewPlan(edited,p);
    expect(r.findings.some(f=>f.blocking && f.title.includes('반복 여유'))).toBe(true);
    const direct=structuredClone(p);
    direct.sessions.flatMap(lifts).forEach(e=>{e.intensity='현장에서 합의한 강도';});
    expect(reviewPlan(edited,direct).findings.some(f=>f.title.includes('반복 여유'))).toBe(false);
  }
  expect(lifts(p.sessions[0])[0].intensity).toContain('여유');
});

for(const goal of ['strength','hypertrophy'] as const)test(goal+' · 전체 횟수만 확인한 경우 미시연 동작만 한 세트로 비교한다',()=>{
  const m=setup([2,6],['machine-chest-press']);
  Object.assign(m,{goal,recentSessions:4,recentWeekEnd:'2026-12-10',
    equipment:['맨몸','의자','레그 프레스 머신','힙 쓰러스트 머신','시티드 로우 머신','체스트 프레스 머신']});
  m.trainingProfile!.familiarOnly=false;
  const p=generatePlan(m,start,2);
  for (const s of p.sessions) {
    expect(lifts(s)).toHaveLength(3);
    expect(lifts(s).find(e=>e.cardId==='machine-chest-press')).toMatchObject({sets:2,restSeconds:goal==='strength'?120:90});
    for (const e of lifts(s).filter(e=>e.cardId!=='machine-chest-press')) expect(e.sets).toBe(1);
  }
  expect(m.recentResistanceDays).toBeUndefined();
  const known=generatePlan({...m,recentResistanceDays:2},start,2);
  expect(totals(known.sessions).sets).toBe(24);
  const review=reviewPlan(m,known);
  const note=review.findings.find(f=>f.memberField==='recentResistanceDays');
  expect(note?.detail).toContain('레그 프레스');
  expect(note?.detail).not.toContain('체스트 프레스');
  expect(note?.blocking).toBe(false);
  const restored=lifts(known.sessions[0]).find(e=>e.cardId==='machine-chest-press')!;
  restored.cardId='custom';
  const recheck=()=>reviewPlan(m,known).findings.find(f=>f.memberField==='recentResistanceDays')!.detail;
  expect(recheck()).not.toContain('체스트 프레스');
  restored.cardId='machine-chest-press';
  restored.equipment='맨몸';
  expect(recheck()).toContain('체스트 프레스');
  expect(totals(known.sessions).sets).toBe(24);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
});

test('미응답 초안도 합의량과 관찰 상한, 다른 목표의 구성을 보존한다',()=>{
  const m=setup([2,6],['bridge','dumbbell-row']);
  Object.assign(m,{recentSessions:3,recentWeekEnd:'2026-12-10'});
  m.trainingProfile!.familiarOnly=false;
  const dose={sets:2,reps:7,restSeconds:131};
  m.trainingProfile!.resistanceRecords=[
    {cardId:'bridge',equipmentKey:doseOptions(m,'bridge')[0].key,performedOn:'',source:'',agreementOnly:true,
      observed:{sets:null,reps:null,restSeconds:null},start:dose},
    {cardId:'dumbbell-row',equipmentKey:doseOptions(m,'dumbbell-row')[0].key,performedOn:'2026-12-08',source:'합성 관찰',
      observed:{sets:1,reps:5,restSeconds:139},start:null}];
  const p=generatePlan(m,start,1);
  const all=p.sessions.flatMap(lifts);
  expect(all.find(e=>e.cardId==='bridge')).toMatchObject(dose);
  expect(all.find(e=>e.cardId==='dumbbell-row')).toMatchObject({sets:1,reps:5,restSeconds:139});
  expect(all.filter(e=>!m.trainingProfile!.familiarResistanceIds.includes(e.cardId)).map(e=>e.sets)).toEqual(expect.arrayContaining([1]));
  const other=generatePlan({...m,goal:'body_composition',trainingProfile:undefined},start,1);
  expect(other.sessions.flatMap(lifts).every(e=>e.sets===2)).toBe(true);
});

for(const only of [false,true])test('같은 목적에서 최근 수행 기록 우선과 근비대 순환 · 한정 '+only,()=>{
  const m=setup([1,3,5],['wall-push','push-up','machine-chest-press']);
  m.trainingProfile!.familiarOnly=only;
  m.equipment.push('체스트 프레스 머신');
  const press='machine-chest-press';
  const record={cardId:press,equipmentKey:doseOptions(m,press)[0].key,performedOn:'2026-12-09',source:'합성 관찰',
    observed:{sets:1,reps:4,restSeconds:119},start:null};
  const plan=()=>generatePlan(m,start,1);
  const names=()=>plan().sessions.flatMap(lifts).filter(e=>e.purpose==='상체 밀기').map(e=>e.cardId);
  const others=()=>plan().sessions.map(s=>lifts(s).filter(e=>e.purpose!=='상체 밀기').map(e=>e.cardId));
  const rest=others();
  expect(names()).toEqual(Array(3).fill('wall-push'));
  m.trainingProfile!.resistanceRecords=[record];
  expect(names()).toEqual(Array(3).fill(press));
  expect(others()).toEqual(rest);
  for(const s of plan().sessions){
    const ex=lifts(s).find(e=>e.cardId===press)!;
    expect(ex).toMatchObject(record.observed);
    expect(ex.startBinding).toBeUndefined();
  }
  const p=plan();
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  for(const goal of ['hypertrophy','fitness','body_composition'] as const){
    m.goal=goal;
    expect(names()).toEqual([press,'wall-push','push-up']);
    expect(lifts(plan().sessions[0]).find(e=>e.cardId===press)).toMatchObject(record.observed);
  }
  m.goal='strength';
  const clear=m.restrictions;
  m.restrictions={...m.information,value:'머신 체스트 프레스 금지'};
  expect(names()).toEqual(Array(3).fill('wall-push'));
  const held=plan();
  expect(reviewPlan(m,held).findings.some(f=>f.blocking)).toBe(true);
  m.restrictions=clear;
  const healthy=m.health;
  m.health={...healthy,value:"머신 체스트 프레스 사용 금지"};
  expect(names()).toEqual(Array(3).fill("wall-push"));
  m.health=healthy;
  m.trainingProfile!.resistanceRecords=[{...record,performedOn:'2026-09-04'}];
  expect(names()).toEqual(Array(3).fill('wall-push'));
  m.trainingProfile!.resistanceRecords=[{...record,equipmentKey:'다른 기구'}];
  expect(names()).toEqual(Array(3).fill('wall-push'));
  m.trainingProfile!.resistanceRecords=[record,{cardId:'push-up',equipmentKey:doseOptions(m,'push-up')[0].key,
    agreementOnly:true,performedOn:'',source:'',observed:{sets:null,reps:null,restSeconds:null},start:{sets:1,reps:5,restSeconds:81}}];
  expect(names()).toEqual(Array(3).fill('push-up'));
});

test('세트 수와 세트당 최대 반복이 같아도 한 종목의 주간 총반복 증가를 표시한다',()=>{
  const m=setup([2,5],['squat']);
  const p=generatePlan(m,start,2);
  for(const [i,s] of p.sessions.entries()) Object.assign(lifts(s)[0],{sets:2,reps:i===1?3:6});
  const finding=()=>reviewPlan(m,p).findings.find(f=>f.title==='2주 운동량 증가 확인');
  expect(finding()?.detail).toContain('맨몸 스쿼트 총반복 18 → 24회');
  expect(finding()?.blocking).toBe(false);
  expect(p.sessions.slice(2).some(s=>s.id===finding()?.sessionId)).toBe(true);
  p.sourceConfirmed=false;
  expect(finding()).toBeUndefined();
  p.sourceConfirmed=true;
  p.sessions[3].placeId='다른 장소';
  expect(finding()).toBeUndefined();
  p.sessions[3].placeId=p.sessions[1].placeId;
  lifts(p.sessions[3])[0].reps=3;
  expect(finding()).toBeUndefined();
});

test('주별 저항운동과 이전 주에 있던 목적 누락을 휴식 주와 구분한다',()=>{
  for(const goal of ['strength','hypertrophy'] as const) {
    const m={...setup([2,5],['squat','push-up','band-row']),goal};
    const p=generatePlan(m,start,2);
    const findings=()=>reviewPlan(m,p).findings.filter(f=>f.title==='2주 저항운동 구성 확인');
    expect(findings()).toEqual([]);
    for(const s of p.sessions.slice(2)) for(const e of lifts(s))
      e.purpose=e.cardId==='squat'?'하체 밀기(자세 확인)':'자세 확인';
    expect(findings()).toEqual([]);
    for(const s of p.sessions.slice(2)) s.exercises=s.exercises.filter(e=>e.cardId!=='dumbbell-row');
    expect(findings()[0]?.detail).toContain('상체 당기기');
    expect(findings()[0]?.blocking).toBe(false);
    expect(findings()[0]?.sessionId).toBe(p.sessions[2].id);
    for(const s of p.sessions.slice(2)) s.exercises=s.exercises.filter(e=>e.kind!=='resistance');
    expect(findings()[0]?.detail).toContain('저항운동이 없습니다');
    p.sourceConfirmed=false;
    expect(findings()).toEqual([]);
    p.sourceConfirmed=true;
    p.sessions.splice(2);
    expect(findings()).toEqual([]);
    expect(reviewPlan(m,p).findings.some(f=>f.title==='2주는 휴식 주')).toBe(true);
  }
});

test('다음 확인일이 시작일보다 이르면 사전 확인인지 검토하고 임의로 날짜를 옮기지 않는다',()=>{
  const m=setup([2,5],['squat']);
  const p=generatePlan(m,start,2);
  const finding=()=>reviewPlan(m,p).findings.find(f=>f.title==='다음 확인일이 계획 시작 전입니다');
  p.checkpoint='2024-01-01';
  expect(finding()).toMatchObject({blocking:false,planField:'period'});
  expect(finding()?.detail).toContain('2024-01-01');
  expect(p.checkpoint).toBe('2024-01-01');
  p.checkpoint=start;
  expect(finding()).toBeUndefined();
  p.checkpoint='2026-12-30';
  expect(finding()).toBeUndefined();
  p.checkpoint='';
  expect(finding()).toBeUndefined();
  expect(reviewPlan(m,p).findings.some(f=>f.blocking && f.planField==='period')).toBe(true);
});
