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
