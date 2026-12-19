import { type SideDose } from '../sideDose';
import { type Requirement, type Allocation } from '../inventory';
import { type Member } from '../model';
import { type BodyMeasurement } from '../bodyMeasurement';

export type VisitCheckType = 'question' | 'measurement' | 'environment';
export type VisitAction = {
  sideDose?:SideDose;
  backup?: Requirement | null; placeId?: string; allocation?: Allocation; useFrom?: string; useUntil?: string;
  checkType?: VisitCheckType;
  id: string; kind: 'exercise' | 'check'; status: 'candidate' | 'selected' | 'held' | 'declined'; recurrence: 'once' | 'repeat';
  purpose: string; title: string; rationale: string; when: string; where: string; method: string; amount: string; intensity: string;
  rest: string; alternative: string; adjustment: string; fieldCheck: string; holdReason: string; equipment: string; minutes: number | null; cardId: string;
};
export type VisitDraft = {
  id: string; revision: number; date: string; reason: string; question: string; summary: string; nextCheck: string;
  guideline?: {digest:string;sentence:string};
  fromMemo?: boolean; suggestedSummary?: boolean; suggestedCheck?: boolean; previousTeachBack?: string;
  teachBack: string; professional: string; organization: string; member: Member; body: BodyMeasurement | null; bodyRevision: number;
  publicFacts?: string; selectedMetrics: string[]; place: string; preference: string; actions: VisitAction[]; handoff: { active: boolean; procedure: string; record: string };
};
export type VisitFinding = { status: 'unknown' | 'conflict' | 'unsupported' | 'held' | 'clear'; blocking: boolean; title: string; detail: string; actionId?: string };
export type VisitReview = { key: string; policyVersion: string; reviewedAt: string; findings: VisitFinding[] };
export type VisitFinal = {
  id: string; visitId: string; revision: number; kind: 'practice' | 'explanation'; confirmedAt: string; policyVersion: string;
  draft: VisitDraft; review: VisitReview; selected: VisitAction[]; held: VisitAction[]; body: BodyMeasurement | null;
};
export type VisitAlternativeRequest = { useFrom?: string; useUntil?: string; objective: 'time' | 'equipment' | 'preference'; targetMinutes?: number; cardId?: string; equipment?: string };
export type VisitAlternative = { baseKey: string; actionId: string; title: string; changed: string; preserved: string; check: string; action: VisitAction };

export type Issue = { status: 'unknown' | 'conflict' | 'unsupported'; detail: string };
export const issue = (status: Issue['status'], detail: string): Issue => ({ status, detail });
