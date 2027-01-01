import { representsCard, usableResistance } from '../selection';
import { draftPriority } from '../priority';
import { aerobicNotes } from '../../aerobicNotes';
import { daysBetween, validDate } from '../../dates';
import { choiceProblem, forbidden } from '../../exerciseChoicesModel';
import { memoChecks } from '../../memoDose';
import { progressionConflict } from '../../progressionConflict';
import { doseText, matchesRecord, priorRecords, recordProblem, sameAmount, selectedRecords } from '../../resistanceDose';
import { scheduledDateIssues } from '../../scheduledDate';
import { sessionEnvironment } from '../../sessionEquipment';
import { unresolved } from '../../tools';
import { responseIssues } from '../../trainingResponse';
import { validWeekdays } from '../../weekdays';
import { CARDS } from '../catalog';
import {
  draftRequestIssues, planDirectionIssue, rehabIssues, rehabLimitProblem, resistanceMismatch,
  selectionProblem, trainingProfileIssues,
} from '../constraints';
import {
  confirmedRecentSessions, confirmedResistanceDays, confirmedTraining, factReady, needsResistanceDays,
  resistanceDayQuestion, weekdayProblem,
} from '../member';
import { finitePositive, wholePositive } from '../timing';
import type { Finding, Member, Plan } from '../types';


export type AddFinding = (
  status: Finding['status'], blocking: boolean, title: string, detail: string, location?: Partial<Finding>
) => void;

export type ReviewContext = ReturnType<typeof checkPlanInputs>;

export function checkPlanInputs(member: Member, plan: Plan, add: AddFinding) {
  const pendingChoice=choiceProblem(member);
  for(const r of selectedRecords(member)) {
    const date=plan.sessions.find(s=>forbidden(member,s.date,r.cardId))?.date;
    if(date && !plan.sessions.some(s=>!forbidden(member,s.date,r.cardId) && s.exercises.some(ex=>matchesRecord(r,s,ex))))add('conflict',true,'합의와 운동 조건 대조',date+' · '+CARDS.find(c=>c.id===r.cardId)?.name+'의 시작량과 제외 기간이 겹칩니다.',{memberField:'exerciseChoices'});
  }
  if(pendingChoice)add('unknown',true,'회원 운동 요청 확인',pendingChoice,{memberField:'exerciseChoices'});
  if (!wholePositive(member.age) || member.age! > 120) add("unknown", true, "나이 확인 필요", "실제 나이를 확인하세요.", { memberField: "age" });
  else if (member.age! < 18) add("unsupported", true, "성인 외 자동 추천은 지원 밖", "청소년·아동 경로의 콘텐츠와 절차는 검증 전입니다.", { memberField: "age" });
  for (const field of ["information", "health", "restrictions"] as const) {
    const fact = member[field];
    if (!factReady(fact, field !== "information")) add(fact.status === "conflict" ? "conflict" : "unknown", true,
      `${{ information: "회원 정보", health: "현재 증상·건강 관련 확인", restrictions: "운동 제한" }[field]} 확인 필요`, "확인 내용과 출처, 오늘까지의 실제 확인일을 기록하세요. 미확인과 해당 없음은 다릅니다.", { memberField: field });
  }
  if (unresolved(member.experience)) add("unknown",true,"경험·현재 활동 확인 필요","운동 경험과 수행 가능한 동작을 확인한 뒤 기본 정보·환경을 다시 확인하세요.",{memberField:"experience"});
  if (unresolved(member.activity)) add("unknown",true,unresolved(member.experience)?"최근 활동 확인 필요":"경험·현재 활동 확인 필요",
    "최근 활동 빈도와 시간을 기록한 뒤 기본 정보·환경을 다시 확인하세요.",{memberField:"activity"});
  if (member.restrictions.status==='not_applicable' && member.restrictions.value.trim())
    add("conflict",true,"제한 없음과 기록된 내용이 함께 있음","이전 제한 내용과 출처를 대조하고 상태를 정정하세요.",{memberField:"restrictions"});
  if (!wholePositive(member.daysPerWeek) || member.daysPerWeek! > 7 || !finitePositive(member.minutes)) add("unknown", true, "횟수·시간 확인 필요", "주당 1~7회와 회당 가능한 시간을 입력하세요.", { memberField: "daysPerWeek" });
  if (plan.goal !== member.goal) add("conflict", true, "회원 목표와 계획 목표가 다름", "목표에 맞게 계획을 수정하거나 새 초안을 구성하세요.", { planField: "setup" });
  if (!validDate(plan.startDate) || !Number.isInteger(plan.weeks) || plan.weeks < 1 || plan.weeks > 8) add("unknown", true, "계획 기간 확인 필요", "유효한 시작일과 1~8주 범위를 사용하세요.", { planField: "setup" });
  if (!validDate(plan.checkpoint) || unresolved(plan.progression)) add("unknown", true, "재확인 시점·진행 조건 필요", "일정만으로 증량하지 않고 반응과 조건을 확인할 시점을 정하세요.", { planField: "period" });
  if (validDate(plan.startDate) && validDate(plan.checkpoint) && plan.checkpoint<plan.startDate)
    add('option',false,'다음 확인일이 계획 시작 전입니다',
      '다음 확인일 '+plan.checkpoint+' · 계획 시작일 '+plan.startDate+'. 사전 확인 일정인지, 이미 지난 날짜인지 대조하세요.',{planField:'period'});
  if (!plan.sourceConfirmed) add("unknown", true, "읽힌 계획 확인 대기", "원문과 항목·단위·강도를 대조하고 누락을 직접 수정한 뒤 확인하세요.", { planField: "source" });
  if (!plan.sessions.length) add("unknown", true, "실행할 세션이 없음", "세션과 운동 항목을 추가하세요.", { planField: "schedule" });
  const rehab = member.rehab;
  if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab') {
    for(const dated of scheduledDateIssues(plan)) add('conflict',true,'안내와 회차 날짜 대조',dated.detail,
      dated.sessionId?{sessionId:dated.sessionId}:{planField:'period'});
  }
  if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.sourceConfirmed) {
    const issue=progressionConflict(member,plan);
    if (issue) add('conflict',true,'진행 지시와 실행량 대조',issue,{planField:'period'});
  }
  if (rehab !== null || member.goal === "rehab") {
    const errors=rehab ? rehabIssues(rehab) : ['프로토콜과 담당자 허용표를 입력하세요.'];
    if(errors.length) add(rehab?.status==='conflict'?'conflict':'unknown',true,'필수 재활 정보 확인 필요',errors.join(' / '),{memberField:'rehab'});
    if(rehab && plan.progression!==rehab.progression) add('conflict',true,'재활 진행 조건 불일치','기간 목표에서 현재 담당자의 진행 조건을 반영하세요.',{planField:'period'});
    add("option", false, "담당자가 제공한 허용 범위만 검사", "제품이 프로토콜 자체의 타당성이나 재활 단계를 추천하지 않습니다. 허용 범위의 수기 구성과 명시 충돌 검사입니다.");
  }
  const profile = !rehab && member.goal !== "rehab" && factReady(member.information) ? member.trainingProfile : undefined;
  const weekdayIssue = weekdayProblem(member);
  if (weekdayIssue) add("conflict", true, "운동 가능 요일 확인", weekdayIssue, {memberField:"availableWeekdays"});
  const days = validWeekdays(member.availableWeekdays) ? member.availableWeekdays : null;
  const agreements=memoChecks(member).flatMap(c=>c.status==='linked' && c.agreement ? [c.agreement] : []);
  // A memo binds the named movement and setup. A renaming or substitution
  // must not silently discharge that agreement. Optional starts may be omitted.
  if (plan.sourceConfirmed && plan.goal!=='rehab') for (const row of selectedRecords(member)) {
    if (recordProblem(member,row,plan.startDate) ||
        plan.sessions.some(s=>s.exercises.some(ex=>matchesRecord(row,s,ex)))) continue;
    const name=CARDS.find(c=>c.id===row.cardId)!.name;
    if (agreements.some(a=>a.cardId===row.cardId))
      add('conflict',true,'메모에 합의한 운동 미배치',name+' · 합의한 동작과 장비가 일치하는 회차가 없습니다. 운동을 복원하거나 회원과 합의를 다시 대조하세요.',{memberField:'memoDose'});
    else add('option',false,'선택한 시작량 미배치',name+' · 해당 동작과 장비를 이번 계획에서 뺀 것이 맞는지 확인하세요.',{memberField:'resistanceRecords'});
  }
  for (const issue of responseIssues(member,plan))
    add(issue.status,true,'수행 반응과 시작량 확인',issue.detail,issue.mismatch ?? {memberField:'resistanceRecords'});
  if (needsResistanceDays(member) && plan.sessions.some(s=>s.exercises.some(e=>e.kind==='resistance'))) {
    const unverified=new Set<string>();
    if (plan.origin==='generated') {
      const records=[...selectedRecords(member),...priorRecords(member,plan.startDate)];
      for(const s of plan.sessions) for(const e of s.exercises)
        if(e.kind==='resistance' && (e.sets??0)>1 && resistanceMismatch(e,profile?.familiarResistanceIds??[]) &&
           !records.some(r=>matchesRecord(r,s,e))) unverified.add(e.name);
    }
    const note=unverified.size
      ? ' 수행을 확인하지 않은 운동이 2세트 이상입니다. '+[...unverified].join(', ')+'의 시작량을 검토하세요.'
      : ' 전체 횟수만으로 반복 여유나 증량 가능성을 판단하지 않습니다.';
    add('option',false,'근력운동 일수 미확인',resistanceDayQuestion(member)+note,{memberField:'recentResistanceDays'});
  }
  const verifiedDays=confirmedResistanceDays(member);
  const requests = draftRequestIssues(member,plan.startDate);
  for (const request of requests) add(request.status, true, "희망 일정·시작 분량 확인", request.detail, {memberField:request.memberField});
  const compareRequest = !rehab && member.goal !== "rehab" && !requests.length;
  // Recheck the actual draft after editing or restoring. A past result is
  // neither a prescription nor an invitation to silently increase volume.
  if (compareRequest && plan.origin==='generated') for (const row of priorRecords(member,plan.startDate)) {
    const actual=row.observed.sets!*row.observed.reps!;
    const excess=plan.sessions.flatMap(session=>{
      const matching=session.exercises.filter(ex=>matchesRecord(row,session,ex));
      if (!matching.length || !matching.every(ex=>wholePositive(ex.sets) && wholePositive(ex.reps))) return [];
      const reps=matching.reduce((sum,e)=>sum+e.sets!*e.reps!,0);
      if (reps<=actual || (row.start && matching.length===1 && sameAmount(matching[0],row.start))) return [];
      return [{name:matching[0].name,date:session.date,reps}];
    });
    const first=excess[0];
    if (first) add('unknown',true,first.name+' · 수행 기록보다 많은 시작량',
      row.performedOn+' 기록 '+doseText(row.observed)+'\n'+first.date+' 계획 합계 '+first.reps+'회'+
      (excess.length>1?' 외 '+(excess.length-1)+'회차':'')+'\n시작량을 선택·조정해 다시 구성하거나 해당 회차의 반복량을 수정하세요.',
      {memberField:'resistanceRecords'});
  }
  if (confirmedRecentSessions(member)===0 && member.trainingProfile?.resistanceRecords?.some(row=>{
    if (row.agreementOnly || row.historyOnly) return false;
    const gap=daysBetween(row.performedOn,member.recentWeekEnd!);
    return gap>=0 && gap<7;
  })) add('option',false,'최근 7일 0회와 수행일 대조',
    '같은 기간에 동작 수행 기록이 있습니다. 단발 확인인지 운동 횟수에 포함할지 대조하세요.',{memberField:'recentSessions'});
  const problem = selectionProblem(member);
  if (problem) add('unknown',true,'저항운동 선택 조건 확인',problem,{memberField:'information'});
  const limitProblem = rehabLimitProblem(member);
  if (limitProblem) add("unknown",true,"재활과 함께 적용할 운동량 상한 확인",limitProblem,{memberField:"information"});
  const limits = rehab && !limitProblem && confirmedTraining(member) ? member.trainingProfile : profile;
  const profileIssues = profile ? trainingProfileIssues(profile) : [];
  if (profileIssues.length) add("unknown", true, "수행 정보 확인 필요", profileIssues.join(" · "), { memberField: "information" });
  if (plan.origin==='generated' && member.goal===plan.goal && profile?.leadResistanceId) {
    const {lead}=draftPriority(member);
    if(lead && !plan.sessions.some(s=>s.exercises.some(e=>representsCard(e,lead))))
      add('option',false,'우선 동작 미포함',lead.name+' · 현재 계획에 없습니다. 장비·제외일과 회차 구성을 대조하세요.',{memberField:'information'});
  }
  if (profile?.familiarResistanceIds.length && plan.origin === "generated") {
    const unavailable = CARDS.filter(card => profile.familiarResistanceIds.includes(card.id) &&
      !plan.sessions.some(session => {
        const env = sessionEnvironment(member, session);
        return usableResistance(env,card);
      }));
    if (unavailable.length) add("option", false, "확인한 동작 중 장비 또는 설정이 빠진 항목", `현재 장비로 반영할 수 없는 동작은 ${unavailable.map(card => card.name).join(", ")}입니다. 초안의 다른 동작은 첫 수행에서 확인하세요.`, { memberField: "information" });
  }
  if (member.restrictions.status === "confirmed" && member.restrictions.value.trim() && !rehab) {
    add("unknown", true, "서술형 제한의 적용 범위 확인 필요", "서술형 건강 제한을 자동으로 해석해 해제할 수 없습니다. 담당자가 확인한 허용 운동·용량을 재활 범위에 입력하거나 실제 제한이 없음을 출처와 함께 정정하세요.", { memberField: "restrictions" });
  }
  const notes=aerobicNotes(member);
  const progressionIssue=planDirectionIssue(member,'진행 조건',plan.progression);
  if(progressionIssue)add(progressionIssue.status,true,'회원 기록의 제한 대조',progressionIssue.detail,{planField:'period'});

  return {
    member, plan, add, rehab, profile, days, compareRequest, limits, profileIssues,
    notes, agreements, verifiedDays, pendingChoice, selectionIssue: problem,
  };
}
