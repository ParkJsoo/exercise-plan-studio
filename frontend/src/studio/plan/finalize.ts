import { freezeSnapshot } from '../snapshot';
import { createEntryId } from '../entryId';
import { unresolved } from '../tools';
import { repeatedObservations } from './resistance';
import { reviewIsCurrent, reviewKey, reviewPlan } from './review';
import type { FinalizedPlan, Member, Plan, Review } from './types';

export function finalizePlan(member: Member, plan: Plan, review: Review | null, confirmedBy: string, bodyRevision = 0, repeatedReview?:Review|null): FinalizedPlan {
  if (unresolved(confirmedBy)) throw new Error("확인자 이름 또는 식별명을 입력하세요.");
  if (!review || review.key !== reviewKey(member, plan, bodyRevision)) throw new Error("회원 정보나 계획이 바뀌었습니다. 필수 항목을 해결한 뒤 현재 버전을 다시 검토하세요.");
  // Recompute blockers so callers cannot remove a finding to bypass finalization.
  const verified = reviewPlan(member, plan, bodyRevision);
  if (verified.findings.some((finding) => finding.blocking)) throw new Error("충돌·필수 정보 부족·지원 밖 항목을 해결한 뒤 확정하세요.");
  if (!reviewIsCurrent(review, member, plan, bodyRevision) || verified.key !== review.key || JSON.stringify(verified.evidence) !== JSON.stringify(review.evidence))
    throw new Error("자료 기준이 바뀌었습니다. 현재 계획을 다시 검토하세요.");
  if(repeatedObservations(member,plan).length && repeatedReview!==review)
    throw new Error('수행 기록을 참고한 여러 주의 분량과 첫 수행 후 확인 계획을 검토하세요.');
  return freezeSnapshot({ id: createEntryId(), confirmedAt: new Date().toISOString(), confirmedBy: confirmedBy.trim(), member: structuredClone(member), plan: structuredClone(plan), review: structuredClone(verified), bodyRevision });
}
