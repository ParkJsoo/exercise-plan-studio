import { confirmedRelease } from '../restrictionNotes';
import { daysBetween } from '../dates';
import { mentionsDose, writtenLimit } from '../doseLimits';
import { linkedChoiceLine, matchesChoiceName } from '../exerciseChoicesModel';
import { goalDose } from '../goalDose';
import {
  doseText, matchesMovementRestriction, matchesRecord, priorRecords, recordProblem, type ResistanceRecord, selectedRecords,
} from '../resistanceDose';
import { equipmentIssues } from '../sessionEquipment';
import { sideOf } from '../sideMovement';
import { unresolved } from '../tools';
import { hasResponse } from '../trainingResponse';
import { CARDS } from './catalog';
import { executionTextFields } from './constraints';
import { editPlan, standardProgression } from './edit';
import { confirmedTraining } from './member';
import { applyResponseGuidance, differentStart, exerciseIdentity } from './resistance';
import { observationScheduleIssue } from './weekly';
import { reviewPlan } from './review';
import { finitePositive, sessionMinutes, sessionTimingReady } from './timing';
import {
  type AlternativeRequest, type Card, type Exercise, EXERCISE_FIELD_LABELS, type Member, type ObservedOption,
  type Plan, type Session,
} from './types';

export function namedMovement(ex:Exercise,card:Card) {
  return matchesChoiceName(ex.name,card) || matchesMovementRestriction(ex.name,card,ex.equipment);
}

export function replacementLimit(member:Member, plan:Plan, session:Session, ex:Exercise) {
  const named=CARDS.find(card=>namedMovement(ex,card));
  const original=CARDS.find(card=>card.id===ex.cardId);
  if ([named,original].some(card=>card && (card.kind!==ex.kind || card.purpose!==ex.purpose)) ||
      (named && original && named.id!==original.id))
    return ex.name+' · 운동 이름·종류·목적이 운동 카드와 일치하는지 확인하고 교체하세요.';
  const residual=member.information.value.split(/\.(?!\d)|[。!！\r\n;；]/)
    .filter(line=>!linkedChoiceLine(member,'information',line.trim())).join(' ');
  const values=[residual,confirmedRelease(member.health.value)?'':member.health.value,member.restrictions.value,
    session.title,standardProgression(plan)?'':plan.progression,plan.sourceText,ex.sourceQuote,
    ...executionTextFields.map(k=>k==='instructions' && CARDS.some(card=>card.id===ex.cardId && card.instructions===ex[k])?'':ex[k])];
  const prohibited=(text:string)=>/금지|제외|불가|하지\s*않|피하|보류|제한/.test(
    text.normalize('NFKC').replace(/제한\s*(?:사항|조건)?\s*:?\s*(?:없음|없습니다|없다|해당\s*없음)(?=\s|[.,;|]|$)/g,''));
  if (values.some(prohibited))
    return '기존 운동 또는 회원 정보에 적힌 제한을 대조한 뒤 직접 편집하세요.';
}

// A source quote describes the old plan. Live execution instructions must stay consistent.
export function startChange(member:Member,plan:Plan,request:AlternativeRequest,replacement?:Exercise,observation?:ResistanceRecord): string | Plan {
  if (!plan.sourceConfirmed) return '원문과 일정·실행량을 먼저 대조하세요.';
  const session=plan.sessions.find(s=>s.id===request.sessionId);
  const ex=session?.exercises.find(e=>e.id===request.exerciseId);
  if (!session || !ex || !sessionTimingReady(session) || !finitePositive(member.minutes))
    return '이 회차의 실행량과 휴식, 가능한 시간을 먼저 확인하세요.';
  const selected=replacement??ex;
  const row=observation ?? selectedRecords(member).find(r=>matchesRecord(r,session,selected));
  const amount=observation?.observed ?? row?.start;
  if (!row || !amount || recordProblem(member,row) || !confirmedTraining(member) ||
      (!replacement && !differentStart(member,session,ex)))
    return '동작과 장비 설정이 일치하는 다른 시작량을 확인하세요.';
  if (session.circuit || ex.blockMinutes!=null || sideOf(ex) ||
      (replacement && session.exercises.some(e=>exerciseIdentity(e)===replacement.cardId)) ||
      session.exercises.filter(e=>exerciseIdentity(e)===exerciseIdentity(ex)).length!==1)
    return '순환·시간 지정·좌우 구분 또는 같은 운동이 반복된 회차는 직접 편집하세요.';
  if (member.restrictions.status==='confirmed' || member.restrictions.value.trim() || mentionsDose(member.health.value))
    return '기록된 건강·운동 제한을 직접 대조하고 편집하세요.';
  if (writtenLimit(member.information.value) || session.exercises.some(other=>
    other!==ex && executionTextFields.some(key=>writtenLimit(other[key]))))
    return '회원 정보와 다른 운동에 적힌 분량 제한을 직접 대조하세요.';
  if (replacement && equipmentIssues(member,session,replacement).some(issue=>issue.target==='quantity'))
    return '장비 사용 수량은 자동 지정하지 않습니다. 회차에서 운동을 직접 추가한 뒤 장비와 사용 수량을 확인하세요.';
  if (writtenLimit(plan.sourceText) || writtenLimit(ex.sourceQuote) || writtenLimit(session.title))
    return '원문의 분량·시간 제한을 직접 대조하고 편집하세요.';
  if (mentionsDose(plan.progression)) return '진행 조건에 적힌 분량·시간을 대조하고 직접 편집하세요.';
  const written=executionTextFields.find(k=>mentionsDose(ex[k]) &&
    !(replacement && plan.origin==='generated' && k==='intensity' && ex.intensity===goalDose(ex,plan.goal,true)?.intensity));
  if (written) return EXERCISE_FIELD_LABELS[written]+'에 적힌 분량·시간을 대조하고 해당 운동을 직접 편집하세요.';
  const missing=executionTextFields.find(k=>unresolved(ex[k]));
  if (missing) return '먼저 확인할 항목 · '+EXERCISE_FIELD_LABELS[missing];
  const next=editPlan(plan,draft=>{
    const exercises=draft.sessions.find(s=>s.id===session.id)!.exercises;
    const index=exercises.findIndex(e=>e.id===ex.id);
    exercises[index]={...structuredClone(selected),...amount,startBinding:{cardId:row.cardId,equipmentKey:row.equipmentKey,
      ...(observation ? {observed:{performedOn:row.performedOn,sessionDate:session.date,sessionId:session.id,memberRevision:member.revision}} : {})}};
    if (replacement) applyResponseGuidance(exercises[index],row);
    if (draft.origin==='imported') draft.sourceConfirmed=false;
  });
  const issue=reviewPlan(member,next).findings.find(f=>f.blocking &&
    (f.sessionId===session.id || (!f.sessionId && (f.status==='conflict' || f.status==='unsupported'))) &&
    !(!replacement && f.title==='수행 반응과 시작량 확인' && f.exerciseId && f.exerciseId!==ex.id));
  if (issue) return [issue.title,issue.detail].filter(Boolean).join(' · ');
  return next;
}

// A previous performance can be compared for this one slot. It never becomes
// a member-wide starting agreement or changes the source record.
export function compareObservation(member:Member,plan:Plan,request:AlternativeRequest,session:Session,replacement:Exercise):ObservedOption|undefined {
  const row=priorRecords(member,plan.startDate).find(r=>!r.start && matchesRecord(r,session,replacement));
  if (!row || row.performedOn>session.date || daysBetween(row.performedOn,session.date)>28) return;
  const description=row.performedOn+' · '+doseText(row.observed);
  const skip=(unavailable:string)=>({description,unavailable});
  if (hasResponse(row)) return skip('수행 반응을 검토하고 시작량을 따로 정하세요.');
  if (observationScheduleIssue(member,plan,session,replacement))
    return skip('운동일 증가나 인접 회차의 같은 목적을 확인하고 직접 분량을 정하세요.');
  const proposed=startChange(member,plan,request,replacement,row);
  if (typeof proposed==='string') return skip(proposed);
  const issue=reviewPlan(member,proposed).findings.find(f=>f.blocking && f.planField!=='source');
  if (issue) return skip(issue.title+' · '+issue.detail);
  const target=proposed.sessions.find(s=>s.id===session.id)!;
  if (member.preferredMinutes!=null && sessionMinutes(target)>member.preferredMinutes)
    return skip('희망 시간을 초과합니다. 분량을 직접 정하세요.');
  return {description,plan:proposed};
}
