import { daysBetween, validDate } from './dates';
import { briefMinutes, comparisonChanges, impactTotals } from './impactTotals';
import { CARDS } from './plan/catalog';
import type { Alternative, Member, Plan } from './plan/types';
import { askTopics } from './consultationHttp';
import { questionWarning } from './chat/questionWarning';
import { startConflict, explicitLimit, requiredVolume, type Requirement, type FollowUp } from './priorityConflict';

const topics=['sets','aerobic','shortest','moves','distance','same','bodyweight'] as const;
export type Priority=typeof topics[number] | 'keepSets' | 'keepAerobic' | `gear:${string}`;
const equipment=[...new Set(CARDS.map(c=>c.equipment).filter(e=>e && e!=='맨몸'))].sort((a,b)=>b.length-a.length);
const gearKey=(name:string):Priority=>`gear:${name}`;
export const askPriority=(q:string,signal:AbortSignal):Promise<Priority[]>=>askTopics('priority-topics',topics,q,signal);
const compact=(q:string)=>q.normalize('NFKC').replace(/\s/g,'');
const labels:Partial<Record<Priority,string>>={
  keepSets:'기존 세트 수 그대로 유지',keepAerobic:'기존 유산소 시간 그대로 유지',
  sets:'저항운동 세트 수를 가장 많이 남기기',aerobic:'유산소 시간을 가장 많이 남기기',shortest:'회차를 가장 빨리 끝내기',
  moves:'날짜를 바꿀 회차 수 최소화',distance:'날짜 이동 일수의 합 최소화',same:'같은 종류의 장비 사용',bodyweight:'맨몸 운동으로 교체',
};
for(const name of equipment)labels[gearKey(name)]=name+' 사용';
const number=(index:number)=>'후보 '+(index+1);
const names=(indices:number[])=>indices.map(number).join(', ');

export function priorityWarning(text:string){
  // “최대한” expresses a preference here. A numeric maximum or an exercise
  // limit still goes through the usual checks.
  const warning=questionWarning(text.replace(/최대한(?!도)/g,'가능한 한'));
  if(warning)return warning;
  const q=compact(text);
  if(/적용|확정|승인|삭제|바꿔|수정해|변경해|늘려줘|줄여줘|교체해|선택해/.test(q))
    return '대화에서는 후보를 비교만 해요. 변경과 적용은 직접 진행해 주세요.';
  const quantity=/(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|서른|[일이삼사오육칠팔구십백]+)(?:세트|분|초|회차|번째|번후보|일이내|개|회씩)/;
  if(quantity.test(q.replace(/최대한|가능한|유지한|중요한|필요한|어떤/g,'')) || /이상|이하|이내|미만|초과|\d|첫번째|두번째|세번째|네번째|지난주|다음주|(?:월|화|수|목|금|토|일)요일/.test(q))
    return '후보 번호나 특정 날짜·수량을 지정할 수 없어요. 필요한 수치와 날짜는 비교 조건에서 확인해 주세요.';
}

type Row={text:string;cost?:string;score:Partial<Record<Priority,number>>};
export type PriorityFacts={original?:{sets:number;aerobicMinutes:number};prompts:string[];intro:string;rows:Row[];caution:string};
const incomplete='일부 후보의 정보를 확인할 수 없어 순위를 정하지 않았어요. 각 비교표에서 빠진 내용을 확인해 주세요.';

export function priorityFacts(plan:Plan,options:Alternative[],member:Member):PriorityFacts{
  const rows:Row[]=[];
  const first=options[0];
  const shorten=first?.objective==='shorten_session';
  const week=first?.scope==='week';
  const facts:PriorityFacts={rows,prompts:shorten?['세트 수 우선','유산소 시간 우선','가장 짧은 회차','세트와 유산소 둘 다 유지']:week?
    ['옮길 회차 수 최소','이동 일수 합 최소']:['같은 장비 우선','맨몸 운동 우선'],
    intro:shorten?'남기고 싶은 운동량이나 회차 시간을 기준으로 비교해요.':week?
      '날짜가 바뀌는 회차 수와 각 회차가 앞뒤로 이동한 일수의 합을 비교해요.':
      '교체할 운동의 장비 종류를 비교해요. 장비 설정이나 실행량은 따로 확인하세요.',
    caution:shorten?'줄어든 분량이 목표에 맞는지 확인하세요.':week?'앞뒤 회차의 간격과 실제 운동 시각도 확인하세요.':
      '새 동작의 설정과 강도, 실행량을 다시 확인하세요.'};
  if(!first)return facts;
  let id:string|undefined;
  const gearPrompts=new Set<string>();
  for(const option of options){
    if(option.objective!==first.objective || option.baseKey!==first.baseKey || option.scope!==first.scope)break;
    const changes=comparisonChanges(plan,option);
    if(!changes.length)break;
    if(week){
      if(changes.some(c=>!validDate(c.before.date)||!validDate(c.after.date)||c.exercises.length))break;
      const moves=changes.length;
      const distance=changes.reduce((sum,c)=>sum+Math.abs(daysBetween(c.before.date,c.after.date)),0);
      const dates=changes.map(c=>c.before.date.slice(5)+' → '+c.after.date.slice(5)).join(', ');
      rows.push({text:`${moves}회차 이동 · 합계 ${distance}일 · ${dates}`,score:{moves:-moves,distance:-distance}});
      continue;
    }
    const {before,after,exercises}=changes[0];
    if(changes.length!==1 || (id && id!==before.id))break;
    id=before.id;
    if(shorten){
      const a=impactTotals([before],member), b=impactTotals([after],member);
      if(a?.minutes==null || a.sets==null || a.aerobicMinutes==null ||
         b?.minutes==null || b.sets==null || b.aerobicMinutes==null)break;
      const summary=(minutes:number,sets:number,aerobic:number)=>
        `${briefMinutes(minutes)} · 저항 ${sets}세트 · 유산소 ${briefMinutes(aerobic)}`;
      facts.original={sets:a.sets,aerobicMinutes:a.aerobicMinutes};
      facts.intro='기존 회차는 '+summary(a.minutes,a.sets,a.aerobicMinutes)+'입니다.';
      const loss=[a.sets>b.sets?`저항운동 ${a.sets-b.sets}세트`:'',
        a.aerobicMinutes-b.aerobicMinutes>1e-9?'유산소 '+briefMinutes(a.aerobicMinutes-b.aerobicMinutes):''];
      rows.push({text:summary(b.minutes,b.sets,b.aerobicMinutes),cost:loss.filter(Boolean).join(', '),
        score:{sets:b.sets,aerobic:b.aerobicMinutes,shortest:-b.minutes,
          keepSets:Number(a.sets===b.sets),keepAerobic:Number(Math.abs(a.aerobicMinutes-b.aerobicMinutes)<1e-9)}});
    }else if(option.objective==='replace_exercise' && exercises.length===1){
      const {before:from,after:to}=exercises[0];
      if(!from.equipment.trim() || !to.equipment.trim())break;
      const card=CARDS.find(c=>c.id===to.cardId && c.name===to.name && c.equipment===to.equipment);
      const same=from.equipment===to.equipment;
      const score:Row['score']={same:Number(same),bodyweight:Number(to.equipment==='맨몸')};
      for(const name of equipment)score[gearKey(name)]=Number(name===to.equipment);
      if(card && equipment.includes(card.equipment))gearPrompts.add(card.equipment+' 우선');
      rows.push({text:(card?card.name+' · '+card.equipment:'교체 운동')+' · 장비 종류 '+(same?'유지':'변경'),
        score});
    }else break;
  }
  facts.prompts.push(...[...gearPrompts].slice(0,3));
  if(rows.length!==options.length){facts.rows=[];facts.intro=incomplete;}
  return facts;
}

export function revisesConditions(text:string){
  const q=compact(text).replace(/대안/g,'후보');
  return /취소|철회|해제|정정|보류|말고|아니|아냐|아닌|아님|아닙|아닐|않|싫|빼|대신|제외|원치|안해|안할|필수없|필수안|상관없|없어|없다|없습|없음|양보|풀어|풀자|풀고|포기할|선택해제|안지켜/.test(q);
}

function criteria(q:string,model:Priority[],previous?:Priority){
  if(/^(?:그럼|그러면)?(?:왜|왜요|이유는|단점은|장단점은|포기하는건|뭘포기해야해|차이는)[.!?]*$/.test(q))return previous?[previous]:[];
  // Negations, corrections and opposite directions cannot be ranked as a positive preference.
  const direction=q.replace(/(?:장비|기구)없이/g,'맨몸').replace(/대안/g,'후보');
  if(revisesConditions(direction) || /모르|일까|인지|없|포기|적게|늘리|긴회차|길게|많이옮|안|덜중요|상관|별로/.test(direction))return [];
  if(/걷기|스쿼트|자전거운동|반복|강도|무게|휴식|재활/.test(q))return [];
  const volume=/세트|저항운동|근력운동|유산소/.test(q);
  if(volume){
    // Only a separate session objective may mean “shortest”. In
    // “유산소 시간이 가장 짧은 회차” it modifies the aerobic amount.
    const amount=q.replace(/(?:^|유지와|유지하고|유지하면서|남기고|남기면서|그리고|와|과|,)(?:가장|제일)?짧은회차|(?:전체|회차)시간(?:이|은)?(?:가장|제일)짧/g,'');
    if(/적[은게어을다지음고나]|최소|짧|줄|감소|생략|작은|덜|낮|최저|가벼|빨리|손실|삭감/.test(amount))return [];
    // A bare follow-up can name the next metric. Longer statements must
    // express the direction explicitly, even if a model suggested this topic.
    const metricOnly=/^(?:그럼|그러면)?(?:세트수?|저항운동|근력운동|유산소(?:운동)?(?:시간)?)(?:은|는|도)?[?!.]*$/;
    if(!metricOnly.test(q) && !/우선|중요|남기|남긴|남겨|유지|그대로|보존|많|최대한|선호|긴쪽|둘다|필수|지키|지켜/.test(q))return [];
  }
  if(/이동|옮|날짜|회차수/.test(q) && /최대|많|멀|늘|크게|최장|긴|길/.test(q.replace(/최대한|옮길/g,'')))return [];
  const flexible=/최대한|가능한한|가능한만큼|될수있는대로|가급적|많이/.test(q);
  const preserve=/필수|꼭|반드시|전부/.test(q) || (!flexible && /그대로|유지|보존/.test(q));
  const result:Priority[]=[];
  if(/세트|저항운동|근력운동/.test(q))result.push(preserve?'keepSets':'sets');
  if(/유산소/.test(q))result.push(preserve?'keepAerobic':'aerobic');
  if(!volume && /긴|길|최장|늦게|오래/.test(q.replace(/옮길/g,'')))return [];
  if(/짧은회차|가장짧|제일짧|최단|빨리|시간을?(?:절약|아끼|최대한아끼|줄이)|시간우선|전체시간우선/.test(q.replace(/유산소시간/g,'유산소')))
    result.push('shortest');
  if(/회차수|회차를최소|옮길회차/.test(q))result.push('moves');
  if(/이동일수|날짜차이|날짜이동최소|기존날짜에가까/.test(q))result.push('distance');
  if(/같은장비|장비유지|기존장비|같은기구/.test(q))result.push('same');
  if(/맨몸|장비없이|기구없이/.test(q))result.push('bodyweight');
  // Match longer names first so 평밴드 does not also require 밴드.
  let remaining=q;
  for(const name of equipment){
    const token=compact(name);
    if(!remaining.includes(token))continue;
    result.push(gearKey(name));
    remaining=remaining.replaceAll(token,' ');
  }
  if(result.length)return result;
  if(preserve || /추천|제일좋|뭐가좋|뭐가나|어느게나|아무거나|편한|효율/.test(q))return [];
  return model;
}

// Only a whole affirmative statement can create a new persistent filter.
// Other questions about priorities can still be answered descriptively.
export function volumeRequest(question:string,original:NonNullable<PriorityFacts['original']>){
  if(priorityWarning(question))return [];
  const q=compact(question).replace(/[.!。]+$/,'').replace(/^기존/,'');
  const preference=/(?:둘다)?(?:은|는|를|을|이|가|도)?(?:꼭|반드시)?(?:그대로|전부|모두)?(?:유지(?:해야해요|해야해|할게요|하고싶어요|해주세요|해줘)?|지켜야해요|(?:유지가?)?필수(?:야|예요|에요|입니다)?)$/;
  const suffix=q.match(preference);
  if(!suffix)return [];
  const metrics=q.slice(0,suffix.index).split(/와|과|랑|하고|,/);
  if(metrics.length>2 || !metrics.every(m=>/^(세트수?|저항운동|근력운동|유산소(?:운동)?(?:시간)?)$/.test(m)))return [];
  const topics=metrics.map(m=>m.startsWith('유산소')?'keepAerobic':'keepSets');
  return [...new Set(topics)].map(topic=>requiredVolume(topic,original));
}

export function priorityAnswer(facts:PriorityFacts,question:string,model:Priority[]=[],previous?:Priority):{
  focus:Priority|undefined;lines:{label:string;text:string}[];matches:number[];followUp?:FollowUp;unmet?:Requirement[];confirmed?:Requirement[];
}{
  const reply=(text:string)=>({focus:undefined,lines:[{label:'비교 기준 확인',text}],matches:[]});
  const {rows,prompts}=facts;
  if(!rows.length)return reply(incomplete);
  const warning=priorityWarning(question);
  if(warning)return reply(warning);
  const selected=criteria(compact(question),model,previous);
  if(!selected.length || selected.some(t=>rows.some(row=>row.score[t]==null)))
    return reply('어떤 기준이 중요한가요? '+prompts.join(', ')+' 중에서 골라 주세요.');
  const lines:{label:string;text:string}[]=[];
  let matches=rows.map((_,i)=>i);
  for(const topic of selected){
    const scores=rows.map(row=>row.score[topic]!);
    const best=Math.max(...scores);
    const exact=topic==='keepSets'||topic==='keepAerobic'||topic==='same'||topic==='bodyweight'||topic.startsWith('gear:');
    const none=exact && !best;
    const leaders=none?[]:scores.flatMap((s,i)=>Math.abs(s-best)<1e-9?[i]:[]);
    matches=matches.filter(i=>leaders.includes(i));
    const result=none?'이 조건에 맞는 후보가 없어요. 비교 조건을 다시 확인하세요.':
      exact?'조건을 충족하는 대안은 '+names(leaders)+'입니다.':
      leaders.length===rows.length?'모든 후보가 같아요. 이 기준만으로는 우열이 없어요.':
      (leaders.length>1?'공동으로 앞서는 대안은 ':'가장 잘 맞는 대안은 ')+names(leaders)+'입니다.';
    let advantage='';
    if(rows.length>1 && leaders.length===1 && !exact){
      const runner=Math.max(...scores.filter((_,i)=>i!==leaders[0]));
      const gap=best-runner;
      const other=rows.length===2?number(1-leaders[0]):'다음 순위';
      const duration=gap*60<1-1e-7?'1초 미만':briefMinutes(gap);
      const difference=topic==='sets'?`저항운동을 ${gap}세트 더 남겨요.`:
        topic==='aerobic'?`유산소를 ${duration} 더 남겨요.`:
        topic==='shortest'?`회차가 ${duration} 더 짧아요.`:
        topic==='moves'?`옮기는 회차가 ${gap}회 적어요.`:`날짜 이동 합계가 ${gap}일 적어요.`;
      advantage=' '+other+'보다 '+difference;
    }
    lines.push({label:labels[topic]!,text:result+advantage});
  }
  if(selected.length>1 && !matches.length){
    const flow=startConflict(facts,selected);
    return {...flow,lines:[{label:'조건이 충돌해요',text:'모든 기준에서 함께 앞서는 후보는 없어요.'},...flow.lines,...lines]};
  }
  if(selected.length>1)lines.push({label:'함께 보면',text:'모든 기준에서 앞서는 후보는 '+names(matches)+'입니다.'});
  // Keep the original card numbers and show every alternative, including tied options.
  rows.forEach((row,i)=>lines.push({label:number(i),text:row.text}));
  const cost=matches.length===1?rows[matches[0]].cost:undefined;
  lines.push({label:'확인할 점',text:(cost?'기존 회차보다 '+cost+' 감소. ':'')+facts.caution});
  const focus=selected.length===1?selected[0]:undefined;
  const limit=explicitLimit(question,facts,focus);
  const rules=limit?[limit]:facts.original?volumeRequest(question,facts.original):[];
  const unmet=!matches.length && (focus==='keepSets'||focus==='keepAerobic')?rules:undefined;
  return {focus,lines,matches,unmet:unmet?.length?unmet:undefined,confirmed:matches.length && rules.length?rules:undefined};
}
