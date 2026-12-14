import { type ExerciseChoice, writtenChoiceIssue, choiceIssue, choiceProblem, forbidden, preference, activeChoices, linkedChoiceLine } from './exerciseChoicesModel';
import { goalDose, reserveConflict } from './goalDose';
import { restrictionIssue, walkingCue } from './restrictionNotes';
import { invalidRpeIntensity } from './importIntensity';
import { hasResponse, responseIssues } from './trainingResponse';
import { sharedPurpose } from './recoveryPurpose';
import { aerobicNotes, aerobicNoteIssue } from './aerobicNotes';
import { inScope, scheduledDoses, scheduledDoseIssue } from './scheduledDose';
import { memoChecks } from './memoDose';
import { mentionsDose, writtenLimit } from './doseLimits';
import { matchesMovementRestriction, sameMovementName, doseText, sameAmount, matchesRecord, priorRecords, recordProblem, selectedRecords, type ResistanceRecord } from './resistanceDose';
import { isoWeekday, validWeekdays, weekdayNames, weekPatterns } from "./weekdays";
import { tugDoseFields, tugMention, tugNotice, tugSourceMention, type TugRecord } from './assessment';
import { circuitFindings, type Circuit } from './circuit';
import { assistanceConflict, assistanceMessage, caneConflict, outsideDepth, facility, facilityConflict, facilityLimit } from './facility';
import { directed, missingOrderGrade, keyOf, orderFor, orderGroups, orderIssues, omissions, pendingComparison, sameDose, type OrderRole } from './rehabOrders';
import { noAnchor } from './inventory';
import { suspensionLimit, suspensionMismatch, suspension } from './suspension';
import { impactCorrection, impactLimit, impactMismatch } from './impact';
import { siteRule, handTool, sideFields, secondsLabel, type SideDose } from './sideDose';
import { sideInfo, sideOf, ambiguousVariant } from './sideMovement';
import { comparable, everyday, manualCards, movementName, timingHint, sideTimingHint } from './everyday';
import { assignStock, equipmentIssues, normalizedExerciseName, sessionEnvironment } from './sessionEquipment';
import { validDate } from './dates';
export { validDate } from './dates';
import { allocationLabel, placeAt, placeIssue, type Allocation, type Inventory } from './inventory';
import { differentSettings, missingSettings, settingsFor, setupLabel, toolKeys, TOOL_LABELS, unresolved, type ToolSettings } from './tools';
import { scheduledDateIssues } from './scheduledDate';
import { progressionConflict } from './progressionConflict';
import { createEntryId } from './entryId';
/** Canonical planning model. This policy checks explicit conditions; it is not clinical clearance. */
export const POLICY_VERSION = "studio-2026-12-14.88";
export type FactStatus = "confirmed" | "unknown" | "not_applicable" | "conflict";
export type Fact = { status: FactStatus; value: string; source: string; confirmedAt: string };
export type Goal = "fitness" | "body_composition" | "strength" | "hypertrophy" | "rehab";
export const GOAL_LABELS: Record<Goal, string> = {
  fitness: "체력 증진", body_composition: "체성분 관리", strength: "근력", hypertrophy: "근비대", rehab: "운동 복귀 · 확인된 재활 범위",
};
export type Kind = "resistance" | "aerobic" | "mobility";
export type Exercise = {
  startBinding?:Pick<ResistanceRecord,'cardId'|'equipmentKey'> & {
    observed?:{performedOn:string;sessionDate:string;sessionId:string;memberRevision:number};
  };
  orderId?:string; sideDose?:SideDose;
  blockMinutes?: number | null;
  allocation?: Allocation;
  tools?: ToolSettings;
  id: string; cardId: string; name: string; purpose: string; kind: Kind; equipment: string;
  sets: number | null; reps: number | null; minutes: number | null; restSeconds: number | null;
  intensity: string; load: string; instructions: string; adjustment: string; sourceQuote: string;
};
export type AllowedExercise = {
  orderId?:string; variantConfirmed?:boolean; role?:OrderRole; group?:string; sideDose?:SideDose;
  unitKg?: number | null; units?: number | null;
  tools?: ToolSettings;
  exerciseId: string; name?: string; kind?: Kind; purpose?: string; equipment?: string;
  sets?: number | null; reps?: number | null; minutes?: number | null; restSeconds?: number | null;
  minSets?: number | null; minReps?: number | null; minMinutes?: number | null;
  maxSets?: number | null; maxReps?: number | null; maxMinutes?: number | null;
  intensity: string; instructions: string; load?: string; adjustment?: string;
};
export type Rehab = {
  status: FactStatus; protocol: string; version: string; source: string; stage: string;
  functionalStatus: string; restrictions: string; progression: string; confirmedBy: string;
  confirmedAt: string; sessionsPerWeek?:number|null; maxSessionsPerWeek?: number | null; allowed: AllowedExercise[];
};
export type TrainingProfile = {
  resistanceRecords?: ResistanceRecord[];
  familiarOnly?: boolean;
  familiarResistanceIds: string[];
  aerobicCardId: "walk" | "cycle" | null;
  startAerobicMinutes?: number | null;
  maxAerobicMinutes: number | null;
  maxResistanceSets: number | null;
};
export type Member = {
  exerciseChoices?:ExerciseChoice[];
  experienceFromMovements?: boolean;
  memoContext?: Partial<Record<'information'|'experience'|'activity',{raw:string;lines:string[]}>>;
  assessments?: TugRecord[];
  inventory?: Inventory;
  tools?: ToolSettings;
  revision: number; age: number | null; goal: Goal; experience: string; activity: string;
  availableWeekdays?: number[] | null;
  recentSessions?: number | null; recentResistanceDays?: number | null; recentWeekEnd?: string;
  preferredDaysPerWeek?: number | null; preferredMinutes?: number | null;
  equipment: string[]; daysPerWeek: number | null; minutes: number | null;
  health: Fact; restrictions: Fact; information: Fact; rehab: Rehab | null; trainingProfile?: TrainingProfile;
};
export type Session = { circuit?: Circuit; placeId?: string; id: string; date: string; title: string; exercises: Exercise[] };
export type Plan = {
  draftReferences?:Pick<ResistanceRecord,'cardId'|'equipmentKey'>[];
  id: string; revision: number; startDate: string; weeks: number; timezone: string; goal: Goal;
  sessions: Session[]; checkpoint: string; progression: string; sourceText: string;
  sourceComparedWithOrders?:boolean; sourceConfirmed: boolean; origin: "generated" | "imported" | "manual";
};
export const EXERCISE_FIELD_LABELS = {
  ...sideFields, other:"오른팔 덤벨", conditions:"수행 조건", grip:"양손 간격", strapGrip:"스트랩 잡는 위치", blockMinutes:"준비·전환·휴식 포함 총시간 (분)",
  ...TOOL_LABELS, quantity:"사용 수량", support:"함께 필요한 장비", supportQuantity:"함께 쓰는 수량", allocation: "장소별 장비 선택",
  name: "운동 이름", purpose: "운동 목적", sets: "세트", reps: "세트당 반복", minutes: "운동 시간 (분)",
  restSeconds: "세트 사이 휴식 (초)", equipment: "필요 장비", intensity: "강도·척도",
  load: "부하 또는 현장 부하 결정 방법", instructions: "수행 설명", adjustment: "조절·중단·재확인 조건",
} as const;
export type ExerciseField = keyof typeof EXERCISE_FIELD_LABELS;
export type Finding = {
  id: string; status: "conflict" | "unknown" | "unsupported" | "option" | "clear";
  blocking: boolean; title: string; detail: string; memberField?: string; planField?: "circuit" | "setup" | "source" | "period" | "schedule"; sessionId?: string; exerciseId?: string;
  exerciseFields?: ExerciseField[];
};
export type Review = { key: string; policyVersion: string; reviewedAt: string; findings: Finding[] };
export type AlternativeObjective = "use_start" | "replace_exercise" | "shorten_session" | "extend_aerobic" | "reschedule_week" | "manual";
export type AlternativeRequest = {
  scope: "exercise" | "session" | "week"; sessionId?: string; exerciseId?: string; week?: number;
  reason: string; goal: string; objective?: AlternativeObjective; targetMinutes?: number;
  keepVolume?: "sets" | "aerobic";
  aerobicConfirmationKey?: string;
  targetEquipment?: string; targetFirstDate?: string; minAerobicMinutes?: number; maxAddedAerobicMinutes?: number;
};
type ObservedOption={description:string; unavailable?:string; plan?:Plan};
export type Alternative = {
  observation?:ObservedOption;
  id: string; baseKey: string; scope: AlternativeRequest["scope"]; title: string; reason: string;
  objective: AlternativeObjective; targetMinutes?: number; requestedGoal: string; preserved: string; changed: string; tradeoff: string; plan: Plan;
};
export type FinalizedPlan = {
  id: string; confirmedAt: string; confirmedBy: string; member: Member; plan: Plan; review: Review; bodyRevision: number;
};
export type Card = { id: string; name: string; purpose: string; kind: Kind; equipment: string; instructions: string };
const machineCards = {
  legPress: { id: "machine-leg-press", name: "머신 레그 프레스", purpose: "하체 밀기", kind: "resistance",
    equipment: "레그 프레스 머신", instructions: "좌석과 발판 위치를 맞추고 등을 지지한 상태에서 담당자가 확인한 범위로 발판을 밀어냅니다." },
  hipThrust: { id: "machine-hip-thrust", name: "머신 힙 쓰러스트", purpose: "엉덩관절 펴기", kind: "resistance",
    equipment: "힙 쓰러스트 머신", instructions: "기구에 맞게 골반 패드와 발 위치를 조절하고 확인한 범위에서 엉덩관절을 펴는 동작을 연습합니다." },
  chestPress: { id: "machine-chest-press", name: "머신 체스트 프레스", purpose: "상체 밀기", kind: "resistance",
    equipment: "체스트 프레스 머신", instructions: "좌석과 손잡이 위치를 맞추고 등을 지지한 상태에서 확인한 범위로 손잡이를 밀어냅니다." },
  seatedRow: { id: "machine-seated-row", name: "머신 시티드 로우", purpose: "상체 당기기", kind: "resistance",
    equipment: "시티드 로우 머신", instructions: "좌석과 몸통 지지 위치를 맞추고 몸통을 유지한 채 확인한 범위로 손잡이를 당깁니다." },
} satisfies Record<string, Card>;
export const MACHINE_EQUIPMENT = Object.values(machineCards).map(card => card.equipment);
export const CARDS: Card[] = [
  { id: "squat", name: "맨몸 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "맨몸", instructions: "발을 안정적으로 딛고 앉았다 일어납니다. 처음에는 발이 들리지 않고 반복할 수 있는 깊이를 담당자와 정합니다." },
  { id: "chair-squat", name: "의자 앉았다 일어나기", purpose: "하체 밀기", kind: "resistance", equipment: "의자", instructions: "움직이지 않는 의자를 사용해 앉았다 일어납니다. 처음에 담당자와 의자 높이와 손으로 짚을 곳을 정한 후 같은 조건으로 반복합니다." },
  { id: "goblet-squat", name: "덤벨 고블릿 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "덤벨", instructions: "덤벨을 몸 가까이 유지하고 확인한 가동 범위에서 앉았다 일어납니다." },
  { id: "bridge", name: "힙 브리지", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "맨몸", instructions: "발로 밀어 엉덩이 들기. 허리를 젖히지 않을 높이를 함께 정하세요." },
  { id: "dumbbell-hinge", name: "덤벨 힙 힌지", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "덤벨", instructions: "중립을 유지할 수 있는 범위에서 엉덩이를 뒤로 보내고 일어납니다. 동작을 먼저 지도받습니다." },
  { id: "wall-push", name: "벽 밀기", purpose: "상체 밀기", kind: "resistance", equipment: "맨몸", instructions: "튼튼한 벽 짚고 팔 굽혀 펴기. 몸통은 곧게, 발 위치로 강도 조절." },
  { id: "push-up", name: "지지 높이 조절 푸시업", purpose: "상체 밀기", kind: "resistance", equipment: "맨몸", instructions: "안정적인 지지면과 높이를 전문가가 선택하고 몸통을 유지하며 팔을 굽혔다 폅니다." },
  { id: "band-row", name: "밴드 로우", purpose: "상체 당기기", kind: "resistance", equipment: "밴드", instructions: "밴드와 고정점의 안전을 확인한 뒤 팔꿈치를 몸 뒤쪽으로 당깁니다." },
  { id: "dumbbell-row", name: "덤벨 로우", purpose: "상체 당기기", kind: "resistance", equipment: "덤벨", instructions: "몸을 안정적으로 지지하고 몸통을 돌리지 않습니다. 한 팔로 덤벨을 당겼다 내리면 하나로 셉니다. 좌우를 번갈아 합산합니다." },
  { id: "bird-dog", name: "버드독", purpose: "몸통 조절", kind: "resistance", equipment: "맨몸", instructions: "네발 기기에서 몸통을 안정적으로 유지합니다. 한쪽 팔 또는 다리를 뻗었다 돌아오면 하나로 셉니다. 좌우를 번갈아 합산합니다." },
  { id: "dead-bug", name: "데드버그", purpose: "몸통 조절", kind: "resistance", equipment: "맨몸", instructions: "누워서 몸통을 안정적으로 유지합니다. 한쪽 팔 또는 다리를 천천히 뻗었다 돌아오면 하나로 셉니다. 좌우를 번갈아 합산합니다." },
  { id: "walk", name: "걷기", purpose: "유산소 활동", kind: "aerobic", equipment: "맨몸", instructions: "평탄하고 안전한 공간에서 대화 가능한 속도로 시작하고 반응을 확인합니다." },
  { id: "cycle", name: "고정식 자전거", purpose: "유산소 활동", kind: "aerobic", equipment: "자전거", instructions: "안장 위치를 맞추고 가벼운 저항으로 시작하여 호흡과 불편 여부를 확인합니다." },
  { id: "warm-up", name: "준비 움직임", purpose: "준비", kind: "mobility", equipment: "맨몸", instructions: "본운동 동작을 편안한 범위와 낮은 노력으로 연습합니다." },
  { id: "cool-down", name: "정리 움직임", purpose: "정리", kind: "mobility", equipment: "맨몸", instructions: "활동 속도를 낮추고 호흡과 불편 여부를 확인합니다." },
  { id: "step-up", name: "스텝박스 스텝업", purpose: "하체 밀기", kind: "resistance", equipment: "스텝박스",
    instructions: "앞을 보고 발 전체를 디딘 뒤 올라갔다 돌아오면 1회입니다. 앞발을 번갈아 디디며 좌우를 합산합니다. 점프하지 않습니다." },
  { id: "ball-squat", name: "메디슨볼 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "메디슨볼",
    instructions: "공을 두 손으로 가슴 앞에 고정하고 확인한 범위에서 앉았다 일어납니다. 공을 던지지 않습니다." },
  { id: "barbell-rdl", name: "바벨 루마니안 데드리프트", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "바벨",
    instructions: "무릎을 약간 굽히고 바를 몸 가까이 둡니다. 허리 자세를 유지하며 엉덩이를 뒤로 보냈다가 확인한 범위에서 일어납니다." },
  ...Object.values(machineCards),
  ...manualCards,
];
const clone = <T>(value: T): T => structuredClone(value);
const defaultProgression = "첫 주가 끝나기 전 수행 가능 여부·노력도·회복·불편과 환경 변화를 확인합니다. 이후 주차의 부하는 자동으로 증가하지 않습니다.";
// A checkpoint is a conversation about actual performance. Calendar
// changes never establish readiness or authorize automatic loading.
function weeklyCheck(goal:Exclude<Goal,'rehab'>) {
  const focus={
    strength:'같은 부하에서 자세와 속도, 실제 반복 횟수를',
    hypertrophy:'동작 범위를 지킨 세트 수와 마지막 세트의 반복 여유를',
    fitness:'운동 중 대화가 가능했는지와 실제 운동 시간을',
    body_composition:'실천한 운동일 수와 유산소 시간, 저항운동을 마친 정도를',
  }[goal];
  return '매주 '+focus+' 확인하세요. 다음 운동 전까지 회복되지 않거나 불편이 남으면 해당 동작을 쉬고 담당자와 상의하세요. 여유가 있어도 분량 변경은 담당자와 정하세요.';
}

function standardProgression(plan:Plan) {
  return plan.progression===defaultProgression ||
    (plan.origin==='generated' && plan.goal!=='rehab' && plan.progression===weeklyCheck(plan.goal));
}

const defaultAerobicIntensity = "대화가 가능한 노력으로 시작, 첫 수행에서 전문가 확인";
const defaultMobilityIntensity = "편안한 범위에서 호흡이 가쁘지 않은 낮은 노력으로 수행";
const defaultLoads: Record<Kind, string> = {
  resistance: "가벼운 부하로 동작을 확인한 뒤 목표 반복을 정확한 형태로 수행할 부하를 전문가가 선택합니다. 첫 세션 반응을 보고 조정합니다.",
  aerobic: defaultAerobicIntensity,
  mobility: defaultMobilityIntensity,
};
export const defaultExerciseLoad = (kind: Kind): string => defaultLoads[kind];
const defaultAdjustment = "새롭거나 악화되는 불편, 예상과 다른 반응이 있으면 해당 운동을 중단하고 담당자와 수행 범위를 재확인합니다.";
export const blankFact = (): Fact => ({ status: "unknown", value: "", source: "", confirmedAt: "" });
export function blankMember(): Member {
  return { revision: 1, age: null, goal: "fitness", experience: "", activity: "", equipment: [], daysPerWeek: null,
    minutes: null, health: blankFact(), restrictions: blankFact(), information: blankFact(), rehab: null };
}
const seoulDayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
export function seoulDate(time = new Date()): string {
  const parts = Object.fromEntries(seoulDayFormatter.formatToParts(time).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function addDays(date: string, days: number): string {
  if (!validDate(date) || !Number.isInteger(days)) throw new Error("유효한 날짜와 일수를 입력하세요.");
  const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export function daysBetween(start: string, end: string): number {
  return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000;
}
export function emptyPlan(member: Member, startDate: string, weeks = 4): Plan {
  if (!validDate(startDate) || !Number.isInteger(weeks) || weeks < 1 || weeks > 8) throw new Error("시작일과 1~8주 기간을 확인하세요.");
  return { id: createEntryId(), revision: 1, startDate, weeks, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul",
    goal: member.goal, sessions: [], checkpoint: addDays(startDate, 6),
    progression: member.rehab?.progression || defaultProgression,
    sourceText: "", sourceConfirmed: true, origin: "manual" };
}
export function makeExercise(cardId = "squat", tools?: ToolSettings): Exercise {
  const card = CARDS.find((candidate) => candidate.id === cardId);
  const kind = card?.kind ?? "resistance";
  return { id: createEntryId(), cardId, tools: settingsFor(card?.equipment ?? "", tools), name: card?.name ?? "직접 입력 운동", purpose: card?.purpose ?? "", kind,
    equipment: card?.equipment ?? "맨몸", sets: kind === "resistance" ? 2 : null,
    reps: kind === "resistance" ? 8 : null, minutes: kind === "resistance" ? null : 5,
    restSeconds: kind === "resistance" ? 60 : 0,
    intensity: kind === "aerobic" ? defaultAerobicIntensity : kind === "mobility" ? defaultMobilityIntensity : "시작 옵션: 자각적 노력 0~10 중 4~6, 첫 수행에서 전문가 확인",
    load: card && toolKeys(card.equipment).length ? "확인한 장비 설정을 유지하고 바꾸기 전에 담당자와 다시 확인합니다." : defaultLoads[kind],
    instructions: card?.instructions ?? "", adjustment: defaultAdjustment, sourceQuote: "",
    ...(everyday(cardId) ? {sets:null, reps:null, minutes:null, restSeconds:null, intensity:"", load:"", blockMinutes:null} : {}) };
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
function canExtendAerobicExercise(exercise: Exercise): boolean {
  if (exercise.kind !== "aerobic" || !["walk", "cycle"].includes(exercise.cardId) || exercise.sourceQuote.trim()) return false;
  const card = CARDS.find(item => item.id === exercise.cardId);
  // Individual instructions can prescribe a maximum duration which the numeric checks do not interpret.
  return !!card && exercise.name === card.name && exercise.purpose === card.purpose && exercise.equipment === card.equipment &&
    exercise.instructions === card.instructions && exercise.intensity === defaultAerobicIntensity &&
    exercise.load === defaultLoads.aerobic && exercise.adjustment === defaultAdjustment;
}
function equipmentAvailable(member: Member, equipment: string): boolean {
  return equipment === "맨몸" || member.equipment.includes(equipment);
}
function setupMatches(member: Member, ex: Exercise): boolean {
  return !missingSettings(ex.equipment, ex.tools).length && !differentSettings(ex.equipment, ex.tools, member.tools).length;
}
export function allowedExercise(allowed: AllowedExercise): Exercise {
  const task=directed(allowed.exerciseId);
  const exercise = makeExercise(allowed.exerciseId, allowed.tools);
  exercise.orderId=keyOf(allowed);
  if (task) return {...exercise, name:task.name, purpose:task.purpose, equipment:task.equipment,
    kind:task.id==='r1-slide'||task.id==='r1-stick'?'mobility':'resistance',
    sets:null,reps:null,minutes:null,restSeconds:null,tools:settingsFor(task.equipment,allowed.tools),
    sideDose:clone(allowed.sideDose??{}),intensity:allowed.intensity,instructions:allowed.instructions,
    load:allowed.load??'',adjustment:allowed.adjustment??''};
  return { ...exercise, name: allowed.name || exercise.name, purpose: allowed.purpose || exercise.purpose, kind: allowed.kind || exercise.kind,
    equipment: allowed.equipment || exercise.equipment, sets: allowed.sets ?? null, reps: allowed.reps ?? null, minutes: allowed.minutes ?? null,
    restSeconds: allowed.restSeconds ?? null, intensity: allowed.intensity, instructions: allowed.instructions,
    load: allowed.load ?? "",
    adjustment: allowed.adjustment ?? "" };
}
function prepareRehabGroups(member: Member, rehab: Rehab, session: Session): Exercise[][] {
  const groups=orderGroups(rehab.allowed);
  if (!groups.length) throw new Error('선택 운동만 있으면 자동 구성하지 않습니다. 직접 작성에서 사용할 지시를 선택하세요.');
  return groups.map(rows=>{
    const options:Exercise[]=[], messages:string[]=[];
    for (const row of rows) {
      const ex=assignStock(member,session,allowedExercise(row),true);
      const excluded=choiceIssue(member,session.date,ex);
      if(excluded){messages.push(excluded+' · 재활 지시와 대조하세요.');continue;}
      const issues=equipmentIssues(member,session,ex);
      if (!member.inventory && (!equipmentAvailable(member,ex.equipment) || !setupMatches(member,ex)))
        issues.push({status:'conflict',message:ex.equipment+' 사용 조건 확인'});
      if (!issues.length) { options.push(ex); continue; }
      const actual=member.inventory ? placeAt(member.inventory,session.placeId)?.items.filter(i=>i.equipment===ex.equipment)
        .map(i=>setupLabel(i.equipment,i.tools)).join(', ') : setupLabel(ex.equipment,member.tools);
      const detail=toolKeys(ex.equipment).length ? '허용 설정은 '+setupLabel(ex.equipment,ex.tools)+', 현재 환경은 '+(actual||'사용 불가')+'입니다. ' : '';
      messages.push(ex.name+' · '+detail+issues.map(p=>p.message).join(' '));
    }
    if (!options.length) {
      const purpose=rows[0].exerciseId==='step-up'?'계단 오르기':allowedExercise(rows[0]).purpose;
      throw new Error(session.date+' · '+purpose+'에 확인한 장비로 수행할 수 있는 허용 운동이 없습니다. '+messages.join(' / '));
    }
    return options;
  });
}
function exerciseTiming(ex: Exercise): { active: number; rest: number } {
  const active = ex.kind === "resistance" ? ((ex.sets ?? 0) * (ex.reps ?? 0) * 3 / 60) : (ex.minutes ?? 0);
  const rest = ex.kind === "resistance" ? Math.max(0, (ex.sets ?? 0) - 1) * (ex.restSeconds ?? 0) / 60 : (ex.restSeconds ?? 0) / 60;
  return { active, rest };
}
function exerciseMinutes(exercise: Exercise): number {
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
function trainingProfileIssues(profile: TrainingProfile): string[] {
  const issues: string[] = [];
  if (new Set(profile.familiarResistanceIds).size !== profile.familiarResistanceIds.length ||
      profile.familiarResistanceIds.some(id => !CARDS.some(card => card.id === id && !everyday(id) && card.kind === "resistance"))) {
    issues.push("확인한 저항운동");
  }
  if (profile.aerobicCardId !== null && !["walk", "cycle"].includes(profile.aerobicCardId)) issues.push("현재 유산소 운동");
  return [...issues, ...limitIssues(profile)];
}

function limitIssues(profile: TrainingProfile): string[] {
  const issues: string[] = [];
  if (profile.maxAerobicMinutes !== null && (!finitePositive(profile.maxAerobicMinutes) || profile.maxAerobicMinutes > 240)) {
    issues.push("회당 유산소 시간 상한");
  }
  if (profile.maxResistanceSets !== null && (!wholePositive(profile.maxResistanceSets) || profile.maxResistanceSets > 20)) {
    issues.push("운동당 세트 상한");
  }
  return issues;
}

function rehabLimitProblem(member: Member) {
  const profile = member.trainingProfile;
  if (!member.rehab || !profile || (profile.maxAerobicMinutes == null && profile.maxResistanceSets == null)) return;
  if (!confirmedTraining(member)) return "입력된 운동량 상한의 출처와 확인일을 기본 정보·환경에서 먼저 확인하세요.";
  const invalid = limitIssues(profile);
  if (invalid.length) return invalid.join(" · ") + " 값을 확인하세요.";
}

// A manual alias counts towards a ceiling, but must not authorize a load or a substitution.
function resistanceLimitKey(ex: Exercise) {
  if (ex.cardId==='custom' || !ex.cardId) {
    const machine=CARDS.find(card=>card.id.startsWith('machine-') && matchesMovementRestriction(ex.name,card,ex.equipment));
    if (machine) return machine.id;
  }
  return exerciseIdentity(ex);
}

function resistanceTotals(exercises: Exercise[]) {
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

// Keep every prescribed amount intact. A choice is a whole order, never a partial dose.
// Track only set totals that can still combine with a later order (e.g. left/right).
function boundedOrders(session: Session, groups: Exercise[][], member: Member, profile: TrainingProfile) {
  const cardio = profile.maxAerobicMinutes ?? Infinity;
  const sets = profile.maxResistanceSets ?? Infinity;
  let partial: Exercise[][] = [[]];
  for (const [index, group] of groups.entries()) {
    const future = new Set(groups.slice(index + 1).flat().map(exerciseIdentity));
    const best = new Map<string,{minutes:number; exercises:Exercise[]}>();
    for (const prefix of partial) for (const ex of group) {
      const exercises = [...prefix,ex];
      const slot = {...session, exercises};
      const aerobic = totals([slot]).aerobicMinutes;
      const counts = resistanceTotals(exercises);
      if (aerobic > cardio + 1e-9 || [...counts.values()].some(value => value > sets)) continue;
      const minutes = sessionMinutes(slot);
      if (minutes > member.minutes!) continue;
      const key = JSON.stringify([profile.maxAerobicMinutes == null ? 0 : aerobic,
        profile.maxResistanceSets == null ? [] : [...future].map(id => counts.get(id) ?? 0)]);
      if (!best.has(key) || minutes < best.get(key)!.minutes) best.set(key, {minutes, exercises});
    }
    partial = [...best.values()].map(row => row.exercises);
    if (!partial.length) {
      const caps = [profile.maxAerobicMinutes == null ? "" : "유산소 합계 " + cardio + "분",
        profile.maxResistanceSets == null ? "" : "운동당 " + sets + "세트"].filter(Boolean).join(" · ");
      // Name only mandatory orders that would exceed a limit even without any choice group.
      const required = groups.flat().filter(ex => orderFor(member.rehab!,ex)?.role === "required");
      const excess: string[] = [];
      if (totals([{...session,exercises:required}]).aerobicMinutes > cardio + 1e-9) {
        for (const ex of required) if (ex.kind === "aerobic") excess.push(ex.name + " " + ex.minutes + "분");
      }
      for (const [id,count] of resistanceTotals(required)) {
        if (count > sets) excess.push(required.find(ex=>resistanceLimitKey(ex)===id)!.name + " " + count + "세트");
      }
      const conflict = excess.length ? "필수 지시 " + excess.join(", ") + ". " : "";
      throw new Error(session.date + " · " + conflict + "재활 지시의 실행량과 휴식을 유지하면서 확인한 상한(" + caps +
        ", 회당 " + member.minutes + "분)을 지키는 구성이 없습니다. 담당자와 지시 및 상한을 다시 확인하세요.");
    }
  }
  return partial[0];
}

function usableResistance(env: Member, card: Pick<Card,'id'|'equipment'>) {
  return (!env.inventory || card.id !== 'wall-push' || env.equipment.includes('벽')) &&
    equipmentAvailable(env, card.equipment) && !missingSettings(card.equipment, env.tools).length;
}

function resistanceMismatch(ex: Exercise, ids: string[]) {
  const name = normalizedExerciseName(ex.name);
  const named = CARDS.find(card=>normalizedExerciseName(card.name)===name || (card.kind==="resistance" && sameMovementName(name,card)));
  if (ex.kind!=='resistance' && named?.kind!=='resistance' && !CARDS.some(c=>c.id===ex.cardId && c.kind==='resistance')) return;
  if (!named) return 'unknown';
  if (named.kind!=='resistance' || ex.kind!==named.kind || named.equipment!==ex.equipment ||
      (ex.cardId!=='custom' && ex.cardId!==named.id) || !ids.includes(named.id)) return 'conflict';
}

export function confirmedTraining(member: Member) {
  return factReady(member.information);
}

export function confirmedRecentSessions(member:Member):number|undefined {
  const {recentSessions:n,recentWeekEnd:end}=member;
  if (member.rehab || member.goal==='rehab' || !confirmedTraining(member) || n==null ||
      !Number.isSafeInteger(n) || n<0 || !end || !validDate(end) || end>member.information.confirmedAt) return;
  if (daysBetween(end,member.information.confirmedAt)>7) return;
  return n;
}

// Count distinct days with resistance work, never infer them from total sessions.
export function confirmedResistanceDays(member:Member):number|undefined {
  const total=confirmedRecentSessions(member), n=member.recentResistanceDays;
  if (total==null || n==null || !Number.isSafeInteger(n) || n<0 || n>Math.min(7,total)) return;
  return n;
}

export function needsResistanceDays(member:Member) {
  return (member.goal==='strength'||member.goal==='hypertrophy') && (confirmedRecentSessions(member)??0)>0 &&
    member.recentResistanceDays==null;
}
export function resistanceDayQuestion(member:Member) {
  return '최근 7일 운동 '+member.recentSessions+'회 중 근력운동을 한 날은 며칠인가요?';
}

export function resistanceFrequency(member:Member) {
  return member.goal==='strength'||member.goal==='hypertrophy' ? confirmedResistanceDays(member) : undefined;
}

function weekdayProblem(member: Member) {
  const days = member.availableWeekdays;
  if (days == null) return;
  if (!validWeekdays(days)) return "운동 가능한 요일을 중복 없이 하나 이상 선택하세요.";
  const rehab = member.rehab || member.goal === "rehab";
  const requested = rehab ? member.rehab?.sessionsPerWeek : member.preferredDaysPerWeek;
  if (requested != null && requested > days.length)
    return (rehab ? "재활 지시" : "희망") + " 횟수 주 " + requested + "회에 비해 운동 가능 요일이 " + days.length + "일뿐입니다. 요일이나 횟수를 다시 확인하세요.";
}

export function resistanceHistoryIssue(member:Member,startDate?:string) {
  const n=confirmedResistanceDays(member);
  const end=member.recentWeekEnd;
  if (!end || confirmedRecentSessions(member)==null) return;
  if (startDate && validDate(startDate) && (end>startDate || daysBetween(end,startDate)>28))
    return '최근 7일의 마지막 날은 계획 시작일까지 28일 이내여야 합니다. 최근 운동을 다시 확인하거나 비워 두세요.';
  const count=n ?? confirmedRecentSessions(member)!;
  if (n==null && count===0) return; // A stand-alone demonstration is reviewed separately.
  const dates=new Set((member.trainingProfile?.resistanceRecords??[]).filter(row=>!row.agreementOnly && !row.historyOnly)
    .flatMap(row=>[row.performedOn,row.response?.priorOn]).filter(date=>date && validDate(date) &&
      date<=end && daysBetween(date,end)<7));
  if (dates.size>count) return (n==null?'전체 운동 '+count+'회':'근력운동 '+n+'일')+' · 같은 기간의 수행일 '+dates.size+'일이 맞지 않습니다. 실제 운동일과 기록을 대조하세요.';
}

function draftRequestIssues(member: Member,startDate?:string) {
  const issues: {status: "conflict" | "unknown"; detail: string; memberField: string}[] = [];
  if (member.rehab || member.goal === "rehab") return issues;
  for (const check of memoChecks(member)) {
    if (check.status!=='linked') issues.push({status:check.status,
      detail:check.agreement ? check.detail : '“'+check.source+'” · '+check.detail,memberField:'memoDose'});
  }
  const { preferredDaysPerWeek: days, preferredMinutes: minutes, trainingProfile: profile } = member;
  if ((member.recentSessions!=null || member.recentWeekEnd || member.recentResistanceDays!=null) && confirmedRecentSessions(member)==null) {
    const problem=!confirmedTraining(member)?'최근 횟수의 출처와 확인일을 기본 정보·환경에서 확인하세요.':
      member.recentSessions==null || !Number.isSafeInteger(member.recentSessions) || member.recentSessions<0?
        '최근 7일 운동 횟수를 0 이상의 정수로 입력하세요.':
      member.recentWeekEnd && daysBetween(member.recentWeekEnd,member.information.confirmedAt)>7 ?
        '기본 정보 확인일과 최근 7일의 마지막 날이 7일 넘게 떨어져 있습니다. 최근 횟수를 다시 확인하거나 비워 두세요.':
        '최근 7일의 마지막 날을 기본 정보 확인일 이전 또는 당일로 정하세요.';
    issues.push({status:'unknown',detail:problem,memberField:confirmedTraining(member)?'recentSessions':'information'});
  }
  if (member.recentResistanceDays!=null && confirmedRecentSessions(member)!=null && confirmedResistanceDays(member)==null)
    issues.push({status:'conflict',detail:'근력운동 일수는 전체 운동 횟수를 넘지 않는 0~7일 정수로 입력하세요.',memberField:'recentSessions'});
  const mismatch=resistanceHistoryIssue(member,startDate);
  if(mismatch)issues.push({status:'conflict',detail:mismatch,memberField:'recentSessions'});
  if (days != null && (!wholePositive(days) || days > 7 || days > (member.daysPerWeek ?? 7))) {
    issues.push({status:"conflict", detail:"희망 횟수는 주당 가능 횟수 이내의 1~7회 정수로 입력하세요.", memberField:"daysPerWeek"});
  }
  if (minutes != null && (!finitePositive(minutes) || minutes < 1 || minutes > (member.minutes ?? 240))) {
    issues.push({status:"conflict", detail:"희망 시간은 1분 이상, 회당 가능 시간 이내로 입력하세요.", memberField:"minutes"});
  }
  for (const row of profile?.resistanceRecords??[]) {
    if (!row.start && !row.agreementOnly && !(row.historyOnly && row.response)) continue;
    const name=CARDS.find(c=>c.id===row.cardId)?.name ?? '운동 확인 필요';
    const problem=recordProblem(member,row,startDate);
    if (problem) issues.push({status:row.start?.sets && row.start.sets>(profile?.maxResistanceSets??Infinity)?'conflict':'unknown',
      detail:name+' · '+problem,memberField:'resistanceRecords'});
    else if (profile!.resistanceRecords!.filter(r=>r.cardId===row.cardId).length>1)
      issues.push({status:'conflict',detail:name+' · 같은 운동의 수행 기록을 하나만 남기세요.',memberField:'resistanceRecords'});
    else if (!confirmedTraining(member)) issues.push({status:'unknown',detail:'저항운동 시작량을 쓰려면 기본 정보·환경의 내용과 출처, 확인일을 확인하세요.',memberField:'information'});
  }
  const start = profile?.startAerobicMinutes;
  if (start != null) {
    if (!profile?.aerobicCardId || !confirmedTraining(member))
      issues.push({status:"unknown", detail:"유산소 시작 시간을 쓰려면 걷기나 자전거를 선택하고 기본 정보·환경의 내용과 출처, 확인일을 확인하세요.", memberField:"information"});
    if (!finitePositive(start) || start < 0.1 || start > 240 || start > (profile?.maxAerobicMinutes ?? 240))
      issues.push({status:"conflict", detail:"유산소 시작 시간은 0.1~240분 사이에서 회당 유산소 상한 이내로 입력하세요.", memberField:"information"});
    else if (start > (member.minutes ?? 240) || start > (minutes ?? 240))
      issues.push({status:"conflict", detail:"유산소 시작 시간이 회당 가능 시간 또는 희망 시간을 넘습니다. 합의한 분량과 일정을 다시 확인하세요.", memberField:"information"});
  }
  return issues;
}

function selectionProblem(member: Member) {
  const profile = member.trainingProfile;
  if (!profile?.familiarOnly || member.rehab || member.goal === 'rehab') return;
  if (!profile.familiarResistanceIds.length) return '회원 정보에서 수행을 확인한 저항운동을 하나 이상 선택하세요.';
  if (!confirmedTraining(member))
    return '회원 정보에서 기본 정보·환경의 내용과 출처, 실제 확인일을 기록하고 다시 확인하세요.';
  if (trainingProfileIssues(profile).length) return '회원 정보에서 확인한 동작과 시작 분량을 다시 확인하세요.';
}

// Check the current row, including hand edits, rather than its original ID.
function representsCard(ex:Exercise,card:Card) {
  return ex.kind===card.kind && ex.equipment===card.equipment &&
    matchesMovementRestriction(ex.name,card,ex.equipment);
}
const purposeKey=(purpose:string)=>purpose.normalize('NFKC').replace(/\s/g,'');
function currentPurpose(ex:Exercise) {
  const card=CARDS.find(c=>representsCard(ex,c));
  return purposeKey(card?.purpose??ex.purpose);
}
function samePurpose(ex:Exercise,card:Card) {
  return ex.kind===card.kind && currentPurpose(ex)===purposeKey(card.purpose);
}

// Describe only constraints visible in this session, including dated stock.
export function movementReasons(member:Member,session:Session) {
  const env=sessionEnvironment(member,session);
  const familiar=member.trainingProfile?.familiarResistanceIds??[];
  const rules=activeChoices(member,session.date);
  return CARDS.flatMap(card=>{
    const rule=rules.find(c=>c.cardId===card.id);
    if(!rule && !familiar.includes(card.id))return [];
    const selected=session.exercises.some(ex=>representsCard(ex,card));
    const reason=forbidden(member,session.date,card.id)?'제외·수행 불가':
      restrictionIssue(member,card)?'운동 제한 확인':
      !usableResistance(env,card)?(card.id==='wall-push'?'벽':card.equipment)+' 사용 조건 미충족':
      card.kind==='resistance' && member.trainingProfile?.familiarOnly && !familiar.includes(card.id)
        ? '확인한 동작만 사용' :
      rule?.kind==='avoid'?'덜 선호':rule?.kind==='prefer'?'선호':undefined;
    if(!reason)return [];
    const other=session.exercises.find(ex=>samePurpose(ex,card) && !representsCard(ex,card));
    const context=selected?'현재 포함':other?'같은 목적 · '+other.name:card.purpose+' 동작 미배치';
    return [card.name+' · '+reason+' / '+context];
  });
}

export function resistanceSelection(member: Member, session: Session) {
  const profile = member.trainingProfile;
  if (member.rehab || member.goal === 'rehab' || !profile?.familiarOnly) return;
  const problem = selectionProblem(member);
  const env = sessionEnvironment(member,session);
  const cards = CARDS.filter(card=>profile.familiarResistanceIds.includes(card.id));
  const available = cards.filter(card=>usableResistance(env,card) && !forbidden(member,session.date,card.id));
  const missing = cards.filter(card=>!available.includes(card)).map(card=>
    forbidden(member,session.date,card.id)?card.name+' (제외·수행 불가)':card.name+' ('+(card.id==='wall-push' ? '벽' : card.equipment)+')');
  const place = member.inventory && placeAt(member.inventory,session.placeId)?.name;
  return { available, missing, problem: problem || (!available.length
    ? [session.date,place,'사용할 수 있는 확인 동작이 없습니다.',missing.join(', '),
      '장비의 설정과 사용 기간, 회차 장소를 확인하세요.'].filter(Boolean).join(' · ') : undefined) };
}

// Keep a single movement per purpose. Counters belong to a schedule trial,
// so rejected dates or unavailable stock cannot consume a rotation.
function chooseResistance(cards:Card[], counts:Map<string,number>, goal:Goal,
                          priority:(card:Card)=>number, recorded:(card:Card)=>boolean, preferenceFor:(card:Card)=>number, priorityIds:string[], index:number,
                          split:boolean, smallerHalf:boolean, capacity:number, alternatingPurpose?:string) {
  const count=(key:string)=>counts.get(key)??0;
  const scores=new Map(cards.map(c=>[c.id,priority(c)]));
  const score=(c:Card)=>scores.get(c.id)??0;
  const pending=(c:Card)=>Number(score(c)>=2);
  const due=(c:Card)=>Number(score(c)===3);
  const known=(c:Card)=>Number(priorityIds.includes(c.id));
  const usedThisWeek=(c:Card)=>Number((counts.get('last:'+c.purpose)??-1)>=index-index%7);
  const alternating=(c:Card)=>Number(c.purpose===alternatingPurpose);
  const previous=(c:Card)=>counts.get('last:'+c.purpose)===index-1;
  const byPurpose=new Map<string,Card>();
  for (const card of cards) {
    const other=byPurpose.get(card.purpose);
    if (!other || (due(card)-due(other) || pending(card)-pending(other) ||
        // A dislike matters before rotation but never overrides a chosen start.
        (preferenceFor(card) || preferenceFor(other) ? Number(score(card)>0)-Number(score(other)>0) : 0) ||
        preferenceFor(card)-preferenceFor(other) ||
        (goal==='strength'?0:count(other.id)-count(card.id)) ||
        score(card)-score(other) ||
        // Only break ties within a purpose. Preserve agreements and rotation.
        Number(recorded(card))-Number(recorded(other)))>0) byPurpose.set(card.purpose,card);
  }
  const options=[...byPurpose.values()];
  const fresh=options.filter(c=>!previous(c));
  // Prefer a split over repeating the same purpose under another name.
  // A sole available purpose must remain available, as must agreed starts.
  const repeated=options.length>0 && !fresh.length;
  const pool=repeated ? options : options.filter(c=>!previous(c) || pending(c));
  const size=split ? Math.max(1,smallerHalf ? Math.floor(options.length/2) : Math.ceil(options.length/2)) : 3;
  const slots=Math.min(capacity, Math.max(size,pool.filter(due).length));
  const ranked=pool.sort((a,b)=>due(b)-due(a) || pending(b)-pending(a) ||
    Number(previous(a))-Number(previous(b)) ||
    // The alternating lower-body slot may be unavailable on every other day.
    usedThisWeek(a)-usedThisWeek(b) || alternating(b)-alternating(a) || known(b)-known(a) || count(a.purpose)-count(b.purpose) || score(b)-score(a));
  const chosen=ranked.slice(0,slots);
  for(const card of chosen) {
    counts.set('last:'+card.purpose,index);
    for(const key of [card.purpose,card.id]) counts.set(key,count(key)+1);
  }
  return chosen;
}

class SessionBudgetError extends Error {
  constructor(message:string,readonly day:number,readonly movements:number){ super(message); }
}

const responseLoad='지난 수행과 같은 부하·장비 설정·방법을 확인하세요. 조건이 달라지면 시작 전에 전문가와 분량을 다시 정하세요.';
// Only for newly generated exercises. Do not overwrite imported or edited cues.
function applyResponseGuidance(ex:Exercise,row:ResistanceRecord) {
  if (!hasResponse(row) || !row.response?.sameLoad) return;
  ex.intensity='정확한 자세로 반복 여유를 남길 수 있는 수준으로 수행하세요. 마지막 세트의 노력도를 확인하세요.';
  ex.load=responseLoad;
}

export function generatePlan(member: Member, startDate: string, weeks = 4): Plan {
  const plan = emptyPlan(member, startDate, weeks); plan.origin = "generated";
  if (!Number.isInteger(member.daysPerWeek) || (member.daysPerWeek ?? 0) < 1 || (member.daysPerWeek ?? 8) > 7 || !Number.isFinite(member.minutes) || (member.minutes ?? 0) <= 0) {
    throw new Error("확인한 주당 횟수(1~7회)와 회당 시간을 입력하세요.");
  }
  if (member.age === null || member.age < 18) throw new Error("현재 자동 초안은 성인 범위입니다. 나이를 확인하거나 직접 계획을 구성하세요.");
  const problemChoice=choiceProblem(member);
  if(problemChoice)throw new Error(problemChoice);
  if(member.exerciseChoices?.length && !confirmedTraining(member))throw new Error('운동 조건의 출처와 기본 정보·환경을 다시 확인하세요.');
  const rehab = member.rehab !== null || member.goal === "rehab";
  if (!rehab && member.goal!=='rehab') plan.progression=weeklyCheck(member.goal);
  if (rehab) {
    const errors=member.rehab ? rehabIssues(member.rehab) : ['허용표 필요'];
    if(errors.length) throw new Error('프로토콜의 출처·현재 단계·기능·허용 운동과 실행량을 확인하세요. '+errors.join(' / '));
    if ((member.rehab!.sessionsPerWeek??0)>member.daysPerWeek!) throw new Error('지시한 주당 구성 횟수가 회원의 가능 횟수를 넘습니다.');
  }
  const problem = selectionProblem(member);
  if (problem) throw new Error(problem);
  const limitProblem = rehabLimitProblem(member);
  if (limitProblem) throw new Error(limitProblem);
  const unavailable = weekdayProblem(member);
  if (unavailable) throw new Error(unavailable);
  const requests = draftRequestIssues(member,startDate);
  if (requests.length) throw new Error(requests.map(issue => issue.detail).join(" "));
  const profile = !rehab && confirmedTraining(member) ? member.trainingProfile : undefined;
  if (profile && trainingProfileIssues(profile).length) {
    throw new Error(`초안에 반영할 수행 정보를 확인하세요. ${trainingProfileIssues(profile).join(" · ")}`);
  }
  const resistanceDays=resistanceFrequency(member);
  const recent=confirmedRecentSessions(member);
  if (resistanceDays===0 && recent!==0 && member.preferredDaysPerWeek==null)
    throw new Error('최근 7일 근력운동이 0일입니다. 전체 활동과 구분해 이번 근력운동 시작 횟수를 희망 횟수에 직접 정하세요.');
  if (recent===0 && member.preferredDaysPerWeek==null)
    throw new Error('최근 7일간 운동이 0회입니다. 이번 계획의 시작 횟수를 희망 횟수에 직접 정하세요.');
  const requested = rehab ? member.rehab!.sessionsPerWeek ?? member.rehab!.maxSessionsPerWeek! :
    member.preferredDaysPerWeek ?? resistanceDays ?? recent ?? member.daysPerWeek!;
  const frequency = Math.min(requested, member.daysPerWeek!, member.availableWeekdays?.length ?? 7);
  const patterns = weekPatterns(startDate, member.availableWeekdays, frequency);
  // Keep the usual first choice. A dated exclusion can make that choice
  // impossible even when no inventory or weekdays were specified.
  const datedExclusion = member.exerciseChoices?.some(c=>
    (c.kind==='exclude' || c.kind==='unable') && c.from && c.from<=addDays(startDate,weeks*7-1) && c.to>=startDate);
  const tryOtherDates = member.inventory || datedExclusion;
  if (datedExclusion && member.availableWeekdays==null) {
    const initial=patterns[0];
    patterns.push(...weekPatterns(startDate,[1,2,3,4,5,6,7],frequency)
      .filter(days=>days.some((day,i)=>day!==initial[i])));
  }
  const starts=selectedRecords(member);
  // Each rejected attempt must leave the rotation untouched. If agreed
  // movements do not fit together, move some to another day of this week.
  function fitPattern(offsets:number[],counts:Map<string,number>,week?:number) {
    const capacities=offsets.map(()=>3);
    while (true) {
      const trial=new Map(counts);
      try {
        const part=composePattern(member,{...plan,sessions:[]},offsets,profile,trial,week,capacities);
        return {part,trial};
      } catch (error) {
        if (!(error instanceof SessionBudgetError) || starts.length<2 || frequency===1 ||
            error.movements<=1 || error.movements>capacities[error.day]) throw error;
        capacities[error.day]=error.movements-1;
      }
    }
  }
  let firstError: Error | undefined;
  for (const offsets of patterns) {
    try {
      const {part}=fitPattern(offsets,new Map());
      checkStarts(member,part);
      return part;
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      firstError ??= error;
    }
    if (!tryOtherDates) break;
  }
  // Loan windows or exclusions may require different weekdays. A failed attempt must not
  // consume movement rotations or leave partly built sessions in the plan.
  if (tryOtherDates && weeks>1 && patterns.length>1) {
    // Retry an earlier week if the next week would violate a response
    // constraint or leave an agreed start unused. Only revisit a boundary
    // when coverage or the movements on the preceding day have changed.
    const tried=new Set<string>();
    let failure:Error|undefined;
    function extend(prefix:Plan,counts:Map<string,number>,week:number):Plan|undefined {
      const previous=prefix.sessions.at(-1);
      const adjacent=previous?.date===addDays(startDate,week*7-1);
      const state=JSON.stringify([week,starts.map(r=>counts.has('start:'+r.cardId)),
        adjacent ? previous.exercises.filter(e=>e.kind==='resistance').map(e=>e.cardId) : []]);
      if (tried.has(state)) return;
      tried.add(state);
      for (const offsets of patterns) {
        try {
          const {part,trial}=fitPattern(offsets,counts,week);
          const next={...part,sessions:[...prefix.sessions,...part.sessions]};
          if (week===weeks-1) {
            checkStarts(member,next);
            return next;
          }
          const issue=responseIssues(member,next)[0];
          if (issue) throw new Error('수행 반응 확인 · '+issue.detail);
          const complete=extend(next,trial,week+1);
          if (complete) return complete;
        } catch (error) {
          if (!(error instanceof Error)) throw error;
          failure ??= error;
        }
      }
    }
    const candidate=extend(plan,new Map(),0);
    if (candidate) return candidate;
    if (failure) throw failure;
  }
  throw firstError ?? new Error("운동 가능 요일과 주당 횟수를 확인하세요.");
}

function checkStarts(member:Member, plan:Plan) {
  // Keep only movement and setup identity. Archiving the observation later
  // must not turn an unchanged multi-week draft into an agreed start.
  plan.draftReferences=priorRecords(member,plan.startDate).filter(r=>!r.start &&
    plan.sessions.some(s=>s.exercises.some(e=>matchesRecord(r,s,e))))
    .map(({cardId,equipmentKey})=>({cardId,equipmentKey}));
  const response=responseIssues(member,plan)[0];
  if (response) throw new Error('수행 반응 확인 · '+response.detail);
  for (const row of selectedRecords(member)) {
    if (!plan.sessions.some(s=>s.exercises.some(e=>matchesRecord(row,s,e)))) {
      throw new Error((CARDS.find(c=>c.id===row.cardId)?.name??'운동')+
        (plan.sessions.some(s=>forbidden(member,s.date,row.cardId))?' · 제외 기간 대조':'')+' · 시작량을 적용할 동작과 장비가 일치하는 회차가 없습니다. 동작 선택과 장소를 확인하거나 시작량 선택을 해제하세요.');
    }
  }
}

function weekConditions(owner:Member,frequency:number) {
  const recent=confirmedRecentSessions(owner);
  const resistanceDays=confirmedResistanceDays(owner);
  const moreResistance=(recent!=null && recent<frequency) || (resistanceDays!=null && resistanceDays<frequency);
  const stableSchedule=recent!=null && !moreResistance && factReady(owner.health,true) &&
    owner.restrictions.status==='not_applicable' && !owner.restrictions.value.trim() &&
    factReady(owner.restrictions,true) && !unresolved(owner.activity) && !unresolved(owner.experience);
  return {moreResistance,stableSchedule,regularWeek:resistanceDays!=null && stableSchedule};
}

// The editor and the generator compare the same pre-budget values. The
// comparison is not a claim that a manual edit was produced by this rule.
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
  const base={sets:reduced || trial?1:Math.min(2,profile?.maxResistanceSets??Infinity),
    reps:goal==='strength'?6:goal==='hypertrophy'?10:8,restSeconds:guidance?.restSeconds??60};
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
    displaced?'장비·회원 요청으로 바뀐 미확인 동작':trial?'근력운동 일수와 동작 미확인':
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

// With two separated visits, compare both lower-body orders before choosing
// exercises. Only swap if both new slots have a demonstrated, usable option.
function hingeFirst(owner:Member,profile:TrainingProfile,start:string,offsets:number[]) {
  const book=owner.inventory;
  if(!book || offsets.length!==2 || offsets[1]-offsets[0]===1 || offsets[1]-offsets[0]===6)return false;
  const [first,second]=offsets.map((offset,i)=>{
    const date=addDays(start,offset);
    const env=sessionEnvironment(owner,{date,placeId:book.weekly[i]});
    const rank=(purpose:string)=>Math.max(0,...CARDS.filter(c=>c.purpose===purpose &&
      profile.familiarResistanceIds.includes(c.id) && usableResistance(env,c) &&
      !forbidden(owner,date,c.id) && !restrictionIssue(owner,c)).map(c=>1+preference(owner,date,c.id)));
    return {push:rank(machineCards.legPress.purpose),hinge:rank(machineCards.hipThrust.purpose)};
  });
  return first.hinge>0 && second.push>0 && first.hinge>=second.hinge && second.push>=first.push &&
    (first.hinge>second.hinge || second.push>first.push);
}

function composePattern(member: Member, plan: Plan, offsets: number[], profile?: TrainingProfile,
                        occurrences=new Map<string,number>(), onlyWeek?:number, capacities?:number[]) {
  const {startDate, weeks} = plan;
  const rehab = member.rehab !== null;
  const strength = member.goal === "strength" || member.goal === "hypertrophy";
  const owner = member;
  const frequency = offsets.length;
  const limit = member.preferredMinutes ?? member.minutes!;
  const startAerobic = profile?.startAerobicMinutes;
  // Conservative draft defaults, not inferred tolerance or a clinical
  // threshold. Explicit starts and protocol orders take precedence.
  const recent=confirmedRecentSessions(owner);
  const addingDays=recent!=null && recent<frequency;
  const aerobicDefault=!addingDays ? 20 :
    recent===0 ? Math.min(10,Math.floor(20/frequency)) : Math.floor(20*recent/frequency);
  const observations=priorRecords(owner,startDate);
  const {stableSchedule}=weekConditions(owner,frequency);
  const includeAerobic = !strength || startAerobic != null;
  const notes=aerobicNotes(member);
  const flexible=!rehab && startAerobic==null && profile && !profile.familiarOnly && !profile.resistanceRecords?.length;
  for (let week = onlyWeek ?? 0; week < (onlyWeek==null ? weeks : onlyWeek+1); week++) {
    const swapLower=strength && flexible && hingeFirst(owner,profile,addDays(startDate,week*7),offsets);
    for (let day = 0; day < frequency; day++) {
      const session: Session = { id: createEntryId(), date: addDays(startDate, week * 7 + offsets[day]), title: `${week + 1}주 · ${day + 1}회`, exercises: [] };
      if (owner.inventory) {
        const place = placeAt(owner.inventory, owner.inventory.weekly[day]);
        const problem = placeIssue(owner.inventory, place);
        if (problem) throw new Error(session.date + " · " + problem.message);
        session.placeId = place!.id;
      }
      const member = sessionEnvironment(owner, session);
      if (!rehab && includeAerobic && profile?.aerobicCardId === "cycle" && !equipmentAvailable(member, "자전거"))
        throw new Error(session.date + " · 확인한 유산소 운동에 자전거가 필요합니다. 사용 가능한 장비나 실제로 확인한 활동을 다시 확인하세요.");
      const observedHinge = profile?.familiarResistanceIds.includes("barbell-rdl") &&
        equipmentAvailable(member, "바벨") && !missingSettings("바벨", member.tools).length;
      const rehabGroups = rehab ? prepareRehabGroups(member, member.rehab!, session) : null;
      if (rehabGroups) {
        // Required orders stay separate. Only explicit choice groups can rotate.
        session.exercises = rehabGroups.map(options => options[day % options.length]);
        const limits = member.trainingProfile;
        if (limits && (limits.maxAerobicMinutes != null || limits.maxResistanceSets != null)) {
          const exceeds = totals([session]).aerobicMinutes > (limits.maxAerobicMinutes ?? Infinity) + 1e-9 ||
            [...resistanceTotals(session.exercises).values()].some(count => count > (limits.maxResistanceSets ?? Infinity));
          if (exceeds || sessionMinutes(session) > member.minutes!)
            session.exercises = boundedOrders(session, rehabGroups, member, limits);
        } else if (sessionMinutes(session) > member.minutes!) {
          session.exercises = rehabGroups.map(options => options.reduce((fastest, option) =>
            exerciseMinutes(option) < exerciseMinutes(fastest) ? option : fastest));
        }
        if (sessionMinutes(session) > member.minutes!) {
          throw new Error("회당 가능 시간 안에 확인된 재활 운동의 실행량과 휴식을 담을 수 없습니다. 담당자와 허용 구성 또는 시간을 재확인하세요.");
        }
        session.exercises = session.exercises.map(exercise => ({ ...clone(exercise), id: createEntryId() }));
      } else {
        const squat = member.equipment.includes("덤벨") ? "goblet-squat" : member.equipment.includes("의자") ? "chair-squat" : "squat";
        const pull = member.equipment.includes("밴드") && !missingSettings("밴드", member.tools).length ? "band-row" : member.equipment.includes("덤벨") ? "dumbbell-row" : "bird-dog";
        const hinge=swapLower ? day===0 : day%2===1 || (frequency===1 && observedHinge && week%2===1);
        const main: [Card, string][] = [
          hinge ? [machineCards.hipThrust, "bridge"] : [machineCards.legPress, squat],
          [machineCards.chestPress, "wall-push"],
          [machineCards.seatedRow, pull],
        ];
        const warm = makeExercise("warm-up"); warm.minutes = 3;
        const cool = makeExercise("cool-down"); cool.minutes = 2;
        const selection = resistanceSelection(owner,session);
        if (selection?.problem) throw new Error(selection.problem);
        const starts=selectedRecords(owner);
        const rules=activeChoices(owner,session.date);
        const pref=(card:Card)=>preference(owner,session.date,card.id);
        const blocked=(card:Card)=>forbidden(owner,session.date,card.id);
        const priority=(card:Card)=>{
          const row=starts.find(r=>r.cardId===card.id);
          if (!row) return 0;
          const assigned=assignStock(owner,session,makeExercise(card.id,member.tools));
          // A prior use at a different location did not consume the agreed start.
          if (!matchesRecord(row,session,assigned)) return -1;
          if (occurrences.has('start:'+card.id)) return 1;
          // Do not crowd the first day with starts that fit on a later day.
          // A different location or an expired loan may remove that option.
          const later=offsets.some((offset,i)=>{
            if (i<=day) return false;
            if(forbidden(owner,addDays(startDate,week*7+offset),card.id))return false;
            if (!owner.inventory) return true;
            const slot={...session,date:addDays(startDate,week*7+offset),placeId:owner.inventory.weekly[i]};
            const env=sessionEnvironment(owner,slot);
            return usableResistance(env,card) &&
              matchesRecord(row,slot,assignStock(owner,slot,makeExercise(card.id,env.tools)));
          });
          return later ? 2 : 3;
        };
        const index=week*7+offsets[day];
        // Use a repeating boundary for a multi-week schedule so the last
        // week doesn't gain extra sets just because the plan ends there.
        const next=offsets[day+1] ?? (weeks>1 ? offsets[0]+7 : Infinity);
        const previous=offsets[day-1] ?? (weeks>1 ? offsets[frequency-1]-7 : -Infinity);
        const adjacent=next-offsets[day]===1 || offsets[day]-previous===1;
        // Split an odd number of purposes consistently even if a run
        // begins in the preceding week. Seven consecutive days have no gap.
        let preceding=0;
        while (preceding<(weeks>1 ? 6 : offsets[day]) &&
          offsets.includes((offsets[day]-preceding+6)%7)) preceding++;
        // After day one, the actual previous selection determines the
        // complement. Its size may differ after a time or equipment limit.
        const smallerHalf=frequency===7 ? day%2===0 : day===0 && week===0 && preceding%2===1;
        const familiar=profile?.familiarResistanceIds ?? [];
        const available=CARDS.filter(c=>familiar.includes(c.id) && c.kind==='resistance' &&
          !everyday(c.id) && usableResistance(member,c) && !blocked(c));
        const defaults=main.map(([machine,id])=>equipmentAvailable(member,machine.equipment)
          ? machine : CARDS.find(c=>c.id===id)!);
        // If another day already covers a lower-body pattern, keep its slot.
        // With a single day, both patterns and explicit starts must be considered.
        const options=selection?.available ?? [
          ...defaults.flatMap(base=>{
            const known=available.filter(c=>c.purpose===base.purpose);
            const usable=(c:Card)=>usableResistance(member,c) && !blocked(c);
            const ordinary=known.length ? known : usable(base) ? [base] : [];
            const displaced=CARDS.some(c=>c.purpose===base.purpose && familiar.includes(c.id) && !usable(c));
            const reconsider=displaced || blocked(base) || pref(base)<0 || known.some(c=>pref(c)<0) ||
              rules.some(r=>r.kind==='prefer' && CARDS.some(c=>c.id===r.cardId && c.purpose===base.purpose));
            if(!reconsider)return ordinary;
            // Only offer simple substitutions. Specialist equipment still requires demonstration.
            const substitutes=CARDS.filter(c=>c.kind==='resistance' && c.purpose===base.purpose &&
              !everyday(c.id) && usable(c) && !known.includes(c) &&
              (c===base || c.id.startsWith('machine-') || ['squat','chair-squat','bridge','wall-push','push-up','dumbbell-row','band-row','bird-dog','dead-bug'].includes(c.id)));
            const choices=[...known,...substitutes].filter(c=>!restrictionIssue(member,c));
            const acceptable=choices.filter(c=>pref(c)>=0 || priority(c)>0);
            const pool=acceptable.length ? acceptable : choices;
            const first=pool.filter(c=>known.includes(c)||pref(c)>0);
            if(first.length)return first;
            if(pool.includes(base))return [base];
            return pool.slice(0,1);
          }),
          ...available.filter(c=>!defaults.some(base=>base.purpose===c.purpose) &&
            (frequency===1 || adjacent || starts.some(r=>r.cardId===c.id) ||
              ![machineCards.legPress.purpose,machineCards.hipThrust.purpose].includes(c.purpose))),
        ];
        // A calendar week can start in the middle of a run. When the
        // default lower-body slot repeats yesterday, recover its counterpart
        // from this plan only if it still fits alongside the remaining lift.
        if (strength && adjacent && !selection && !includeAerobic && !starts.length && frequency>1 &&
            !(day===0 && preceding%2===1) && occurrences.get('last:'+defaults[0].purpose)===index-1 &&
            new Set(options.map(c=>c.purpose)).size===3 && options.some(c=>c.purpose===defaults[0].purpose)) {
          const fresh=options.filter(c=>occurrences.get('last:'+c.purpose)!==index-1);
          const spare=day%2 ? [machineCards.legPress, CARDS.find(c=>c.id===squat)!]
            : [machineCards.hipThrust,CARDS.find(c=>c.id==='bridge')!];
          const other=spare.find(c=>occurrences.has(c.id) && occurrences.get('last:'+c.purpose)!==index-1 &&
            !options.some(o=>o.purpose===c.purpose) && usableResistance(member,c) && !blocked(c) &&
            pref(c)>=0 && !restrictionIssue(member,c));
          if (other && new Set(fresh.map(c=>c.purpose)).size===1) {
            const preview=(c:Card)=>{
              const ex=assignStock(owner,session,makeExercise(c.id,member.tools));
              const {dose}=draftResistanceDose(owner,session,ex,startDate,frequency,false);
              return {...ex,...dose};
            };
            const extra=preview(other);
            if (fresh.every(c=>sessionMinutes({...session,exercises:[warm,preview(c),extra,cool]})<=limit))
              options.push(other);
          }
        }
        // On a reduced day give the longer agreed movement the single
        // slot, leaving shorter ones able to share another session.
        if (capacities?.[day]===1) {
          const time=(card:Card)=>{
            const row=starts.find(r=>r.cardId===card.id);
            return row?.start && priority(card)>0 ?
              exerciseMinutes({...makeExercise(card.id,member.tools),...row.start}) : 0;
          };
          options.sort((a,b)=>time(b)-time(a));
        }
        const yesterday=new Set(options.filter(c=>occurrences.get('last:'+c.purpose)===index-1).map(c=>c.purpose));
        // Alternating lower-body slots add a purpose across a week boundary
        // when only one of the two is visible on the first day.
        const alternate=day%2 ? machineCards.legPress.purpose : machineCards.hipThrust.purpose;
        const extraPurpose=!selection && frequency%2===0 && !options.some(c=>c.purpose===alternate);
        const recorded=(card:Card)=>{
          if (!strength) return false;
          const row=observations.find(r=>r.cardId===card.id && !r.start && !hasResponse(r));
          if (!row) return false;
          const candidate=assignStock(owner,session,makeExercise(card.id,member.tools));
          return matchesRecord(row,session,candidate) && !restrictionIssue(member,candidate);
        };
        if(!options.length && rules.length)throw new Error(session.date+' · 제외 조건과 현재 장비에서 사용할 운동이 없습니다. 운동 목록과 장소를 확인하세요.');
        // A single session cannot cover four purposes. Keep the familiar
        // first week, then let usage counts rotate the existing candidates.
        const rotate=flexible && frequency===1 && new Set(options.map(c=>c.purpose)).size>3 &&
          options.some(c=>!familiar.includes(c.id)) && options.every(c=>!restrictionIssue(owner,c));
        const picked=chooseResistance(options,occurrences,member.goal,priority,recorded,pref,rotate && week>0 ? [] : familiar,index,adjacent,
          smallerHalf && !extraPurpose,capacities?.[day]??3,
          !selection && frequency>1 ? defaults[0].purpose : undefined);
        // Rotation chooses the movements, not which lift keeps its sets
        // first when the time budget is tight.
        if(rotate)picked.sort((a,b)=>options.indexOf(a)-options.indexOf(b));
        const resistance = picked.map(({id}) => {
          const ex=assignStock(owner,session,makeExercise(id,member.tools));
          const {guidance,dose}=draftResistanceDose(owner,session,ex,startDate,frequency,yesterday.has(ex.purpose));
          Object.assign(ex,guidance,dose);
          return ex;
        }).filter(ex => !member.inventory || ex.cardId !== "wall-push" || !!ex.allocation?.support);
        const locked=new Set<Exercise>();
        for (const row of starts) {
          const ex=resistance.find(e=>matchesRecord(row,session,e));
          if (ex) {
            Object.assign(ex,row.start);
            applyResponseGuidance(ex,row);
            ex.startBinding={cardId:row.cardId,equipmentKey:row.equipmentKey};
            occurrences.set('start:'+row.cardId,1);
            locked.add(ex);
          }
        }
        session.exercises = [warm, ...resistance, cool];
        const preferAerobic = member.goal === "body_composition" && !!profile?.aerobicCardId;
        if (includeAerobic) {
          const source=profile?.aerobicCardId ?? (member.equipment.includes("자전거") && day % 2 ? "cycle" : "walk");
          const other=source==='cycle'?'walk':'cycle';
          const switchable=startAerobic==null && !forbidden(owner,session.date,other) &&
            (other==='walk'||equipmentAvailable(member,'자전거')) && !restrictionIssue(member,makeExercise(other));
          const replace=forbidden(owner,session.date,source) ||
            preference(owner,session.date,other)>preference(owner,session.date,source);
          const aerobic = makeExercise(switchable && replace ? other : source);
          // An upper bound never raises the default. Only an explicit agreement can do so.
          const budget = preferAerobic ? 20 : Math.max(1, Math.floor(limit - sessionMinutes(session) - 0.5));
          aerobic.minutes = startAerobic ?? Math.min(profile?.maxAerobicMinutes ?? 20, aerobicDefault, budget);
          session.exercises.splice(preferAerobic ? 1 : session.exercises.length - 1, 0, assignStock(owner, session, aerobic));
        }
        // Retain each movement, its rest and any agreed aerobic duration.
        while (sessionMinutes(session) > limit) {
          const aerobic = startAerobic == null && session.exercises.find(ex => ex.kind === "aerobic" && (ex.minutes ?? 0) > 1);
          const adjustable=resistance.filter(ex=>!locked.has(ex) && (ex.sets??0)>1);
          // Protect the first lift. Where possible, cut a repeated purpose
          // before cutting the only exposure to a movement this week.
          const previousSets=(ex:Exercise)=>occurrences.get('week:'+week+':'+ex.purpose)??0;
          const cut=strength && stableSchedule
            ? adjustable.reverse().sort((a,b)=>previousSets(b)-previousSets(a))[0]
            : adjustable[0];
          if (cut && (preferAerobic || !aerobic)) cut.sets!--;
          else if (aerobic) aerobic.minutes = Math.max(1, aerobic.minutes! - 1);
          else break;
        }
        if (sessionMinutes(session) > limit) {
          if (locked.size) throw new SessionBudgetError(session.date+' · '+[...locked].map(ex=>ex.name+' '+doseText(ex)).join(', ')+
            (startAerobic!=null?' · 유산소 '+startAerobic+'분':'')+' · 준비·정리와 전환 포함 약 '+Number(sessionMinutes(session).toFixed(2))+
            '분으로 '+limit+'분을 넘습니다. 합의한 시작량이나 회당 시간을 확인하세요.',day,resistance.length);
          if (startAerobic != null) throw new Error(session.date + " · 합의한 유산소 " + startAerobic +
            "분과 준비·저항운동·휴식·정리를 " + limit + "분 안에 담을 수 없습니다. 시작 분량과 일정 또는 운동 구성을 다시 확인하세요.");
          throw new Error("현재 시간 안에 준비·본운동·정리를 담는 후보가 없습니다. 시간을 늘리거나 직접 세션을 구성하세요.");
        }
      }
      const conflict=aerobicNoteIssue(notes,session);
      if (conflict) throw new Error(conflict.detail);
      for(const ex of session.exercises) {
        const excluded=choiceIssue(owner,session.date,ex);
        if(excluded)throw new Error(session.date+' · '+excluded+' · 합의한 분량과 허용 가능한 대체 동작을 확인하세요.');
        const issue=exerciseRestriction(member,ex);
        if(issue) throw new Error(session.date+' · '+issue.detail);
      }
      for (const ex of session.exercises.filter(e=>e.kind==='resistance')) {
        const key='week:'+week+':'+ex.purpose;
        occurrences.set(key,(occurrences.get(key)??0)+(ex.sets??0));
      }
      plan.sessions.push(session);
    }
  }
  if (rehab) plan.progression = member.rehab!.progression;
  return plan;
}
export function editPlan(plan: Plan, update: (draft: Plan) => void): Plan {
  const next = clone(plan); update(next); next.id = plan.id; next.revision = plan.revision + 1;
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
export function reviewKey(member: Member, plan: Plan, bodyRevision = 0): string {
  // Compare the complete input as well as counters: caller mistakes cannot revive stale results.
  return JSON.stringify({ policy: POLICY_VERSION, member, plan, bodyRevision });
}
export function reviewIsCurrent(review: Review | null, member: Member, plan: Plan, bodyRevision = 0): boolean {
  return !!review && review.key === reviewKey(member, plan, bodyRevision) && review.policyVersion === POLICY_VERSION;
}
function finitePositive(value: number | null | undefined): value is number { return typeof value === "number" && Number.isFinite(value) && value > 0; }
function wholePositive(value: number | null | undefined): value is number { return finitePositive(value) && Number.isInteger(value); }
function blockTimeReady(ex: Exercise) {
  return finitePositive(ex.blockMinutes) && ex.blockMinutes * 60 > Math.max(0,(ex.sets ?? 0)-1) * (ex.restSeconds ?? 0);
}
// Keep the user's quantities intact. A known activity with a different kind
// would otherwise switch the time formula and drop its minutes or sets.
function kindConflict(ex:Exercise) {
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
export function factReady(fact: Fact, allowNA = false, today = seoulDate()): boolean {
  if (unresolved(fact.source) || !validDate(fact.confirmedAt) || fact.confirmedAt > today) return false;
  return (allowNA && fact.status === "not_applicable") || (fact.status === "confirmed" && !unresolved(fact.value));
}
export function ambiguousIntensity(value: string): boolean {
  if (invalidRpeIntensity(value)) return true;
  const range = /(?:0\s*[~–—-]\s*10|6\s*[~–—-]\s*20)/.test(value);
  if (/\d/.test(value) && /RPE|자각적?\s*노력|노력\s*척도/i.test(value) && !range) return true;
  if (/%/.test(value) && !/HRmax|HRR|최대\s*심박|심박\s*예비|1\s*RM|최대\s*반복/i.test(value)) return true;
  return /^\s*\d+(?:\.\d+)?\s*$/.test(value);
}
function rehabIssues(rehab: Rehab): string[] {
  const issues: string[] = [];
  if (rehab.status !== "confirmed") issues.push("프로토콜 확인 상태");
  for (const field of ["protocol", "version", "source", "stage", "functionalStatus", "restrictions", "progression", "confirmedBy"] as const) if (unresolved(rehab[field])) issues.push(({protocol:"프로토콜",version:"버전",source:"출처",stage:"현재 단계",functionalStatus:"기능·동반 처치",restrictions:"제한",progression:"진행 조건",confirmedBy:"확인자"})[field]);
  if (!validDate(rehab.confirmedAt) || rehab.confirmedAt>seoulDate()) issues.push("확인일 · 오늘까지");
  if (!wholePositive(rehab.maxSessionsPerWeek) || rehab.maxSessionsPerWeek > 7) issues.push("허용 주당 횟수");
  if (!rehab.allowed.length) issues.push("허용 운동");
  issues.push(...orderIssues(rehab,row=>row.exerciseId==='step-up'?'계단 오르기':allowedExercise(row).purpose));
  for (const allowed of rehab.allowed) {
    const ex = allowedExercise(allowed);
    const task=directed(allowed.exerciseId);
    if (task) {
      if(!allowed.variantConfirmed) issues.push(task.name+" · 동작과 수행 조건 대조");
      const info=sideInfo(ex)!;
      for(const problem of info.issues) issues.push(task.name+' · '+problem.message);
      if (!allowed.orderId || [ex.intensity,ex.instructions,ex.load,ex.adjustment].some(unresolved) ||
          ambiguousIntensity(ex.intensity) || missingOrderGrade(allowed) || missingSettings(task.equipment,ex.tools).length ||
          (task.equipment==='밴드' && noAnchor(ex.tools?.bandAnchor)))
        issues.push(task.name+' · 설정·고정·강도·범위·부하·중단 조건 확인');
      if ([allowed.sets,allowed.reps,allowed.minutes,allowed.restSeconds,allowed.unitKg,allowed.units,
           allowed.maxMinutes,allowed.maxReps,allowed.maxSets,allowed.minMinutes,allowed.minSets,allowed.minReps].some(x=>x!=null))
        issues.push(task.name+' · 좌우 지시와 일반 실행량을 함께 사용할 수 없습니다.');
      continue;
    }
    const card = CARDS.find(c => c.id === allowed.exerciseId);
    if (!card || everyday(allowed.exerciseId,ex.name)) issues.push("일반·생활 운동은 재활 허용표 지원 범위 밖입니다.");
    if (allowed.unitKg != null || allowed.units != null) {
      if (ex.equipment!=="덤벨" || !finitePositive(allowed.unitKg) || !wholePositive(allowed.units)) issues.push("허용 덤벨 무게와 개수");
    }
    if (card && toolKeys(card.equipment).length) {
      if (card.equipment !== ex.equipment || card.kind !== ex.kind || card.name !== ex.name ||
          missingSettings(card.equipment, allowed.tools).length ||
          [allowed.load, allowed.adjustment, allowed.instructions, allowed.intensity].some(v => unresolved(v ?? "")))
        issues.push(`${card.name}의 장비 설정·부하·중단 조건`);
    }
    if (unresolved(ex.load)) issues.push(ex.name+' · 확인 부하·결정 방법');
    if (unresolved(ex.adjustment)) issues.push(ex.name+' · 확인 조절·중단 조건');
    if ([ex.name,ex.purpose,ex.intensity,ex.instructions].some(unresolved) || ambiguousIntensity(ex.intensity)) issues.push(`${ex.name}의 강도·척도·수행 범위`);
    if (ex.kind === "resistance" ? !wholePositive(ex.sets) || !wholePositive(ex.reps) : !finitePositive(ex.minutes)) issues.push(`${ex.name}의 실행량`);
    if (ex.restSeconds === null || !Number.isFinite(ex.restSeconds) || ex.restSeconds < 0) issues.push(`${ex.name}의 휴식`);
    if ((allowed.minSets != null && (!wholePositive(allowed.minSets) || (ex.sets ?? 0) < allowed.minSets)) ||
      (allowed.minReps != null && (!wholePositive(allowed.minReps) || (ex.reps ?? 0) < allowed.minReps)) ||
      (allowed.minMinutes != null && (!finitePositive(allowed.minMinutes) || (ex.minutes ?? 0) < allowed.minMinutes))) issues.push(`${ex.name}의 용량 하한`);
    if ((allowed.maxSets != null && (!wholePositive(allowed.maxSets) || (ex.sets ?? 0) > allowed.maxSets)) ||
      (allowed.maxReps != null && (!wholePositive(allowed.maxReps) || (ex.reps ?? 0) > allowed.maxReps)) ||
      (allowed.maxMinutes != null && (!finitePositive(allowed.maxMinutes) || (ex.minutes ?? 0) > allowed.maxMinutes))) issues.push(`${ex.name}의 용량 상한`);
  }
  return issues;
}
function exerciseIdentity(exercise: Exercise): string {
  if (exercise.cardId && exercise.cardId !== "custom") return exercise.cardId;
  const movement = everyday(exercise.cardId,exercise.name);
  if (movement) return movement.id;
  const name = normalizedExerciseName(exercise.name);
  const recognized = CARDS.find(card => card.kind === exercise.kind && (card.kind==="resistance" ? sameMovementName(name,card) : normalizedExerciseName(card.name) === name));
  return recognized?.id ?? `custom:${exercise.kind}:${name}`;
}
const executionTextFields = ["name", "purpose", "instructions", "intensity", "load", "adjustment"] as const;

// Date differences describe the calendar, not elapsed hours or clearance.
function adjacentSessions(plan: Plan) {
  const rows = plan.sessions.filter(s=>validDate(s.date)).sort((a,b)=>a.date.localeCompare(b.date));
  return rows.slice(1).map((right,i)=>{
    const left = rows[i];
    const work = (s:Session)=>s.exercises.filter(e=>!['warm-up','cool-down'].includes(e.cardId));
    const before = work(left);
    const common = new Set<string>();
    for (const ex of work(right)) {
      if (ex.name.trim() && before.some(prev=>exerciseIdentity(prev)===exerciseIdentity(ex)))
        common.add(ex.name.trim());
      else {
        const shared=before.map(prev=>sharedPurpose(ex,prev)).find(Boolean);
        if (shared) common.add('목적 '+shared);
      }
    }
    const labels = [...common].slice(0,4).map(s=>s.length>48?s.slice(0,47)+'…':s);
    if (common.size>4) labels.push('외 '+(common.size-4)+'건');
    return { left, right, gap:daysBetween(left.date,right.date), overlap:labels.join(', ') };
  });
}

function changedIntervals(plan:Plan, moved:Map<string,string>) {
  return adjacentSessions(plan).flatMap(({left,right,gap,overlap})=>{
    const a=moved.get(left.id) ?? left.date, b=moved.get(right.id) ?? right.date;
    const next=daysBetween(a,b);
    if (gap===next) return [];
    return [a+' ~ '+b+' · 날짜 간격 '+gap+'일 → '+next+'일'+(overlap?' · 공통 '+overlap:'')];
  });
}

// Keep measures in their own units. Match movements by location and
// equipment so a redistribution isn't mistaken for a weekly volume increase.
function weeklyResistance(rows:Session[]) {
  const lifts=rows.flatMap(s=>s.exercises.filter(e=>e.kind==='resistance'));
  const purposes=new Set(lifts.map(currentPurpose));
  const patterns=['상체 당기기','상체 밀기'].filter(p=>purposes.has(purposeKey(p)));
  // Include lower-body resistance movements available through manual editing.
  const lower=['하체 밀기','엉덩관절 펴기','하체 운동','무릎 펴기','발목 아래로 펴기',
    '한쪽 다리 지지와 옆 이동','옆으로 이동','양발 착지 제어'];
  if (lower.some(p=>purposes.has(purposeKey(p)))) patterns.push('하체 운동');
  return {any:lifts.length>0,patterns};
}

// Review the edited sessions and each preference window independently.
// A preference is never permission to override a restriction or an agreement.
function unusedPreferences(member:Member,plan:Plan) {
  const end=addDays(plan.startDate,plan.weeks*7-1);
  const missing=new Set<string>();
  for (const rule of member.exerciseChoices??[]) {
    if (rule.kind!=='prefer' || (rule.from && (rule.from>end || rule.to<plan.startDate))) continue;
    const card=CARDS.find(c=>c.id===rule.cardId);
    if (!card) continue;
    const sessions=plan.sessions.filter(s=>s.date>=plan.startDate && s.date<=end &&
      (!rule.from || (s.date>=rule.from && s.date<=rule.to)));
    if (sessions.some(s=>s.exercises.some(e=>representsCard(e,card)))) continue;
    const profile=member.trainingProfile;
    const reason=!sessions.length ? '해당 기간에 회차 없음' :
      restrictionIssue(member,card) ? '운동 제한 확인 필요' :
      card.kind==='resistance' && profile?.familiarOnly && !profile.familiarResistanceIds.includes(card.id)
        ? '확인한 동작만 사용하도록 설정됨' :
      !sessions.some(s=>usableResistance(sessionEnvironment(member,s),card)) ? '장비 또는 설정 미충족' :
      sessions.some(s=>s.exercises.some(e=>samePurpose(e,card))) ? '같은 목적의 다른 동작 배정' :
      '해당 운동 목적이 배정되지 않음';
    missing.add(card.name+(rule.from?' ('+rule.from+' ~ '+rule.to+')':'')+' · '+reason);
  }
  return [...missing];
}

function weekIncreases(before:Session[],after:Session[],inventory?:Inventory) {
  if (!before.length || !after.length || ![...before,...after].every(s=>sessionTimingReady(s))) return;
  const a=totals(before), b=totals(after), changes:string[]=[], sets:string[]=[];
  if (b.sets>a.sets) changes.push('저항운동 '+a.sets+' → '+b.sets+'세트');
  const minutes=(n:number)=>Number(n.toFixed(2));
  if (minutes(b.aerobicMinutes)>minutes(a.aerobicMinutes))
    changes.push('유산소 '+minutes(a.aerobicMinutes)+' → '+minutes(b.aerobicMinutes)+'분');
  function movements(rows:Session[]) {
    const result=new Map<string,{name:string;reps:number;sets:number;total:number;sessionId:string}>();
    const separate=new Set<string>();
    for (const s of rows) for (const ex of s.exercises) {
      if (ex.kind!=='resistance') continue;
      const place=inventory ? placeAt(inventory,s.placeId)?.id??s.placeId : s.placeId;
      const key=JSON.stringify([resistanceLimitKey(ex),place,ex.equipment,settingsFor(ex.equipment,ex.tools),
        ex.allocation?.primary,ex.allocation?.support,ex.allocation?.other]);
      if (ex.sideDose || !wholePositive(ex.reps) || !wholePositive(ex.sets)) {
        separate.add(key);
        continue;
      }
      const row=result.get(key)??{name:ex.name,reps:0,sets:0,total:0,sessionId:s.id};
      row.total+=ex.sets*ex.reps;
      row.sets+=ex.sets;
      if (ex.reps>row.reps) {
        row.reps=ex.reps;
        row.sessionId=s.id;
      }
      result.set(key,row);
    }
    for(const key of separate) result.delete(key);
    return result;
  }
  const prior=movements(before);
  let target:string|undefined;
  for (const [key,row] of movements(after)) {
    const old=prior.get(key);
    if (!old) continue;
    if (row.reps>old.reps) changes.push(row.name+' 세트당 최대 '+old.reps+' → '+row.reps+'회');
    if (row.sets>old.sets) sets.push(row.name+' '+old.sets+' → '+row.sets+'세트');
    // A higher weekly sum can be hidden by an unchanged peak and set count.
    const moreReps=row.sets<=old.sets && row.reps<=old.reps && row.total>old.total &&
      Number.isSafeInteger(row.total) && Number.isSafeInteger(old.total);
    if (moreReps) changes.push(row.name+' 총반복 '+old.total+' → '+row.total+'회');
    if (row.reps>old.reps || row.sets>old.sets || moreReps) target??=row.sessionId;
  }
  if (!changes.length && !sets.length) return;
  const title=changes.length?'주 운동량 증가 확인':'주 종목별 세트 분배 확인';
  if (sets.length && b.sets<=a.sets) changes.push('저항운동 전체 '+(a.sets===b.sets ?
    b.sets+'세트 유지' : a.sets+' → '+b.sets+'세트'));
  return {title,detail:[...changes,...sets].join('\n'),sessionId:target??after[0].id};
}

// A second exercise can be prescribed in a handout field even when the row
// itself is allowed. Check explicit directions, not questions or past records.
const directionCards=CARDS.map(card=>({kind:card.kind,name:card.name.replace(/\s/g,'').replace(/^(머신|맨몸|고정식)/,'')}));
function planDirectionIssue(member:Member,label:string,value:string) {
  const clauses=value.split(/[\r\n;。!，,]|\.(?!\d)|(?<=말고|대신|(?:제외|보류|금지|중단|중지)(?:하고|하되))/);
  for(const quote of clauses) {
    const text=quote.normalize('NFKC').replace(/\s/g,'');
    const command=/(?:을|를|은|는|회|분|초|세트|씩|기|로|시행|수행|실시|시작|반복|진행|추가|연습|교체)(?:하세요|하십시오|해보세요|해주세요|할것|합니다)|걸으세요|걸어보세요|타세요|합시다|권장합니다/.test(text)
      || /\s(?:하세요|하십시오|해\s*보세요|해\s*주세요|할\s*것)/.test(quote);
    // A stop or symptom check after a prescribed dose does not cancel it.
    const prescription=text.replace(/((?:세트|회|분|초)(?:후|뒤))(?:통증|이상|증상|불편|어지럼)(?:이|을)?(?:시|발생시|여부|유무|있으면|생기면)?(?:즉시)?(?:중단|중지|확인)(?:하세요|하십시오|합니다)?$/,'$1');
    const dose=/\d+(?:\.\d+)?(?:세트|회(?!차)|분|초)/.test(prescription) &&
      !/지난|과거|어제|했음|했습니다|기록|가능한지|여부|확인|문의|금지|중단|중지|보류|제외|하지않|하지마|하지말|대신|[?]/.test(prescription);
    if(!command && !dose)continue;
    const kind=walkingCue(text)||/자전거|사이클|유산소/.test(text)?'aerobic':
      /근력운동|저항운동|웨이트/.test(text)?'resistance':directionCards.find(card=>text.includes(card.name))?.kind;
    if(!kind)continue; // A title such as “1주 · 1회” identifies a session.
    const issue=restrictionIssue(member,{name:'“'+quote.trim()+'”',kind});
    if(issue)return {...issue,detail:label+' · '+issue.detail};
  }
}

function exerciseRestriction(member:Member,ex:Exercise) {
  const direct=restrictionIssue(member,ex);
  if(direct)return direct;
  for(const field of ['adjustment','load','intensity','purpose'] as const) {
    const issue=planDirectionIssue(member,EXERCISE_FIELD_LABELS[field],ex[field]);
    if(issue)return issue;
  }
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
      const block=exerciseRestriction(member,ex);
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
      if (ambiguousIntensity(ex.intensity)) add("unknown", true, "강도 척도 확인 필요", "RPE는 사용 척도(0~10 또는 6~20)와 범위 안의 목표값을, 백분율은 HRmax·HRR·1RM 등 기준을 명시하세요. 숫자만으로 다른 척도로 변환하지 않습니다.", { ...exLoc, exerciseFields: ["intensity"] });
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
  return { key: reviewKey(member, plan, bodyRevision), policyVersion: POLICY_VERSION, reviewedAt: new Date().toISOString(), findings };
}
export function filterSessions(plan: Plan, view: "day" | "week" | "month" | "period", anchor: string): Session[] {
  if (view !== "period" && !validDate(anchor)) return [];
  let start = anchor, end = anchor;
  if (view === "week") { const weekday = new Date(`${anchor}T00:00:00Z`).getUTCDay(); start = addDays(anchor, -((weekday + 6) % 7)); end = addDays(start, 6); }
  return plan.sessions.filter((session) => view === "period" || view === "month" ? view === "period" || session.date.slice(0, 7) === anchor.slice(0, 7) : session.date >= start && session.date <= end).sort((a, b) => a.date.localeCompare(b.date));
}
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
function shortenSession(plan: Plan, session: Session, member: Member, limit: number, floor: number,
                        keep: AlternativeRequest["keepVolume"]) {
  const rehab = member.rehab;
  const profile = confirmedTraining(member) ? member.trainingProfile : undefined;
  const maxAerobic = profile?.maxAerobicMinutes ?? Infinity;
  const discrete = session.exercises.some(sideOf);
  const agreed=selectedRecords(member);
  const fixed = new Set(rehab || member.goal==='rehab' || plan.goal==='rehab' ? [] : scheduledDoses(plan,session).flatMap(d=>d.rows));
  const eligible = session.exercises.filter(ex => !fixed.has(ex) && !ex.startBinding && !agreed.some(row=>matchesRecord(row,session,ex)) && !writtenDose(ex) && !ex.sideDose && !sideOf(ex) && !everyday(ex.cardId, ex.name) && ex.blockMinutes == null);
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
function shorteningLimit(member:Member, before:number, target?:number) {
  return Math.min(target ?? Number((before * 0.75).toFixed(9)), member.minutes ?? before);
}

function weekForMove(plan:Plan, week:number) {
  const start = addDays(plan.startDate, week * 7);
  const selected = plan.sessions.filter(item => daysBetween(start, item.date) >= 0 && daysBetween(start, item.date) < 7)
    .sort((a, b) => a.date.localeCompare(b.date));
  return {start,selected};
}

export function differentStart(member:Member, session:Session, ex:Exercise) {
  if (!confirmedTraining(member) || !wholePositive(ex.sets) || !wholePositive(ex.reps) ||
      ex.restSeconds==null || !Number.isFinite(ex.restSeconds) || ex.restSeconds<0) return;
  const row=selectedRecords(member).find(r=>matchesRecord(r,session,ex));
  if (row?.start && !recordProblem(member,row) && !sameAmount(ex,row.start)) return row.start;
}

function replacementLimit(member:Member, plan:Plan, session:Session, ex:Exercise) {
  const residual=member.information.value.split(/\.(?!\d)|[。!！\r\n;；]/)
    .filter(line=>!linkedChoiceLine(member,'information',line.trim())).join(' ');
  const values=[residual,member.health.value,member.restrictions.value,
    session.title,standardProgression(plan)?'':plan.progression,plan.sourceText,ex.sourceQuote,
    ...executionTextFields.map(k=>k==='instructions' && CARDS.some(card=>card.id===ex.cardId && card.instructions===ex[k])?'':ex[k])];
  const prohibited=(text:string)=>/금지|제외|불가|하지\s*않|피하|보류|제한/.test(
    text.normalize('NFKC').replace(/제한\s*(?:사항|조건)?\s*:?\s*(?:없음|없습니다|없다|해당\s*없음)(?=\s|[.,;|]|$)/g,''));
  if (values.some(prohibited))
    return '기존 운동 또는 회원 정보에 적힌 제한을 대조한 뒤 직접 편집하세요.';
}

// A source quote describes the old plan. Live execution instructions must stay consistent.
function startChange(member:Member,plan:Plan,request:AlternativeRequest,replacement?:Exercise,observation?:ResistanceRecord): string | Plan {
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
    exercises[index]={...clone(selected),...amount,startBinding:{cardId:row.cardId,equipmentKey:row.equipmentKey,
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

function observationScheduleIssue(member:Member,plan:Plan,session:Session,replacement:Exercise) {
  if (!validDate(session.date) || !validDate(plan.startDate)) return true;
  const week=weekForMove(plan,Math.floor(daysBetween(plan.startDate,session.date)/7)).selected;
  const days=new Set(week.filter(s=>s.exercises.some(e=>e.kind==='resistance')).map(s=>s.date));
  const resistance=confirmedResistanceDays(member), recent=confirmedRecentSessions(member);
  return resistanceHistoryIssue(member,plan.startDate) || (recent!=null && week.length>recent) ||
      (resistance!=null && days.size>resistance) || plan.sessions.some(s=>s.id!==session.id &&
        Math.abs(daysBetween(session.date,s.date))<=1 && s.exercises.some(e=>
          sharedPurpose(e,replacement) || exerciseIdentity(e)===replacement.cardId ||
          sameMovementName(e.name,replacement)));
}

// A previous performance can be compared for this one slot. It never becomes
// a member-wide starting agreement or changes the source record.
function compareObservation(member:Member,plan:Plan,request:AlternativeRequest,session:Session,replacement:Exercise):ObservedOption|undefined {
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

function limitWords(text:string) {
  return text.normalize('NFKC').replace(/\s/g,'').replaceAll('고정식자전거','자전거')
    .replace(/제한(?:사항|조건)?[:：]?(?:없음|없습니다|없다|해당없음)/g,'');
}
function extensionProhibited(text:string) {
  const value=limitWords(text).replace(/(?:불편|통증|증상|이상|반응)(?:이)?(?:발생)?(?:시|있으면|나타나면)(?:해당)?(?:걷기|자전거|운동|유산소)?(?:을|를)?(?:즉시)?중단/g,'');
  return /금지|불가|하지말|하지마|늘리지|보류|(?:donot|no)increase/i.test(value) ||
    /(?:늘리면|늘려선|늘려서는|늘려도|증량하면|연장하면|변경하면|길게하면)(?:절대|절대로)?안/.test(value) ||
    /(?:연장|증량|변경|늘리기|증가)(?:은|는)?[:·]?[xX×✕]/.test(value) ||
    /(?:보행량|운동량|시간|분량)(?:은|는|을|를)?(?:그대로|고정|유지)/.test(value) ||
    /(?:연장|추가|증량|증가|변경|늘리기)(?:은|는)?(?:안|없|불허|하지않|제한|할수없)/.test(value) ||
    /(?:걷기|보행|유산소|자전거|운동)(?:운동)?(?:시간|분량)?(?:은|는|을|를|만)?(?:즉시|당분간|오늘은?|현재|현행|기존|그대로)?(?:유지|고정|제한|늘리면안|중단|중지|제외|금함|그대로|하지않|하지못)/.test(value) ||
    /(?:시간|분량|운동량|현행|기존|그대로|분|초)(?:은|는|을|를|만|으로|로)?(?:현행|기존|그대로)?(?:유지|고정|둔다|두세요|변경없|변경하지|바꾸지)/.test(value);
}

// A custom progression can only be compared as an explicitly checked initial dose.
// Never interpret arbitrary wording as permission to advance the programme.
function initialAerobicObstacle(member:Member,plan:Plan,session:Session,ex:Exercise) {
  const card=CARDS.find(c=>c.id===ex.cardId);
  const profile=member.trainingProfile;
  if (!card || !['walk','cycle'].includes(card.id) || ex.name!==card.name || ex.purpose!==card.purpose ||
      ex.equipment!==card.equipment || ex.sourceQuote.trim() || ex.sets!=null || ex.reps!=null || ex.sideDose ||
      ex.blockMinutes!=null || ex.orderId || session.circuit)
    return '단일 걷기·고정식 자전거의 시간만 비교할 수 있습니다. 별도 지시와 운동 구성을 직접 대조하세요.';
  if (!confirmedTraining(member) || !factReady(member.health,true) || !factReady(member.restrictions,true))
    return '건강·운동 제한과 기본 정보의 출처 및 확인일을 먼저 확인하세요.';
  if (!profile || profile.aerobicCardId!==ex.cardId || !finitePositive(profile.maxAerobicMinutes))
    return '현재 수행하는 유산소 운동과 확인한 회당 유산소 시간 상한이 필요합니다.';
  if (profile.startAerobicMinutes!=null)
    return '이미 합의한 유산소 시작 시간이 있습니다. 새 분량을 다시 합의하고 직접 반영하세요.';
  if (unresolved(plan.progression) || executionTextFields.some(field=>unresolved(ex[field])))
    return '진행 조건과 유산소 수행 지시의 미확인 내용을 먼저 보완하세요.';
  const progression=standardProgression(plan)?'':plan.progression;
  const fields=[progression,session.title,member.information.value,member.health.value,
    ...session.exercises.flatMap(e=>[e.sourceQuote,...executionTextFields.map(k=>e[k])])];
  // An observed duration in the history is not itself a limit on the new session.
  const historyLimit=[member.experience,member.activity].some(text=>
    /제한|미정|미확인|상한|초과|이내|최대|넘지|넘기지|이하|미만|까지만/.test(limitWords(text)));
  if (historyLimit || fields.some(text=>{
    const value=limitWords(text);
    return extensionProhibited(text) || /하지않|안됨|안돼|제외|제한|미정|미확인|고정|상한|초과|이내|최대|넘지|넘기지|이하|미만|까지만/.test(value) ||
      /(?:현행|기존|그대로|시간|분량|운동량)(?:은|는|을|를)?유지|(?:\d|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)분|\dmin/i.test(value);
  }) || [progression,...executionTextFields.map(k=>ex[k])].some(mentionsDose))
    return '진행 조건·회원 기록이나 운동 지시에 별도 분량 또는 제한이 있습니다. 원문을 대조하고 직접 조정하세요.';
  const blocker=reviewPlan(member,plan).findings.find(f=>f.blocking && (!f.sessionId || f.sessionId===session.id));
  if (blocker) return blocker.title+' · '+blocker.detail;
}

// Both the preview and its empty state must use the same limiting conditions.
function aerobicRange(member:Member,plan:Plan,session:Session,request:AlternativeRequest) {
  if (member.rehab || member.goal==='rehab' || plan.goal==='rehab') return '재활 회차는 허용 지시의 시간과 진행 조건을 직접 대조하세요.';
  if (!plan.sourceConfirmed) return '원문의 일정과 운동량을 먼저 확인하세요.';
  if (plan.origin==='imported' || plan.sourceText.trim()) return '가져온 계획은 원문에 적힌 제한을 대조한 뒤 유산소 시간을 직접 수정하세요.';
  if (!sessionTimingReady(session) || !finitePositive(member.minutes)) return '회당 가능 시간과 각 운동의 실행량·휴식을 먼저 확인하세요.';
  const maxAdded=request.maxAddedAerobicMinutes;
  if (!finitePositive(maxAdded) || !Number.isSafeInteger(maxAdded*2))
    return '최대 추가 유산소 시간을 0.5분(30초) 단위로 입력하세요.';
  if (request.targetMinutes!=null && !finitePositive(request.targetMinutes)) return '목표 시간을 양수로 입력하세요.';
  if ([member.information,member.health,member.restrictions].some(f=>f.status==='conflict'))
    return '회원 정보와 건강·제한 기록에서 상충하는 내용을 먼저 확인하세요.';
  if (member.restrictions.status==='confirmed' || member.restrictions.value.trim())
    return '운동 제한에 적힌 조건을 직접 대조하세요. 시간을 자동으로 늘리지 않습니다.';
  if ([member.health.value,member.information.value,member.activity,member.experience,session.title,
      ...session.exercises.flatMap(ex=>[ex.sourceQuote,...executionTextFields.map(k=>ex[k])])].some(
      text=>writtenLimit(text) || extensionProhibited(text)))
    return '회원 정보나 회차에 적힌 분량 제한을 직접 대조하세요. 시간을 자동으로 늘리지 않습니다.';
  const cap=member.trainingProfile?.maxAerobicMinutes;
  if (cap!=null && !confirmedTraining(member)) return '기본 정보·환경에서 유산소 시간 상한의 출처와 확인일을 다시 확인하세요.';
  const choices=session.exercises.filter(e=>e.kind==='aerobic');
  const [aerobic]=choices;
  if (choices.length!==1) return '이 회차의 유산소 운동은 '+choices.length+'개입니다. 기존 걷기나 실내 자전거 한 가지가 있을 때만 자동으로 늘릴 수 있습니다.';
  if (!finitePositive(aerobic.minutes)) return '기존 유산소 운동 시간을 먼저 확인하세요.';
  const initial=!standardProgression(plan) || !canExtendAerobicExercise(aerobic);
  if (initial) {
    const problem=initialAerobicObstacle(member,plan,session,aerobic);
    if (problem) return problem;
    if (!finitePositive(request.targetMinutes)) return '진행 조건을 대조할 정확한 회차 목표 시간을 입력하세요.';
  }
  if (!equipmentAvailable(sessionEnvironment(member,session),aerobic.equipment))
    return aerobic.name+'에 필요한 장비를 이 회차에서 사용할 수 있는지 확인하세요.';
  const before=sessionMinutes(session);
  const limit=Math.min(request.targetMinutes??member.minutes,member.minutes);
  const room=(cap??Infinity)-aerobic.minutes;
  // Try the upper half-minute boundary first, then check the actual recomputed session.
  const upper=Math.ceil(Math.min(limit-before,room,maxAdded)*2)/2;
  const duration=(added:number)=>Number((aerobic.minutes!+added).toPrecision(15));
  let reached=before;
  for (const added of [upper,upper-0.5]) {
    if (added<0.5 || added>maxAdded) continue;
    const minutes=duration(added);
    if (cap!=null && minutes>cap) continue;
    const exercises=session.exercises.map(e=>e===aerobic?{...e,minutes}:e);
    const after=sessionMinutes({...session,exercises});
    if (after>limit) continue;
    if (!initial || after===request.targetMinutes) return {aerobic,minutes,limit,before,initial};
    reached=after;
    break;
  }
  if (initial && request.targetMinutes!>before) {
    const target=request.targetMinutes!;
    const required=duration(target-before);
    const time=(n:number)=>n>0 && n<1/60?'1초 미만':secondsLabel(Math.round(n*60));
    const constraints=[
      required>cap! && '확인한 유산소 상한 '+time(cap!),
      target>member.minutes && '회당 가능 시간 '+time(member.minutes),
      required>duration(maxAdded) && '최대 추가 시간 '+time(maxAdded)
    ].filter(Boolean).join(' · ') || '추가 시간은 30초 단위';
    return '목표 '+time(target)+'에 필요한 '+aerobic.name+' '+time(required)+' · '+constraints+
      '. 가능한 회차 '+time(reached)+' · 목표보다 '+time(target-reached)+' 부족합니다. 목표를 다시 합의하세요.';
  }
  if (cap!=null && duration(0.5)>cap)
    return '현재 유산소 '+aerobic.minutes+'분 · 확인한 상한 '+cap+'분. 30초 이상 늘릴 수 없습니다. 기존 상한을 대조하세요.';
  return '현재 회차 '+secondsLabel(Math.round(before*60))+' · 적용 상한 '+limit+'분. 30초 이상 늘릴 여유가 없습니다. 목표 시간과 회당 가능 시간을 확인하세요.';
}

// An opaque, transient key binds acknowledgement to the reviewed values, never to free text alone.
const initialChecks=new WeakMap<Plan,{member:Member; signature:string; key:string}>();
function initialSignature(member:Member,plan:Plan,request:AlternativeRequest) {
  return JSON.stringify([reviewKey(member,plan),request.sessionId,request.reason,request.goal,
    request.targetMinutes,request.maxAddedAerobicMinutes]);
}
export function aerobicConfirmation(member:Member,plan:Plan,request:AlternativeRequest) {
  const prior=initialChecks.get(plan);
  initialChecks.delete(plan);
  if (request.scope!=='session' || request.objective!=='extend_aerobic') return;
  const session=plan.sessions.find(s=>s.id===request.sessionId);
  if (!session) return;
  const range=aerobicRange(member,plan,session,request);
  if (typeof range==='string' || !range.initial) return;
  const signature=initialSignature(member,plan,request);
  const key=prior?.member===member && prior.signature===signature?prior.key:createEntryId();
  initialChecks.set(plan,{member,signature,key});
  return {key,exercise:range.aerobic,minutes:range.minutes};
}
function aerobicExtension(member:Member,plan:Plan,session:Session,request:AlternativeRequest) {
  const range=aerobicRange(member,plan,session,request);
  if (typeof range==='string') return range;
  if (!range.initial) return request.aerobicConfirmationKey===undefined ? range : '변경된 조건에서 다시 비교하세요.';
  const checked=initialChecks.get(plan);
  if (!checked || checked.member!==member || request.aerobicConfirmationKey!==checked.key ||
      checked.signature!==initialSignature(member,plan,request))
    return '별도로 작성한 진행 조건과 수행 지시를 대조하고 이 회차의 초기 분량 변경이 허용되는지 확인하세요.';
  return range;
}

// Explain only a demonstrable constraint. No assumption about an exercise's suitability.
export function alternativeObstacle(member: Member, plan: Plan, request: AlternativeRequest): string {
  const pending=choiceProblem(member);
  if(pending)return pending;
  if (memoChecks(member).some(c=>c.status!=='linked')) return '회원 정보의 메모에서 읽지 못한 합의나 시작량을 먼저 대조하세요.';
  const recordIssue=draftRequestIssues(member,plan.startDate).find(i=>i.memberField==='resistanceRecords');
  if(recordIssue)return recordIssue.detail;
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
      const block=exerciseRestriction(member,ex);
      if(block) return block.detail;
    }
  }
  if (request.scope==='exercise' && (request.objective==='replace_exercise' || !request.objective)) {
    const reasons:string[]=[];
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    const ex=session?.exercises.find(e=>e.id===request.exerciseId);
    if (session && ex && !member.rehab && member.goal!=='rehab') {
      const limit=replacementLimit(member,plan,session,ex);
      if (limit) return limit;
    }
    if (session && request.targetEquipment && !equipmentAvailable(sessionEnvironment(member,session),request.targetEquipment))
      return '이 회차에서 사용할 수 있는 장비에 '+request.targetEquipment+'이(가) 없습니다. 회원의 장비와 장소를 확인하세요.';
    buildAlternatives(member,plan,request,0,reasons);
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
      const trial=clone(session);
      shortenSession(plan,trial,member,limit,floor,request.keepVolume);
      const remaining=sessionMinutes(trial);
      if (remaining>limit+1e-9) {
        const show=(n:number)=>n<1/60?'1초 미만':secondsLabel(Math.round(n*60));
        return '현재 조건으로 줄여도 '+show(remaining)+'입니다. 목표 '+show(limit)+'보다 '+show(remaining-limit)+' 깁니다. 목표 시간을 늘리거나 유지할 분량을 다시 확인하세요.';
      }
    }
    return '목표 시간을 늘리거나 유지할 분량과 최소 유산소 시간을 다시 확인하세요.';
  }
  if (request.objective==='reschedule_week' || (!request.objective && request.scope==='week')) {
    if (!validDate(plan.startDate) || request.week==null || !Number.isInteger(request.week) || request.week<0 || request.week>=plan.weeks)
      return '세션 날짜를 계획 기간 안으로 정한 뒤 다시 비교하세요.';
    const {start,selected}=weekForMove(plan,request.week);
    if (!selected.length) return '이 주에 옮길 회차가 없습니다.';
    const last=addDays(start,6-daysBetween(selected[0].date,selected[selected.length-1].date));
    const days=member.availableWeekdays;
    const possible=Array.from({length:daysBetween(start,last)+1},(_,i)=>addDays(start,i))
      .filter(date=>date!==selected[0].date && (!days || selected.every(s=>days.includes(isoWeekday(addDays(date,daysBetween(selected[0].date,s.date)))))));
    if (!possible.length) return '이번 주에는 간격과 가능 요일을 유지해 옮길 수 없습니다. 회차별 날짜를 직접 조정하세요.';
    const first=request.targetFirstDate;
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
  if (!extending && !useStart && objective !== expectedObjective[request.scope]) return [];
  const { targetEquipment, targetFirstDate, minAerobicMinutes, maxAddedAerobicMinutes, targetMinutes: requestedMinutes } = request;
  if (requestedMinutes !== undefined && (request.scope !== "session" || !finitePositive(requestedMinutes))) return [];
  if (!extending && (maxAddedAerobicMinutes !== undefined || request.aerobicConfirmationKey!==undefined)) return [];
  if (request.keepVolume !== undefined && (objective !== "shorten_session" || !["sets", "aerobic"].includes(request.keepVolume))) return [];
  if (minAerobicMinutes !== undefined && (objective !== "shorten_session" || !finitePositive(minAerobicMinutes))) return [];
  if (targetEquipment !== undefined && (objective !== "replace_exercise" || (!member.inventory && !equipmentAvailable(member, targetEquipment)))) return [];
  if (targetFirstDate !== undefined && (objective !== "reschedule_week" || !validDate(targetFirstDate))) return [];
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
  const push = (title: string, changed: string, tradeoff: string, candidate: Plan, observation?:ObservedOption) => {
    if (planDirectionIssue(member,'진행 조건',candidate.progression) ||
        candidate.sessions.some(session=>planDirectionIssue(member,'회차 제목',session.title) ||
          aerobicNoteIssue(notes,session) || session.exercises.some(ex=>exerciseRestriction(member,ex)))) return;
    // A single-exercise correction may leave other start mismatches to edit.
    // The conflict check below also requires each remaining mismatch to predate it.
    if (responseIssues(member,candidate).some(issue=>
      !useStart || !issue.mismatch || (issue.mismatch.sessionId===request.sessionId && issue.mismatch.exerciseId===request.exerciseId))) return;
    // Preserve unrelated unresolved findings so users can fix multiple sessions one at a time.
    const signature = (finding: Finding) => JSON.stringify([finding.title, finding.detail, finding.memberField, finding.sessionId, finding.exerciseId]);
    const before = new Set(reviewPlan(member, plan, bodyRevision).findings.filter((finding) => finding.status === "conflict").map(signature));
    const reviewed = reviewPlan(member, candidate, bodyRevision).findings;
    if (reviewed.some(f=>f.status==='unsupported' && f.blocking && f.sessionId && moving.has(f.sessionId))) return;
    const conflicts = reviewed.filter((finding) => finding.status === "conflict");
    if (conflicts.some((finding) => !before.has(signature(finding)) ||
      (finding.sessionId && moving.has(finding.sessionId)) ||
      ((objective === "shorten_session" || (restricted && objective === "replace_exercise")) &&
        finding.sessionId === request.sessionId))) return;
    if (conflicts.length) tradeoff += ` ${conflicts.every(f=>f.sessionId) ? "대상 밖 " : ""}기존 충돌 ${conflicts.length}건이 남아 있으며 확정 전에 해결해야 합니다.`;
    const preserved = useStart ? "동작·장비·강도와 수행 조건, 다른 운동과 회차"
      : extending ? "운동 종류·순서, 저항운동의 세트·횟수, 강도·휴식, 다른 회차"
      : request.scope === "exercise" ? "선택 운동의 움직임 목적과 대상 밖 세션"
      : request.scope === "session" ? "운동 종류·순서, 세트 사이 휴식 간격, 다른 회차" + (minAerobicMinutes === undefined ? "" : ` · 유산소 최소 ${minAerobicMinutes}분`)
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
      : CARDS.filter(card => card.purpose === exercise.purpose && comparable(exerciseIdentity(exercise),card.id)).map(card => ({
        ...makeExercise(card.id, env.tools), sets: exercise.sets, reps: exercise.reps, minutes: exercise.minutes, restSeconds: exercise.restSeconds,
      }));
    for (const raw of candidates) {
      if (!restricted && (exerciseIdentity(exercise)===raw.cardId ||
        session.exercises.some(e=>e.id!==exercise.id && exerciseIdentity(e)===raw.cardId))) continue;
      const excluded=choiceIssue(member,session.date,raw);
      if(excluded){reasons?.push(excluded);continue;}
      if (only && (raw.kind==='resistance' || exercise.kind==='resistance') &&
          (!only.includes(raw.cardId) || !usableResistance(env,{id:raw.cardId,equipment:raw.equipment}) ||
           session.exercises.some(e=>exerciseIdentity(e)===raw.cardId))) continue;
      const candidate = assignStock(member,session,raw,restricted);
      if (member.inventory ? (candidate.equipment !== "맨몸" && !candidate.allocation?.primary) :
          !equipmentAvailable(env, candidate.equipment) || !setupMatches(env, candidate)) continue;
      const movement = everyday(candidate.cardId);
      // The new movement can be discussed before the person-specific checks, never confirmed.
      if (equipmentIssues(member,session,candidate).some(p=>restricted || p.status==="conflict" ||
          (movement ? p.target!=="conditions" && p.target!=="grip" : p.target!=="quantity"))) continue;
      if (candidate.cardId === exercise.cardId || candidate.purpose !== exercise.purpose ||
          (restricted && [candidate.cardId, exercise.cardId].includes("step-up")) ||
          (targetEquipment !== undefined && candidate.equipment !== targetEquipment)) continue;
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
      const next = editPlan(plan, (draft) => { draft.sessions.find((item) => item.id === session.id)!.exercises = session.exercises.map((item) => item.id === exercise.id ? replacement : clone(item)); });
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
    const compare = (keep: AlternativeRequest["keepVolume"]) => {
      const next = editPlan(plan, draft => {
        const target = draft.sessions.find(s => s.id === session.id)!;
        shortenSession(draft, target, member, limit, floor, keep);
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
      const title = keep === "sets" ? (before.sets ? "저항운동 세트 유지" : "유산소 시간 줄이기")
        : keep === "aerobic" ? (before.aerobicMinutes ? "유산소 시간 유지" : "저항운동 세트 줄이기")
        : "세트와 유산소 함께 조절";
      const change = session.exercises.some(sideOf) ? sessionTimeText(session) + " → " + sessionTimeText(target)
        : before.minutes.toFixed(1) + " → " + after.minutes.toFixed(1) + "분";
      const losses = [setsLost ? "저항운동 " + setsLost + "세트 감소" : "",
        aerobicLost ? "유산소 시간이 줄어듭니다" : ""].filter(Boolean).join(" · ");
      push(title, `회차 예상 ${change} · 목표 ${limit}분 이하`, losses +
        ". 운동 효과와 추가 요청은 별도로 확인하세요." + (!next.sourceConfirmed ? " 적용 후 원문을 다시 대조하세요." : ""), next);
    };
    if (request.keepVolume) compare(request.keepVolume);
    else {
      compare("sets");
      compare("aerobic");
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
    for (const shift of shifts) {
      if (shift === 0 || Math.abs(shift) > 6) continue;
      const shifted = selected.map((session) => addDays(session.date, shift));
      if (shifted.some(date => daysBetween(start, date) < 0 || daysBetween(start, date) >= 7 ||
        (days && !days.includes(isoWeekday(date))))) continue;
      const next = editPlan(plan, (draft) => { selected.forEach((session, i) => { draft.sessions.find((item) => item.id === session.id)!.date = shifted[i]; }); });
      if (next.origin === "imported") next.sourceConfirmed = false;
      if (next.sessions.some(s => moving.has(s.id) &&
          s.exercises.some(ex => equipmentIssues(member,s,ex).length))) continue;
      const offset = Math.abs(shift) === 1 ? "하루" : `${Math.abs(shift)}일`;
      const dates = selected.map((session, i) => `${session.date} → ${shifted[i]}`).join(" · ");
      const edges=changedIntervals(plan,new Map(selected.map((s,i)=>[s.id,shifted[i]])));
      push(`${week + 1}주 일정 ${offset} ${shift > 0 ? "뒤로" : "앞으로"}`,
        [dates,...edges].join('\n'), "앞뒤 회차의 실제 시각과 회복 상태를 확인하세요." + (next.origin === "imported" ? " 적용 후 원문과 바뀐 일정을 다시 대조하세요." : ""), next);
    }
  }
  if (restricted && plan.origin==='imported') for (const proposal of proposals) proposal.plan.sourceConfirmed=false;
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
  const next = clone(alternative.plan); next.id = plan.id; next.revision = plan.revision + 1; return next;
}
export function restorePlan(current: Plan, previous: Plan): Plan {
  if (current.id !== previous.id) throw new Error("같은 계획의 이전 초안만 복원할 수 있습니다.");
  const restored = clone(previous); restored.revision = current.revision + 1; return restored;
}
function freeze<T>(value: T): T {
  if (value && typeof value === "object") { Object.freeze(value); for (const item of Object.values(value)) freeze(item); } return value;
}
export function finalizePlan(member: Member, plan: Plan, review: Review | null, confirmedBy: string, bodyRevision = 0, repeatedReview?:Review|null): FinalizedPlan {
  if (unresolved(confirmedBy)) throw new Error("확인자 이름 또는 식별명을 입력하세요.");
  if (!reviewIsCurrent(review, member, plan, bodyRevision)) throw new Error("회원 정보나 계획이 바뀌었습니다. 현재 버전을 다시 검토하세요.");
  // Recompute blockers so callers cannot remove a finding to bypass finalization.
  const verified = reviewPlan(member, plan, bodyRevision);
  if (verified.findings.some((finding) => finding.blocking)) throw new Error("충돌·필수 정보 부족·지원 밖 항목을 해결한 뒤 확정하세요.");
  if(repeatedObservations(member,plan).length && repeatedReview!==review)
    throw new Error('수행 기록을 참고한 여러 주의 분량과 첫 수행 후 확인 계획을 검토하세요.');
  return freeze({ id: createEntryId(), confirmedAt: new Date().toISOString(), confirmedBy: confirmedBy.trim(), member: clone(member), plan: clone(plan), review: clone(verified), bodyRevision });
}
