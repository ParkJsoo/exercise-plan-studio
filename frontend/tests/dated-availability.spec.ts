import { doseOptions } from "../src/studio/resistanceDose";
import { emptyResponse } from "../src/studio/trainingResponse";
import { test,expect } from '@playwright/test';
import { blankMember,generatePlan,reviewPlan,type Member } from '../src/studio/model';

const start='2026-12-16'; // Wednesday
const fact={status:'confirmed' as const,value:'합성 확인',source:'합성 면담',confirmedAt:'2026-12-14'};
const omit=(from:string,to=from)=>({cardId:'walk',kind:'exclude' as const,from,to});
function member():Member {
  return {...blankMember(),age:37,goal:'fitness',activity:'일상 산책',experience:'평지 걷기',
    equipment:['맨몸'],daysPerWeek:1,minutes:30,health:fact,information:fact,
    restrictions:{...fact,status:'not_applicable',value:''},availableWeekdays:[3,5],
    exerciseChoices:[omit(start)],trainingProfile:{aerobicCardId:'walk',startAerobicMinutes:6,
      maxAerobicMinutes:6,maxResistanceSets:1,familiarResistanceIds:[]}};
}
function schedule(m:Member,weeks:number){
  const before=structuredClone(m);
  const p=generatePlan(m,start,weeks);
  expect(m).toEqual(before);
  expect(p.startDate).toBe(start);
  for (const s of p.sessions) {
    expect(s.exercises.filter(e=>e.kind==='aerobic')).toMatchObject([{cardId:'walk',minutes:6}]);
  }
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  return p.sessions.map(s=>s.date);
}
test('제외일과 겹치면 가능한 다른 요일에서 합의한 분량과 횟수를 유지한다',()=>{
  const m=member();
  expect(schedule(m,2)).toEqual(['2026-12-18','2026-12-25']);
  m.availableWeekdays=null;
  expect(schedule(m,1)).toEqual(['2026-12-17']);
  m.daysPerWeek=2;
  m.exerciseChoices=[omit('2027-01-01')];
  expect(schedule(m,1)).toEqual([start,'2026-12-19']);
});
test('매주 같은 일정이 불가능하면 각 주에 유효한 날짜를 찾는다',()=>{
  const m=member();
  m.exerciseChoices=[omit('2026-12-18'),{...omit('2026-12-23'),kind:'unable'}];
  expect(schedule(m,2)).toEqual([start,'2026-12-25']);
});
test('가능한 날짜가 모자라면 제외일·횟수·합의 시간을 바꾸지 않는다',()=>{
  const m=member();
  m.availableWeekdays=[3];
  expect(()=>generatePlan(m,start,1)).toThrow(/제외/);
  m.availableWeekdays=[3,5];
  m.exerciseChoices=[omit('2026-12-23','2026-12-25')];
  expect(()=>generatePlan(m,start,2)).toThrow(/제외/);
  m.availableWeekdays=null;
  m.exerciseChoices=[omit(start,'2026-12-22')];
  expect(()=>generatePlan(m,start,1)).toThrow(/제외/);
});

test('주 경계에서 합의량과 수행 반응이 충돌하면 같은 주의 다른 요일로 옮긴다',()=>{
  const m=member();
  const dose={sets:2,reps:6,restSeconds:120};
  Object.assign(m,{goal:'strength',availableWeekdays:[1,2,3],recentSessions:1,recentResistanceDays:1,recentWeekEnd:'2026-12-14'});
  m.exerciseChoices=[omit(start,'2026-12-21'),omit('2026-12-29')].map(c=>({...c,cardId:'squat'}));
  m.trainingProfile={familiarOnly:true,familiarResistanceIds:['squat'],aerobicCardId:null,maxResistanceSets:null,maxAerobicMinutes:null,
    resistanceRecords:[{cardId:'squat',source:'합성 관찰',performedOn:'2026-12-11',equipmentKey:doseOptions(m,'squat')[0].key,
      observed:dose,start:{...dose},response:{...emptyResponse(),checkedOn:'2026-12-12',rpe:6,targetRpe:6,pain:'none',
        fatigue:'usual',recovery:'ready',sameLoad:true,completed:true}}]};
  const p=generatePlan(m,start,2);
  expect(p.sessions.map(s=>s.date)).toEqual(['2026-12-22','2026-12-28']);
  for(const s of p.sessions) expect(s.exercises.find(e=>e.cardId==='squat')).toMatchObject(dose);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
  m.availableWeekdays=[2,3];
  expect(()=>generatePlan(m,start,2)).toThrow(/수행 반응|제외/);

  m.availableWeekdays=[2,3,5];
  m.trainingProfile.familiarResistanceIds=['squat','bridge'];
  m.exerciseChoices=[...m.exerciseChoices,{...omit('2026-12-23','2026-12-29'),cardId:'squat'}];
  m.exerciseChoices[1].cardId='bridge';
  const onlySlot=generatePlan(m,start,2);
  expect(onlySlot.sessions[0].date).toBe('2026-12-22');
  expect(onlySlot.sessions[0].exercises.find(e=>e.cardId==='squat')).toMatchObject(dose);
  expect(reviewPlan(m,onlySlot).findings.filter(f=>f.blocking)).toEqual([]);

  m.trainingProfile.familiarResistanceIds=['squat'];
  m.recentResistanceDays=m.recentSessions=m.daysPerWeek=2;
  m.availableWeekdays=[1,2,3,6];
  m.exerciseChoices=['2026-12-16','2026-12-28','2026-12-29'].map(day=>({...omit(day),cardId:'squat'}));
  const next=generatePlan(m,start,2);
  expect(next.sessions.map(s=>s.date)).toEqual(['2026-12-19','2026-12-21','2026-12-23','2026-12-26']);
  expect(reviewPlan(m,next).findings.filter(f=>f.blocking)).toEqual([]);
});

test('주별 요일이 달라도 시간 안에 합의량을 나눠 배치하고 휴식을 보존한다',()=>{
  const m=member();
  Object.assign(m,{goal:'strength',daysPerWeek:2,minutes:16,availableWeekdays:[3,5,7],
    exerciseChoices:[omit(start),omit('2026-12-27')]});
  const ids=['squat','bridge'];
  const dose={sets:2,reps:6,restSeconds:120};
  m.trainingProfile={...m.trainingProfile!,familiarOnly:true,familiarResistanceIds:ids,maxResistanceSets:null,
    resistanceRecords:ids.map(cardId=>({cardId,performedOn:'2026-12-11',equipmentKey:doseOptions(m,cardId)[0].key,
      source:'합성 관찰',observed:dose,start:{...dose}}))};
  const p=generatePlan(m,start,2);
  expect(p.sessions.map(s=>s.date)).toEqual(['2026-12-18','2026-12-20','2026-12-23','2026-12-25']);
  const exercises=p.sessions.flatMap(s=>s.exercises);
  for(const card of ids) expect(exercises.find(e=>e.cardId===card)).toMatchObject(dose);
  expect(reviewPlan(m,p).findings.filter(f=>f.blocking)).toEqual([]);
});
