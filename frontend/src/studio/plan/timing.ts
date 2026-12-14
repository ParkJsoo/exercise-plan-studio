import { everyday } from '../everyday';
import { pendingComparison } from '../rehabOrders';
import { matchesMovementRestriction } from '../resistanceDose';
import { secondsLabel } from '../sideDose';
import { sideInfo, sideOf } from '../sideMovement';
import { CARDS } from './catalog';
import type { Exercise, Rehab, Session } from './types';

function exerciseTiming(ex: Exercise): { active: number; rest: number } {
  const active = ex.kind === "resistance" ? ((ex.sets ?? 0) * (ex.reps ?? 0) * 3 / 60) : (ex.minutes ?? 0);
  const rest = ex.kind === "resistance" ? Math.max(0, (ex.sets ?? 0) - 1) * (ex.restSeconds ?? 0) / 60 : (ex.restSeconds ?? 0) / 60;
  return { active, rest };
}

export function exerciseMinutes(exercise: Exercise): number {
  if (sideOf(exercise)) return (sideInfo(exercise)?.seconds??0)/60;
  const { active, rest } = exerciseTiming(exercise);
  return active + rest;
}

export function executionSets(ex:Exercise) {
  return sideOf(ex) ? sideInfo(ex)?.sets : ex.sets;
}

export function sessionTimeText(session:Session) {
  return session.exercises.some(e=>e.sideDose) ? secondsLabel(Math.round(sessionMinutes(session)*60)) : Math.ceil(sessionMinutes(session))+'분';
}

export function sessionMinutes(session: Session): number {
  const estimate = session.exercises.reduce((total, exercise, index) => {
    const side=exercise.sideDose && sideInfo(exercise);
    if (side) return total + (side.seconds ?? 0)/60;
    if (everyday(exercise.cardId) || (exercise.blockMinutes !== undefined && !sideOf(exercise) && everyday(exercise.cardId,exercise.name))) return total + (exercise.blockMinutes ?? 0);
    const { active, rest } = exerciseTiming(exercise);
    return total + active + rest + (index ? 0.5 : 0);
  }, 0);
  // Clear calculation noise so an exact whole minute never displays as the next minute.
  return Math.round(estimate * 1e9) / 1e9;
}

export function totals(sessions: Session[]): { sessions: number; minutes: number; sets: number; aerobicMinutes: number } {
  return { sessions: sessions.length, minutes: sessions.reduce((sum, session) => sum + sessionMinutes(session), 0),
    sets: sessions.reduce((sum, session) => sum + session.exercises.reduce((n, ex) => n + (ex.kind === "resistance" ? executionSets(ex) ?? 0 : 0), 0), 0),
    aerobicMinutes: sessions.reduce((sum, session) => sum + session.exercises.reduce((n, ex) => n + (ex.kind === "aerobic" ? ex.minutes ?? 0 : 0), 0), 0) };
}

export function finitePositive(value: number | null | undefined): value is number { return typeof value === "number" && Number.isFinite(value) && value > 0; }

export function wholePositive(value: number | null | undefined): value is number { return finitePositive(value) && Number.isInteger(value); }

export function blockTimeReady(ex: Exercise) {
  return finitePositive(ex.blockMinutes) && ex.blockMinutes * 60 > Math.max(0,(ex.sets ?? 0)-1) * (ex.restSeconds ?? 0);
}

// Keep the user's quantities intact. A known activity with a different kind
// would otherwise switch the time formula and drop its minutes or sets.
export function kindConflict(ex:Exercise) {
  const card=CARDS.find(c=>c.id===ex.cardId);
  if (card) return card.kind!==ex.kind;
  const name=ex.name.normalize('NFKC').replace(/\s/g,'');
  if (/^(?:실내|실외|평지|고정식)?(?:걷기|산책|보행|자전거|사이클)$/.test(name)) return ex.kind!=='aerobic';
  return CARDS.some(c=>c.kind!==ex.kind && matchesMovementRestriction(name,c,ex.equipment));
}

export function sessionTimingReady(session: Session, rehab?:Rehab|null): boolean {
  if ((rehab && pendingComparison(rehab,session)) || session.exercises.some(kindConflict)) return false;
  return session.exercises.length > 0 && session.exercises.every(exercise =>
    sideOf(exercise) ? sideInfo(exercise)?.seconds != null :
    (!everyday(exercise.cardId,exercise.name) || blockTimeReady(exercise)) &&
    exercise.restSeconds !== null && Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0 &&
    (exercise.kind === "resistance" ? wholePositive(exercise.sets) && wholePositive(exercise.reps) : finitePositive(exercise.minutes)));
}
