import { addDays, daysBetween, validDate } from '../dates';
import { createEntryId } from '../entryId';
import type { Plan, Session } from '../plan/types';
import { doseLimit } from './exerciseText';
import type { PersonalWeek } from './records';

export const results={
  easy:'계획대로 완료 · 여유로웠어요',
  steady:'계획대로 완료 · 적당했어요',
  hard:'계획대로 완료 · 버거웠어요',
  missed:'운동하지 않았어요',
};
export type Result=keyof typeof results;
export type CheckIn={sessionId:string;date:string;result:Result};

export function validCheckIns(week:PersonalWeek){
  const rows=week.checkIns??[];
  return new Set(rows.map(r=>r.sessionId)).size===rows.length && rows.every(r=>
    Object.hasOwn(results,r.result) && validDate(r.date) && r.date<=week.checkedOn &&
    week.plan.sessions.filter(s=>s.id===r.sessionId && s.date===r.date).length===1);
}

export function recordResult(week:PersonalWeek,row:Session,result:string,today:string):PersonalWeek{
  if(week.checkedOn!==today || row.date>today || !week.plan.sessions.includes(row))
    throw Error('오늘까지의 회차만 기록할 수 있어요. 날짜와 회차를 확인하세요.');
  const checkIns=(week.checkIns??[]).filter(r=>r.sessionId!==row.id);
  if(result)checkIns.push({sessionId:row.id,date:row.date,result:result as Result});
  const updated={...week,checkIns};
  if(!validCheckIns(updated))throw Error('기록할 회차와 결과를 다시 확인해 주세요.');
  return updated;
}

// A result refers to the exact session performed. Never move it onto a
// different date, replaced exercise or edited dose.
export function changedResult(week:PersonalWeek,plan:Plan){
  return week.checkIns?.find(r=>JSON.stringify(week.plan.sessions.find(s=>s.id===r.sessionId))!==
    JSON.stringify(plan.sessions.find(s=>s.id===r.sessionId)));
}

export function readyForNext(week:PersonalWeek,today:string){
  const {plan,checkIns}=week;
  return week.checkedOn===today && !!checkIns?.length && checkIns.length===plan.sessions.length &&
    validCheckIns(week) && plan.sessions.every(row=>daysBetween(row.date,today)<7) && !doseLimit(plan);
}

// Carry forward the user's applied schedule, including reductions. These
// small steps only reduce a draft. They never infer clearance or increase load.
export function followingWeek(week:PersonalWeek,today:string){
  if(!readyForNext(week,today))throw Error('최근 일주일의 모든 회차를 기록하고 오늘 상태를 확인해 주세요.');
  const plan=structuredClone(week.plan);
  plan.id=createEntryId();
  plan.revision++;
  plan.startDate=addDays(plan.startDate,7);
  plan.checkpoint=addDays(plan.checkpoint,7);
  const reduced:string[]=[];
  for(const row of plan.sessions){
    const result=week.checkIns!.find(r=>r.sessionId===row.id)!.result;
    row.id=createEntryId();
    row.date=addDays(row.date,7);
    let changed=false;
    for(const ex of row.exercises){
      ex.id=createEntryId();
      if(result!=='hard' && result!=='missed')continue;
      if(ex.kind==='aerobic' && ex.minutes && ex.minutes>1)ex.minutes=Math.max(1,Number((ex.minutes-1).toFixed(9)));
      else if(ex.kind==='resistance' && ex.sets && ex.sets>1)ex.sets--;
      else if(ex.kind==='resistance' && ex.reps && ex.reps>1)ex.reps--;
      else continue;
      changed=true;
    }
    if(changed)reduced.push(row.date.slice(5).replace('-','/'));
    else if(result==='hard' || result==='missed')throw Error('더 줄일 수 없는 회차가 있어요. 상담에서 운동 조건을 다시 확인해 주세요.');
  }
  return {plan,reduced};
}
