import type { TugRecord } from '../assessment';
import type { Circuit } from '../circuit';
import type { ExerciseChoice } from '../exerciseChoicesModel';
import type { Allocation, Inventory } from '../inventory';
import type { OrderRole } from '../rehabOrders';
import type { ResistanceRecord } from '../resistanceDose';
import { type SideDose, sideFields } from '../sideDose';
import { TOOL_LABELS, type ToolSettings } from '../tools';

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
  leadResistanceId?: string;
  mixedPriority?: 'resistance'|'aerobic';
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
export type Review = {
  key: string; policyVersion: string; reviewedAt: string; findings: Finding[];
  // Editions saved before the literature comparison have no record.
  evidence?: {registry:string; digest:string; status:string; citations:string[]};
};
export type AlternativeObjective = "use_start" | "replace_exercise" | "shorten_session" | "extend_aerobic" | "reschedule_week" | "redistribute_week" | "manual";

export type AlternativeRequest = {
  scope: "exercise" | "session" | "week"; sessionId?: string; exerciseId?: string; week?: number;
  reason: string; goal: string; objective?: AlternativeObjective; targetMinutes?: number;
  keepVolume?: "sets" | "aerobic";
  aerobicConfirmationKey?: string;
  targetEquipment?: string; targetFirstDate?: string; minAerobicMinutes?: number; maxAddedAerobicMinutes?: number;
};
export type ObservedOption={description:string; unavailable?:string; plan?:Plan};

export type Alternative = {
  observation?:ObservedOption;
  id: string; baseKey: string; scope: AlternativeRequest["scope"]; title: string; reason: string;
  objective: AlternativeObjective; targetMinutes?: number; requestedGoal: string; preserved: string; changed: string; tradeoff: string; plan: Plan;
};

export type FinalizedPlan = {
  id: string; confirmedAt: string; confirmedBy: string; member: Member; plan: Plan; review: Review; bodyRevision: number;
};
export type Card = { id: string; name: string; purpose: string; kind: Kind; equipment: string; instructions: string };
