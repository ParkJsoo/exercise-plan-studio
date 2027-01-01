import { executionSets, sessionTimingReady, totals, type Alternative, type Member, type Plan, type Session } from './model';
import { secondsLabel } from './sideDose';

export function briefMinutes(value: number) {
  if (!value) return "0분";
  // Use seconds for recurring decimals. Ignore only floating point timing noise.
  const exact = value * 60;
  const nearest = Math.round(exact);
  if (nearest > 0 && Math.abs(exact - nearest) < 1e-5) return secondsLabel(nearest);
  return '약 ' + secondsLabel(Math.ceil(exact));
}

export function impactTotals(rows:Session[],member:Member){
  if (!rows.length || rows.some(s=>!s.exercises.length)) return undefined;
  if (rows.every(s=>sessionTimingReady(s,member.rehab))) return totals(rows);
  if (member.rehab || rows.some(s=>s.circuit)) return undefined;
  // An incomplete dose affects time, but independent amounts can still be compared.
  const exercises=rows.flatMap(s=>s.exercises);
  const values=totals(rows);
  return {
    minutes:undefined,
    sets:exercises.every(e=>e.kind!=='resistance' || (Number.isSafeInteger(executionSets(e)) &&
      (executionSets(e)??0)>0)) ? values.sets : undefined,
    aerobicMinutes:exercises.every(e=>e.kind!=='aerobic' || (Number.isFinite(e.minutes) &&
      (e.minutes??0)>0)) ? values.aerobicMinutes : undefined,
  };
}

export function comparisonChanges(plan:Plan,option:Alternative) {
  // Every current alternative retains exercise IDs, session IDs and week boundaries.
  const originals=new Map(plan.sessions.map(s=>[s.id,s]));
  return option.plan.sessions.flatMap(after=>{
    const before=originals.get(after.id);
    if (!before) return [];
    const nextById=new Map(after.exercises.map(ex=>[ex.id,ex]));
    const exercises=before.exercises.flatMap(ex=>{
      const next=nextById.get(ex.id);
      return next && JSON.stringify(ex)!==JSON.stringify(next)?[{before:ex,after:next}]:[];
    });
    return exercises.length || before.date!==after.date?[{before,after,exercises}]:[];
  }).sort((a,b)=>a.before.date.localeCompare(b.before.date));
}
