import type { Answers } from '../bodyChat/interview';
import { negativeHistory } from '../bodyChat/interview';
import { generatePlan } from '../plan/generate';
import type { Member } from '../plan/types';

function compact(text=''){
  return text.normalize('NFKC').replace(/\s/g,'').replace(/[.!。]+$/,'');
}

// These are reductions for an introductory draft, not a proficiency
// assessment. Silence, age and measurements never justify more work.
export function startingApproach(answers:Answers) {
  const experience=compact(answers.experience);
  const activity=compact(answers.activity);
  const beginner=!!negativeHistory(experience,'experience') ||
    /^(?:저는|제가)?(?:운동(?:은|이|을)?)?(?:처음|초보자?)(?:이에요|입니다|이예요|해요|이야|예요)?$/.test(experience);
  const inactive=!!negativeHistory(activity,'activity') ||
    /^(?:평소에?는?|요즘은?)?(?:운동(?:을|은)?)?(?:거의)?(?:안해요|하지않아요|하지않습니다|안합니다|안함|안해|한적없어요|안하는편이에요)$/.test(activity);
  const aerobicCap=10;
  const novice=experience.includes('초보');
  const reason=inactive
    ? (beginner?(novice?'운동 초보라고 답하셨고 ':'운동이 처음이고 '):'')+'평소 운동이 적다고 하셔서'
    : beginner?(novice?'운동 초보라고 하셔서':'운동이 처음이라고 하셔서'):'';
  return {beginner,inactive,aerobicCap,notice:reason && reason+' 근력 운동은 동작마다 1세트로 시작해요.'+
    (inactive?' 유산소 운동이 있으면 한 회차에 '+aerobicCap+'분 이내로 잡아요.':'')};
}

export function startingWeek(member:Member,answers:Answers,startDate:string){
  const plan=generatePlan(member,startDate,1);
  const {beginner,inactive,aerobicCap}=startingApproach(answers);
  // Reduce the completed draft. Do not fill time saved on sets with extra walking.
  for(const row of plan.sessions)for(const ex of row.exercises){
    if((beginner || inactive) && ex.kind==='resistance' && ex.sets && ex.sets>1)ex.sets=1;
    if(inactive && ex.kind==='aerobic' && ex.minutes && ex.minutes>aerobicCap)ex.minutes=aerobicCap;
  }
  return plan;
}
