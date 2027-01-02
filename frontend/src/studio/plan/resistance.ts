import { daysBetween } from '../dates';
import { everyday } from '../everyday';
import { forbidden, preference } from '../exerciseChoicesModel';
import { goalDose } from '../goalDose';
import {
  doseText, matchesMovementRestriction, matchesRecord, priorRecords, recordProblem, type ResistanceRecord,
  sameAmount, sameMovementName, selectedRecords,
} from '../resistanceDose';
import { normalizedExerciseName, sessionEnvironment } from '../sessionEquipment';
import { unresolved } from '../tools';
import { hasResponse } from '../trainingResponse';
import { CARDS } from './catalog';
import {
  confirmedRecentSessions, confirmedResistanceDays, confirmedTraining, factReady, needsResistanceDays,
} from './member';
import { usableResistance } from './selection';
import { executionSets, wholePositive } from './timing';
import type { Exercise, Member, Plan, Session } from './types';

// A manual alias counts towards a ceiling, but must not authorize a load or a substitution.
export function resistanceLimitKey(ex: Exercise) {
  if (ex.cardId==='custom' || !ex.cardId) {
    const machine=CARDS.find(card=>card.id.startsWith('machine-') && matchesMovementRestriction(ex.name,card,ex.equipment));
    if (machine) return machine.id;
  }
  return exerciseIdentity(ex);
}

export function resistanceTotals(exercises: Exercise[]) {
  const counts = new Map<string,number>();
  for (const ex of exercises) {
    if (ex.kind !== "resistance") continue;
    const sets = executionSets(ex);
    if (!wholePositive(sets)) continue;
    const id = resistanceLimitKey(ex);
    counts.set(id, (counts.get(id) ?? 0) + sets);
  }
  return counts;
}
export const responseLoad='지난 수행과 같은 부하·장비 설정·방법을 확인하세요. 조건이 달라지면 시작 전에 전문가와 분량을 다시 정하세요.';

// Only for newly generated exercises. Do not overwrite imported or edited cues.
export function applyResponseGuidance(ex:Exercise,row:ResistanceRecord) {
  if (!hasResponse(row) || !row.response?.sameLoad) return;
  ex.intensity='정확한 자세로 반복 여유를 남길 수 있는 수준으로 수행하세요. 마지막 세트의 노력도를 확인하세요.';
  ex.load=responseLoad;
}

export function weekConditions(owner:Member,frequency:number) {
  const recent=confirmedRecentSessions(owner);
  const resistanceDays=confirmedResistanceDays(owner);
  const moreResistance=(recent!=null && recent<frequency) || (resistanceDays!=null && resistanceDays<frequency);
  const stableSchedule=recent!=null && !moreResistance && factReady(owner.health,true) &&
    owner.restrictions.status==='not_applicable' && !owner.restrictions.value.trim() &&
    factReady(owner.restrictions,true) && !unresolved(owner.activity) && !unresolved(owner.experience);
  return {moreResistance,stableSchedule,regularWeek:resistanceDays!=null && stableSchedule};
}

// Shared starting values for a plan without a performance history.
export function startingDose(goal:Member['goal']){
  return {sets:2,reps:goal==='strength'?6:goal==='hypertrophy'?10:8,restSeconds:60};
}

export function draftResistanceDose(owner:Member,session:Session,ex:Exercise,startDate:string,
    frequency:number,repeated:boolean) {
  const {goal}=owner;
  const {moreResistance,stableSchedule,regularWeek}=weekConditions(owner,frequency);
  const profile=confirmedTraining(owner)?owner.trainingProfile:undefined;
  const familiar=profile?.familiarResistanceIds??[];
  const record=priorRecords(owner,startDate).find(r=>!r.start && matchesRecord(r,session,ex));
  const start=selectedRecords(owner).find(r=>matchesRecord(r,session,ex))?.start;
  const practiced=!!record || familiar.includes(ex.cardId);
  const env=sessionEnvironment(owner,session);
  const displaced=!practiced && CARDS.some(c=>familiar.includes(c.id) && c.purpose===ex.purpose &&
    (!usableResistance(env,c) || forbidden(owner,session.date,c.id) || preference(owner,session.date,c.id)<0 ||
      preference(owner,session.date,ex.cardId)>0));
  const trial=displaced || (needsResistanceDays(owner) && !practiced);
  const reduced=moreResistance || repeated;
  const guidance=!start && stableSchedule && (regularWeek || practiced) && !reduced && (!record || !hasResponse(record))
    ? goalDose(ex,goal,regularWeek && practiced) : undefined;
  const initial=startingDose(goal);
  const base={sets:reduced || trial?1:Math.min(initial.sets,profile?.maxResistanceSets??Infinity),
    reps:initial.reps,restSeconds:guidance?.restSeconds??initial.restSeconds};
  const dose={...base};
  if (record) {
    const observed=record.observed;
    // Retain the one-set introduction for mixed sessions. A smaller total
    // alone must not turn a short observed set into a longer one.
    const intro=(goal==='fitness' || goal==='body_composition') && 2*base.reps>observed.sets!*observed.reps!;
    dose.sets=intro?1:Math.min(base.sets,observed.sets!);
    dose.reps=Math.min(base.reps,observed.reps!);
    dose.restSeconds=Math.max(base.restSeconds,observed.restSeconds!);
  }
  const reason=moreResistance?'최근보다 운동일 증가':repeated?'전날 같은 목적 수행 예정':
    displaced?'장비·본인 요청으로 바뀐 미확인 동작':trial?'근력운동 일수와 동작 미확인':
    base.sets===1?'운동당 세트 상한':'기본 세트';
  return {dose:start??dose,base,reason,guidance,record,start,practiced};
}

export function repeatedObservations(member:Member,plan:Plan) {
  if(plan.origin!=='generated'||plan.weeks<2)return [];
  const current=priorRecords(member,plan.startDate);
  const same=(a:Pick<ResistanceRecord,'cardId'|'equipmentKey'>,b:Pick<ResistanceRecord,'cardId'|'equipmentKey'>)=>
    a.cardId===b.cardId && a.equipmentKey===b.equipmentKey;
  // Older workspaces have no reference metadata. Reconcile matching
  // observations there too, including those since adopted as a start.
  const original=plan.draftReferences ?? (member.trainingProfile?.resistanceRecords??[]).filter(r=>!r.agreementOnly);
  const sources=[...current,...original.filter(o=>!current.some(r=>same(o,r)))];
  return sources.flatMap(ref=>{
    const row=current.find(r=>same(r,ref));
    const selected=selectedRecords(member).find(r=>same(r,ref))?.start;
    if((selected || (row && hasResponse(row))) && !original.some(r=>same(r,ref)))return [];
    const uses=plan.sessions.flatMap(s=>s.exercises.filter(e=>matchesRecord(ref,s,e))
      .map(e=>({ex:e,week:Math.floor(daysBetween(plan.startDate,s.date)/7)+1})));
    if(new Set(uses.map(u=>u.week)).size<2)return [];
    if(selected && uses.every(u=>sameAmount(u.ex,selected)))return [];
    const first=Math.min(...uses.map(u=>u.week));
    const initial=uses.filter(u=>u.week===first);
    const total=(values:typeof uses)=>values.reduce((sum,u)=>sum+u.ex.sets!*u.ex.reps!,0);
    return [{row,ref,selected,name:uses[0].ex.name,first,initialCount:initial.length,initialTotal:total(initial),
      count:uses.length,total:total(uses),amounts:[...new Set(uses.map(u=>doseText(u.ex)))]}];
  });
}

export function exerciseIdentity(exercise: Exercise): string {
  if (exercise.cardId && exercise.cardId !== "custom") return exercise.cardId;
  const movement = everyday(exercise.cardId,exercise.name);
  if (movement) return movement.id;
  const name = normalizedExerciseName(exercise.name);
  const recognized = CARDS.find(card => card.kind === exercise.kind && (card.kind==="resistance" ? sameMovementName(name,card) : normalizedExerciseName(card.name) === name));
  return recognized?.id ?? `custom:${exercise.kind}:${name}`;
}

export function differentStart(member:Member, session:Session, ex:Exercise) {
  if (!confirmedTraining(member) || !wholePositive(ex.sets) || !wholePositive(ex.reps) ||
      ex.restSeconds==null || !Number.isFinite(ex.restSeconds) || ex.restSeconds<0) return;
  const row=selectedRecords(member).find(r=>matchesRecord(r,session,ex));
  if (row?.start && !recordProblem(member,row) && !sameAmount(ex,row.start)) return row.start;
}
