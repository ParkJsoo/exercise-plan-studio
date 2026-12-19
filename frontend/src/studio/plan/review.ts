import { representsCard } from './selection';
import { draftPriority } from './priority';
import { externalIntensity, externalIntensityNotice } from '../importIntensity';
import { aerobicNoteIssue, aerobicNotes } from '../aerobicNotes';
import { tugDoseFields, tugMention, tugNotice, tugSourceMention } from '../assessment';
import { circuitFindings } from '../circuit';
import { daysBetween, seoulDate, validDate } from '../dates';
import { editionState, evidenceRecord, planEvidence } from './evidence';
import { edition } from './references';
import { everyday, movementName, sideTimingHint, timingHint } from '../everyday';
import { choiceIssue, choiceProblem, forbidden, writtenChoiceIssue } from '../exerciseChoicesModel';
import {
  assistanceConflict, assistanceMessage, caneConflict, facility, facilityConflict, facilityLimit, unsupportedDomeModel,
  outsideDepth,
} from '../facility';
import { goalDose, reserveConflict } from '../goalDose';
import { impactCorrection, impactLimit, impactMismatch } from '../impact';
import { placeAt, placeIssue } from '../inventory';
import { memoChecks } from '../memoDose';
import { progressionConflict } from '../progressionConflict';
import { directed, omissions, orderFor, pendingComparison, sameDose } from '../rehabOrders';
import {
  doseText, matchesRecord, priorRecords, recordProblem, sameAmount, sameMovementName, selectedRecords,
} from '../resistanceDose';
import { scheduledDateIssues } from '../scheduledDate';
import { inScope, scheduledDoseIssue } from '../scheduledDose';
import { equipmentIssues, sessionEnvironment } from '../sessionEquipment';
import { handTool, siteRule } from '../sideDose';
import { ambiguousVariant, sideInfo, sideOf } from '../sideMovement';
import { suspension, suspensionLimit, suspensionMismatch } from '../suspension';
import { differentSettings, missingSettings, setupLabel, toolKeys, unresolved } from '../tools';
import { hasResponse, responseIssues } from '../trainingResponse';
import { isoWeekday, validWeekdays, weekdayNames } from '../weekdays';
import { allowedExercise, CARDS, equipmentAvailable } from './catalog';
import {
  ambiguousIntensity, draftRequestIssues, executionTextFields, exerciseRestriction, planDirectionIssue,
  rehabIssues, rehabLimitProblem, resistanceMismatch, selectionProblem, trainingProfileIssues,
} from './constraints';
import {
  confirmedRecentSessions, confirmedResistanceDays, confirmedTraining, factReady, needsResistanceDays,
  resistanceDayQuestion, weekdayProblem,
} from './member';
import {
  differentStart, exerciseIdentity, resistanceLimitKey, resistanceTotals,
  responseLoad,
} from './resistance';
import { usableResistance } from './selection';
import {
  blockTimeReady, finitePositive, kindConflict, sessionMinutes, sessionTimeText, sessionTimingReady,
  totals, wholePositive,
} from './timing';
import type { ExerciseField, Finding, Member, Plan, Review, Session } from './types';
import { adjacentSessions, observationScheduleIssue, unusedPreferences, weekForMove, weekIncreases, weeklyResistance } from './weekly';

/** Canonical planning model. This policy checks explicit conditions; it is not clinical clearance. */
export const POLICY_VERSION = "studio-2026-12-19.106";

function policyAt(today:string) {
  return [POLICY_VERSION, edition.digest, editionState(today)].join('/');
}

export function reviewKey(member: Member, plan: Plan, bodyRevision = 0, today = seoulDate()): string {
  // Compare the complete input as well as counters: caller mistakes cannot revive stale results.
  return JSON.stringify({ policy: policyAt(today), member, plan, bodyRevision });
}

export function reviewIsCurrent(review: Review | null, member: Member, plan: Plan, bodyRevision = 0): boolean {
  const today = seoulDate();
  if (!review || review.key !== reviewKey(member, plan, bodyRevision, today) || review.policyVersion !== policyAt(today)) return false;
  const expected = evidenceRecord(planEvidence(member, plan, review.findings.some(f=>f.blocking), today));
  return JSON.stringify(review.evidence) === JSON.stringify(expected);
}

// Historical records never become live recommendations. Compare only the
// citations from a known release, using the original review date.
export function citationHistory({member,plan,review}: import('./types').FinalizedPlan) {
  if (!review.policyVersion.startsWith(POLICY_VERSION+'/'+edition.digest+'/')) return 'historical';
  const time = new Date(review.reviewedAt);
  if (!Number.isFinite(time.getTime())) return 'invalid';
  const day = seoulDate(time);
  const expected = evidenceRecord(planEvidence(member, plan, false, day));
  return review.policyVersion === policyAt(day) && JSON.stringify(review.evidence) === JSON.stringify(expected)
    ? 'matched' : 'invalid';
}

export function reviewPlan(member: Member, plan: Plan, bodyRevision = 0): Review {
  const findings: Finding[] = [];
  const add = (status: Finding["status"], blocking: boolean, title: string, detail: string, location: Partial<Finding> = {}) => {
    findings.push({ id: `finding-${findings.length + 1}`, status, blocking, title, detail, ...location });
  };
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
  const sessionIds = new Set<string>(), exerciseIds = new Set<string>();
  for (const session of plan.sessions) {
    const loc = { sessionId: session.id };
    if (days && validDate(session.date) && !days.includes(isoWeekday(session.date))) {
      const label = weekdayNames[isoWeekday(session.date)-1];
      const available = weekdayNames.filter((_,i) => days.includes(i+1)).join("·");
      add("conflict",true,"운동 가능 요일 밖", session.date + " (" + label + ") · 가능한 요일 " + available + ". 회차 날짜를 다시 선택하세요.", {...loc,planField:"schedule"});
    }
    const direction=writtenChoiceIssue(member,session.date,session.title,plan.progression);
    if(direction)add('conflict',true,'제외한 운동의 안내 확인',session.date+' · '+direction,loc);
    const titleIssue=planDirectionIssue(member,'회차 제목',session.title);
    if(titleIssue)add(titleIssue.status,true,'회원 기록의 제한 대조',session.date+' · '+titleIssue.detail,loc);
    const note=aerobicNoteIssue(notes,session);
    if (note) add(note.status,true,'메모의 유산소 제한 대조',note.detail,{...loc,exerciseId:note.exerciseId});
    if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.sourceConfirmed) {
      const issue=scheduledDoseIssue(plan,session);
      if (issue) add('conflict',true,issue.resistance?'안내와 저항운동 실행량 대조':'안내와 유산소 실행 시간 대조',issue.detail,{...loc,exerciseId:issue.exerciseId});
    }
    for(const ex of session.exercises) {
      const excluded=choiceIssue(member,session.date,ex);
      if(excluded)add('conflict',true,'제외한 운동이 포함됨',session.date+' · '+excluded,{...loc,exerciseId:ex.id});
      const block=exerciseRestriction(member,ex,session.exercises);
      if(block && note?.exerciseId!==ex.id) add(block.status,true,'회원 기록의 제한 대조',session.date+' · '+block.detail,{...loc,exerciseId:ex.id,memberField:block.memberField});
    }
    const operation=circuitFindings(member,session);
    if (operation.length) {
      const status=operation.some(i=>i.status==='unsupported')?'unsupported':operation.some(i=>i.status==='conflict')?'conflict':'unknown';
      const messages=operation.filter(i=>i.status===status).map(i=>i.message);
      add(status,true,session.date+' 그룹 순환표 확인',messages.slice(0,3).join(' / ')+
        (operation.length>3?' 외 '+(operation.length-Math.min(messages.length,3))+'건':''),{...loc,planField:'circuit'});
    }
    if (member.inventory) {
      const problem = placeIssue(member.inventory, placeAt(member.inventory, session.placeId));
      if (problem) add(problem.status,true,"회차 장소 확인",problem.message,loc);
    }
    if (member.inventory && !rehab && !profile?.familiarOnly && plan.origin==="generated" && !session.exercises.some(e=>e.purpose==="상체 밀기"))
      add("option",false,"상체 밀기가 없는 회차",session.date+" · 벽이나 해당 머신을 사용할 수 있는지, 이 회차에 해당 동작이 필요한지 확인하세요.",loc);
    if (sessionIds.has(session.id)) add("conflict", true, "세션 식별자 중복", "중복 세션을 다시 추가하세요.", loc); sessionIds.add(session.id);
    if (!validDate(session.date) || !validDate(plan.startDate) || daysBetween(plan.startDate, session.date) < 0 || daysBetween(plan.startDate, session.date) >= plan.weeks * 7) add("conflict", true, "일정이 계획 기간 밖", "세션 날짜를 계획 시작일부터 기간 마지막 날 사이로 옮기세요.", {...loc,planField:"schedule"});
    if (!session.exercises.length) add("unknown", true, "빈 세션", "운동을 추가하거나 휴식일이면 세션을 삭제하세요.", loc);
    if (finitePositive(member.minutes) && sessionTimingReady(session,rehab) && sessionMinutes(session) > member.minutes) add("conflict", true, "회당 시간 제한 초과", `휴식·전환 포함 약 ${session.exercises.some(sideOf) ? sessionTimeText(session) : sessionMinutes(session).toFixed(1)+"분"} / 확인한 상한 ${member.minutes}분. ${session.exercises.some(sideOf) ? sideTimingHint : session.exercises.some(e=>everyday(e.cardId,e.name)) ? timingHint : "반복당 3초, 운동 간 전환 30초의 추정입니다."}`, loc);
    if (compareRequest && member.preferredMinutes != null && sessionTimingReady(session) && sessionMinutes(session) > member.preferredMinutes) {
      add("option", false, "희망 시간 초과", session.date + " · 예상 " + sessionTimeText(session) + " / 희망 " + member.preferredMinutes +
        "분 이내. 조정이 필요한지 확인하세요.", loc);
    }
    if (compareRequest && profile?.startAerobicMinutes!=null && profile.aerobicCardId && forbidden(member,session.date,profile.aerobicCardId))
      add('conflict',true,'유산소 합의와 운동 조건 대조',session.date+' · 합의한 유산소 동작과 제외 기간이 겹칩니다.',{memberField:'exerciseChoices'});
    if (compareRequest && profile?.startAerobicMinutes != null && sessionTimingReady(session)) {
      const aerobic = session.exercises.filter(ex => ex.kind === "aerobic");
      if (aerobic.some(ex => ex.cardId !== profile.aerobicCardId) || Math.abs(totals([session]).aerobicMinutes - profile.startAerobicMinutes) > 1e-9)
        add("option", false, "합의한 유산소 시작 분량과 다름", session.date + " · 시작 기준 " +
          (profile.aerobicCardId === "walk" ? "걷기" : "고정식 자전거") + " " + profile.startAerobicMinutes +
          "분 / 현재 " + (aerobic.map(ex => ex.name + " " + ex.minutes + "분").join(", ") || "유산소 없음") +
          ". 의도한 변경인지 확인하세요.", loc);
    }
    if (profile?.familiarOnly && !problem && plan.origin==='generated' && !session.exercises.some(ex=>ex.kind==='resistance'))
      add('unknown',true,'확인한 저항운동이 없는 회차',session.date+' · 확인 목록에서 이 장소에 맞는 동작을 추가하세요.',loc);
    if (limits && !profileIssues.length) {
      const action = rehab ? "담당자와 재활 지시 및 상한을 다시 확인하세요." : "활동 시간을 조정하세요.";
      const aerobicMinutes = totals([session]).aerobicMinutes;
      if (limits.maxAerobicMinutes != null && aerobicMinutes > limits.maxAerobicMinutes + 1e-9) {
        add("conflict", true, "확인한 회당 유산소 시간 상한 초과",
          `유산소 ${aerobicMinutes}분 / 확인한 상한 ${limits.maxAerobicMinutes}분. ${action}`, loc);
      }
      if (limits.maxResistanceSets != null) for (const [key,count] of resistanceTotals(session.exercises)) {
        if (count <= limits.maxResistanceSets) continue;
        const exercise = session.exercises.find(ex=>ex.kind==="resistance" && resistanceLimitKey(ex)===key)!;
        add("conflict", true, "확인한 운동당 세트 상한 초과",
          `${exercise.name} ${count}세트 / 확인한 상한 ${limits.maxResistanceSets}세트.` + (rehab ? " " + action : ""),
          { ...loc, exerciseId: exercise.id });
      }
    }
    if (rehab && !pendingComparison(rehab,session)) for(const detail of omissions(rehab,session,row=>allowedExercise(row).name))
      add('conflict',true,'회차별 재활 지시 확인',detail,loc);
    const names = new Set<string>();
    const boundNames = new Set<string>();
    for (const ex of session.exercises) {
      const exLoc = { ...loc, exerciseId: ex.id };
      // Reconcile an unchanged generated cue after a history correction.
      // A hand-written intensity or a prior finalized snapshot is never rewritten.
      if (plan.origin==='generated' && validDate(session.date) && validDate(plan.startDate) && ex.intensity===goalDose(ex,plan.goal,true)?.intensity &&
          (verifiedDays==null || verifiedDays===0 || !profile?.familiarResistanceIds.includes(ex.cardId) ||
           member.goal!==plan.goal || !factReady(member.health,true) || member.restrictions.status!=='not_applicable' ||
           !!member.restrictions.value.trim() || !factReady(member.restrictions,true) ||
           weekForMove(plan,Math.floor(daysBetween(plan.startDate,session.date)/7)).selected.length>verifiedDays))
        add('unknown',true,'이전 반복 여유 안내 재확인',ex.name+' · 근력운동 일수 또는 수행 조건이 달라졌습니다. 강도를 직접 정하거나 현재 회원 정보로 초안을 다시 구성하세요.',{...exLoc,exerciseFields:['intensity']});
      if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.sourceConfirmed) {
        const conflict=reserveConflict(ex,plan.progression,session,scope=>inScope(scope,plan,session));
        if (conflict) add('conflict',true,'반복 여유 지시 대조',session.date+' · '+conflict,exLoc);
      }
      const start=compareRequest && plan.sourceConfirmed && differentStart(member,session,ex);
      const agreement=agreements.find(a=>selectedRecords(member).some(row=>row.cardId===a.cardId && matchesRecord(row,session,ex)));
      if (agreement && !sameAmount(ex,agreement.dose)) {
        add('conflict',true,agreement.name+' · 메모의 합의와 다름',
          '모든 해당 회차에 합의한 '+doseText(agreement.dose)+' · 동작과 장비, 실행량을 확인하세요.',exLoc);
      } else if (start) add('option',false,'선택한 시작량과 다름',
        '현재 '+doseText(ex)+' → 선택 '+doseText(start)+'. 이번 회차의 차이가 의도한 것이라면 그대로 두세요.',exLoc);
      if (ex.load.trim()===responseLoad && !selectedRecords(member).some(row=>
        row.response?.sameLoad && confirmedTraining(member) && matchesRecord(row,session,ex)))
        add('unknown',true,'지난 수행과 부하 대조 필요',ex.name+' · 같은 부하로 확인한 수행 기록과 시작량이 없습니다. 부하 안내를 정정하거나 초안을 다시 구성하세요.',
          {...exLoc,exerciseFields:['load']});
      const observed=ex.startBinding?.observed;
      if (observed) {
        const record=priorRecords(member,plan.startDate).find(r=>!r.start && !hasResponse(r) && matchesRecord(r,session,ex));
        if (!record || record.performedOn!==observed.performedOn || !sameAmount(ex,record.observed) ||
            observed.memberRevision!==member.revision || observed.sessionDate!==session.date || observed.sessionId!==session.id ||
            observationScheduleIssue(member,plan,session,ex) || session.circuit || ex.blockMinutes!=null ||
            daysBetween(record.performedOn,session.date)>28 || record.performedOn>session.date)
          add('unknown',true,'교체 운동의 수행 기록 재확인',ex.name+' · 적용 당시와 기록·회원 정보·회차 조건이 달라졌습니다. 운동 상세에서 분량을 직접 검토하고 기록 연결을 해제하세요.',exLoc);
      }
      if (ex.startBinding && !matchesRecord(ex.startBinding,session,ex))
        add('conflict',true,'시작량을 선택한 운동·장비와 다름','변경된 동작과 장비에 맞게 실행량과 휴식을 다시 확인하세요.',exLoc);
      const tests:ExerciseField[] = [
        ...([...executionTextFields,'equipment'] as const).filter(k=>tugMention(ex[k])),
        ...tugDoseFields.filter(k=>tugMention(ex.sideDose?.[k] ?? '')),
      ];
      if(ex.sourceQuote && tugSourceMention(ex.sourceQuote))
        add('unsupported',true,'검사와 운동 구분',tugNotice+' 주의·제한은 유지하고 이 항목을 삭제한 뒤 실제 운동만 다시 입력하세요.',exLoc);
      else if(tests.length) add('unsupported',true,'검사와 운동 구분',tugNotice,{...exLoc,exerciseFields:tests});
      if (exerciseIds.has(ex.id)) add("conflict", true, "운동 식별자 중복", "복사한 항목은 새 식별자로 추가하세요.", exLoc); exerciseIds.add(ex.id);
      if (rehab && ex.sourceQuote && !orderFor(rehab,ex)) {
        add('unknown',true,'원문과 재활 지시 대조 필요',ex.name+' · 수행할 쪽과 실행량을 확인한 뒤 허용 지시와 대조하세요.',exLoc);
        continue;
      }
      const movement = everyday(ex.cardId,ex.name);
      if (!rehab && (directed(ex.cardId) || ex.orderId)) add('unsupported',true,'재활 허용표 필요','현재 지시와 적용할 쪽을 확인하세요.',exLoc);
      const measured=sideInfo(ex);
      const variant=!movement && ambiguousVariant(ex.name);
      if (variant)
        add("unsupported",true,"동작 구분 필요",facilityLimit(variant) || (variant==='unsupported-suspension'?suspensionLimit:variant==='unsupported-impact'?impactLimit:"수행 자세·지지물·운동할 쪽을 확인한 뒤 구체적인 동작 이름을 적으세요."),{...exLoc,exerciseFields:["name"]});
      if(movement?.sideType==='cane' && assistanceConflict(ex.sideDose,ex.instructions,ex.load))
        add('conflict',true,'동반자 지원 범위 확인',assistanceMessage,{...exLoc,exerciseFields:['gait','companion']});
      const depthIssue=outsideDepth(movement?.sideType,ex.sideDose,ex.allocation?.primary?.tools?.depthCm);
      if(depthIssue) add('conflict',true,'수중 구간 재선택',depthIssue,{...exLoc,exerciseFields:['allocation','minDepth','maxDepth']});
      for(const field of ['instructions','load','equipment','position','accessPlan','gait','companion'] as const){
        const value=field==='instructions'||field==='load'||field==='equipment'?ex[field]:ex.sideDose?.[field];
        const problem=facilityConflict(movement?.sideType,value) || caneConflict(movement?.sideType,ex.allocation?.primary?.tools?.caneHand,[value]);
        if(problem) add('unsupported',true,'현장 동작 조건 확인',problem,{...exLoc,exerciseFields:[field]});
      }
      if(movement?.sideType==='dome') {
        const fields=(['purpose','intensity','adjustment'] as const).filter(k=>unsupportedDomeModel(ex[k]));
        if(fields.length) add('unsupported',true,'현장 동작 조건 확인','이 기종은 지원하지 않습니다. 등록한 모델과 안내 문구를 대조하세요.',{...exLoc,exerciseFields:fields});
      }
      const strapFields=(['instructions','load','equipment','position','strapMark','reach'] as const).filter(field=>{
        const value=field==='position'||field==='strapMark'||field==='reach'?ex.sideDose?.[field]:ex[field];
        return value && suspensionMismatch(movement?.sideType,value);
      });
      if (strapFields.length) add('unsupported',true,'서스펜션 방식 확인',suspensionLimit,{...exLoc,exerciseFields:strapFields});
      const impactFields=(['instructions','load','position'] as const).filter(field=>{
        const value=field==='position' ? ex.sideDose?.position : ex[field];
        return value && impactMismatch(movement?.sideType,value);
      });
      if (impactFields.length) add('unsupported',true,'점프·투척 방식 확인',impactCorrection,{...exLoc,exerciseFields:impactFields});
      if (measured) {
        for (const issue of measured.issues)
          add(issue.status,true,siteRule(movement?.sideType)?"현장 조건과 실행량 확인":"좌우 실행량 확인",issue.message,{...exLoc,exerciseFields:[issue.field]});
        if ([ex.sets,ex.reps,ex.minutes,ex.restSeconds,ex.blockMinutes].some(v=>v!=null))
          add("conflict",true,"기존 실행량과 좌우 입력이 겹칩니다","원문과 대조하고 수행 방식을 다시 선택하세요.",{...exLoc,exerciseFields:["mode"]});
      } else if (ex.sideDose) add("conflict",true,"좌우 실행량이 남아 있습니다","운동 이름과 실행량을 다시 확인하세요.",exLoc);
      if (movement) {
        if (rehab || member.goal==="rehab") add("unsupported",true,"재활 지원 범위 밖","일반·생활 운동은 재활 허용표로 대조할 수 없습니다.",exLoc);
        if (ex.kind!==movement.kind || movementName(ex.name)!==movementName(movement.name))
          add("conflict",true,"동작 구분 확인",movement.name+" · 운동 이름과 종류를 확인하세요. "+(movement.kind==="mobility"?"가동성·준비·정리":"저항운동"),exLoc);
        if (!measured && !blockTimeReady(ex)) add(ex.blockMinutes==null?"unknown":"conflict",true,"동작 총시간 확인",
          "이 운동으로 전환하는 시간과 준비·수행·세트 사이 휴식을 합쳐 입력하세요. 총시간은 휴식 합계보다 길어야 합니다.",{...exLoc,exerciseFields:["blockMinutes"]});
      }
      if (!movement && kindConflict(ex)) add('conflict',true,'운동 종류와 동작 불일치',
        ex.name+' · 운동 종류에 따라 시간과 세트 계산이 달라집니다. 운동 이름과 종류를 대조하고 실행량을 다시 확인하세요.',exLoc);
      const missingText = executionTextFields.filter(field => unresolved(ex[field]));
      if (missingText.length) add("unknown", true, "운동 실행 정보 부족", "", { ...exLoc, exerciseFields: missingText });
      if (ambiguousIntensity(ex.intensity)) add("unknown", true, "강도 척도 확인 필요", externalIntensity(ex.intensity) ? externalIntensityNotice : "자체 노력도는 0~10 범위와 목표값을, 백분율은 HRmax·HRR·1RM 등 기준을 명시하세요. 숫자만으로 다른 척도로 변환하지 않습니다.", { ...exLoc, exerciseFields: ["intensity"] });
      const doseFields = ex.kind === "resistance"
        ? (["sets", "reps"] as const).filter(field => !wholePositive(ex[field]))
        : (["minutes"] as const).filter(field => !finitePositive(ex[field]));
      if (!measured && doseFields.length) add("unknown", true, "실행량 확인 필요", ex.kind === "resistance" ? "세트와 반복은 1 이상의 정수로 입력하세요." : "운동 시간은 0보다 커야 합니다.", { ...exLoc, exerciseFields: doseFields });
      if (!measured && (ex.restSeconds === null || !Number.isFinite(ex.restSeconds) || ex.restSeconds < 0)) add("unknown", true, "휴식 시간 확인 필요", "휴식이 없으면 0, 미확인이면 빈 값으로 구분하세요.", { ...exLoc, exerciseFields: ["restSeconds"] });
      if (unresolved(ex.equipment)) add("unknown", true, "장비 확인 필요", "", { ...exLoc, exerciseFields: ["equipment"] });
      else if (!member.inventory && !equipmentAvailable(member, ex.equipment)) add("conflict", true, "확인한 장비와 불일치", `${ex.equipment} 장비를 확인하거나 다른 운동과 비교하세요.`, { ...exLoc, exerciseFields: ["equipment"] });
      if (ex.equipment.trim()) for (const problem of equipmentIssues(member,session,ex))
        add(problem.status, true, "회차 장비 확인", problem.message, {...exLoc, exerciseFields:[member.inventory ? problem.target ?? "allocation" : "equipment"]});
      const card = CARDS.find(c => c.id === ex.cardId) ?? CARDS.find(c => c.name === ex.name.trim());
      const label=ex.name.normalize('NFKC').replace(/\s/g,'').match(/^([^()]+)\(([^()]+)\)$/);
      const named=label && CARDS.find(c=>c.kind==='resistance' && sameMovementName(label[1],c));
      const equipmentLabel=label && (label[2]==='벽'?'벽':CARDS.find(c=>c.equipment.replace(/\s/g,'')===label[2])?.equipment);
      const expected=named?.id==='wall-push' && equipmentLabel==='벽'?'맨몸':equipmentLabel;
      if (named && expected && ex.equipment && expected!==ex.equipment)
        add('conflict',true,'운동명과 장비 표기 대조',ex.name+' · 선택한 장비는 '+ex.equipment+'입니다. 운동명과 장비를 대조하세요.',
          {...exLoc,exerciseFields:['name','equipment']});
      if (profile?.familiarOnly && !problem) {
        const mismatch = resistanceMismatch(ex,profile.familiarResistanceIds);
        if (mismatch==='unknown')
          add('unknown',true,'저항운동 이름 대조 필요',ex.name+' · 확인한 동작의 이름과 장비를 대조하세요.',{...exLoc,exerciseFields:['name']});
        if (mismatch==='conflict')
          add('conflict',true,'확인한 저항운동과 불일치',ex.name+' · 회원 정보에서 확인한 동작과 종류·장비가 일치해야 합니다.',exLoc);
      }
      if (card && (member.inventory || toolKeys(card.equipment).length || toolKeys(ex.equipment).length) && ex.equipment !== card.equipment)
        add("conflict", true, "운동 카드의 필요 장비와 다름", `${card.name}에는 ${card.equipment} 장비가 필요합니다.`, { ...exLoc, exerciseFields: ["equipment"] });
      const missing = missingSettings(ex.equipment, ex.tools);
      const mismatch = differentSettings(ex.equipment, ex.tools, member.tools);
      if (missing.length && !facility(movement?.sideType) && !suspension(movement?.sideType)) add("unknown", true, "사용할 장비 설정 확인", "장비 조건은 원문 또는 현장에서 확인하세요. 높이와 중량은 양수로 입력하세요.", { ...exLoc, exerciseFields: missing });
      else if (!member.inventory && mismatch.length && equipmentAvailable(member, ex.equipment)) {
        const current = setupLabel(ex.equipment, member.tools);
        add(current ? "conflict" : "unknown", true, current ? "사용 가능한 설정과 다름" : "회원의 장비 설정 확인 필요",
          current ? `회원 환경은 ${current}입니다. 실제 사용할 설정을 대조하세요.` : "회원 정보에서 사용할 장비의 설정을 입력하고 기본 정보·환경을 확인하세요.",
          current ? { ...exLoc, exerciseFields: mismatch } : { memberField: "equipment" });
      }
      const identity = rehab ? ex.orderId || ex.cardId || ex.name :
        handTool(movement?.sideType) ? movement!.id+':'+ex.sideDose?.mode : exerciseIdentity(ex);
      if (agreement && boundNames.has(identity)) add('conflict',true,'합의한 운동의 중복',
        agreement.name+' · 회차별 합의량을 넘지 않도록 한 항목으로 합치세요.',exLoc);
      else if (names.has(identity)) add(rehab ? "conflict" : "option", !!rehab, "세션 안 같은 운동 반복", rehab ? "허용 운동을 여러 항목으로 나누면 확인한 세션 용량을 초과할 수 있습니다. 하나의 항목으로 합쳐 확인한 범위에서 구성하세요." : "의도한 구성인지 확인하세요. 중복 자체를 위험이나 오류로 단정하지 않습니다.", exLoc);
      names.add(identity);
      if (agreement) boundNames.add(identity);
      if (rehab) {
        const allowed = orderFor(rehab,ex);
        if (!allowed) add("conflict", true, "확인된 허용 운동 밖", ex.name+" · 운동과 수행할 쪽을 허용 지시와 대조한 뒤 수정하세요.", exLoc);
        else {
          const expected = allowedExercise(allowed);
          if (!sameDose(ex.sideDose,expected.sideDose) || differentSettings(expected.equipment, ex.tools, expected.tools).length || ex.kind !== expected.kind || ex.name !== expected.name || ex.equipment !== expected.equipment || ex.purpose !== expected.purpose ||
            (ex.sets ?? 0) < (allowed.minSets ?? expected.sets ?? 0) || (ex.sets ?? 0) > (allowed.maxSets ?? expected.sets ?? 0) || (ex.reps ?? 0) < (allowed.minReps ?? expected.reps ?? 0) || (ex.reps ?? 0) > (allowed.maxReps ?? expected.reps ?? 0) ||
            (ex.minutes ?? 0) < (allowed.minMinutes ?? expected.minutes ?? 0) || (ex.minutes ?? 0) > (allowed.maxMinutes ?? expected.minutes ?? 0) || ex.intensity !== expected.intensity || ex.instructions !== expected.instructions ||
            ex.load !== expected.load || ex.adjustment !== expected.adjustment || ex.restSeconds !== expected.restSeconds) {
            add("conflict", true, "확인된 허용 용량·방법과 다름", "강도·척도·가동 범위·휴식·부하는 확인값을 유지하고 실행량 상한을 넘지 않아야 합니다. 명시 하한·상한이 없으면 확인한 실행량 그대로 유지합니다. 변경 허용은 담당자에게 다시 확인하세요.", exLoc);
          }
        }
      }
    }
  }
  for (const {left,right,gap,overlap} of adjacentSessions(plan)) {
    if (gap<=1 && overlap) add('option',false,'인접 회차의 반복 구성 확인',
      left.date+' ~ '+right.date+' · 날짜 간격 '+gap+'일 · 공통 '+overlap+
      '. 실제 수행 시각과 회복 상태를 확인하세요.',{sessionId:right.id});
  }
  let priorWeek:Session[]=[];
  if (validDate(plan.startDate)) for (let week = 0; week < plan.weeks; week++) {
    const sessions = plan.sessions.filter((session) => { const day = daysBetween(plan.startDate, session.date); return day >= week * 7 && day < (week + 1) * 7; });
    if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.sourceConfirmed) {
      const changes=weekIncreases(priorWeek,sessions,member.inventory);
      if (changes) add('option',false,(week+1)+changes.title,
        changes.detail+'\n전주 수행 여부·노력도·회복·불편을 확인한 뒤 유지하거나 조정하세요.',
        {sessionId:changes.sessionId});
      if (sessions.length && (plan.goal==='strength' || plan.goal==='hypertrophy')) {
        const current=weeklyResistance(sessions);
        const missing=weeklyResistance(priorWeek).patterns.filter(p=>!current.patterns.includes(p));
        if (!current.any || missing.length) add('option',false,(week+1)+'주 저항운동 구성 확인',
          (current.any?'전주에 있던 목적이 이번 주에 없습니다 · '+missing.join(', ')+'.':'이번 주 회차에 저항운동이 없습니다.')+
          ' 목표와 회복 계획에 따른 구성인지 확인하세요.',{sessionId:sessions[0].id});
      }
      priorWeek=sessions;
    }
    if (wholePositive(member.daysPerWeek) && sessions.length > member.daysPerWeek) add("conflict", true, `${week + 1}주 횟수 제한 초과`, `${sessions.length}회 / 확인한 상한 ${member.daysPerWeek}회. 같은 날 여러 세션도 각각 계산합니다.`, {sessionId:sessions[0]?.id});
    if (rehab && wholePositive(rehab.maxSessionsPerWeek) && sessions.length > rehab.maxSessionsPerWeek) add("conflict", true, `${week + 1}주 재활 허용 횟수 초과`, `${sessions.length}회 / 담당자가 확인한 상한 ${rehab.maxSessionsPerWeek}회.`, {sessionId:sessions[0]?.id});
    if (rehab?.sessionsPerWeek!=null && sessions.length!==rehab.sessionsPerWeek)
      add('conflict',true,(week+1)+'주 재활 지시 횟수 불일치',sessions.length+'회 / 지시 '+rehab.sessionsPerWeek+'회. 누락·중복된 회차를 확인하세요.',{sessionId:sessions[0]?.id,planField:sessions.length?undefined:'schedule'});
    if (rehab?.sessionsPerWeek!=null) {
      const seen=new Set<string>();
      for (const session of sessions) {
        if (seen.has(session.date)) add('unsupported',true,'같은 날 여러 재활 회차',
          session.date+' · 주당 횟수를 지정한 지시는 서로 다른 날에 한 회차씩 구성하세요.',
          {sessionId:session.id,planField:'schedule'});
        seen.add(session.date);
      }
    }
    if (rehab && !sessions.length && rehab.sessionsPerWeek==null) add('unknown',true,(week+1)+'주 재활 일정 확인','빈 주는 자동으로 휴식 주로 처리할 수 없습니다.',{planField:'schedule'});
    if (sessions.length === 0 && !rehab) add("option", false, `${week + 1}주는 휴식 주`, "전체 기간 중 세션이 없는 구간입니다. 의도한 휴식 주인지 확인하세요.");
    const recent=confirmedRecentSessions(member);
    const resistanceDays=confirmedResistanceDays(member);
    const plannedDays=new Set(sessions.filter(s=>s.exercises.some(e=>e.kind==='resistance')).map(s=>s.date)).size;
    if (resistanceDays!=null && plannedDays>resistanceDays) {
      add('option',false,(week+1)+'주 근력운동 일수 증가',
        '최근 근력운동 '+resistanceDays+'일 → 계획 '+plannedDays+'일. 빈도와 회복 반응을 함께 대조하세요.',
        {memberField:'recentSessions'});
    }
    if (recent!=null && sessions.length>recent) {
      add('option',false,(week+1)+'주 최근 운동 횟수보다 많음',
        '최근 7일 '+recent+'회 → 계획 '+sessions.length+'회. 희망 횟수와 회차 사이 수행 반응을 확인하세요.',
        {sessionId:sessions[0].id,planField:'schedule'});
    }
    if (compareRequest && member.preferredDaysPerWeek != null) {
      if (sessions.length !== member.preferredDaysPerWeek) add("option", false, (week + 1) + "주 희망 횟수와 다름",
        sessions.length + "회 / 희망 " + member.preferredDaysPerWeek + "회. 의도한 변경인지 확인하세요.", {planField:"schedule"});
    } else if (recent==null && !rehab && member.goal!=='rehab' && sessions.length && sessions.length < Math.min(member.daysPerWeek ?? 0, days?.length ?? 7)) add("option", false, `${week + 1}주 활동 횟수 확인`, "가능한 횟수보다 적게 구성했습니다. 목표와 지속 가능성을 검토하세요.");
  }
  if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.origin==='generated' && plan.sessions.length) {
    if (!pendingChoice && confirmedTraining(member) && validDate(plan.startDate) && Number.isInteger(plan.weeks) &&
        plan.weeks>=1 && plan.weeks<=8 && member.exerciseChoices?.length) {
      const unused=unusedPreferences(member,plan);
      if (unused.length) add('option',false,'선호 운동 미배정',unused.join('\n')+
        '\n선호는 필수 조건이 아닙니다. 합의한 분량과 가능한 시간, 장비를 대조하세요.',{memberField:'exerciseChoices'});
    }
    const {patterns}=weeklyResistance(plan.sessions);
    const gaps=['상체 당기기','상체 밀기','하체 운동'].filter(p=>!patterns.includes(p));
    if(gaps.length) add('option',false,gaps.join('·')+(gaps.at(-1)==='하체 운동'?'은':'는')+' 현재 초안에 없음',
      '기간 전체에서 확인하지 못한 운동 목적입니다. 의도한 구성인지 확인하고, 추가할 때는 가능한 동작과 장비, 시간, 회복 상태를 먼저 대조하세요.');
  }
  if (member.goal === "body_composition") add("option", false, "체성분 재확인", "확인된 측정일·조건이 있는 수치만 비교합니다. 체성분만으로 부하·통증 원인·기능·재활 단계를 정하지 않습니다.");
  if (!findings.some((finding) => finding.blocking)) add("clear", false, "확인한 명시 조건에서 충돌 없음", "계산·일정·실행 항목·입력 제한을 검사했습니다. 추천 품질·개별 적합성·임상 안전성 검증이 아닙니다.");
  const now = new Date(), today = seoulDate(now);
  const evidence = evidenceRecord(planEvidence(member, plan, findings.some(f=>f.blocking), today));
  return { key: reviewKey(member, plan, bodyRevision, today), policyVersion: policyAt(today),
    reviewedAt: now.toISOString(), findings, evidence };
}
