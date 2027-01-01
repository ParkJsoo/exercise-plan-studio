import { choiceIssue, choiceProblem, writtenChoiceIssue } from '../exerciseChoicesModel';
import { reviewKey } from './review';
import type { Alternative, AlternativeRequest, Member, Plan } from './types';
import { buildAlternatives } from './options/search';
export { alternativeObstacle } from './options/obstacles';

// Keep a different criterion separate until the professional explicitly selects it.
// A custom goal has no automatic translation to the new criterion.
export function compareAlternatives(member:Member,plan:Plan,request:AlternativeRequest,bodyRevision:number,spacingGoal?:string):
  {options:Alternative[]; spacing?:{request:AlternativeRequest;options:Alternative[]}} {
  const options=proposeAlternatives(member,plan,request,bodyRevision);
  if (options.length || request.scope!=='week' || request.objective!=='reschedule_week' ||
      !request.goal.trim() || !spacingGoal || !member.availableWeekdays?.length) return {options};
  const retry:AlternativeRequest={...request,objective:'redistribute_week',goal:spacingGoal};
  const adjusted=proposeAlternatives(member,plan,retry,bodyRevision);
  return adjusted.length ? {options,spacing:{request:retry,options:adjusted}} : {options};
}

export function proposeAlternatives(member: Member, plan: Plan, request: AlternativeRequest, bodyRevision = 0): Alternative[] {
  return buildAlternatives(member,plan,request,bodyRevision);
}

export function applyAlternative(member: Member, plan: Plan, alternative: Alternative, bodyRevision = 0): Plan {
  if (alternative.baseKey !== reviewKey(member, plan, bodyRevision)) throw new Error("대안 생성 뒤 정보나 계획이 바뀌었습니다. 현재 계획으로 대안을 다시 비교하세요.");
  if(choiceProblem(member) || alternative.plan.sessions.some(s=>
    (writtenChoiceIssue(member,s.date,s.title,alternative.plan.progression) &&
      !plan.sessions.some(prior=>prior.id===s.id && prior.date===s.date && prior.title===s.title && plan.progression===alternative.plan.progression)) ||
    s.exercises.some(e=>choiceIssue(member,s.date,e) &&
    !plan.sessions.some(prior=>prior.id===s.id && prior.date===s.date && prior.exercises.some(p=>p.id===e.id && JSON.stringify(p)===JSON.stringify(e))))))
    throw new Error('운동 요청이나 제외 조건이 바뀌었습니다. 대안을 다시 확인하세요.');
  const next = structuredClone(alternative.plan); next.id = plan.id; next.revision = plan.revision + 1; return next;
}
