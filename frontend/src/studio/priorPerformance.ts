import { daysBetween, validDate } from './dates';
import type { Member } from './plan/types';
import type { ResistanceRecord } from './resistanceDose';

// Bind the comparison to the two performances. A bare date (including in a
// pre-existing workspace) is editable, but cannot establish a second workout.
function recordConditions(row:ResistanceRecord, priorOn:string, checkedOn:string) {
  const {cardId,performedOn,equipmentKey,source,observed,response}=row;
  return {cardId,performedOn,equipmentKey,source,...observed,priorOn,checkedOn,
    targetRpe:response?.targetRpe??null,targetRir:response?.targetRir??null};
}

// Bind to distinct workout days already in this draft. Do not retain other
// movements or additional dates from the authorized history search.
function otherWorkoutDays(member:Member,row:ResistanceRecord,priorOn:string) {
  const end=member.recentWeekEnd;
  if (!end || !validDate(end)) return '';
  const dates=new Set<string>();
  for (const other of member.trainingProfile?.resistanceRecords??[]) {
    if (other.cardId===row.cardId || other.agreementOnly || other.historyOnly) continue;
    for (const date of [other.performedOn,verifiedPriorOn(other)]) {
      if (date!==priorOn && date!==row.performedOn && validDate(date) && date<=end && daysBetween(date,end)<7)
        dates.add(date);
    }
  }
  return [...dates].sort().join(',');
}

// Older workspaces used the same structure for a manual checkbox and a
// history selection. Keep the dates, but never infer which source was used.
export function priorMatch(member:Member,row:ResistanceRecord,priorOn:string,checkedOn:string,finalId?:string) {
  return {...recordConditions(row,priorOn,checkedOn),finalId,otherDays:otherWorkoutDays(member,row,priorOn),
    goal:member.goal,weekEnd:member.recentWeekEnd??'',
    sessions:member.recentSessions??null,resistanceDays:member.recentResistanceDays??null};
}

// A change of goal or weekly history requires a new comparison. The previously
// verified workout still counts when checking the number of days.
export function currentPriorMatch(member:Member,row:ResistanceRecord) {
  const match=row.response?.priorMatch;
  return !!match && !!verifiedPriorOn(row) && member.goal===match.goal &&
    match.otherDays===otherWorkoutDays(member,row,match.priorOn) &&
    (member.recentWeekEnd??'')===match.weekEnd && (member.recentSessions??null)===match.sessions &&
    (member.recentResistanceDays??null)===match.resistanceDays;
}

export function priorDateIssue(performedOn:string, priorOn:string, checkedOn?:string) {
  if (!validDate(performedOn) || !validDate(priorOn) || priorOn>=performedOn)
    return '직전 비교일은 이번 수행일보다 앞선 다른 날짜여야 합니다.';
  if (daysBetween(priorOn,performedOn)>28)
    return '직전 비교일과 수행일 사이가 28일을 넘습니다. 최근 비교 기록을 확인하거나 직전 비교일을 비우세요.';
  if (checkedOn!==undefined && (!validDate(checkedOn) || checkedOn<=priorOn || checkedOn>performedOn ||
      daysBetween(priorOn,checkedOn)>14))
    return '직전 회복 확인일은 직전 수행 다음 날부터 14일 이내이며 이번 수행일보다 늦을 수 없습니다.';
}

export function verifiedPriorOn(row:ResistanceRecord) {
  const r=row.response, match=r?.priorMatch;
  if (!r || !match?.finalId?.trim() || !r.priorOn || !r.priorCheckedOn || priorDateIssue(row.performedOn,r.priorOn,r.priorCheckedOn)) return '';
  const expected=recordConditions(row,r.priorOn,r.priorCheckedOn);
  return (Object.keys(expected) as (keyof typeof expected)[]).every(key=>expected[key]===match[key]) ? r.priorOn : '';
}
