import { briefMinutes } from './impactTotals';
import type { Alternative, AlternativeRequest, Member, Plan } from './plan/types';
import { priorityFacts } from './priorityAnswers';
import { requiredVolume, type Requirement } from './priorityConflict';
import { matchingOptions } from './requiredSearch';

export type RepeatConditions={required:Requirement[];floor?:number};
export const floorLabel=(minutes:number)=>'유산소 최소 '+briefMinutes(minutes);

// Preserve verified numeric thresholds, never interview text, soft preferences,
// previous target dates or one-off approvals. Limit each rule to its own scope.
export function repeatConditions(member:Member,plan:Plan,choice:Alternative,request:AlternativeRequest,
  confirmed:Requirement[]=[]):RepeatConditions|undefined{
  const shorten=choice.objective==='shorten_session';
  if(!shorten && choice.scope!=='week')return;
  const allowed=shorten?['sets','aerobic','shortest']:['moves','distance'];
  const required=confirmed.filter(r=>allowed.includes(r.key) && matchingOptions(member,plan,[choice],[r]).length);
  const floor=shorten?request.minAerobicMinutes:undefined;
  if(shorten && request.keepVolume && !required.some(r=>r.key===request.keepVolume)){
    const facts=priorityFacts(plan,[choice],member);
    if(facts.original){
      const rule=requiredVolume(request.keepVolume==='sets'?'keepSets':'keepAerobic',facts.original);
      if(matchingOptions(member,plan,[choice],[rule]).length)required.push(rule);
    }
  }
  return required.length || floor ? {required,floor} : undefined;
}

export function applicable(conditions:RepeatConditions|undefined,objective:string) {
  if(!conditions)return false;
  const weekly=conditions.required.some(r=>r.key==='moves'||r.key==='distance');
  return objective===(weekly?'reschedule_week':'shorten_session');
}
