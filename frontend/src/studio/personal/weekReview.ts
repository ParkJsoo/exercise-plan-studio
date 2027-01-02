import { addDays, daysBetween, validDate } from '../dates';
import { createEntryId } from '../entryId';
import type { Plan, Session } from '../plan/types';
import { doseLimit } from './exerciseText';
import type { PersonalWeek } from './records';

export const results={
  easy:'계획대로 완료 · 여유로웠어요',
  steady:'계획대로 완료 · 적당했어요',
  hard:'계획대로 완료 · 버거웠어요',
  partial:'일부만 했어요',
  missed:'운동하지 않았어요',
};
export type Result=keyof typeof results;
export const adjustments={
  schedule:'일정·시간 부족 · 계획 유지',
  burden:'분량이 버거웠어요 · 줄이기',
  keep:'다른 이유 · 계획 유지',
  reduce:'다른 이유 · 줄이기',
};
export type Adjustment=keyof typeof adjustments;
export type CheckIn={sessionId:string;date:string;result:Result;adjustment?:Adjustment};

export function needsChoice(result:Result){
  return result==='missed' || result==='partial';
}

export function shouldReduce(record:CheckIn){
  return record.result==='hard' || record.adjustment==='burden' || record.adjustment==='reduce';
}

export function validCheckIns(week:PersonalWeek){
  const rows=week.checkIns??[];
  return new Set(rows.map(r=>r.sessionId)).size===rows.length && rows.every(r=>
    Object.hasOwn(results,r.result) &&
    (r.adjustment===undefined || (needsChoice(r.result) && Object.hasOwn(adjustments,r.adjustment))) &&
    validDate(r.date) && r.date<=week.checkedOn &&
    week.plan.sessions.filter(s=>s.id===r.sessionId && s.date===r.date).length===1);
}

export function recordResult(week:PersonalWeek,row:Session,result:string,today:string,adjustment?:string):PersonalWeek{
  if(week.checkedOn!==today || row.date>today || !week.plan.sessions.includes(row))
    throw Error('오늘까지의 회차만 기록할 수 있어요. 날짜와 회차를 확인하세요.');
  const checkIns=(week.checkIns??[]).filter(r=>r.sessionId!==row.id);
  // Replacing a result discards the earlier choice, even between two incomplete results.
  if(result)checkIns.push({sessionId:row.id,date:row.date,result:result as Result,
    ...(adjustment?{adjustment:adjustment as Adjustment}:{})});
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

// An old missed record is still readable. It never implies a reason or an amount.
export function nextWeekIssue(week:PersonalWeek,today:string){
  const {plan,checkIns=[]}=week;
  if(!validDate(today) || week.checkedOn!==today || !validCheckIns(week) || !plan.sessions.length || doseLimit(plan))
    return '오늘 상태와 회차별 기록, 분량을 다시 확인해 주세요.';
  if(plan.sessions.some(row=>daysBetween(row.date,today)>=7))
    return '최근 7일을 벗어난 회차가 있어요. 새 계획은 상담에서 시작해 주세요.';
  const pending=plan.sessions.findIndex(row=>checkIns.some(r=>
    r.sessionId===row.id && needsChoice(r.result) && !r.adjustment));
  if(pending>=0)return (pending+1)+'회차에서 이유와 다음 주 분량을 선택한 뒤 저장해 주세요.';
  if(plan.sessions.some(row=>row.date>today))return '마지막 회차까지 마친 뒤 다음 주 초안을 볼 수 있어요.';
  if(checkIns.length!==plan.sessions.length)return '다음 주 초안을 보려면 모든 회차의 결과를 기록하고 저장해 주세요.';
}

export function readyForNext(week:PersonalWeek,today:string){
  return !nextWeekIssue(week,today);
}

// Carry forward the user's applied schedule, including reductions. These
// small steps only reduce a draft. They never infer clearance or increase load.
export function followingWeek(week:PersonalWeek,today:string){
  const issue=nextWeekIssue(week,today);
  if(issue)throw Error(issue);
  const plan=structuredClone(week.plan);
  plan.id=createEntryId();
  plan.revision++;
  plan.startDate=addDays(plan.startDate,7);
  plan.checkpoint=addDays(plan.checkpoint,7);
  const reduced:string[]=[];
  for(const row of plan.sessions){
    const previousDate=row.date;
    const reduce=shouldReduce(week.checkIns!.find(r=>r.sessionId===row.id)!);
    row.id=createEntryId();
    row.date=addDays(row.date,7);
    let changed=false;
    for(const ex of row.exercises){
      ex.id=createEntryId();
      if(!reduce)continue;
      if(ex.kind==='aerobic' && ex.minutes && ex.minutes>1)ex.minutes=Math.max(1,Number((ex.minutes-1).toFixed(9)));
      else if(ex.kind==='resistance' && ex.sets && ex.sets>1)ex.sets--;
      else if(ex.kind==='resistance' && ex.reps && ex.reps>1)ex.reps--;
      else continue;
      changed=true;
    }
    if(changed)reduced.push(row.date.slice(5).replace('-','/'));
    else if(reduce)throw Error(previousDate+' 회차는 더 줄일 수 없어요. 다음 주 '+row.date+' 회차를 만들기 전에 상담에서 운동 조건을 다시 확인해 주세요.');
  }
  return {plan,reduced};
}
