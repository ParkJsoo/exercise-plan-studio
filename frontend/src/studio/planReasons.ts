import { firstWeekReasons, type Intro } from './personal/firstWeekReasons';
import { briefMinutes } from './impactTotals';
import { canAskLocal } from './bodyAdvice';
import { questionWarning } from './chat/questionWarning';
import { askTopics } from './consultationHttp';
import { daysBetween, validDate } from './dates';
import { secondsLabel } from './sideDose';
import { isoWeekday, validWeekdays, weekdayNames, weekPatterns } from './weekdays';
import { CARDS } from './plan/catalog';
import { sessionMinutes, sessionTimingReady } from './plan/timing';
import { GOAL_LABELS, type Member, type Plan, type Session } from './plan/types';

const topics=['schedule','time','movement','goal','equipment'] as const;
type Topic=typeof topics[number];
export type Context={plan:Plan;member:Member;session:Session;original:boolean;intro?:Intro};
const compact=(text:string)=>text.replace(/\s/g,'');
const dayName=(day:number)=>weekdayNames[day-1]+'요일';
const dateLabel=(session:Session)=>session.date+' ('+weekdayNames[isoWeekday(session.date)-1]+')';
const unclear='선택한 회차의 요일, 시간, 목표, 운동이나 장비 중 무엇이 궁금한지 조금 더 알려 주세요.';

export function holdReason(question:string) {
  const warning=questionWarning(question);
  if(warning)return warning;
  if(/바꿔|수정해|추가해|빼줘|늘려|줄여|확정해|삭제해/.test(compact(question)))
    return '이 요청은 바로 적용할 수 없어요. “걷기 6분으로 바꿔 줘”처럼 운동과 원하는 분량을 알려 주세요.';
}

export async function askReasons(question:string,signal:AbortSignal):Promise<Topic[]> {
  return askTopics('plan-topics',topics,question,signal);
}

export function canAskReasons(question:string) {
  // The local filter reads '일 시간' and '일 회' after weekday names as quantities.
  // Resolve this explicit question in the browser, like digit-based time questions.
  return !/요일(?:시간|회차)/.test(compact(question)) && !holdReason(question) && canAskLocal(question,'unknown');
}

function schedule({plan,member,original}:Context,week:number,weekly:Session[]) {
  const days=member.availableWeekdays;
  const count=weekly.length;
  const dates=weekly.map(s=>dayName(isoWeekday(s.date))).join('·');
  const result=[`${week+1}주차에는 ${dates}에 총 ${count}회가 잡혀 있어요.`];
  const cap=member.daysPerWeek;
  if(cap && Number.isInteger(cap) && cap>0 && cap<=7)
    result.push(`주당 가능 횟수는 ${cap}회예요.`+(count>cap?' 현재 일정이 이 횟수를 넘어요.':''));
  if(!days) {
    if(original && !member.inventory && !member.exerciseChoices?.length)
      result.push('지정한 요일이 없어 시작일부터 한 주를 운동 횟수로 나눠 배치했어요.');
  } else if(validWeekdays(days)) {
    if(!original || count!==days.length)result.push('가능한 요일은 '+days.map(dayName).join('·')+'이에요.');
    if(weekly.some(s=>!days.includes(isoWeekday(s.date))))result.push('가능 요일 밖의 회차가 있어요.');
    else if(original && count<days.length) {
      const first=weekPatterns(plan.startDate,days,count)[0];
      if(first?.every((offset,i)=>offset===daysBetween(plan.startDate,weekly[i].date)-7*week))
        result.push(count===1?'시작일 기준 첫 번째 가능한 날을 골랐어요.':
          '다음 주까지 같은 일정이 반복된다고 보고 가장 짧은 간격이 최대한 길도록 골랐어요. 동률이면 간격이 더 고른 조합, 그다음은 시작일에 가까운 조합이 우선이에요.');
    } else if(original && count===days.length)result.push('가능한 요일 수와 운동 횟수가 같아서 모두 배정했어요.');
  }
  return result.join(' ');
}

function time({member,session,original}:Context) {
  const cap=member.minutes;
  const result=cap && Number.isInteger(cap) && cap>0 && cap<=240 ? [`회당 ${cap}분은 운동에 쓸 수 있는 전체 시간이에요.`] : [];
  if(!sessionTimingReady(session))return [...result,'실행량이나 휴식이 빠져 있어 예상 시간을 먼저 확인해야 해요.'].join(' ');
  const total=sessionMinutes(session);
  result.push('휴식과 동작 전환 등을 포함한 예상 시간은 '+secondsLabel(Math.ceil(total*60-1e-7))+'예요.');
  if(cap && cap>0 && total>cap)result.push('현재 구성은 가능 시간을 넘어요.');
  const cardio=session.exercises.filter(e=>e.kind==='aerobic');
  if(cardio.length===1){
    const ex=cardio[0];
    const card=CARDS.find(c=>c.id===ex.cardId && c.name===ex.name && c.kind==='aerobic');
    result.push(`이 중 ${card?.name??'유산소 운동'} 시간은 ${briefMinutes(ex.minutes!)}이에요.`);
    if(original && !member.trainingProfile && !member.preferredMinutes && member.recentSessions==null)
      result.push('준비·정리와 근력 운동, 휴식까지 합쳐 가능한 시간 안에 맞췄어요. 남은 시간을 유산소 운동으로 모두 채울 필요는 없어요.');
  }
  return result.join(' ');
}

function goal({member,plan,session,original}:Context) {
  const result=[`초안에 반영한 목표는 ‘${GOAL_LABELS[plan.goal]}’입니다.`];
  if(member.goal!==plan.goal)result.push(`현재 운동 목표는 ‘${GOAL_LABELS[member.goal]}’입니다. 다시 검토해 주세요.`);
  const lifts=session.exercises.filter(e=>e.kind==='resistance').length;
  const aerobic=session.exercises.some(e=>e.kind==='aerobic');
  if(original && !member.trainingProfile && lifts && aerobic)
    result.push('이 목표의 기본 구성은 저항운동과 유산소 운동을 함께 넣고, 시간이 짧으면 저항운동 세트를 먼저 확보해요.');
  if(original && !member.trainingProfile && (plan.goal==='strength'||plan.goal==='hypertrophy'))
    result.push('이 목표는 저항운동 중심이라 기본 구성에는 유산소 운동을 따로 넣지 않아요.');
  result.push(`이 회차에는 저항운동 ${lifts}개가 있고 유산소 운동은 ${aerobic?'포함돼':'빠져'} 있어요.`);
  return result.join(' ');
}

function volume(session:Session,selection:ReturnType<typeof movementFocus>,reason?:string){
  const selected=session.exercises.filter(e=>selection.focus.some(c=>c.id===e.cardId && c.name===e.name && c.kind===e.kind));
  const lifts=selected.filter(e=>e.kind==='resistance');
  if(!lifts.length && selected.length && selected.every(e=>e.minutes!=null))
    return selected.map(e=>e.name+' '+briefMinutes(e.minutes!)).join(', ')+'으로 시간을 정했어요.';
  if(!lifts.length || !sessionTimingReady(session))return '근력 운동의 분량과 휴식을 먼저 확인해 주세요.';
  const current=lifts.map(e=>e.name+' '+e.sets+'세트 × '+e.reps+'회'+
    (e.sets!>1?' (세트 사이 '+e.restSeconds+'초)':'')).join(', ');
  if(lifts.every(e=>e.sets===1))
    return (reason || current+'예요.')+' 한 세트라 세트 사이 휴식은 예상 시간에 더하지 않아요.';
  return (reason?reason+' ':'')+current+'예요.';
}

function movementFocus(session:Session,query:string) {
  const cards=session.exercises.flatMap(e=>CARDS.filter(c=>c.id===e.cardId && c.name===e.name &&
    c.kind===e.kind && c.purpose===e.purpose && c.equipment===e.equipment));
  const names=CARDS.filter(c=>query.includes(compact(c.name)));
  const focus=names.length ? cards.filter(c=>names.includes(c)) :
    /스쿼트/.test(query) ? cards.filter(c=>c.name.includes('스쿼트')) :
    /자전거/.test(query) ? cards.filter(c=>c.id==='cycle') :
    /유산소/.test(query) ? cards.filter(c=>c.kind==='aerobic') : cards;
  return {focus,missing:names.some(c=>!cards.includes(c)),incomplete:cards.length!==session.exercises.length};
}

function movement({member,original}:Context,selection:ReturnType<typeof movementFocus>,equipment:boolean) {
  const {focus,incomplete}=selection;
  const parts=[(equipment?'운동별 장비 분류는 ':'동작별 목적은 ')+focus.map(c=>
    c.name+'('+ (equipment?c.equipment:c.purpose) +')').join(', ')+'입니다.'];
  if(!equipment && original && !member.trainingProfile && !member.exerciseChoices?.length && !member.inventory) {
    if(focus.some(c=>c.id==='walk'))parts.push('걷기는 별도 기구가 필요 없는 기본 유산소 운동이에요. 요일과 종목은 따로 골랐어요.');
    if(focus.some(c=>c.id==='cycle'))parts.push('자전거를 사용할 수 있어 이번 주 짝수 번째 회차에는 걷기 대신 자전거를 배정했어요.');
    if(focus.some(c=>c.kind==='resistance'))parts.push('저항운동은 사용 가능한 장비에 맞춰 각 동작의 후보를 골랐어요.');
  }
  if(incomplete)
    parts.push('목록과 일치하지 않는 운동의 선정 이유는 확인할 수 없어요.');
  return parts.join(' ');
}

// Carry only explicit weekday references into a short follow-up. This stays in memory.
export function questionDays(question:string,previous:number[]|null=[]):number[]|null {
  const q=compact(question.normalize('NFKC'));
  if(/(?:다음|지난|저번|다다음|첫|둘째|셋째|마지막)주|[0-9]+주|[0-9]+(?:월|일|회차|번째)|\d+[./-]\d+|오늘|내일|어제|모레|(?:다음|이전|지난|첫|두번째|마지막)회차/.test(q))return null;
  const days=weekdayNames.map((_,i)=>i+1).filter(day=>q.includes(dayName(day)));
  return !days.length && /^(그럼|그러면|그날|거기|그때)/.test(q) && !/이날|이번회차|선택한/.test(q)?previous:days;
}

export function explainPlan(context:Context,question:string,suggested:Topic[]=[],named=questionDays(question)) {
  const hold=holdReason(question);
  if(hold)return [hold];
  const {plan,session,original}=context;
  const q=compact(question);
  const week=Math.floor(daysBetween(plan.startDate,session.date)/7);
  if(!validDate(session.date) || !validDate(plan.startDate) || week<0 || week>=plan.weeks ||
      plan.sessions.some(s=>!validDate(s.date)))return ['계획 기간과 회차 날짜를 먼저 확인해 주세요.'];
  const weekly=plan.sessions.filter(s=>Math.floor(daysBetween(plan.startDate,s.date)/7)===week)
    .sort((a,b)=>a.date.localeCompare(b.date));
  if(!named)
    return ['다른 날짜는 운동 일정에서 회차를 먼저 선택해 주세요. 선택한 주의 요일을 지정해 물어볼 수 있어요.'];
  const targets=named.length ? weekly.filter(s=>named.includes(isoWeekday(s.date))) : [session];
  const order=new Set<Topic|'dose'>();
  const missingDay=named.some(day=>!targets.some(s=>isoWeekday(s.date)===day));
  if(missingDay || /일정|요일|간격|이날|날짜|횟수|주당|주(?:몇|\d+)회/.test(q))order.add('schedule');
  if(/시간|몇분|\d+분|길이|분량/.test(q))order.add('time');
  if(/목표|체력|근비대|근력|체지방/.test(q))order.add('goal');
  const doseQuery=q.replace(/주(?:당)?(?:몇|\d+)회/g,'');
  if(context.intro && /세트|반복|분량|운동량|운동경험|초보|평소활동|처음|휴식|몇회|\d+회/.test(doseQuery))order.add('dose');
  if(/장비|도구|기구|밴드|덤벨|매트/.test(q))order.add('equipment');
  if(/종목|동작|운동들|이운동|구성|스쿼트|자전거|유산소/.test(q) || CARDS.some(c=>q.includes(compact(c.name))))order.add('movement');
  if(!order.size && !suggested.length && q.includes('그날'))order.add('schedule');
  const result:string[]=[];
  const rows=targets.map(target=>{
    const current={...context,session:target};
    const selection=movementFocus(target,q);
    return {current,selection,reasons:firstWeekReasons(current)};
  });
  for(const topic of new Set([...suggested,...order])){
    if(topic==='schedule'){
      result.push(schedule(context,week,weekly));
      for(const day of named)if(!targets.some(s=>isoWeekday(s.date)===day))result.push(dayName(day)+'에는 이 주차의 회차가 없어요.');
      continue;
    }
    const grouped=new Map<string,string[]>();
    for(const {current,selection,reasons} of rows){
      const target=current.session;
      let answer:string;
      if((selection.missing || !selection.focus.length) && (order.has('dose') || topic==='movement' || topic==='equipment'))
        answer='이 회차에서 해당 운동을 확인할 수 없어요. 운동 이름과 회차를 확인해 주세요.';
      else if(topic==='time')answer=time(current);
      else if(topic==='goal')answer=reasons ? reasons.goal+(order.has('dose')?'':' '+reasons.volume) : goal(current);
      else if(topic==='dose')answer=volume(target,selection,reasons?.volume);
      else if(topic==='equipment')answer=movement(current,selection,true)+(reasons?' '+reasons.equipment:'');
      else answer=movement(current,selection,false);
      grouped.set(answer,[...(grouped.get(answer)??[]),dateLabel(target)]);
    }
    for(const [answer,dates] of grouped)result.push((named.length?dates.join(', ')+' · ':'')+answer);
  }
  if(!result.length)return [unclear];
  if(!original)result.unshift('생성 당시 조건과 같은지 확인할 수 없어 현재 초안과 입력만 대조했어요.');
  return [...new Set(result)];
}
