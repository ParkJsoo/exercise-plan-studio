import { daysBetween, validDate } from './dates';
import { confirmedTraining, resistanceHistoryIssue } from './plan/member';
import type { Member, Plan } from './plan/types';
import { sameAmount, type ResistanceRecord } from './resistanceDose';
import { currentPriorMatch, priorMatch, verifiedPriorOn } from './priorPerformance';
import { responseProposal } from './trainingResponse';

type Period = Pick<Plan,'startDate'|'weeks'>;
export type ResponseHistory = readonly {snapshot:{id:string; member:Member; plan:Period}}[];
export type HistoryScope = {
  finals:ResponseHistory; member:Member; row:ResistanceRecord; period:Period;
};
export type Observation = {
  version:number; performedOn:string; checkedOn:string; rpe:number|null; rir:number|null;
};
export type HistorySelection = {priorOn:string; priorCheckedOn:string; priorMatch:ReturnType<typeof priorMatch>};
type Comparison = {reason:string} | {previous:Observation; series:Observation[]; selection:HistorySelection};

// A grant lives in the editor only. Each workspace restore replaces finals.
// Never read a snapshot before checking both the scope and the current record.
export function compareHistory(scope:HistoryScope, grant?:HistoryScope):Comparison | undefined {
  const {finals,member,row,period}=scope;
  if (!grant || grant.finals!==finals || grant.member!==member || grant.row!==row ||
      grant.period.startDate!==period.startDate || grant.period.weeks!==period.weeks) return;
  const records=member.trainingProfile?.resistanceRecords;
  if (!member.trainingProfile || !records?.includes(row) || !row.response || currentPriorMatch(member,row) ||
      !validDate(period.startDate) || !Number.isInteger(period.weeks) || period.weeks<1 || period.weeks>8 ||
      !confirmedTraining(member) || member.health.confirmedAt<row.response.checkedOn ||
      member.restrictions.confirmedAt<row.response.checkedOn || responseProposal(member,row,period).kind!=='maintain')
    return {reason:'현재 수행과 계획 조건을 먼저 확인하세요. 입력한 직전일은 그대로 유지합니다.'};

  const series:Observation[]=[];
  let last:ResistanceRecord|undefined;
  let ended=false;
  const performed:string[]=[];
  for (let i=finals.length-1;i>=0;i--) {
    const {member:prior,plan}=finals[i].snapshot;
    const entries=prior.trainingProfile?.resistanceRecords??[];
    const matches=entries.filter(r=>r.cardId===row.cardId);
    // Weekly frequency covers every resistance movement, not just this one.
    for (const entry of entries) {
      if (!entry.historyOnly && !entry.agreementOnly) {
        performed.push(entry.performedOn);
        const date=verifiedPriorOn(entry);
        if (date) performed.push(date);
      }
    }
    // After a gap, only check for dates contradicting the retained series.
    if (ended || matches.length!==1 || matches[0].historyOnly || matches[0].agreementOnly || !matches[0].response) {
      if (!last) return {reason:'마지막 확정본에 대조할 수 있는 실제 수행 반응이 한 건이어야 합니다.'};
      const oldest=last.performedOn;
      if (matches.some(r=>!r.historyOnly && !r.agreementOnly && r.performedOn>=oldest))
        return {reason:'비교가 끊긴 구간에 겹치는 수행 기록이 있습니다. 원기록을 확인하세요.'};
      ended=true;
      continue;
    }
    const record=matches[0], r=record.response!;
    const date=record.performedOn;
    if (!validDate(date) || date>=row.performedOn || (last && date>last.performedOn))
      return {reason:'수행일이 겹치거나 순서가 맞지 않습니다. 확정본과 이번 수행일을 대조하세요.'};
    if (daysBetween(date,row.performedOn)>28) {
      if (!last) break;
      ended=true;
      continue;
    }
    const duplicate=date===last?.performedOn;
    const same=prior.goal===member.goal && record.source===row.source &&
      record.equipmentKey===row.equipmentKey && sameAmount(record.observed,row.observed) &&
      r.targetRir===row.response.targetRir && r.targetRpe===row.response.targetRpe;

    if (!same || !confirmedTraining(prior) || !comparableResponse(prior,record,plan) ||
        (!duplicate && r.checkedOn>(last?.performedOn??row.performedOn))) {
      if (duplicate) return {reason:'같은 수행일의 확정 기록이 일치하지 않습니다. 원기록을 확인하세요.'};
      if (last) { ended=true; continue; }
      return {reason:'직전 수행의 출처·장비·분량·목표 또는 수행 후 반응이 비교 조건과 다릅니다. 앞선 날짜로 건너뛰지 않습니다.'};
    }
    if (duplicate) {
      const prev=last!.response!;
      const priorDate=verifiedPriorOn(record);
      if (r.checkedOn!==prev.checkedOn || r.rpe!==prev.rpe || r.rir!==prev.rir ||
          priorDate!==verifiedPriorOn(last!) || (priorDate && r.priorCheckedOn!==prev.priorCheckedOn))
        return {reason:'같은 수행일에 서로 다른 반응이 있습니다. 원기록을 확인하세요.'};
      continue;
    }
    last=record;
    series.push({version:i+1,performedOn:date,checkedOn:r.checkedOn,rpe:r.rpe,rir:r.rir});
  }
  const previous=series[0];
  if (!previous) return {reason:'이전 28일 안에 비교할 직전 수행이 없습니다.'};
  const issue=resistanceHistoryIssue(member,period.startDate,performed);
  if (issue) return {reason:issue};
  // Only the actual observation from the authorized comparison can supply
  // both dates. The caller cannot substitute a pair from a note.
  const finalId=finals[previous.version-1].snapshot.id;
  if (!finalId?.trim()) return {reason:'확정본을 식별할 수 없어 직전 수행을 대조할 수 없습니다.'};
  const selection={priorOn:previous.performedOn,priorCheckedOn:previous.checkedOn,
    priorMatch:priorMatch(member,row,previous.performedOn,previous.checkedOn,finalId)};
  const candidate={...row,response:{...row.response,...selection}};
  const profile=member.trainingProfile;
  const copy={...member,trainingProfile:{...profile,
    resistanceRecords:records.map(item=>item===row?candidate:item)}};
  const proposal=responseProposal(copy,candidate,period);
  if (proposal.kind!=='increase') return {reason:proposal.reason};
  return {previous,series,selection};
}

// Only check the saved reference while decoding a workspace. This never
// searches for a substitute or creates a comparison from unselected data.
export function matchesSavedPerformance(match:HistorySelection['priorMatch'],snapshot:ResponseHistory[number]['snapshot']) {
  const {member,plan}=snapshot;
  const rows=member.trainingProfile?.resistanceRecords?.filter(row=>row.cardId===match.cardId);
  if (rows?.length!==1 || !match.finalId || match.finalId!==snapshot.id || member.goal!==match.goal) return false;
  const [record]=rows;
  const r=record.response;
  return !record.historyOnly && !record.agreementOnly && !!r &&
    record.performedOn===match.priorOn && r.checkedOn===match.checkedOn &&
    record.source===match.source && record.equipmentKey===match.equipmentKey && sameAmount(record.observed,match) &&
    r.targetRpe===match.targetRpe && r.targetRir===match.targetRir && confirmedTraining(member) &&
    comparableResponse(member,record,plan);
}

function comparableResponse(member:Member,row:ResistanceRecord,period:Period) {
  const r=row.response!;
  const {kind}=responseProposal(member,row,period);
  return (kind==='maintain' || kind==='increase') && r.pain==='none' && r.fatigue==='usual' &&
    r.recovery==='ready' && member.health.confirmedAt>=r.checkedOn && member.restrictions.confirmedAt>=r.checkedOn &&
    member.restrictions.status==='not_applicable' && !member.restrictions.value.trim() &&
    (r.rpe==null || r.rpe<=r.targetRpe!-1) && (r.rir==null || (r.rir>1 && r.rir>r.targetRir!));
}
