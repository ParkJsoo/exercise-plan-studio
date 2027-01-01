import { seoulDate } from '../dates';
import { editionState, evidenceRecord, planEvidence } from './evidence';
import { edition } from './references';
import type { Finding, Member, Plan, Review } from './types';
import { checkPlanInputs, type AddFinding } from './checks/inputs';
import { checkSessions } from './checks/sessions';
import { checkWeeks } from './checks/weeks';

/** Canonical planning model. This policy checks explicit conditions; it is not clinical clearance. */
export const POLICY_VERSION = "studio-2026-12-19.107";

function policyAt(today:string) {
  return [POLICY_VERSION, edition.digest, editionState(today)].join('/');
}

export function reviewKey(member: Member, plan: Plan, bodyRevision = 0, today = seoulDate()): string {
  // Compare the complete input as well as counters: caller mistakes cannot revive stale results.
  return JSON.stringify({ policy: policyAt(today), member, plan, bodyRevision });
}

export function reviewIsCurrent(review: Review | null, member: Member, plan: Plan, bodyRevision = 0): boolean {
  const today = seoulDate();
  if (!review || review.key !== reviewKey(member, plan, bodyRevision, today) || review.policyVersion !== policyAt(today)) return false;
  const expected = evidenceRecord(planEvidence(member, plan, review.findings.some(f=>f.blocking), today));
  return JSON.stringify(review.evidence) === JSON.stringify(expected);
}

// Historical records never become live recommendations. Compare only the
// citations from a known release, using the original review date.
export function citationHistory({member,plan,review}: import('./types').FinalizedPlan) {
  if (!review.policyVersion.startsWith(POLICY_VERSION+'/'+edition.digest+'/')) return 'historical';
  const time = new Date(review.reviewedAt);
  if (!Number.isFinite(time.getTime())) return 'invalid';
  const day = seoulDate(time);
  const expected = evidenceRecord(planEvidence(member, plan, false, day));
  return review.policyVersion === policyAt(day) && JSON.stringify(review.evidence) === JSON.stringify(expected)
    ? 'matched' : 'invalid';
}

export function reviewPlan(member: Member, plan: Plan, bodyRevision = 0): Review {
  const findings: Finding[] = [];
  const add: AddFinding = (status, blocking, title, detail, location = {}) => {
    findings.push({ id: `finding-${findings.length + 1}`, status, blocking, title, detail, ...location });
  };

  // Preserve navigation and finding IDs by collecting in the same order as the editor.
  const context = checkPlanInputs(member, plan, add);
  checkSessions(context);
  checkWeeks(context);
  const blocked = findings.some(finding => finding.blocking);
  if (!blocked) add("clear", false, "확인한 명시 조건에서 충돌 없음", "계산·일정·실행 항목·입력 제한을 검사했습니다. 추천 품질·개별 적합성·임상 안전성 검증이 아닙니다.");
  const now = new Date(), today = seoulDate(now);
  const evidence = evidenceRecord(planEvidence(member, plan, blocked, today));
  return { key: reviewKey(member, plan, bodyRevision, today), policyVersion: policyAt(today),
    reviewedAt: now.toISOString(), findings, evidence };
}
