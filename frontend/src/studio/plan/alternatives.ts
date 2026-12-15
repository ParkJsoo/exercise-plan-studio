import { aerobicNoteIssue, aerobicNotes } from '../aerobicNotes';
import { addDays, daysBetween, validDate } from '../dates';
import { createEntryId } from '../entryId';
import { comparable, everyday } from '../everyday';
import { choiceIssue, choiceProblem, preference, writtenChoiceIssue } from '../exerciseChoicesModel';
import { allocationLabel } from '../inventory';
import { memoChecks } from '../memoDose';
import { orderFor } from '../rehabOrders';
import { doseText, matchesRecord, selectedRecords } from '../resistanceDose';
import { assignStock, equipmentIssues, sessionEnvironment } from '../sessionEquipment';
import { secondsLabel } from '../sideDose';
import { sideInfo, sideOf } from '../sideMovement';
import { setupLabel, toolKeys } from '../tools';
import { responseIssues } from '../trainingResponse';
import { isoWeekday } from '../weekdays';
import { aerobicExtension } from './aerobic';
import { allowedExercise, CARDS, equipmentAvailable, makeExercise, setupMatches } from './catalog';
import {
  draftRequestIssues, exerciseRestriction, planDirectionIssue, rehabIssues, rehabLimitProblem,
  resistanceMismatch, selectionProblem, trainingProfileIssues,
} from './constraints';
import { editPlan } from './edit';
import { confirmedTraining, factReady, weekdayProblem } from './member';
import { compareObservation, namedMovement, replacementLimit, startChange } from './replace';
import { exerciseIdentity } from './resistance';
import { reviewKey, reviewPlan } from './review';
import { draftPriority } from './priority';
import { representsCard, usableResistance } from './selection';
import { shorteningLimit, shortenSession } from './shorten';
import { finitePositive, kindConflict, sessionMinutes, sessionTimeText, sessionTimingReady, totals } from './timing';
import type { Alternative, AlternativeObjective, AlternativeRequest, Exercise, Finding, Member, ObservedOption, Plan, Session } from './types';
import { adjustedWeekDates, changedIntervals, weekForMove } from './weekly';

// Explain only a demonstrable constraint. No assumption about an exercise's suitability.
export function alternativeObstacle(member: Member, plan: Plan, request: AlternativeRequest): string {
  const pending=choiceProblem(member);
  if(pending)return pending;
  if (memoChecks(member).some(c=>c.status!=='linked')) return '회원 정보의 메모에서 읽지 못한 합의나 시작량을 먼저 대조하세요.';
  const recordIssue=draftRequestIssues(member,plan.startDate).find(i=>i.memberField==='resistanceRecords');
  if(recordIssue)return recordIssue.detail;
  const limitIssue=rehabLimitProblem(member);
  if(limitIssue)return limitIssue;
  const notes=aerobicNotes(member);
  const progressionIssue=planDirectionIssue(member,'진행 조건',plan.progression);
  if(progressionIssue)return progressionIssue.detail;
  for (const session of plan.sessions) {
    const titleIssue=planDirectionIssue(member,'회차 제목',session.title);
    if(titleIssue)return titleIssue.detail;
    const issue=aerobicNoteIssue(notes,session);
    if (issue) return issue.detail;
    for (const ex of session.exercises) {
      if (kindConflict(ex)) return ex.name+' · 운동 이름과 종류를 대조하고 실행량을 다시 확인하세요.';
      const block=exerciseRestriction(member,ex,session.exercises);
      if(block) return block.detail;
    }
  }
  if (request.scope==='exercise' && (request.objective==='replace_exercise' || !request.objective)) {
    const reasons:string[]=[];
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    const ex=session?.exercises.find(e=>e.id===request.exerciseId);
    if (session && ex && member.rehab) {
      const missing=rehabIssues(member.rehab);
      if(missing.length) return '재활 허용표 확인 · '+missing.join(' · ');
      const order=orderFor(member.rehab,ex);
      if(!order) return ex.name+' · 허용표의 동작과 수행량을 먼저 대조하세요.';
      if(order.role!=='choice') return ex.name+' · 재활 운동 자동 교체는 같은 택일 묶음 안에서만 가능합니다.';
    }
    if (session && ex && !member.rehab && member.goal!=='rehab') {
      if (!ex.purpose.trim()) return '교체할 운동의 운동 목적을 먼저 입력하세요.';
      const limit=selectionProblem(member) || replacementLimit(member,plan,session,ex);
      if (limit) return limit;
    }
    if (session && request.targetEquipment && !equipmentAvailable(member.inventory ? sessionEnvironment(member,session) : member,request.targetEquipment))
      return '이 회차에서 사용할 수 있는 장비에 '+request.targetEquipment+'이(가) 없습니다. 회원의 장비와 장소를 확인하세요.';
    const choices=buildAlternatives(member,plan,request,0,reasons);
    if(!choices.length && !reasons.length && member.rehab && ex) {
      const group=orderFor(member.rehab,ex)?.group;
      return '택일 묶음 ‘'+group+'’에서 현재 조건을 충족하는 교체 후보를 찾지 못했습니다. 수행 방향·장비·제한과 회차 시간을 대조하세요.';
    }
    return [...new Set(reasons)].join(' ');
  }
  if (request.objective==='extend_aerobic') {
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    if (!session) return '늘릴 회차를 다시 선택하세요.';
    const result=aerobicExtension(member,plan,session,request);
    return typeof result==='string'?result:'회차의 장비·운동 목록과 검토 의견의 충돌을 먼저 확인하세요.';
  }
  if (request.objective==='use_start') {
    const result=startChange(member,plan,request);
    return typeof result==='string' ? result : '확인한 수행 정보와 계획의 제한을 다시 대조하세요.';
  }
  if (request.objective==='shorten_session' || (!request.objective && request.scope==='session')) {
    if (!plan.sourceConfirmed) return '원문과 일정·실행량을 먼저 대조하세요.';
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    if (!session || !sessionTimingReady(session,member.rehab)) return '세션 시간과 휴식을 확인하세요.';
    const before=totals([session]);
    const limit=shorteningLimit(member,before.minutes,request.targetMinutes);
    const floor=request.minAerobicMinutes ?? 0;
    if (floor>before.aerobicMinutes+1e-9) return '유지할 최소 '+floor+'분이 현재 유산소 '+before.aerobicMinutes+'분을 넘습니다. 최소 시간을 다시 정하세요.';
    const keep=request.keepVolume==='aerobic'?before.aerobicMinutes:floor;
    if (keep>0 && keep>=limit) return '유산소만 '+keep+'분을 유지하면 목표 상한 '+limit+'분 안에 나머지 시간을 담을 수 없습니다. 목표 시간이나 유지할 분량을 조정하세요.';
    if (limit>=before.minutes) return '단축 목표를 현재 회차 시간보다 짧게 정하세요.';
    if (plan.sourceConfirmed && finitePositive(limit) && Number.isFinite(floor) && floor>=0) {
      const trial=structuredClone(session);
      shortenSession(plan,trial,member,limit,floor,request.keepVolume);
      const remaining=sessionMinutes(trial);
      if (remaining>limit+1e-9) {
        const show=(n:number)=>n<1/60?'1초 미만':secondsLabel(Math.round(n*60));
        const lifts=session.exercises.filter(ex=>ex.kind==='resistance');
        if (lifts.length && lifts.every(ex=>ex.sets===1 && !sideOf(ex)) && !session.exercises.some(ex=>ex.kind==='aerobic'))
          return '저항운동이 모두 1세트이고 유산소 운동이 없어 자동으로 줄일 분량이 없습니다. 현재 '+show(remaining)+
            '로 목표 '+show(limit)+'보다 '+show(remaining-limit)+' 깁니다. 회차 구성과 목표 시간을 직접 검토하세요.';
        return '현재 조건으로 줄여도 '+show(remaining)+'입니다. 목표 '+show(limit)+'보다 '+show(remaining-limit)+' 깁니다. 목표 시간을 늘리거나 유지할 분량을 다시 확인하세요.';
      }
    }
    return '목표 시간을 늘리거나 유지할 분량과 최소 유산소 시간을 다시 확인하세요.';
  }
  if (request.objective==='redistribute_week' || request.objective==='reschedule_week' || (!request.objective && request.scope==='week')) {
    if (!validDate(plan.startDate) || request.week==null || !Number.isInteger(request.week) || request.week<0 || request.week>=plan.weeks)
      return '세션 날짜를 계획 기간 안으로 정한 뒤 다시 비교하세요.';
    const {start,selected}=weekForMove(plan,request.week);
    if (!selected.length) return '이 주에 옮길 회차가 없습니다.';
    const flexible=!member.rehab && member.goal!=='rehab' && plan.goal!=='rehab';
    const days=member.availableWeekdays;
    const first=request.targetFirstDate;
    const issue=weekdayProblem(member);
    if (issue) return issue;
    const fullWeek=days && new Set(selected.map(s=>s.date)).size===days.length &&
      selected.every(s=>days.includes(isoWeekday(s.date)));
    if (request.objective==='redistribute_week') {
      if (!flexible) return '재활 계획은 담당자가 확인한 일정과 간격을 대조하세요.';
      if (!plan.sourceConfirmed) return '원문과 일정·실행량을 먼저 대조하세요.';
      if (!days) return '회원 정보에서 운동 가능 요일을 먼저 선택하세요.';
      if (selected.length<2) return '회차가 한 번뿐입니다. 간격을 유지하는 날짜 이동을 선택하세요.';
      if (plan.sessions.some(s=>!validDate(s.date)) || new Set(selected.map(s=>s.date)).size!==selected.length)
        return '회차 날짜를 확인하세요. 간격 조정은 하루에 한 회차씩 있는 주에서 비교합니다.';
      if (first && (!validDate(first) || first<start || first>addDays(start,6) || !days.includes(isoWeekday(first))))
        return '첫 운동일을 이번 주의 운동 가능 요일로 정하세요.';
      if (!adjustedWeekDates(plan,start,selected,days,first).length) {
        if (fullWeek)
          return '가능한 요일을 모두 사용하고 있어 회차 순서를 유지하면 다른 배치가 없습니다.';
        return '새 연속 운동일 없이 간격을 바꿀 수 없습니다. 첫 운동일과 앞뒤 주 일정을 확인하세요.';
      }
      return '회차별 장비 사용일, 날짜별 운동 제한과 검토 의견을 확인하세요.';
    }
    const last=addDays(start,6-daysBetween(selected[0].date,selected[selected.length-1].date));
    const possible=Array.from({length:daysBetween(start,last)+1},(_,i)=>addDays(start,i))
      .filter(date=>date!==selected[0].date && (!days || selected.every(s=>days.includes(isoWeekday(addDays(date,daysBetween(selected[0].date,s.date)))))));
    if (!possible.length) {
      if (fullWeek) return '가능한 요일을 모두 사용하고 있어 함께 옮길 수 없습니다. 일정을 다시 확인하고 회차별 날짜를 직접 조정하세요.';
      return '이번 주에는 간격과 가능 요일을 유지해 옮길 수 없습니다. 제한을 확인하고 회차별 날짜를 직접 조정하세요.';
    }
    if (first && validDate(first)) {
      const shift=daysBetween(selected[0].date,first);
      const dates=' 날짜·요일 기준 첫 운동일 후보는 '+possible.map(date=>date.replaceAll('-','‑')).join(', ')+'입니다.';
      if (!shift) return '기존 첫 운동일과 같습니다.'+dates;
      if (first<start || first>last) return '함께 옮기면 같은 주를 벗어납니다.'+dates;
      const blocked=selected.map(s=>addDays(s.date,shift)).find(date=>member.availableWeekdays && !member.availableWeekdays.includes(isoWeekday(date)));
      if (blocked) return '함께 이동하는 '+blocked+'은 운동 가능 요일이 아닙니다.'+dates;
    }
  }
  return '';
}

// Keep a different criterion separate until the professional explicitly selects it.
// A custom goal has no automatic translation to the new criterion.
export function compareAlternatives(member:Member,plan:Plan,request:AlternativeRequest,bodyRevision:number,spacingGoal?:string):
  {options:Alternative[]; spacing?:{request:AlternativeRequest;options:Alternative[]}} {
  const options=proposeAlternatives(member,plan,request,bodyRevision);
  if (options.length || request.scope!=='week' || request.objective!=='reschedule_week' ||
      !request.goal.trim() || !spacingGoal || !member.availableWeekdays?.length) return {options};
  const retry:AlternativeRequest={...request,objective:'redistribute_week',goal:spacingGoal};
  const adjusted=proposeAlternatives(member,plan,retry,bodyRevision);
  return adjusted.length ? {options,spacing:{request:retry,options:adjusted}} : {options};
}

export function proposeAlternatives(member: Member, plan: Plan, request: AlternativeRequest, bodyRevision = 0): Alternative[] {
  return buildAlternatives(member,plan,request,bodyRevision);
}

function buildAlternatives(member:Member,plan:Plan,request:AlternativeRequest,bodyRevision:number,reasons?:string[]):Alternative[] {
  if (choiceProblem(member) || (member.exerciseChoices?.length && !confirmedTraining(member)) ||
      plan.sessions.some(s=>s.exercises.some(kindConflict))) return [];
  if (!request.reason.trim() || !request.goal.trim()) return [];
  const expectedObjective: Record<AlternativeRequest["scope"], AlternativeObjective> = { exercise: "replace_exercise", session: "shorten_session", week: "reschedule_week" };
  const objective = request.objective ?? expectedObjective[request.scope];
  const extending = request.scope === "session" && objective === "extend_aerobic";
  const useStart = request.scope === "exercise" && objective === "use_start";
  const adjustWeek = request.scope === "week" && objective === "redistribute_week";
  if (adjustWeek && (!plan.sourceConfirmed || member.rehab || member.goal==='rehab' || plan.goal==='rehab')) return [];
  if (!extending && !useStart && !adjustWeek && objective !== expectedObjective[request.scope]) return [];
  const { targetEquipment, targetFirstDate, minAerobicMinutes, maxAddedAerobicMinutes, targetMinutes: requestedMinutes } = request;
  if (requestedMinutes !== undefined && (request.scope !== "session" || !finitePositive(requestedMinutes))) return [];
  if (!extending && (maxAddedAerobicMinutes !== undefined || request.aerobicConfirmationKey!==undefined)) return [];
  if (request.keepVolume !== undefined && (objective !== "shorten_session" || !["sets", "aerobic"].includes(request.keepVolume))) return [];
  if (minAerobicMinutes !== undefined && (objective !== "shorten_session" || !finitePositive(minAerobicMinutes))) return [];
  if (targetEquipment !== undefined && (objective !== "replace_exercise" || (!member.inventory && !equipmentAvailable(member, targetEquipment)))) return [];
  if (targetFirstDate !== undefined && ((objective !== "reschedule_week" && !adjustWeek) || !validDate(targetFirstDate))) return [];
  const restricted = member.rehab !== null || member.goal === "rehab";
  if (restricted && (!member.rehab || rehabIssues(member.rehab).length)) return [];
  if (selectionProblem(member) || rehabLimitProblem(member)) return [];
  if (draftRequestIssues(member,plan.startDate).some(issue=>issue.memberField==='memoDose' || selectedRecords(member).length>0)) return [];
  const only = !restricted && member.trainingProfile?.familiarOnly ? member.trainingProfile.familiarResistanceIds : undefined;
  const outsideSelection = (slot: Session) => only && (
    slot.exercises.some(ex=>resistanceMismatch(ex,only) ||
      (!member.inventory && (!equipmentAvailable(member,ex.equipment) || !setupMatches(member,ex)))) ||
    (plan.origin==='generated' && !slot.exercises.some(ex=>ex.kind==='resistance')));
  const proposals: Alternative[] = [];
  const notes=aerobicNotes(member);
  const moving = new Set<string>();
  const baseKey = reviewKey(member, plan, bodyRevision);
  let priorConflicts: Set<string> | undefined;
  const push = (title: string, changed: string, tradeoff: string, candidate: Plan, observation?:ObservedOption) => {
    if (planDirectionIssue(member,'진행 조건',candidate.progression) ||
        candidate.sessions.some(session=>planDirectionIssue(member,'회차 제목',session.title) ||
          aerobicNoteIssue(notes,session) || session.exercises.some(ex=>exerciseRestriction(member,ex,session.exercises)))) return;
    // A single-exercise correction may leave other start mismatches to edit.
    // The conflict check below also requires each remaining mismatch to predate it.
    if (responseIssues(member,candidate).some(issue=>
      !useStart || !issue.mismatch || (issue.mismatch.sessionId===request.sessionId && issue.mismatch.exerciseId===request.exerciseId))) return;
    // Preserve unrelated unresolved findings so users can fix multiple sessions one at a time.
    const signature = (finding: Finding) => JSON.stringify([finding.title, finding.detail, finding.memberField, finding.sessionId, finding.exerciseId]);
    const before = priorConflicts ??= new Set(reviewPlan(member, plan, bodyRevision).findings.filter((finding) => finding.status === "conflict").map(signature));
    const reviewed = reviewPlan(member, candidate, bodyRevision).findings;
    if (reviewed.some(f=>f.status==='unsupported' && f.blocking && f.sessionId && moving.has(f.sessionId))) return;
    const conflicts = reviewed.filter((finding) => finding.status === "conflict");
    const blockingConflict=conflicts.find((finding) => !before.has(signature(finding)) ||
      (finding.sessionId && moving.has(finding.sessionId)) ||
      ((objective === "shorten_session" || (restricted && objective === "replace_exercise")) &&
        finding.sessionId === request.sessionId));
    if (blockingConflict) {
      if(restricted) reasons?.push(blockingConflict.detail);
      return;
    }
    if (conflicts.length) tradeoff += ` ${conflicts.every(f=>f.sessionId) ? "대상 밖 " : ""}기존 충돌 ${conflicts.length}건이 남아 있으며 확정 전에 해결해야 합니다.`;
    const preserved = useStart ? "동작·장비·강도와 수행 조건, 다른 운동과 회차"
      : extending ? "운동 종류·순서, 저항운동의 세트·횟수, 강도·휴식, 다른 회차"
      : request.scope === "exercise" ? "선택 운동의 움직임 목적과 대상 밖 세션"
      : request.scope === "session" ? "운동 종류·순서, 세트 사이 휴식 간격, 다른 회차" + (minAerobicMinutes === undefined ? "" : ` · 유산소 최소 ${minAerobicMinutes}분`)
      : adjustWeek ? "회차 순서·운동 종류·실행량과 다른 주 일정"
      : "운동 종류·실행량·이동한 주 안의 간격과 다른 주 일정";
    proposals.push({ id: createEntryId(), baseKey, scope: request.scope, title, reason: request.reason, objective, ...(request.targetMinutes === undefined ? {} : { targetMinutes: request.targetMinutes }), requestedGoal: request.goal, preserved, changed, tradeoff, ...(observation?{observation}:{}), plan: candidate });
  };
  const session = plan.sessions.find((item) => item.id === request.sessionId);
  const env = session ? sessionEnvironment(member,session) : member;
  if (request.scope === "session" && session &&
      (outsideSelection(session) || session.exercises.some(ex=>equipmentIssues(member,session,ex).length))) return [];
  if (request.scope === "exercise" && session) {
    const exercise = session.exercises.find((item) => item.id === request.exerciseId);
    if (!exercise) return [];
    if (useStart) {
      const next=startChange(member,plan,request);
      if (typeof next==='string') return [];
      const after=next.sessions.find(s=>s.id===session.id)!;
      const over=member.preferredMinutes!=null && sessionMinutes(after)>member.preferredMinutes;
      push(exercise.name+' · 선택한 시작량 반영','이 회차의 세트·반복·휴식만 선택한 값으로 맞춥니다.',
        (over?'희망 시간 '+member.preferredMinutes+'분을 넘습니다. ':'')+
        '기존 분량을 다르게 정한 이유와 수행 반응을 확인하세요.'+
        (!next.sourceConfirmed?' 적용 후 원문을 다시 대조하세요.':''),next);
      return proposals;
    }
    if (!restricted && replacementLimit(member,plan,session,exercise)) return [];
    const previousMovement = everyday(exercise.cardId,exercise.name);
    const from=restricted ? orderFor(member.rehab!,exercise) : undefined;
    if (restricted && from?.role!=='choice') return [];
    const candidates = restricted ? member.rehab!.allowed.filter(row=>row.role==='choice' &&
      row.group?.trim()===from!.group?.trim() && row.sideDose?.mode===from!.sideDose?.mode).map(allowedExercise)
      : CARDS.filter(card => card.kind === exercise.kind && card.purpose === exercise.purpose &&
        !session.exercises.some(e=>namedMovement(e,card)) && comparable(exerciseIdentity(exercise),card.id)).map(card => ({
        ...makeExercise(card.id, env.tools), sets: exercise.sets, reps: exercise.reps, minutes: exercise.minutes, restSeconds: exercise.restSeconds,
      }));
    if (reasons && only && exercise.kind==='resistance' && !candidates.some(c=>only.includes(c.cardId)))
      reasons.push('수행 확인 목록에서 이번 회차의 ‘'+exercise.purpose+'’ 동작과 바꿀 운동을 찾지 못했습니다. 기존 동작과 확인 기록을 대조하세요.');
    const missingEquipment=new Set<string>();
    for (const raw of candidates) {
      if (!restricted && (exerciseIdentity(exercise)===raw.cardId ||
        session.exercises.some(e=>e.id!==exercise.id && exerciseIdentity(e)===raw.cardId))) continue;
      if (targetEquipment!==undefined && raw.equipment!==targetEquipment) continue;
      if (reasons && restricted && raw.cardId!==exercise.cardId) {
        const issue=exerciseRestriction(member,raw);
        if(issue){reasons.push(issue.detail);continue;}
      }
      const excluded=choiceIssue(member,session.date,raw);
      if(excluded){reasons?.push(excluded);continue;}
      if (only && raw.kind==='resistance' && !only.includes(raw.cardId)) continue;
      if (reasons && !restricted && !member.inventory) {
        if (everyday(raw.cardId)) reasons.push(raw.name+' · 장소별 장비 관리에서 사용 조건을 확인하세요.');
        else if (!equipmentAvailable(member,raw.equipment)) missingEquipment.add(raw.equipment);
        else if (!equipmentAvailable(env,raw.equipment)) reasons.push(...equipmentIssues(member,session,raw).map(i=>i.message));
      }
      if (only && raw.kind==='resistance' && !usableResistance(env,{id:raw.cardId,equipment:raw.equipment})) continue;
      const candidate = assignStock(member,session,raw,restricted);
      if (member.inventory ? (candidate.equipment !== "맨몸" && !candidate.allocation?.primary) :
          !equipmentAvailable(env, candidate.equipment) || !setupMatches(env, candidate)) continue;
      const movement = everyday(candidate.cardId);
      // The new movement can be discussed before the person-specific checks, never confirmed.
      if (equipmentIssues(member,session,candidate).some(p=>restricted || p.status==="conflict" ||
          (movement ? p.target!=="conditions" && p.target!=="grip" : p.target!=="quantity"))) continue;
      if (candidate.cardId === exercise.cardId || candidate.purpose !== exercise.purpose ||
          (restricted && [candidate.cardId, exercise.cardId].includes("step-up"))) continue;
      const replacement = { ...candidate, id: exercise.id, sourceQuote:exercise.sourceQuote };
      const starts=selectedRecords(member);
      const agreed=starts.find(row=>matchesRecord(row,session,replacement));
      if (agreed && !restricted && !movement && !previousMovement) {
        const proposal=startChange(member,plan,request,replacement);
        if (typeof proposal==='string') {
          reasons?.push(replacement.name+' · '+proposal);
          continue;
        }
        const after=proposal.sessions.find(s=>s.id===session.id)!;
        const over=member.preferredMinutes!=null && sessionMinutes(after)>member.preferredMinutes;
        push(exercise.name+' → '+replacement.name,
          '교체 운동의 시작량 · '+doseText(agreed.start!)+' · '+replacement.equipment,
          (over?'희망 시간 '+member.preferredMinutes+'분 초과. ':'')+
          '교체 운동의 부하와 강도를 다시 확인하세요.'+(!proposal.sourceConfirmed?' 원문을 다시 대조하세요.':''),proposal);
        continue;
      }
      const toolChange = !!(candidate.kind==='resistance' || exercise.startBinding || starts.some(row=>matchesRecord(row,session,exercise) || row.cardId===candidate.cardId) ||
        movement || previousMovement || candidate.allocation || exercise.allocation ||
        toolKeys(candidate.equipment).length || toolKeys(exercise.equipment).length);
      if (!restricted && toolChange) {
        // A step count or load cannot be carried across different movement variants.
        if (movement || previousMovement) {
          replacement.intensity=""; replacement.load=""; replacement.minutes=null;
        }
        replacement.sets = null; replacement.reps = null; replacement.restSeconds = null;
      }
      const next = editPlan(plan, (draft) => { draft.sessions.find((item) => item.id === session.id)!.exercises = session.exercises.map((item) => item.id === exercise.id ? replacement : structuredClone(item)); });
      if(next.origin==="imported") next.sourceConfirmed=false;
      const tradeoff = restricted
        ? "대안 운동에 대해 담당자가 확인한 실행량·휴식·강도·부하 조건을 따릅니다."
        : movement ? movement.checks.join(" · ") + "\n적용 후 세트·반복·휴식·강도·부하와 총시간을 새로 입력하세요."
        : previousMovement ? "적용 후 세트·반복·휴식·강도와 부하를 새로 입력하세요."
        : toolChange ? "교체 운동에 맞는 시작량이 없어 세트·반복·휴식을 비웠습니다. 새 분량과 강도를 확인하세요."+
          (next.origin==='imported'?' 원문을 다시 대조하세요.':'')
        : "동작 난이도와 부하를 현장에서 다시 정합니다. 기존 중량은 그대로 넘어가지 않습니다.";
      const dose = (item: Exercise) => sideInfo(item)?.summary ?? (item.kind === "resistance"
        ? item.sets===null && item.reps===null ? "세트·반복 미확인" : `${item.sets ?? "?"}세트 × ${item.reps ?? "?"}회` : `${item.minutes ?? "미확인"}분`);
      const rest = (item: Exercise) => sideInfo(item)?.rest ?? (item.restSeconds === null ? "미확인" : `${item.restSeconds}초`);
      if(from) {
        const nextSession=next.sessions.find(s=>s.id===session.id)!;
        const limit=reasons && aerobicNoteIssue(notes,nextSession);
        if(limit){reasons?.push(limit.detail);continue;}
        const gear=(e:Exercise)=>[e.equipment,allocationLabel(e.allocation)||setupLabel(e.equipment,e.tools)].filter(Boolean).join(' · ');
        const duration=(s:Session)=>sessionTimingReady(s,member.rehab)?sessionTimeText(s):'계산 대기';
        const changed=[
          '택일 묶음  '+from.group,
          '실행량  '+dose(exercise)+' → '+dose(replacement),
          '회차 예상  '+duration(session)+' → '+duration(nextSession),
          '장비  '+gear(exercise)+' → '+gear(replacement),
          '휴식  '+rest(replacement)+' · 강도  '+replacement.intensity,
          sideInfo(replacement)?.timing, sideInfo(replacement)?.setup,
          '수행  '+replacement.instructions,
          '부하  '+replacement.load,
          '중단  '+replacement.adjustment,
        ].filter(Boolean).join('\n');
        push(exercise.name+' → '+replacement.name,changed,tradeoff,next);
        continue;
      }
      const changed = [
        ...(only && replacement.kind==='resistance' ? ['수행 확인 목록 · '+replacement.purpose] : []),
        `장비 ${exercise.equipment} → ${replacement.equipment}`,
        ...(toolChange ? [allocationLabel(replacement.allocation) || setupLabel(replacement.equipment, replacement.tools), replacement.instructions].filter(Boolean) : []),
        ...(dose(exercise) !== dose(replacement) ? [`실행량 ${dose(exercise)} → ${dose(replacement)}`] : []),
        ...(rest(exercise) !== rest(replacement) ? [`휴식 ${rest(exercise)} → ${rest(replacement)}`] : []),
        ...(exercise.blockMinutes!=null ? [`총시간 ${exercise.blockMinutes}분 → 다시 계산 필요`] : []),
        ...(exercise.intensity !== replacement.intensity ? [`강도 ${exercise.intensity || "미확인"} → ${replacement.intensity || "미확인"}`] : []),
      ];
      const observation=!restricted && !movement && !previousMovement && exercise.kind==='resistance'
        ? compareObservation(member,plan,request,session,replacement) : undefined;
      push(`${exercise.name} → ${replacement.name}`, changed.join(movement || previousMovement ? "\n" : " · "), tradeoff, next,observation);
    }
    if (missingEquipment.size)
      reasons?.push('회차에 등록되지 않은 장비 · '+[...missingEquipment].join('·')+'. 사용 가능한 장비를 확인하세요.');
  } else if (extending && session) {
    const extension=aerobicExtension(member,plan,session,request);
    if (typeof extension==='string') return [];
    const {aerobic,minutes,limit,before}=extension;
    const next = editPlan(plan, draft => {
      const target = draft.sessions.find(item => item.id === session.id)!;
      target.exercises.find(item => item.id === aerobic.id)!.minutes = minutes;
    });
    const after = sessionMinutes(next.sessions.find(item => item.id === session.id)!);
    if (after <= limit) {
      const precise=extension.initial || session.exercises.some(sideOf);
      const elapsed=(value:number)=>secondsLabel(Math.round(value*60));
      const change=precise ? elapsed(before)+" → "+elapsed(after) : before+" → "+after+"분";
      const changed=extension.initial ? `${aerobic.name} ${elapsed(aerobic.minutes!)} → ${elapsed(minutes)} · 회차 예상 ${change} · 목표 일치` :
        `${aerobic.name} ${aerobic.minutes} → ${minutes}분 · 회차 예상 ${change} · 상한 ${limit}분까지 약 ${precise ? elapsed(limit-after) : (limit-after).toFixed(1)+"분"} 여유`;
      push("기존 유산소 시간 늘리기", changed,
        extension.initial ? "이 회차의 초기 분량만 조정합니다. 기존 진행 조건과 재확인일은 유지됩니다." :
          "추가 시간은 비교용입니다. 현재 활동·건강 조건과 늘린 분량을 실제로 수행할 수 있는지 확인하세요.", next);
    }
  } else if (request.scope === "session" && session) {
    if (!sessionTimingReady(session, member.rehab) || !plan.sourceConfirmed) return [];
    if (!restricted && member.trainingProfile && factReady(member.information) && trainingProfileIssues(member.trainingProfile).length) return [];
    const before = totals([session]);
    const limit = shorteningLimit(member,before.minutes,requestedMinutes);
    const floor = minAerobicMinutes ?? 0;
    if (!finitePositive(limit) || limit >= before.minutes || floor > before.aerobicMinutes + 1e-9) return [];
    const compare = (keep: AlternativeRequest["keepVolume"], protect?:Exercise) => {
      const next = editPlan(plan, draft => {
        const target = draft.sessions.find(s => s.id === session.id)!;
        shortenSession(draft, target, member, limit, floor, keep, protect?.id);
        if (draft.origin === "imported") draft.sourceConfirmed = false;
      });
      const target = next.sessions.find(s => s.id === session.id)!;
      const after = totals([target]);
      if (after.minutes > limit || after.aerobicMinutes + 1e-9 < floor) return;
      const setsLost = before.sets - after.sets;
      const aerobicLost = before.aerobicMinutes - after.aerobicMinutes;
      if (!keep) {
        if (setsLost<=0 || aerobicLost<=1e-9) return;
        // Compare only feasible alternatives for this session. A mixed cut
        // must preserve more of at least one amount than each existing option.
        if (proposals.some(option=>{
          const other=totals(option.plan.sessions.filter(s=>s.id===session.id));
          return other.sets>=after.sets && other.aerobicMinutes+1e-9>=after.aerobicMinutes;
        })) return;
      }
      const title = protect ? protect.name+' 세트'+(before.aerobicMinutes?'와 유산소 시간':'')+' 유지'
        : keep === "sets" ? (before.sets ? "저항운동 세트 유지" : "유산소 시간 줄이기")
        : keep === "aerobic" ? (before.aerobicMinutes ? "유산소 시간 유지" : "저항운동 세트 줄이기")
        : "세트와 유산소 함께 조절";
      const change = session.exercises.some(sideOf) ? sessionTimeText(session) + " → " + sessionTimeText(target)
        : before.minutes.toFixed(1) + " → " + after.minutes.toFixed(1) + "분";
      const losses = [setsLost ? "저항운동 " + setsLost + "세트 감소" : "",
        aerobicLost ? "유산소 시간이 줄어듭니다" : ""].filter(Boolean).join(" · ");
      const reduced=protect ? session.exercises.flatMap((ex,i)=>{
        const now=target.exercises[i].sets;
        return ex.sets!=null && now!=null && now<ex.sets ? [ex.name+' '+ex.sets+' → '+now+'세트'] : [];
      }) : [];
      push(title, [`회차 예상 ${change} · 목표 ${limit}분 이하`, ...reduced].join(' · '), losses +
        ". 운동 효과와 추가 요청은 별도로 확인하세요." + (!next.sourceConfirmed ? " 적용 후 원문을 다시 대조하세요." : ""), next);
    };
    const {lead,priority}=plan.origin==='generated' && plan.goal===member.goal ? draftPriority(member) : {};
    const keepAerobic=()=>{
      const index=proposals.length;
      compare('aerobic');
      const regular=proposals[index]?.plan.sessions.find(s=>s.id===session.id);
      if(!regular || !lead) return;
      const lifts=session.exercises.filter(ex=>representsCard(ex,lead));
      const lift=lifts[0];
      // Only offer a distinct cut. Never claim to preserve a split movement.
      if(lifts.length!==1 || regular.exercises.find(ex=>ex.id===lift.id)?.sets===lift.sets) return;
      compare('aerobic',lift);
      if(proposals.length>index+1) proposals.splice(index,0,proposals.pop()!);
    };
    if(request.keepVolume==='sets') compare('sets');
    else if(request.keepVolume==='aerobic') keepAerobic();
    else {
      if(priority==='aerobic') keepAerobic();
      compare('sets');
      if(priority!=='aerobic') keepAerobic();
      compare(undefined);
    }
  } else if (request.scope === "week" && Number.isInteger(request.week) && validDate(plan.startDate)) {
    const week = request.week!;
    if (week < 0 || week >= plan.weeks) return [];
    const {start,selected}=weekForMove(plan,week);
    if (!selected.length || selected.some(outsideSelection) || weekdayProblem(member)) return [];
    selected.forEach(s => moving.add(s.id));
    const days = member.availableWeekdays;
    const shifts = targetFirstDate !== undefined ? [daysBetween(selected[0].date, targetFirstDate)]
      : days == null ? [1, -1] : [1,-1,2,-2,3,-3,4,-4,5,-5,6,-6];
    const schedules = adjustWeek ? adjustedWeekDates(plan,start,selected,days,targetFirstDate)
      : shifts.filter(shift=>shift!==0 && Math.abs(shift)<=6)
        .map(shift=>selected.map(s=>addDays(s.date,shift)))
        .filter(row=>row.every(date=>date>=start && date<=addDays(start,6) && (!days || days.includes(isoWeekday(date)))));
    for (const shifted of schedules) {
      const next = editPlan(plan, (draft) => { selected.forEach((session, i) => { draft.sessions.find((item) => item.id === session.id)!.date = shifted[i]; }); });
      if (next.sessions.some(s => moving.has(s.id) &&
          s.exercises.some(ex => equipmentIssues(member,s,ex).length))) continue;
      const shift=daysBetween(selected[0].date,shifted[0]);
      const offset = Math.abs(shift) === 1 ? "하루" : `${Math.abs(shift)}일`;
      const dates = selected.map((session, i) => `${session.date} → ${shifted[i]}`).join(" · ");
      const edges=changedIntervals(plan,new Map(selected.map((s,i)=>[s.id,shifted[i]])));
      const moved=selected.flatMap((s,i)=>s.date!==shifted[i]?[i+1]:[]);
      push(adjustWeek ? `${week+1}주 간격 조정 · ${moved.join('·')}회차 이동` : `${week + 1}주 일정 ${offset} ${shift > 0 ? "뒤로" : "앞으로"}`,
        [dates,...edges].join('\n'), "앞뒤 회차의 실제 시각과 회복 상태를 확인하세요." + (next.origin === "imported" ? " 적용 후 원문과 바뀐 일정을 다시 대조하세요." : ""), next);
    }
  }
  // Check weekday-specific instructions before asking for a fresh source comparison.
  if ((restricted || request.scope==='week') && plan.origin==='imported')
    for (const proposal of proposals) proposal.plan.sourceConfirmed=false;
  if(!restricted && session && objective==='replace_exercise'){
    const rank=(a:Alternative)=>{
      const slot=a.plan.sessions.find(s=>s.id===session.id)!;
      const ex=slot.exercises.find(e=>e.id===request.exerciseId)!;
      if(selectedRecords(member).some(r=>matchesRecord(r,slot,ex)))return 20;
      return 5*preference(member,slot.date,ex.cardId)+(a.observation?.plan?2:
        confirmedTraining(member) && member.trainingProfile?.familiarResistanceIds.includes(ex.cardId)?1:0);
    };
    proposals.sort((a,b)=>rank(b)-rank(a));
  }
  return proposals;
}

export function applyAlternative(member: Member, plan: Plan, alternative: Alternative, bodyRevision = 0): Plan {
  if (alternative.baseKey !== reviewKey(member, plan, bodyRevision)) throw new Error("대안 생성 뒤 정보나 계획이 바뀌었습니다. 현재 계획으로 대안을 다시 비교하세요.");
  if(choiceProblem(member) || alternative.plan.sessions.some(s=>
    (writtenChoiceIssue(member,s.date,s.title,alternative.plan.progression) &&
      !plan.sessions.some(prior=>prior.id===s.id && prior.date===s.date && prior.title===s.title && plan.progression===alternative.plan.progression)) ||
    s.exercises.some(e=>choiceIssue(member,s.date,e) &&
    !plan.sessions.some(prior=>prior.id===s.id && prior.date===s.date && prior.exercises.some(p=>p.id===e.id && JSON.stringify(p)===JSON.stringify(e))))))
    throw new Error('운동 요청이나 제외 조건이 바뀌었습니다. 대안을 다시 확인하세요.');
  const next = structuredClone(alternative.plan); next.id = plan.id; next.revision = plan.revision + 1; return next;
}
