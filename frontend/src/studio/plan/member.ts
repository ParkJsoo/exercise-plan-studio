import { daysBetween, seoulDate, validDate } from '../dates';
import { verifiedPriorOn } from '../priorPerformance';
import { unresolved } from '../tools';
import { validWeekdays } from '../weekdays';
import type { Fact, Member } from './types';

export const blankFact = (): Fact => ({ status: "unknown", value: "", source: "", confirmedAt: "" });

export function blankMember(): Member {
  return { revision: 1, age: null, goal: "fitness", experience: "", activity: "", equipment: [], daysPerWeek: null,
    minutes: null, health: blankFact(), restrictions: blankFact(), information: blankFact(), rehab: null };
}

export function confirmedTraining(member: Member) {
  return factReady(member.information);
}

export function confirmedRecentSessions(member:Member):number|undefined {
  const {recentSessions:n,recentWeekEnd:end}=member;
  if (member.rehab || member.goal==='rehab' || !confirmedTraining(member) || n==null ||
      !Number.isSafeInteger(n) || n<0 || !end || !validDate(end) || end>member.information.confirmedAt) return;
  if (daysBetween(end,member.information.confirmedAt)>7) return;
  return n;
}

// Count distinct days with resistance work, never infer them from total sessions.
export function confirmedResistanceDays(member:Member):number|undefined {
  const total=confirmedRecentSessions(member), n=member.recentResistanceDays;
  if (total==null || n==null || !Number.isSafeInteger(n) || n<0 || n>Math.min(7,total)) return;
  return n;
}

export function needsResistanceDays(member:Member) {
  return (member.goal==='strength'||member.goal==='hypertrophy') && (confirmedRecentSessions(member)??0)>0 &&
    member.recentResistanceDays==null;
}

export function resistanceDayQuestion(member:Member) {
  return '최근 7일 운동 '+member.recentSessions+'회 중 근력운동을 한 날은 며칠인가요?';
}

export function resistanceFrequency(member:Member) {
  return member.goal==='strength'||member.goal==='hypertrophy' ? confirmedResistanceDays(member) : undefined;
}

export function weekdayProblem(member: Member) {
  const days = member.availableWeekdays;
  if (days == null) return;
  if (!validWeekdays(days)) return "운동 가능한 요일을 중복 없이 하나 이상 선택하세요.";
  const rehab = member.rehab || member.goal === "rehab";
  const requested = rehab ? member.rehab?.sessionsPerWeek : member.preferredDaysPerWeek;
  if (requested != null && requested > days.length)
    return (rehab ? "재활 지시" : "희망") + " 횟수 주 " + requested + "회에 비해 운동 가능 요일이 " + days.length + "일뿐입니다. 요일이나 횟수를 다시 확인하세요.";
}

export function resistanceHistoryIssue(member:Member,startDate?:string,additionalDates:string[]=[]) {
  const n=confirmedResistanceDays(member);
  const end=member.recentWeekEnd;
  if (!end || confirmedRecentSessions(member)==null) return;
  if (startDate && validDate(startDate) && (end>startDate || daysBetween(end,startDate)>28))
    return '최근 7일의 마지막 날은 계획 시작일까지 28일 이내여야 합니다. 최근 운동을 다시 확인하거나 비워 두세요.';
  const count=n ?? confirmedRecentSessions(member)!;
  if (n==null && count===0) return; // A stand-alone demonstration is reviewed separately.
  const dates=new Set((member.trainingProfile?.resistanceRecords??[]).filter(row=>!row.agreementOnly && !row.historyOnly)
    .flatMap(row=>[row.performedOn,verifiedPriorOn(row)]).concat(additionalDates)
    .filter(date=>date && validDate(date) &&
      date<=end && daysBetween(date,end)<7));
  if (dates.size>count) return (n==null?'전체 운동 '+count+'회':'근력운동 '+n+'일')+' · 같은 기간의 수행일 '+dates.size+'일이 맞지 않습니다. 실제 운동일과 기록을 대조하세요.';
}

export function factReady(fact: Fact, allowNA = false, today = seoulDate()): boolean {
  if (unresolved(fact.source) || !validDate(fact.confirmedAt) || fact.confirmedAt > today) return false;
  return (allowNA && fact.status === "not_applicable") || (fact.status === "confirmed" && !unresolved(fact.value));
}
