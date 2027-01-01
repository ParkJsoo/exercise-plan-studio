import { aerobicNoteIssue, aerobicNotes } from '../../aerobicNotes';
import { createEntryId } from '../../entryId';
import { responseIssues } from '../../trainingResponse';
import { exerciseRestriction, planDirectionIssue } from '../constraints';
import { reviewKey, reviewPlan } from '../review';
import type { Alternative, Finding, ObservedOption, Plan } from '../types';
import type { SearchRequest } from './request';

export type CandidateSearch = ReturnType<typeof collectCandidates>;

// Keep the baseline review private to this request. Every candidate is checked
// against the same original plan, even when a search tries several strategies.
export function collectCandidates(input: SearchRequest, bodyRevision: number, reasons?: string[]) {
  const {member, plan, request, objective, restricted} = input;
  const {minAerobicMinutes} = request;
  const useStart = objective === 'use_start';
  const extending = objective === 'extend_aerobic';
  const adjustWeek = objective === 'redistribute_week';
  const proposals: Alternative[] = [];
  const notes=aerobicNotes(member);
  const baseKey = reviewKey(member, plan, bodyRevision);
  let priorConflicts: Set<string> | undefined;
  const push = (title: string, changed: string, tradeoff: string, candidate: Plan, {observation, moving}: {observation?: ObservedOption; moving?: ReadonlySet<string>} = {}) => {
    if (planDirectionIssue(member,'진행 조건',candidate.progression) ||
        candidate.sessions.some(session=>planDirectionIssue(member,'회차 제목',session.title) ||
          aerobicNoteIssue(notes,session) || session.exercises.some(ex=>exerciseRestriction(member,ex,session.exercises)))) return;
    // A single-exercise correction may leave other start mismatches to edit.
    // The conflict check below also requires each remaining mismatch to predate it.
    if (responseIssues(member,candidate).some(issue=>
      !useStart || !issue.mismatch || (issue.mismatch.sessionId===request.sessionId && issue.mismatch.exerciseId===request.exerciseId))) return;
    // Preserve unrelated unresolved findings so users can fix multiple sessions one at a time.
    const signature = (finding: Finding) => JSON.stringify([finding.title, finding.detail, finding.memberField, finding.sessionId, finding.exerciseId]);
    const before = priorConflicts ??= new Set(reviewPlan(member, plan, bodyRevision).findings.filter((finding) => finding.status === "conflict").map(signature));
    const reviewed = reviewPlan(member, candidate, bodyRevision).findings;
    if (reviewed.some(f=>f.status==='unsupported' && f.blocking && f.sessionId && moving?.has(f.sessionId))) return;
    const conflicts = reviewed.filter((finding) => finding.status === "conflict");
    const blockingConflict=conflicts.find((finding) => !before.has(signature(finding)) ||
      (finding.sessionId && moving?.has(finding.sessionId)) ||
      ((objective === "shorten_session" || (restricted && objective === "replace_exercise")) &&
        finding.sessionId === request.sessionId));
    if (blockingConflict) {
      if(restricted) reasons?.push(blockingConflict.detail);
      return;
    }
    if (conflicts.length) tradeoff += ` ${conflicts.every(f=>f.sessionId) ? "대상 밖 " : ""}기존 충돌 ${conflicts.length}건이 남아 있으며 확정 전에 해결해야 합니다.`;
    const preserved = useStart ? "동작·장비·강도와 수행 조건, 다른 운동과 회차"
      : extending ? "운동 종류·순서, 저항운동의 세트·횟수, 강도·휴식, 다른 회차"
      : request.scope === "exercise" ? "선택 운동의 움직임 목적과 대상 밖 세션"
      : request.scope === "session" ? "운동 종류·순서, 세트 사이 휴식 간격, 다른 회차" + (minAerobicMinutes === undefined ? "" : ` · 유산소 최소 ${minAerobicMinutes}분`)
      : adjustWeek ? "회차 순서·운동 종류·실행량과 다른 주 일정"
      : "운동 종류·실행량·이동한 주 안의 간격과 다른 주 일정";
    proposals.push({ id: createEntryId(), baseKey, scope: request.scope, title, reason: request.reason, objective, ...(request.targetMinutes === undefined ? {} : { targetMinutes: request.targetMinutes }), requestedGoal: request.goal, preserved, changed, tradeoff, ...(observation?{observation}:{}), plan: candidate });
  };
  return {...input, notes, reasons, proposals, push};
}
