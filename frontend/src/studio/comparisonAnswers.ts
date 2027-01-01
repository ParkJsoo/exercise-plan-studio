import { daysBetween, validDate } from './dates';
import { briefMinutes, comparisonChanges, impactTotals } from './impactTotals';
import { CARDS } from './plan/catalog';
import type { Alternative, Exercise, Member, Plan, Session } from './plan/types';
import { changedIntervals } from './plan/weekly';
import { askTopics } from './consultationHttp';
import { questionWarning } from './chat/questionWarning';

const topics=['difference','benefit','cost','keep','time','dose','week','original'] as const;
export type Focus=typeof topics[number];
export const askComparison=(text:string,signal:AbortSignal)=>askTopics('comparison-topics',topics,text,signal);

export function comparisonWarning(text:string){
  const q=text.normalize('NFKC').replace(/\s/g,'');
  // A standalone question about drawbacks is not a statement of a health restriction.
  if(/^(?:이대안의?)?주의할점(?:은|이뭐예요|이뭐야)?[?!.]*$/.test(q))return;
  const warning=questionWarning(text);
  if(warning)return warning;
  if(/적용해|바꿔|변경해|수정해|확정|삭제|줄여줘|늘려줘|교체해|승낙|추천해/.test(q))
    return '여기서는 두 계획을 비교해요. 변경은 조건 수정이나 대안 적용 버튼에서 직접 진행해 주세요.';
  if(/다른(?:대안|후보)|(?:첫|두|세|네|다섯|몇|\d+)번째|(?:대안|후보)\d+|\d+(?:번|안|주차|회차)|(?:다음|지난)주/.test(q))
    return '대안마다 현재 계획과 비교해요. 살펴볼 대안의 대화를 열어 주세요.';
}

function amount(a:number|undefined,b:number|undefined,format=briefMinutes){
  if(a==null || b==null)return '계산 대기';
  if(Math.abs(a-b)<1e-9)return format(a)+' 유지';
  if(format(a)===format(b))return format(a)+'에서 1초 미만 '+(b>a?'증가':'감소');
  return format(a)+' → '+format(b);
}

function metrics(before:Session[],after:Session[],member:Member){
  const a=impactTotals(before,member), b=impactTotals(after,member);
  const delta=(key:'minutes'|'sets'|'aerobicMinutes')=>{
    const x=a?.[key],y=b?.[key];
    return x==null || y==null ? undefined : y-x;
  };
  const minutes=delta('minutes');
  const time='예상 시간 '+amount(a?.minutes,b?.minutes);
  const dose='저항운동 '+amount(a?.sets,b?.sets,n=>n+'세트')+' · 유산소 '+amount(a?.aerobicMinutes,b?.aerobicMinutes);
  return {time,dose,minutes,afterMinutes:b?.minutes,sets:delta('sets'),aerobic:delta('aerobicMinutes')};
}

function duration(n:number){
  return Math.abs(n)*60<1-1e-7?'1초 미만':briefMinutes(Math.abs(n));
}

function movement(ex:Exercise){
  return CARDS.find(c=>c.id===ex.cardId && c.name===ex.name && c.kind===ex.kind)?.name;
}

// Use only aligned plan values. Free-form goals, titles, notes and model prose
// are never evidence that a change achieves a goal or is safe to perform.
export function comparisonFacts(plan:Plan,option:Alternative,member:Member):Record<Focus,string>{
  const changes=comparisonChanges(plan,option);
  const first=changes[0];
  const weekly=option.scope==='week';
  const index=(s:Session)=>Math.floor(daysBetween(plan.startDate,s.date)/7);
  const week=first ? index(first.before) : -1;
  const inWeek=(s:Session)=>index(s)===week;
  const known=!!first && validDate(plan.startDate) && week>=0 && week<plan.weeks &&
    [...plan.sessions,...option.plan.sessions].every(s=>validDate(s.date)) &&
    changes.every(c=>inWeek(c.before)&&inWeek(c.after));
  const total=known ? metrics(plan.sessions.filter(inWeek),option.plan.sessions.filter(inWeek),member) : null;
  const summary=total ? `계획 ${week+1}주차 합계 · ${total.time} · ${total.dose}` : '주간 합계는 계획 기간과 날짜를 확인한 뒤 비교해 주세요.';
  const m=weekly ? total : changes.length===1 ? metrics([first.before],[first.after],member) : null;
  const missing='대상 회차의 날짜와 실행량을 먼저 확인해 주세요.';
  const facts:Record<Focus,string>={difference:missing,benefit:missing,cost:missing,keep:missing,time:missing,dose:missing,week:summary,original:missing};
  if(!m)return facts;
  const {minutes,sets,aerobic}=m;
  const offset=minutes==null?'실행량과 휴식을 확인해야 시간을 계산할 수 있어요.':
    Math.abs(minutes)<1e-9?'':`예상 소요 시간이 ${duration(minutes)} ${minutes<0?'줄어요':'늘어요'}.`;
  facts.time=[weekly?`계획 ${week+1}주차 합계`:validDate(first.before.date)?first.before.date+' 회차':'회차',m.time,offset].filter(Boolean).join(' · ');
  const edited=first.exercises.flatMap(({before,after})=>{
    const name=movement(before);
    if(!name || name!==movement(after) || before.sideDose || after.sideDose)return [];
    if(before.kind==='aerobic' && before.minutes!==after.minutes && before.minutes!=null && after.minutes!=null)
      return [name+' '+amount(before.minutes,after.minutes)];
    if(before.kind==='resistance' && before.sets!==after.sets && before.sets!=null && after.sets!=null)
      return [name+' '+amount(before.sets,after.sets,n=>n+'세트')];
    return [];
  });
  facts.dose=[m.dose,...edited].join(' · ');
  facts.difference=m.time+' · '+facts.dose;
  if(weekly){
    facts.difference=changes.map(({before,after})=>before.date+' → '+after.date).join(' · ');
    const gaps=changedIntervals(plan,new Map(changes.map(c=>[c.after.id,c.after.date]))).map(s=>s.split(' · 공통 ')[0]);
    facts.keep='같은 계획 주 안에서 운동 순서와 분량을 유지해요.';
    facts.benefit=option.objective==='reschedule_week'?'주 안의 회차 간격을 유지하면서 운동일을 옮길 수 있어요.':
      '회차 순서와 분량을 유지하면서 운동일 사이 간격을 바꿀 수 있어요.';
    facts.cost=[...gaps,'옮긴 날짜의 실제 운동 시각과 앞뒤 회차 사이 회복 상태를 확인해 주세요.'].join(' ');
    facts.original='기존 날짜와 간격을 유지해요. 바꾸려던 운동일도 원래 일정에 남아요.';
  } else if(option.objective==='replace_exercise'){
    const pair=first.exercises[0];
    if(!pair)return facts;
    const from=movement(pair.before), to=movement(pair.after);
    const card=CARDS.find(c=>c.id===pair.after.cardId && c.name===to && c.equipment===pair.after.equipment);
    const replacement=(from??'선택한 운동')+' → '+(to??'교체 운동')+(card?' ('+card.equipment+')':'');
    const {sets,reps,restSeconds}=pair.after;
    const record=pair.after.startBinding
      ? (pair.after.startBinding.observed?'실제 수행 기록 반영':'선택한 시작량 반영')+' · '+sets+'세트 × '+reps+'회 · 휴식 '+restSeconds+'초'
      : '교체 후 분량 확인 필요';
    facts.difference=[replacement,record,m.time].join(' · ');
    const same=pair.before.purpose.trim() && pair.before.purpose===pair.after.purpose;
    facts.keep=same?'교체하는 운동의 목적과 다른 회차는 그대로예요.':'다른 회차는 그대로예요.';
    facts.benefit=same?'움직임의 목적을 유지하면서 다른 동작을 선택할 수 있어요.':'다른 회차를 바꾸지 않고 이 동작만 교체할 수 있어요.';
    facts.cost=(minutes==null?'분량과 휴식을 먼저 채워야 회차 시간을 비교할 수 있어요. ':'')+
      '새 동작의 장비와 강도, 부하를 다시 확인해야 해요.';
    facts.original='기존 운동과 설정이 남아요. 교체가 필요한 이유를 기존 동작으로 해결할 수 있는지 확인해 주세요.';
  } else if(option.objective==='use_start'){
    facts.keep='운동 종류와 장비는 유지해요.';
    facts.benefit='이 회차에만 선택한 시작량을 반영할 수 있어요.';
    facts.cost='기존 분량을 따로 정한 이유와 수행 반응을 확인해 주세요.';
    facts.original='기존 실행량을 유지해요. 선택한 시작량과 다른 부분이 남아요.';
    const pair=first.exercises[0];
    if(pair){
      const dose=(e:Exercise)=>`${e.sets??'미확인'}세트 × ${e.reps??'미확인'}회 · 휴식 ${e.restSeconds??'미확인'}초`;
      facts.difference=facts.dose=dose(pair.before)+' → '+dose(pair.after);
    }
  } else if(option.objective==='shorten_session' && minutes!=null && minutes<0 && m.afterMinutes!=null && sets!=null && aerobic!=null){
    const losses=[sets<0?'저항운동이 '+(-sets)+'세트':'',aerobic<0?'유산소 운동이 '+duration(aerobic):''].filter(Boolean).join(', ');
    facts.benefit=`이 회차에서 ${duration(minutes)} 절약할 수 있어요. 대안의 예상 시간은 ${briefMinutes(m.afterMinutes)}이에요.`;
    facts.cost=losses?`기존보다 ${losses} 줄어요. 줄어드는 분량이 목표에 맞는지 확인해 주세요.`:'어떤 운동의 분량이 바뀌었는지 확인해 주세요.';
    facts.keep='운동 순서와 세트 사이 휴식 간격은 그대로예요.'+(sets===0?' 저항운동 세트 수도 같아요.':'')+(aerobic===0?' 유산소 시간도 같아요.':'');
    facts.original=`기존 분량을 유지할 수 있지만 이 대안보다 ${duration(minutes)} 더 걸려요.`;
  } else if(option.objective==='extend_aerobic' && aerobic!=null && aerobic>0 && minutes!=null && minutes>0){
    facts.benefit=`새 동작을 추가하지 않고 유산소 운동을 ${duration(aerobic)} 더 할 수 있어요.`;
    facts.cost=`회차가 ${duration(minutes)} 길어져요. 추가한 분량을 수행할 수 있는지 확인해 주세요.`;
    facts.keep='운동 종류와 순서, 저항운동 세트 수와 휴식은 그대로예요.';
    facts.original=`이 대안보다 ${duration(minutes)} 일찍 마칠 수 있지만 유산소 시간도 ${duration(aerobic)} 적어요.`;
  }
  if(plan.origin==='imported'&&!option.plan.sourceConfirmed)facts.cost+=' 적용 후 원문과 다시 대조해 주세요.';
  return facts;
}

const labels={difference:'달라지는 점',benefit:'대안의 장점',cost:'단점과 확인할 점',keep:'유지하는 점',time:'시간',dose:'운동량',week:'주간 비교',original:'기존 계획을 유지하면'};
export function comparisonAnswer(facts:Record<Focus,string>,question:string,suggested:Focus[]=[],previous?:Focus){
  const q=question.normalize('NFKC').replace(/\s/g,'');
  const order=new Set<Focus>();
  const baseline=/(?:원안|원래|기존|현재)(?:운동)?(?:계획|안)?/.exec(q);
  const candidate=/(?:대안|후보|변경안|바꾼계획|새계획)/.test(q);
  const versus=baseline && /^(?:보다|대비|(?:과|와|이랑|에|하고)?비교)/.test(q.slice(baseline.index+baseline[0].length));
  const asIs=!candidate && /원래대로|그대로(?:하|해|할|했|한|두|뒀|둔|간다|진행|유지)/.test(q);
  if(/장단점|장점|좋은|좋아|이점|얻는|얻게|유리/.test(q))order.add('benefit');
  if(/단점|불리|손해|포기|감수|잃|주의|확인할|아쉬/.test(q))order.add('cost');
  if(/주간|이번주|일주일|한주/.test(q))order.add('week');
  if(/일정|날짜|요일|차이|달라|바뀌|다른점|비교/.test(q))order.add('difference');
  if(/유지|그대로|같아|안바뀌/.test(q))order.add('keep');
  if(!order.has('week') && /시간|몇분|오래|걸려/.test(q))order.add('time');
  if(!order.has('week') && /세트|유산소|운동량|분량|걷기/.test(q))order.add('dose');
  if(!order.size && /^(?:그럼|그러면)?(?:반대로|대신)(?:는|은|요)?[?.!]*$/.test(q)){
    if(previous==='benefit')order.add('cost');
    if(previous==='cost')order.add('benefit');
  }
  const prosCons=order.has('benefit') || order.has('cost');
  const asksBoth=!!baseline && candidate && !versus && /(?:과|와|이랑|둘다|각각|모두)/.test(q);
  const original=asIs || (baseline && !candidate && !versus && (prosCons || /유지|어때|하면|그대로/.test(q)));
  const followOriginal=previous==='original' && /^(?:그럼|그러면)(?:장점|단점|장단점)(?:은|도)?[?.!]*$/.test(q);
  // A model can order the requested facts or interpret an unfamiliar paraphrase.
  // It cannot switch the comparison target or drop an explicit trade-off.
  const ranked=new Set(suggested.filter(topic=>!order.size || order.has(topic)));
  for(const topic of order)ranked.add(topic);
  const focus:Focus[]=asksBoth && prosCons
    ? ['benefit','cost','original']
    : !asksBoth && (original || followOriginal)?['original']:[...ranked].slice(0,3);
  return {focus:focus.at(-1),lines:focus.length?focus.map(t=>({label:labels[t],text:facts[t]})):
    [{label:'질문 확인',text:'이 대안의 장단점, 운동량, 시간이나 주간 합계 중 무엇이 궁금한가요?'}]};
}
