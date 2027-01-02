import { symptomSignal } from '../interview/transcriptSignals';
import { blocked, blockedTurn } from './planLimits';
import { isPlanContrast, isProposalDecision } from '../bodyChat/correction';
import { choicePrompts } from '../exerciseChoicesModel';
import { negativeHistory } from '../bodyChat/interview';
import { equipmentValues, frequencyValue, parsePlanAnswers, weekdayValues } from '../bodyChat/planAnswers';
import { firstWalk, type Session } from '../bodyChat/session';
import { seoulDate, validDate } from '../dates';
import { blankMember, factReady } from '../plan/member';
import type { Member } from '../plan/types';
import { minutesValue, signals } from '../interview/extract';
import { unresolved } from '../tools';
import { privateInterview } from '../interview/interviewPrivacy';

const goalOptions = new Map<string,Member['goal']>([
  ['체력 키우기','fitness'],['체지방 관리','body_composition'],['근력 키우기','strength'],['근비대','hypertrophy'],
]);

// Preserve the original in the review summary. The plan engine treats
// verbatim negative requests as exercise exclusions.
function activityHistory(text:string) {
  if(!negativeHistory(text,'activity')?.activity)return text;
  return text.includes('거의')?'평소 운동 거의 없음':'평소 운동 없음';
}

function unclear(text:string) {
  return /모르겠|몰라|잘모르|기억안|미확인|미정/.test(text.replace(/\s/g,''));
}

// Only the confirmed answers of this session can seed a personal plan.
export function personalSeed(session:Session) {
  if(session.phase!=='exercise' || session.pending || session.editing)
    throw Error('운동 상담 보류나 수정 중인 답변을 먼저 확인하세요.');
  if(blocked(session.body?.conditions??'') || session.turns.some(t=>t.topic==='safety' || symptomSignal(t.question) ||
      (!isProposalDecision(t.question) && !isPlanContrast(t.question) &&
        !Object.keys(parsePlanAnswers(t.question,t.planField)).length && blockedTurn(t.question,session.answers))) ||
      Object.values(session.answers).some(blocked))
    throw Error('상담에 운동 보류나 제한 단서가 있어요. 전문가와 먼저 확인하세요.');
  const {answers}=session;
  if(Object.values(answers).some(text=>signals(text).privateNote))
    throw Error('답변에서 개인 정보나 내부 기록을 제외하세요.');
  const member=blankMember();
  const goal=goalOptions.get(answers.goal??'') ?? '';
  for(const key of ['activity','experience'] as const){
    const answer=answers[key]??'';
    // A preference alone does not describe an activity history.
    if(unclear(answer) || choicePrompts({...blankMember(),activity:answer}).some(p=>p.kind==='prefer'))continue;
    member[key]=key==='activity'?activityHistory(answer):answer;
  }
  member.minutes=minutesValue(answers.minutes??'')??null;
  // A set of available days is not a commitment to train on all of them.
  member.daysPerWeek=frequencyValue(answers.frequency??'')??null;
  member.availableWeekdays=weekdayValues(answers.weekdays??'')??null;
  member.equipment=equipmentValues(answers.equipment??'')??[];
  return {answers,member,goal} as const;
}

function recordResponses(answers:Session['answers'],member:Member,today:string){
  const source='본인 응답 · 개인 계획';
  const context=[answers.place,answers.availability].filter(Boolean).join(' · ');
  member.information={status:'confirmed',value:context || [member.activity,member.experience].join(' · '),source,confirmedAt:today};
  member.health={status:'confirmed',value:'현재 불편 없음',source,confirmedAt:today};
  member.restrictions={status:'not_applicable',value:'',source,confirmedAt:today};
  const sensitive=(text:string)=>privateInterview(text) || /별칭|닉네임|별명/.test(text.replace(/\s/g,''));
  if([member.information.value,member.activity,member.experience,...member.equipment].some(sensitive))
    throw Error('운동 답변에서 식별 정보와 내부 메모를 제외하세요.');
  if(!factReady(member.information,false,today) || unresolved(member.experience) || unresolved(member.activity))
    throw Error('평소 활동과 운동 경험을 다시 확인하세요.');
  if(!factReady(member.health,true,today) || !factReady(member.restrictions,true,today))
    throw Error('현재 불편한 증상과 제한 여부를 다시 확인하세요.');
}

export function weekMember(session:Session,age:number,checkedOn:string) {
  if(!validDate(checkedOn) || checkedOn>seoulDate())throw Error('확인 날짜를 다시 확인해 주세요.');
  const turns=session.turns.filter(turn=>turn.topic!=='exercise' || !firstWalk(turn.question));
  const seed=personalSeed({...session,turns});
  const {goal,answers,member}=seed;
  if(!Number.isInteger(age) || age<18 || age>120)throw Error('개인 계획은 만 18세 이상 성인만 만들 수 있어요.');
  if(!goal || !answers.place || !member.activity || !member.experience || !member.minutes ||
      !member.daysPerWeek || !member.equipment.length || (!member.availableWeekdays && answers.weekdays!=='요일 상관없음'))
    throw Error('운동 목표와 여건이 더 필요해요. 상담에서 건너뛴 항목이나 미정인 답변을 수정해 주세요.');
  if(member.availableWeekdays && member.daysPerWeek>member.availableWeekdays.length)
    throw Error('주당 횟수보다 가능한 요일이 적어요. 상담에서 횟수나 요일을 수정해 주세요.');
  member.goal=goal;
  member.age=age;
  recordResponses(answers,member,checkedOn);
  return member;
}
