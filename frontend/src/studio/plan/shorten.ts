import { everyday } from '../everyday';
import { orderFor } from '../rehabOrders';
import { matchesRecord, selectedRecords } from '../resistanceDose';
import { scheduledDoses } from '../scheduledDose';
import { sideOf } from '../sideMovement';
import { confirmedTraining } from './member';
import { exerciseIdentity } from './resistance';
import { executionSets, finitePositive, sessionMinutes, totals, wholePositive } from './timing';
import type { AlternativeRequest, Exercise, Member, Plan, Session } from './types';

// Narrative instructions cannot be rewritten safely when the numeric dose changes.
function writtenDose(ex: Exercise) {
  const text = [ex.name,ex.purpose,ex.instructions,ex.load,ex.intensity,ex.adjustment].join(' ').normalize('NFKC');
  // A number in prose is a reason to leave the row for manual editing, not a
  // replacement prescription. Keep ordinary cues like “충분히” out of this check.
  const written=/(?:^|[^가-힣]|걷기|자전거|총|최대|최소|매일|하루|반드시|스쿼트|운동|휴식)(?:[일이삼사오육칠팔구십백]+|(?:열|스물|서른|마흔|쉰|예순)?(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)|열|스무|서른|마흔|쉰|예순)\s*(시간|분|초|세트)/g;
  for (const [,unit] of text.matchAll(written)) {
    if (ex.kind==='aerobic' ? unit!=='세트' : unit==='세트') return true;
  }
  return ex.kind === 'aerobic' ? /\d\s*(?:시간|분|초|hours?|min(?:ute)?s?|sec(?:ond)?s?)/i.test(text)
    : /\d\s*(?:세트|sets?|[x×*]\s*\d)|(?:세트|sets?)\s*[:：]?\s*\d/i.test(text);
}

// Work on a fresh session per strategy. Directly timed blocks and directional work
// keep their own duration and dose. A mixed option minimizes set loss first.
export function shortenSession(plan: Plan, session: Session, member: Member, limit: number, floor: number,
                        keep: AlternativeRequest["keepVolume"], protectedId?:string) {
  const rehab = member.rehab;
  const profile = confirmedTraining(member) ? member.trainingProfile : undefined;
  const maxAerobic = profile?.maxAerobicMinutes ?? Infinity;
  const discrete = session.exercises.some(sideOf);
  const agreed=selectedRecords(member);
  const fixed = new Set(rehab || member.goal==='rehab' || plan.goal==='rehab' ? [] : scheduledDoses(plan,session).flatMap(d=>d.rows));
  const eligible = session.exercises.filter(ex => ex.id!==protectedId && !fixed.has(ex) && !ex.startBinding && !agreed.some(row=>matchesRecord(row,session,ex)) && !writtenDose(ex) && !ex.sideDose && !sideOf(ex) && !everyday(ex.cardId, ex.name) && ex.blockMinutes == null);
  const reduceAerobic = () => {
    for (const ex of eligible) {
      if (ex.kind !== "aerobic" || !finitePositive(ex.minutes)) continue;
      const allowed = rehab && orderFor(rehab, ex);
      if (rehab && !allowed) continue;
      const minimum = allowed ? allowed.minMinutes ?? allowed.minutes ?? ex.minutes : 1;
      if (!finitePositive(minimum) || ex.minutes <= minimum) continue;
      const aerobic = totals([session]).aerobicMinutes;
      const excess = Math.max(sessionMinutes(session) - limit, aerobic - maxAerobic);
      if (excess <= 0) break;
      const spare = Math.min(ex.minutes - minimum, aerobic - floor);
      if (spare <= 0) continue;
      const reduction = discrete ? Math.min(Math.ceil(excess - 1e-9), Math.floor(spare + 1e-9)) : Math.min(excess, spare);
      if (reduction > 0) ex.minutes = Math.max(minimum, Number((ex.minutes - reduction).toFixed(9)));
    }
  };
  const original = eligible.map(ex => ex.minutes);
  if (keep !== "aerobic") reduceAerobic();
  if (keep === "sets") return;

  // Each extra set costs the same time for one movement. Removing the largest
  // eligible increments first minimizes the number of lost sets.
  const rows = eligible.flatMap(ex => {
    if (ex.kind !== "resistance" || !wholePositive(ex.sets) || !wholePositive(ex.reps) || ex.restSeconds == null) return [];
    const allowed = rehab && orderFor(rehab, ex);
    if (rehab && !allowed) return [];
    const minimum = allowed ? allowed.minSets ?? allowed.sets ?? ex.sets : 1;
    if (!wholePositive(minimum) || ex.sets <= minimum) return [];
    return [{ ex, minimum, cost: (ex.reps * 3 + ex.restSeconds) / 60 }];
  }).sort((a, b) => b.cost - a.cost);
  if (profile?.maxResistanceSets != null) {
    // The same movement may be split across several entries, including fixed blocks.
    const allowance = profile.maxResistanceSets;
    const counts = new Map<string,number>();
    for (const ex of session.exercises.filter(e => e.kind === "resistance")) {
      const key = exerciseIdentity(ex);
      counts.set(key, (counts.get(key) ?? 0) + (executionSets(ex) ?? 0));
    }
    for (const { ex, minimum } of rows) {
      const key = exerciseIdentity(ex);
      const count = counts.get(key)!;
      const lost = Math.min(ex.sets! - minimum, Math.max(0, count - allowance));
      ex.sets! -= lost;
      counts.set(key, count - lost);
    }
  }
  for (const { ex, minimum, cost } of rows) {
    const excess = sessionMinutes(session) - limit;
    if (excess <= 0) break;
    ex.sets = Math.max(minimum, ex.sets! - Math.max(1, Math.ceil((excess - 1e-9) / cost)));
  }
  // Whole sets may save more than required. Keep any recoverable aerobic time.
  if (!keep) {
    eligible.forEach((ex, i) => { ex.minutes = original[i]; });
    reduceAerobic();
  }
}

export function shorteningLimit(member:Member, before:number, target?:number) {
  return Math.min(target ?? Number((before * 0.75).toFixed(9)), member.minutes ?? before);
}
