// Public planning API. Internal rules import their inputs directly to avoid runtime cycles.
export { addDays, daysBetween, seoulDate, validDate } from './dates';
export { aerobicConfirmation } from './plan/aerobic';
export { alternativeObstacle, compareAlternatives, applyAlternative, proposeAlternatives } from './plan/alternatives';
export { allowedExercise, CARDS, defaultExerciseLoad, MACHINE_EQUIPMENT, makeExercise } from './plan/catalog';
export { ambiguousIntensity } from './plan/constraints';
export { editPlan, emptyPlan, filterSessions, refreshDraftLoadGuidance, restorePlan } from './plan/edit';
export { finalizePlan } from './plan/finalize';
export { generatePlan } from './plan/generate';
export {
  blankFact, blankMember, confirmedRecentSessions, confirmedResistanceDays, confirmedTraining, factReady,
  needsResistanceDays, resistanceDayQuestion, resistanceFrequency, resistanceHistoryIssue,
} from './plan/member';
export { differentStart, draftResistanceDose, repeatedObservations } from './plan/resistance';
export { POLICY_VERSION, reviewIsCurrent, reviewKey, reviewPlan } from './plan/review';
export { movementReasons, resistanceSelection } from './plan/selection';
export { executionSets, sessionMinutes, sessionTimeText, sessionTimingReady, totals } from './plan/timing';
export {
  type AllowedExercise, type Alternative, type AlternativeObjective, type AlternativeRequest, type Card,
  type Exercise, EXERCISE_FIELD_LABELS, type ExerciseField, type Fact, type FactStatus, type FinalizedPlan,
  type Finding, type Goal, GOAL_LABELS, type Kind, type Member, type Plan, type Rehab, type Review,
  type Session, type TrainingProfile,
} from './plan/types';
