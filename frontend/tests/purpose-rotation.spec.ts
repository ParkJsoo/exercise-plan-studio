import { expect, test } from '@playwright/test';
import { stock } from '../src/studio/inventory';
import { MACHINE_EQUIPMENT,blankMember,generatePlan,reviewPlan,finalizePlan,sessionMinutes,type Member,type Session } from '../src/studio/model';

const start='2026-12-14';
const fact={status:'confirmed' as const,confirmedAt:start,source:'합성 기록',value:'장소 확인'};
const prefer=(cardId:string)=>({cardId,kind:'prefer' as const,from:'',to:''});
const lifts=(s:Session)=>s.exercises.filter(e=>e.kind==='resistance');
function oneDay(goal:Member['goal']):Member {
  return {...blankMember(),age:35,goal,daysPerWeek:1,minutes:45,availableWeekdays:[1],equipment:['맨몸',...MACHINE_EQUIPMENT],
    experience:'실내 운동',activity:'주간 기록',recentWeekEnd:start,recentSessions:1,recentResistanceDays:1,
    information:fact,health:fact,restrictions:{...fact,status:'not_applicable',value:''},
    exerciseChoices:[prefer('machine-leg-press')],
    trainingProfile:{familiarOnly:false,familiarResistanceIds:['machine-chest-press','machine-seated-row','bird-dog'],
      aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null}};
}
function twoPlaces(goal:Member['goal']):Member {
  const m=oneDay(goal);
  m.trainingProfile!.familiarResistanceIds=['machine-hip-thrust','squat','wall-push','bird-dog','bridge'];
  return {...m,daysPerWeek:2,recentSessions:2,recentResistanceDays:2,availableWeekdays:[1,4],equipment:[],
    exerciseChoices:[prefer('machine-hip-thrust')],inventory:{weekly:['gym','home'],places:[
      {id:'gym',name:'센터',complete:true,items:[stock('힙 쓰러스트 머신'),stock('벽')]},
      {id:'home',name:'집',complete:true,items:[stock('벽')]},
    ]}};
}
function sessions(m:Member,weeks=8){
  const p=generatePlan(m,start,weeks);
  expect(p.sessions.every(s=>sessionMinutes(s)<=m.minutes!)).toBe(true);
  return finalizePlan(m,p,reviewPlan(m,p),'합성').plan.sessions;
}

for(const goal of ['strength','hypertrophy'] as const){
  test(goal+' · 주 1회라도 세 가지 시연 목적이 전체 기간의 하체 운동을 밀어내지 않는다',()=>{
    const m=oneDay(goal);
    for(const weeks of [4,8]){
      const rows=sessions(m,weeks);
      expect(lifts(rows[0]).map(e=>e.cardId)).toEqual(m.trainingProfile!.familiarResistanceIds);
      for(const purpose of ['하체 밀기','상체 밀기','상체 당기기','몸통 조절']){
        expect(rows.flatMap(lifts).filter(e=>e.purpose===purpose)).toHaveLength(weeks*3/4);
      }
    }
    m.trainingProfile!.familiarOnly=true;
    expect(sessions(m).flatMap(lifts).every(e=>m.trainingProfile!.familiarResistanceIds.includes(e.cardId))).toBe(true);
  });
  test(goal+' · 주 1회 10분 계획에서 같은 종목 구성은 순서와 세트 수를 유지한다',()=>{
    const m=oneDay(goal);
    m.minutes=10;
    for(const ids of [m.trainingProfile!.familiarResistanceIds,['bird-dog']]){
      m.trainingProfile!.familiarResistanceIds=ids;
      const rows=sessions(m);
      const prior=new Map<string,string[]>();
      for(const s of rows) {
        const key=lifts(s).map(e=>e.cardId).sort().join(',');
        const ordered=lifts(s).map(e=>e.cardId+' '+e.sets+'세트');
        if(prior.has(key))expect(ordered,s.date).toEqual(prior.get(key));
        prior.set(key,ordered);
      }
      expect(prior.size).toBe(4);
      expect(rows.map(s=>lifts(s).reduce((sum,e)=>sum+e.sets!,0))).toEqual(Array(8).fill(3));
    }
  });
  test(goal+' · 비연속 두 장소에서 시연한 선호 머신을 쓸 수 있는 날에 하체 목적을 맞바꾼다',()=>{
    const m=twoPlaces(goal);
    for(const weekly of [['gym','home'],['home','gym']]){
      m.inventory!.weekly=weekly;
      for(const exclude of [false,true]) {
        m.exerciseChoices=[prefer('machine-hip-thrust')];
        if(exclude)m.exerciseChoices.push({cardId:'bridge',kind:'exclude',from:'',to:''});
        const rows=sessions(m);
        for(const s of rows){
          expect(lifts(s).map(e=>e.cardId)).toEqual(expect.arrayContaining([s.placeId==='gym'?'machine-hip-thrust':'squat']));
          expect(lifts(s).some(e=>e.cardId==='bridge')).toBe(false);
        }
      }
    }
  });
}

test('장소를 조정해도 제외일과 대여 기한, 세트 상한 및 확인 동작 범위는 지킨다',()=>{
  const m=twoPlaces('strength');
  m.trainingProfile!.maxResistanceSets=1;
  m.minutes=12;
  m.exerciseChoices=[{...prefer('machine-hip-thrust'),kind:'unable',from:start,to:start},
    {...prefer('machine-hip-thrust'),from:'2026-12-21',to:'2027-02-01'}];
  Object.assign(m.inventory!.places[0].items[0],{access:'received',start,end:'2026-12-28'});
  const rows=sessions(m);
  expect(rows.flatMap(lifts).every(e=>e.sets===1)).toBe(true);
  expect(rows.filter(s=>lifts(s).some(e=>e.cardId==='machine-hip-thrust')).map(s=>s.date)).toEqual(['2026-12-21','2026-12-28']);
  m.trainingProfile!.familiarOnly=true;
  m.trainingProfile!.familiarResistanceIds=['squat','bridge','wall-push'];
  expect(sessions(m).flatMap(lifts).every(e=>m.trainingProfile!.familiarResistanceIds.includes(e.cardId))).toBe(true);
});
