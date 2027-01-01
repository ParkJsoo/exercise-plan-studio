import type { Topic } from '../bodyAdvice';
import { minutesValue } from '../visit/interview/extract';
import { frequencyValue } from './planAnswers';
import type { Field } from './fields';

// Only explicit measurement questions belong to the report while answering
// the interview. Safety, corrections and review decisions are handled separately.
export function interviewTopic(topic:Topic, asked:Field|undefined, metric:boolean, text:string):Topic {
  if(!asked)return topic;
  const equipment=equipmentContext(text);
  const report=/수치|측정|검사|체중|몸무게|골격근|근육량|지방|인바디|체성분|결과지|체질량|BMI|허리둘레|%/i.test(text);
  if(report || (metric && !equipment))return topic;
  switch(topic){
    case 'check': case 'unknown': case 'range': case 'change': case 'overview': return 'exercise';
    default: return topic;
  }
}

export function equipmentContext(text:string){
  return /덤벨|아령|바벨|장비|기구/.test(text) && /\d\s*kg/i.test(text) &&
    !/체중|몸무게|체지방|근육량|결과지|신장|골격근|%|cm/i.test(text);
}

const prompts:Record<Field,string>={
  goal:'운동으로 가장 바라는 변화 한 가지를 알려 주세요.',
  activity:'요즘 평소에 얼마나 움직이는지 알려 주세요.',
  place:'평소 운동할 장소 한 곳을 알려 주세요.',
  minutes:'평소 한 번에 낼 수 있는 시간은 얼마인가요? 35분이나 한 시간처럼 한 가지 시간을 알려 주세요.',
  experience:'해 본 운동을 알려 주세요. 처음이라면 ‘운동 처음’을 고르세요.',
  frequency:'평소 일주일에 몇 번 가능한가요? 주 2회처럼 답해 주세요.',
  weekdays:'운동할 수 있는 요일을 모두 골라 주세요.',
  equipment:'사용할 수 있는 장비를 골라 주세요. 없으면 ‘장비 없음’을 눌러 주세요.',
  support:'지금 가장 도움이 필요한 부분을 하나만 골라 주세요.',
  availability:'시간을 내기 쉬운 때를 아침이나 퇴근 후처럼 알려 주세요.',
  barrier:'운동을 이어가기 가장 어려웠던 이유를 하나만 알려 주세요.',
};

export function clarify(field:Field, text:string) {
  if(field==='minutes'){
    const choices=timeChoices(text);
    const window=clockWindow(text);
    if(window && choices.length)return window.source+'는 '+window.minutes+'분이에요. 이 시간을 기준으로 할까요?';
    if(choices.length && !isTimeDraft(text))return '평소 운동할 수 있는 시간을 골라 주세요. 다른 시간을 직접 입력해도 돼요.';
  }
  return '아직 반영하지 않았어요. '+prompts[field];
}

function stripDurationEnding(q:string) {
  return q.replace(/(?:이요|요|이에요|입니다|가능(?:해요|합니다)?|할\s*수\s*있어요|(?:운동\s*)?(?:하고\s*싶어요|할래요))$/,'')
    .trim().replace(/씩$/,'').trim();
}

// Only a direct answer to the duration question can omit the unit (minutes).
function durationValue(text:string) {
  const q=text.normalize('NFKC').trim().replace(/[.!。]+$/,'').trim();
  if(/^[1-9]\d{0,2}$/.test(q))return q+'분';
  const value=stripDurationEnding(q);
  if(/^반\s*시간$/.test(value))return '30분';
  const minutes=value.match(/^([1-9]\d{0,2})\s*분$/);
  if(minutes)return minutes[1]+'분';
  const hours=value.match(/^([1-4]|한|두|세|네)\s*시간(?:\s*(반|[0-5]?\d\s*분))?$/);
  if(!hours)return;
  const count=Number(hours[1]) || ['한','두','세','네'].indexOf(hours[1])+1;
  const rest=hours[2]==='반'?30:parseInt(hours[2]??'0',10);
  return (count*60+rest)+'분';
}

function isTimeDraft(text:string) {
  const q=stripDurationEnding(text.normalize('NFKC').replace(/\s/g,'').replace(/[.!。]+$/,''));
  return /^(?:[\d.,!?？~∼～–—-]|분|시간?|반|한|두|세|네|부터|까지|이나|또는?|에서|아니면|혹은|정도|요|이)+$/.test(q) &&
    /시간|\d/.test(q);
}

// A user can describe a typical schedule and occasional extra availability.
// Parse both clauses completely. Never average, choose the largest value,
// or take a number from an unparsed clause as a confirmed answer.
const usual=/^(?:평소|보통|대개|기본적|일반적)(?:에는|에|은|는|적으로|으로)?\s*/;
const occasional=/(?:가끔씩?|때때로|이따금|간혹|여유가?\s*있을\s*때|시간이?\s*되는\s*날)(?:에는|은|는)?/;

function quantity(field:'minutes'|'frequency',value:string) {
  if(field==='frequency')return frequencyValue(value);
  const time=durationValue(value);
  return time && minutesValue(time);
}

function routine(field:'minutes'|'frequency',text:string) {
  const parts=text.trim().replace(/[.!。]+$/,'').split(occasional);
  if(parts.length>2)return;
  const base=parts[0].trim().replace(usual,'');
  if(!base)return;
  const ordinary=parts.length===1 ? base : base.replace(/(?:이고|이고요|인데|가능하고)?[\s,.，。]*$/,'');
  if(parts.length>1 && !/(?:시간|분|회|번)/.test(ordinary))return;
  const amount=quantity(field,ordinary);
  if(!amount)return;
  let ceiling:number|undefined;
  if(parts.length===2){
    const suffix=stripDurationEnding(parts[1].trim());
    const exception=suffix.replace(/(?:이상|넘게|까지)?도?$/,'').trim();
    if(!/^(?:더|그\s*이상|더\s*길게)$/.test(exception)){
      if(!/(?:시간|분|회|번)/.test(exception))return;
      const extra=quantity(field,exception);
      if(!extra || extra<amount)return;
      if(/까지도?$/.test(suffix))ceiling=extra;
    }
  }
  return {value:field==='minutes'?amount+'분':'주 '+amount+'회',extra:parts.length===2,ceiling};
}

export function answerContext(asked:Field|undefined,text:string) {
  const normalized=text.normalize('NFKC').trim();
  if(asked!=='minutes' && asked!=='frequency')return;
  const direct=routine(asked,normalized);
  if(direct)return {field:asked,...direct};
}

export function ambiguousAnswer(asked:Field|undefined,text:string) {
  const value=text.normalize('NFKC');
  if(asked==='minutes'){
    if(isTimeDraft(value) || /\d\s+\d+\s*분/.test(value))return true;
    if(!/(?:\d|한|두|세|네)\s*(?:시간|분)/.test(value))return false;
  }else if(asked!=='frequency' || !/(?:회|번)/.test(value))return false;
  return occasional.test(value) || usual.test(value) || !!clockWindow(value);
}

export function quantityDraft(text:string){
  return isTimeDraft(text) || !!answerContext('minutes',text);
}

// Times inside longer sentences are choices, never automatic updates.
// A wall-clock interval is not a duration token (8시 20분 is a time of day).
export function clockWindow(text:string) {
  const q=text.normalize('NFKC');
  const range=/(?<![\d.])(\d{1,2})시(?!간)\s*(?:(\d{1,2})분|반)?\s*부터\s*(\d{1,2})시(?!간)\s*(?:(\d{1,2})분|반)?\s*까지/g;
  const matches=[...q.matchAll(range)];
  if(matches.length!==1)return;
  const [source,h1,m1,h2,m2]=matches[0];
  const [start,end]=source.split('부터');
  const a=start.includes('반')?30:Number(m1??0);
  const b=end.includes('반')?30:Number(m2??0);
  const minutes=(Number(h2)-Number(h1))*60+b-a;
  if(Number(h1)>23 || Number(h2)>23 || a>59 || b>59 || minutes<=0 || minutes>240)return;
  return {source,minutes};
}

export function timeChoices(text:string){
  const q=text.normalize('NFKC');
  if(/\d\s+\d|\d[.,]\d|아니|말고|취소|못해|않|제한|금지|통증|아파|친구|가족|[~∼～–—-]/.test(q))return [];
  const window=clockWindow(q);
  if(window)return [window.minutes+'분'];
  if(/\d\s*시(?!간)|\d:\d/.test(q))return [];
  const values=new Set<string>();
  for(const clause of q.split(/[.,!。]/)){
    if(/과거|예전|작년|지난|어제|했었/.test(clause))continue;
    for(const match of clause.matchAll(/(?:\d+|한|두|세|네|반)\s*시간(?:\s*(?:반|\d+\s*분))?|\d+\s*분/g)){
      const time=durationValue(match[0]);
      if(time && minutesValue(time))values.add(time);
    }
  }
  return values.size<=3?[...values]:[];
}
