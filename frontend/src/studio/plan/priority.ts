import { CARDS } from './catalog';
import { confirmedTraining } from './member';
import { representsCard } from './selection';
import type {Member, Plan, Session} from './types';

export function supportsMixedPriority(member:Member) {
  return member.goal==='fitness' || member.goal==='body_composition';
}

// These are author choices for ordinary drafts, never permission or clinical orders.
export function draftPriority(member:Member) {
  if(member.rehab || member.goal==='rehab' || !confirmedTraining(member)) return {};
  const profile=member.trainingProfile;
  const priority=supportsMixedPriority(member) && profile?.aerobicCardId ? profile.mixedPriority : undefined;
  const lead=profile?.leadResistanceId && profile.familiarResistanceIds.includes(profile.leadResistanceId)
    ? CARDS.find(c=>c.id===profile.leadResistanceId && c.kind==='resistance') : undefined;
  return {lead,priority,cardioFirst:priority ? priority==='aerobic' :
    member.goal==='body_composition' && !!profile?.aerobicCardId};
}

export function comparePriority(member:Member,plan:Plan,session:Session) {
  if(plan.origin!=='generated' || member.goal!==plan.goal) return [];
  const {lead,priority}=draftPriority(member);
  if(!lead && !priority)return [];
  const notes:string[]=[];
  const lifts=session.exercises.filter(e=>e.kind==='resistance');
  if(lead) {
    const position=lifts.findIndex(e=>representsCard(e,lead));
    notes.push('저항운동 순서 · '+lead.name+' 먼저 / '+(position<0 ? '이번 회차 미포함' : '현재 '+(position+1)+'번째'));
  }
  if(priority){
    const cardio=session.exercises.findIndex(e=>e.kind==='aerobic');
    const resistance=session.exercises.findIndex(e=>e.kind==='resistance');
    notes.push('혼합 회차 · '+(priority==='aerobic'?'유산소':'저항운동')+' 우선 / '+
      (cardio<0 || resistance<0 ? '혼합 구성 아님' : cardio<resistance ? '현재 유산소 먼저' : '현재 저항운동 먼저'));
  }
  return notes;
}
