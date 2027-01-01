import { aerobicNotes } from '../aerobicNotes';
import { isPlanContrast, isProposalDecision } from '../bodyChat/correction';
import { classify } from '../bodyAdvice';
import { answerContext, clockWindow } from '../bodyChat/answerContext';
import { choicePrompts } from '../exerciseChoicesModel';
import { needsHealthReview, negativeHistory } from '../bodyChat/interview';
import { fields, type Field } from '../bodyChat/fields';
import { equipmentValues, frequencyValue, parsePlanAnswers, weekdayValues } from '../bodyChat/planAnswers';
import { firstWalk, type Session } from '../bodyChat/session';
import { measurementWarning, type BodyMeasurement } from '../bodyMeasurement';
import { validDate, seoulDate } from '../dates';
import { generatePlan } from '../plan/generate';
import { blankMember } from '../plan/member';
import type { Member } from '../plan/types';
import { storageSchema } from '../storage';
import { minutesValue, signals } from '../visit/interview/extract';
import { memberExerciseGate } from '../visit/restrictions';
import { pendingPlanFacts } from '../visit/planSeed';

const goalOptions = new Map<string,Member['goal']>([
  ['체력 키우기','fitness'],['체지방 관리','body_composition'],['근력 키우기','strength'],['근비대','hypertrophy'],
]);

function blocked(text:string) {
  // These exact answers describe absence only. They never establish clearance.
  if(!text || negativeHistory(text,'activity') || classify(text,null)==='restriction')return false;
  const compact=text.normalize('NFKC').replace(/\s/g,'');
  const context={...blankMember(),activity:text};
  return needsHealthReview(text) || signals(text).hold ||
    /하지마|하지말|할수없|제외|빼(?:줘|주|고|세요|자)|생략|안된|쉬어|못하게|최대|상한|(?:요일|주말|평일|번)만|\d+(?:분|초|회|세트)(?:이내|까지|이하|미만|만)/.test(compact) ||
    choicePrompts(context).some(p=>p.kind!=='prefer') || aerobicNotes(context).length>0;
}

// Only fully parsed availability statements can distinguish an occasional
// upper bound from a general restriction. Recheck it after later edits.
function blockedTurn(text:string,answers:Session['answers']){
  const source=text.normalize('NFKC');
  if(!source.includes('까지'))return blocked(text);
  const window=clockWindow(source);
  if(window)return blocked(source.replace(window.source,'시간대'));
  for(const field of ['minutes','frequency'] as const){
    const limit=answerContext(field,source)?.ceiling;
    if(!limit)continue;
    const value=answers[field]??'';
    const selected=field==='minutes'?minutesValue(value):frequencyValue(value);
    return !selected || selected>limit || blocked(source.replace('까지',''));
  }
  return blocked(text);
}

// Preserve the original in the review summary. The plan engine treats
// verbatim negative requests as exercise exclusions.
function activityHistory(text:string) {
  if(!negativeHistory(text,'activity')?.activity)return text;
  return text.includes('거의')?'평소 운동 거의 없음':'평소 운동 없음';
}

function unclear(text:string) {
  return /모르겠|몰라|잘모르|기억안|미확인|미정/.test(text.replace(/\s/g,''));
}

// Filtering the display must never remove a hold. No question text is copied.
export function personalSeed(session:Session,hidden:Field[],includeBody:boolean) {
  if(session.phase!=='exercise' || session.pending || session.editing)
    throw Error('운동 상담 보류나 수정 중인 답변을 먼저 확인하세요.');
  if(blocked(session.body?.conditions??'') || session.turns.some(t=>t.topic==='safety' ||
      (!isProposalDecision(t.question) && !isPlanContrast(t.question) &&
        !Object.keys(parsePlanAnswers(t.question,t.planField)).length && blockedTurn(t.question,session.answers))) ||
      Object.values(session.answers).some(blocked))
    throw Error('상담에 운동 보류나 제한 단서가 있어요. 전문가와 먼저 확인하세요.');
  const answers={...session.answers};
  for(const field of hidden)delete answers[field];
  if(!fields.some(key=>answers[key]))throw Error('함께 볼 운동 답변을 선택하세요.');
  if(Object.values(answers).some(text=>signals(text).privateNote))
    throw Error('공유할 답변에서 개인 정보나 내부 기록을 제외하세요.');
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
  let body:BodyMeasurement|null=null;
  if(includeBody){
    const original=session.body;
    if(!original || original.confirmedBy!=='본인' || measurementWarning(original) ||
        original.measuredOn>seoulDate(new Date(original.confirmedAt)) || Date.parse(original.confirmedAt)>Date.now())
      throw Error('측정일과 수치를 다시 확인하세요.');
    storageSchema.confirmedMeasurement(original);
    body={measuredOn:original.measuredOn,confirmedAt:original.confirmedAt,confirmedBy:'본인',
      source:original.source,device:'',conditions:'',values:original.values.map(({metric,value,unit})=>({
        metric,value,unit,page:null,region:'본인 확인 · 원본 위치 비공개',
      }))};
  }
  return {answers,member,goal,body} as const;
}

export type PersonalSeed=ReturnType<typeof personalSeed>;
export type Checks={current:string;health:string;restrictions:string};
export function composePersonalPlan(seed:PersonalSeed,inputs:Member,goal:Member['goal']|'',
  start:string,weeks:number,checks:Checks,today=seoulDate()) {
  if(checks.current!==today || checks.health!==today || checks.restrictions!==today)
    throw Error('전문가가 운동 여건과 현재 불편, 제한 여부를 각각 확인해야 합니다.');
  if(!goal || goal==='rehab')throw Error('일반 운동계획 목표를 선택하세요.');
  if(!validDate(start) || start<today)throw Error('오늘 이후의 시작일을 선택하세요.');
  if(!inputs.minutes || !Number.isInteger(inputs.minutes) || inputs.minutes<1 || inputs.minutes>240)
    throw Error('회당 가능 시간을 1~240분 사이의 정수로 입력하세요.');
  if(seed.member.minutes!==null && inputs.minutes!==seed.member.minutes)
    throw Error('가능 시간은 상담으로 돌아가 정정하세요.');
  if(inputs.availableWeekdays && inputs.daysPerWeek!=null && inputs.daysPerWeek>inputs.availableWeekdays.length)
    throw Error('주당 횟수보다 가능한 요일이 적습니다. 횟수나 요일을 다시 확인하세요.');
  if(!inputs.equipment.length && !inputs.inventory)throw Error('사용할 장비 또는 장비 없음을 선택하세요.');
  if([inputs.health,inputs.restrictions,inputs.information].some(f=>f.status!=='unknown' || f.value.trim()))
    throw Error('기존 확인 기록이 있습니다. 상담 도구에서 별도로 대조하세요.');
  if([inputs.activity,inputs.experience].some(unclear))throw Error('현재 활동과 경험을 먼저 확인하세요.');
  if([inputs.activity,inputs.experience].some(text=>blocked(text) || signals(text).privateNote))
    throw Error('현재 활동과 경험에서 개인정보와 운동 제한 단서를 확인하세요.');
  const member=structuredClone({...inputs,goal,activity:activityHistory(inputs.activity)});
  recordResponses(seed,member,today,'본인 면담 · 전문가 대조');
  return {member,body:seed.body,plan:generatePlan(member,start,weeks)};
}

function recordResponses(seed:PersonalSeed,member:Member,today:string,source:string){
  const context=[seed.answers.place,seed.answers.availability].filter(Boolean).join(' · ');
  member.information={status:'confirmed',value:context || [member.activity,member.experience].join(' · '),source,confirmedAt:today};
  member.health={status:'confirmed',value:'현재 불편 없음',source,confirmedAt:today};
  member.restrictions={status:'not_applicable',value:'',source,confirmedAt:today};
  const problem=pendingPlanFacts(member) || memberExerciseGate(member,today)?.detail;
  if(problem)throw Error(problem);
}

// Self-report stays in the personal record. It cannot create a professional
// workspace, a clearance, a review, or a finalized plan.
export function weekMember(session:Session,age:number,checkedOn:string) {
  if(!validDate(checkedOn) || checkedOn>seoulDate())throw Error('확인 날짜를 다시 확인해 주세요.');
  const turns=session.turns.filter(turn=>turn.topic!=='exercise' || !firstWalk(turn.question));
  const seed=personalSeed({...session,turns},[],false);
  const {goal,answers,member}=seed;
  if(!Number.isInteger(age) || age<18 || age>120)throw Error('개인 계획은 만 18세 이상 성인만 만들 수 있어요.');
  if(!goal || !answers.place || !member.activity || !member.experience || !member.minutes ||
      !member.daysPerWeek || !member.equipment.length || (!member.availableWeekdays && answers.weekdays!=='요일 상관없음'))
    throw Error('운동 목표와 여건이 더 필요해요. 상담에서 건너뛴 항목이나 미정인 답변을 수정해 주세요.');
  if(member.availableWeekdays && member.daysPerWeek>member.availableWeekdays.length)
    throw Error('주당 횟수보다 가능한 요일이 적어요. 상담에서 횟수나 요일을 수정해 주세요.');
  member.goal=goal;
  member.age=age;
  recordResponses(seed,member,checkedOn,'본인 응답 · 개인 계획');
  return member;
}
