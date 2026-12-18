import { addDays, daysBetween, seoulDate, validDate } from '../dates';
import { factReady } from './member';
import { edition } from './references';
import { sessionTimingReady, totals } from './timing';
import type { Member, Plan } from './types';

export function editionState(today = seoulDate()) {
  if (!validDate(today) || today < edition.registry) return 'unavailable';
  return today > edition.through ? 'expired' : 'active';
}

export const holdReasons = {
  unavailable: '자료 확인일과 기기 날짜를 대조하세요.',
  expired: '문헌 재확인 기한이 지났습니다. 새 판본을 확인하세요.',
  rehab: '재활은 담당자의 프로토콜과 허용 범위를 먼저 확인하세요.',
  pending: '회원 정보·건강·제한과 계획의 필수 항목을 확인한 뒤 다시 검토하세요.',
  age: '현재 연결된 지침의 연령 범위 밖입니다.',
  activity: '이 계획에 연결할 유산소·저항운동 항목이 없습니다.',
};

type Reference = typeof edition.rows[number];
export type PlanEvidence = {status: keyof typeof holdReasons | 'ready'; rows: Reference[]};

// Resolve the scope from structured facts, never from the prose of a note.
// General population guidance cannot establish individual intensity or eligibility.
export function planEvidence(member: Member, plan: Plan, blocked: boolean, today = seoulDate()): PlanEvidence {
  const hold = (status: keyof typeof holdReasons): PlanEvidence => ({status, rows:[]});
  const state = editionState(today);
  if (state !== 'active') return hold(state);
  if (member.rehab || member.goal === 'rehab' || plan.goal === 'rehab') return hold('rehab');
  if (blocked || member.goal !== plan.goal || !plan.sourceConfirmed ||
      !factReady(member.information, false, today) || !factReady(member.health, true, today) ||
      member.restrictions.status !== 'not_applicable' || member.restrictions.value.trim() ||
      !factReady(member.restrictions, true, today)) return hold('pending');
  const age = member.age;
  if (age == null || !Number.isSafeInteger(age)) return hold('pending');
  const eligible = edition.rows.filter(row => age >= row.min && age <= row.max);
  if (!eligible.length) return hold('age');
  const kinds = new Set(plan.sessions.flatMap(s => s.exercises.map(e => e.kind)));
  if (!kinds.has('aerobic') && !kinds.has('resistance')) return hold('activity');
  const rows = eligible.filter(row => {
    switch (row.id) {
      case 'who-start': return true;
      case 'who-moderate': case 'who-vigorous': return kinds.has('aerobic');
      case 'who-strength-days': case 'kr-rest-days': return kinds.has('resistance');
    }
  });
  return {status:'ready', rows};
}

export function evidenceRecord(evidence: PlanEvidence) {
  // Store historical citations as text. Never navigate to links from a restored workspace.
  return {registry:edition.registry, digest:edition.digest, status:evidence.status,
    citations:evidence.rows.map(row => [row.sentence, row.author, row.version, row.location].join(' · '))};
}

export function weekMeasures(member:Member, plan: Plan) {
  if (member.rehab || member.goal === 'rehab' || plan.goal === 'rehab') return [];
  if (!validDate(plan.startDate) || !Number.isInteger(plan.weeks) || plan.weeks < 1 || plan.weeks > 8 ||
      plan.sessions.some(s => !validDate(s.date) || daysBetween(plan.startDate,s.date) < 0 ||
        daysBetween(plan.startDate,s.date) >= plan.weeks * 7)) return [];
  return Array.from({length:plan.weeks}, (_,index) => {
    const start = addDays(plan.startDate, index * 7);
    const sessions = plan.sessions.filter(s => daysBetween(start,s.date) >= 0 && daysBetween(start,s.date) < 7);
    const days = new Set(sessions.filter(s => s.exercises.some(e => e.kind === 'resistance')).map(s => s.date));
    const amount = sessions.every(s => sessionTimingReady(s)) ? totals(sessions) : null;
    return {start, count:sessions.length, resistanceDays:days.size, amount};
  });
}
