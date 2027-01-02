import { addDays, validDate } from '../dates';
import { createEntryId } from '../entryId';
import { matchesRecord } from '../resistanceDose';
import { defaultLoads } from './catalog';
import type { Exercise, Goal, Member, Plan, Session } from './types';

const defaultProgression = "첫 주가 끝나기 전 수행 가능 여부·노력도·회복·불편과 환경 변화를 확인합니다. 이후 주차의 부하는 자동으로 증가하지 않습니다.";

// A checkpoint is a conversation about actual performance. Calendar
// changes never establish readiness or authorize automatic loading.
export function weeklyCheck(goal:Exclude<Goal,'rehab'>) {
  const focus={
    strength:'같은 부하에서 자세와 속도, 실제 반복 횟수를',
    hypertrophy:'동작 범위를 지킨 세트 수와 마지막 세트의 반복 여유를',
    fitness:'운동 중 대화가 가능했는지와 실제 운동 시간을',
    body_composition:'실천한 운동일 수와 유산소 시간, 저항운동을 마친 정도를',
  }[goal];
  return '매주 '+focus+' 확인하세요. 다음 운동 전까지 회복되지 않거나 불편이 남으면 해당 동작을 쉬고 전문가와 상의하세요.';
}

export function standardProgression(plan:Plan) {
  if(plan.progression===defaultProgression)return true;
  if(plan.origin!=='generated' || plan.goal==='rehab')return false;
  const current=weeklyCheck(plan.goal);
  const prior=current.replace('전문가와 상의하세요.', '담당자와 상의하세요. 여유가 있어도 분량 변경은 담당자와 정하세요.');
  return plan.progression===current || plan.progression===prior;
}

export class PlanInputError extends Error {
  constructor(readonly field: 'source' | 'startDate' | 'weeks', message: string) {
    super(message);
  }
}

export function emptyPlan(member: Member, startDate: string, weeks = 4): Plan {
  const dateOK = validDate(startDate);
  if (!dateOK || !Number.isInteger(weeks) || weeks < 1 || weeks > 8) {
    throw new PlanInputError(dateOK ? 'weeks' : 'startDate', "시작일과 1~8주 기간을 확인하세요.");
  }
  return { id: createEntryId(), revision: 1, startDate, weeks, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul",
    goal: member.goal, sessions: [], checkpoint: addDays(startDate, 6),
    progression: member.rehab?.progression || defaultProgression,
    sourceText: "", sourceConfirmed: true, origin: "manual" };
}

export function refreshDraftLoadGuidance(plan: Plan, member: Member): Plan {
  if (member.rehab || plan.goal === "rehab" || member.goal === "rehab") return plan;
  // Older cards and manually reclassified exercises inherited the resistance default.
  const legacyDefault = (exercise: Exercise) => exercise.kind !== "resistance" && exercise.load === defaultLoads.resistance &&
    !exercise.sourceQuote.trim();
  if (!plan.sessions.some(session => session.exercises.some(legacyDefault))) return plan;
  return editPlan(plan, draft => {
    for (const exercise of draft.sessions.flatMap(session => session.exercises)) {
      if (legacyDefault(exercise)) exercise.load = defaultLoads[exercise.kind];
    }
  });
}

export function editPlan(plan: Plan, update: (draft: Plan) => void): Plan {
  const next = structuredClone(plan); update(next); next.id = plan.id; next.revision = plan.revision + 1;
  for (const s of next.sessions) {
    const prior=plan.sessions.find(row=>row.id===s.id);
    for (const ex of s.exercises) {
      if (!ex.startBinding) continue;
      const old=prior?.exercises.find(item=>item.id===ex.id);
      const count=(exercise?:Exercise)=>exercise?.allocation?.primary?.quantity ?? exercise?.allocation?.support?.quantity;
      const sameBinding=old?.startBinding?.cardId===ex.startBinding.cardId &&
        old.startBinding.equipmentKey===ex.startBinding.equipmentKey;
      if (!matchesRecord(ex.startBinding,s,ex) || (sameBinding && (count(old)??1)!==(count(ex)??1))) {
        ex.sets=null; ex.reps=null; ex.restSeconds=null;
        delete ex.startBinding;
      }
    }
    if (!s.circuit) continue;
    if (!prior || prior.date!==s.date || prior.placeId!==s.placeId || JSON.stringify(prior.exercises)!==JSON.stringify(s.exercises)){
      s.circuit.observation='unknown';
      s.circuit.checkedFor='';
    }
  }
  return next;
}

export function filterSessions(plan: Plan, view: "day" | "week" | "month" | "period", anchor: string): Session[] {
  if (view !== "period" && !validDate(anchor)) return [];
  let start = anchor, end = anchor;
  if (view === "week") { const weekday = new Date(`${anchor}T00:00:00Z`).getUTCDay(); start = addDays(anchor, -((weekday + 6) % 7)); end = addDays(start, 6); }
  return plan.sessions.filter((session) => view === "period" || view === "month" ? view === "period" || session.date.slice(0, 7) === anchor.slice(0, 7) : session.date >= start && session.date <= end).sort((a, b) => a.date.localeCompare(b.date));
}

export function restorePlan(current: Plan, previous: Plan): Plan {
  if (current.id !== previous.id) throw new Error("같은 계획의 이전 초안만 복원할 수 있습니다.");
  const restored = structuredClone(previous); restored.revision = current.revision + 1; return restored;
}
