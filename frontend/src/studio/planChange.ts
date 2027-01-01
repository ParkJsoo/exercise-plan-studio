import type { RepeatConditions } from './repeatConditions';
import { daysBetween, validDate } from './dates';
import { CARDS } from './plan/catalog';
import { sessionMinutes, sessionTimingReady } from './plan/timing';
import { secondsLabel } from './sideDose';
import { isoWeekday, weekdayNames } from './weekdays';
import type { Context } from './planReasons';
import { questionWarning } from './chat/questionWarning';

// Only complete requests for one comparison are accepted. No question text,
// health assertion, dose approval or editable plan crosses this boundary.
export type ChatChange = {repeat?:RepeatConditions} & (
  | {scope:'session';objective:'shorten_session';targetMinutes:number}
  | {scope:'session';objective:'extend_aerobic';maxAddedAerobicMinutes:number}
  | {scope:'exercise';objective:'replace_exercise';exerciseId:string}
  | {scope:'week';objective:'reschedule_week'});

type Reply={message:string;change?:ChatChange;askMinutes?:boolean};
const selectDate='운동 일정에서 바꾸려는 회차를 먼저 선택하고 다시 요청해 주세요.';
const askMinutes='이 회차 전체를 몇 분 이내로 줄일까요? 줄일 분량 대신 목표 시간을 “15분”처럼 적어 주세요.';
const unsupported='여러 운동의 분량은 함께 바꿀 수 있어요. 대안을 찾을 때는 “회차를 15분으로 줄여 줘”, “걷기를 다른 운동으로 바꿔 줘”처럼 적어 주세요. 다른 조건은 대안 비교에서 직접 설정할 수 있어요.';
const edit=/바꿔|바꾸|바꿀|변경|교체|대체|대안|옮겨|조정|단축|줄여|줄이|줄일|늘려|늘리|늘릴|추가해|수정해|빼줘|삭제해|확정해|분밖에|분만가능|시간이부족/;
const shorten=/^(?:(?:이번|이)?(?:운동|회차|세션)(?:시간)?|시간)?(?:을|를)?(?:줄여|단축해)(?:줘|주세요|줄래|줄래요|요)?$/;
const timing='예상 시간을 계산하려면 회차의 운동 분량과 휴식을 먼저 확인해 주세요.';

export function planChange({plan,member,session}:Context,question:string,today:string,awaitingMinutes=false):Reply|undefined {
  const text=question.normalize('NFKC').replace(/\s/g,'').replace(/[.!?]+$/,'');
  // Treat only a standalone time budget as availability, never a limit on an exercise.
  const budget=/^(?:오늘은?(?:시간이)?|시간이|운동할시간이)?[1-9]\d{0,2}분밖에안(?:돼요?|됩니다)$/.test(text);
  const warning=questionWarning(budget ? text.replace(/안(?:돼요?|됩니다)$/,'없어요') : question);
  if(warning)return {message:warning};
  if(/왜|이유/.test(text))return;
  const prefix=text.match(/^(오늘|[월화수목금토일]요일|선택한회차|이번회차|이회차|이날)(?:은|는|에|의|를)?/);
  const q=text.slice(prefix?.[0].length??0);
  const answer=awaitingMinutes ? q.match(/^([1-9]\d{0,2})분(?:이내|으로|이요|이에요|입니다|요)?$/) : null;
  const limited=q.match(/^(?:시간이|운동할시간이|운동시간이)?([1-9]\d{0,2})분(?:밖에(?:없어요?|없습니다|안돼요?|안됩니다)|만(?:가능해요?|가능합니다|(?:운동)?할수있어요?))$/);
  const shortage=q.match(/^([1-9]\d{0,2})분밖에없는데,?(.+)$/);
  const target=q.match(/^(?:(?:전체|총)?(?:운동|회차|세션)?(?:시간)?(?:을|를)?)?([1-9]\d{0,2})분(?:으로|이내로)(.+)$/);
  const minutes=Number(answer?.[1] ?? limited?.[1] ?? (shortage && shorten.test(shortage[2]) ? shortage[1] : undefined) ??
    (target && (shorten.test(target[2]) || /^(?:바꿔|변경해|조정해)(?:줘|주세요|요)?$/.test(target[2])) ? target[1] : undefined));
  if(!minutes && !edit.test(q) && !(awaitingMinutes && /\d/.test(q)))return;
  if(plan.origin!=='generated' || member.rehab || member.goal==='rehab' || plan.goal==='rehab')
    return {message:'자동으로 만든 일반 운동계획에서만 대화로 비교할 수 있어요.'};
  const week=Math.floor(daysBetween(plan.startDate,session.date)/7);
  if(!validDate(session.date) || !validDate(plan.startDate) || week<0 || week>=plan.weeks ||
    !plan.sessions.includes(session))return {message:selectDate};
  const when=prefix?.[1];
  if(when==='오늘' && session.date!==today || when?.endsWith('요일') && when!==weekdayNames[isoWeekday(session.date)-1]+'요일')
    return {message:selectDate};
  if(!when && /내일|모레|어제|다음주|지난주|다음회차|지난회차|[월화수목금토일]요일|\d+(?:월|일|주차|회차)|\d+[/-]\d+/.test(q))
    return {message:selectDate};
  if(!when && /^(?:이번주|주간)(?:의)?(?:운동)?(?:일정|운동일|요일|날짜)(?:을|를)?(?:바꿔|옮겨|변경해|조정해)(?:줘|주세요|요)?$/.test(q))
    return q.startsWith('이번주') && Math.floor(daysBetween(plan.startDate,today)/7)!==week
      ? {message:'오늘이 포함된 계획 주의 회차를 선택해 주세요. 선택한 주의 일정을 바꾸려면 “주간 일정을 바꿔 줘”라고 적어 주세요.'}
      : {message:`${week+1}주차의 모든 회차를 함께 옮기는 일정을 찾아요. 회차 간격과 운동량은 유지해요.`,
      change:{scope:'week',objective:'reschedule_week'}};
  const delta=q.match(/^(?:(?:운동)?시간을?)?\d+분(?:만큼)?(.+)$/);
  if(minutes || (delta && shorten.test(delta[1])) || shorten.test(q) || /^(?:운동)?시간이부족해요?$/.test(q)){
    if(!sessionTimingReady(session))return {message:timing};
    const current=sessionMinutes(session);
    const duration=secondsLabel(Math.ceil(current*60-1e-7));
    if(!minutes)return {message:askMinutes,askMinutes:true};
    if(!member.minutes)return {message:'회당 가능 시간을 먼저 확인해 주세요.'};
    if(minutes>240 || minutes>member.minutes)
      return {message:`회당 가능한 시간은 ${member.minutes}분이에요. 그 안에서 목표 시간을 다시 적어 주세요.`,askMinutes:true};
    if(minutes>=current)return {message:`현재 예상 시간은 ${duration}으로 이미 ${minutes}분 이내예요. 더 짧은 목표 시간을 적어 주세요.`,askMinutes:true};
    return {message:`예상 ${duration} → 전체 ${minutes}분 이내. 운동 종류와 휴식 간격을 유지하는 단축안을 찾아요.`,
      change:{scope:'session',objective:'shorten_session',targetMinutes:minutes}};
  }
  const extend=q.match(/^유산소(?:운동)?(?:시간)?(?:을|를)?([1-9]\d{0,2}(?:\.5)?|0\.5)분(?:더)?(?:늘려|추가해)(?:줘|주세요|요)?$/);
  if(extend){
    const added=Number(extend[1]);
    if(session.exercises.filter(e=>e.kind==='aerobic').length!==1 || !member.minutes || added>240)
      return {message:'유산소 운동이 한 가지인 회차에서 추가할 시간을 확인해 주세요.'};
    if(!sessionTimingReady(session))return {message:timing};
    return {message:`회당 ${member.minutes}분 안에서 기존 유산소 운동을 최대 ${added}분 늘리는 대안을 찾아요.`,
      change:{scope:'session',objective:'extend_aerobic',maxAddedAerobicMinutes:added}};
  }
  const replace=q.match(/^(.+?)(?:을|를|대신)?(?:다른(?:운동|동작)(?:으로)?)?(?:바꿔|교체해|대체해|대안(?:을)?(?:찾아|보여))(?:줘|주세요|요)?$/);
  if(replace){
    const name=replace[1];
    const cards=CARDS.filter(c=>c.name.replace(/\s/g,'')===name ||
      (name==='스쿼트' && c.name.endsWith('스쿼트')) || (name==='자전거' && c.id==='cycle'));
    if(cards.length){
      const matches=session.exercises.filter(e=>cards.some(c=>e.cardId===c.id && e.name===c.name && e.purpose===c.purpose && e.kind===c.kind));
      if(matches.length!==1)return {message:'이 회차에서 해당 운동 하나를 특정할 수 없어요. 회차와 운동 이름을 확인해 주세요.'};
      const ex=matches[0];
      return {message:`${session.exercises.indexOf(ex)+1}번 ${ex.name} 대신 같은 목적의 다른 운동을 찾아요.`,
        change:{scope:'exercise',objective:'replace_exercise',exerciseId:ex.id}};
    }
  }
  return {message:unsupported};
}
