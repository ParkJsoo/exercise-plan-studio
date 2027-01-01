import { prepareChange, proposeChanges, restricted, type Change, type Proposal } from './conversationChange';
import type { Context } from './planReasons';
import { questionWarning } from './chat/questionWarning';
import { isoWeekday, weekdayNames } from './weekdays';
import { CARDS } from './plan/catalog';

type Choice={label:string;part:string};
export type Clarification={
  parts:string[]; indexes:number[]; question:string; kept:string[]; choices:Choice[];
  error?:string; target?:string; unit?:string; prefix?:string; suffix?:string; direction?:string; example:string;
};
type Result=Proposal|Clarification|string;
const compact=(text:string)=>text.normalize('NFKC').replace(/\s/g,'').replace(/[.!]+$/,'');
const amount=/^([1-9]\d{0,2})(분|세트|회|초)(?:으로|로)?(?:이요|요|이에요|입니다|해줘|해주세요)?$/;
const command=/(바꿔|줄여|늘려|조정해|변경해|옮겨|이동해|해)(?:줘|주세요|요)?$/;
const day=/^[월화수목금토일]요일$/;
const example='예) 걷기 6분';
const unsafe='요청을 정확히 구분하기 어려워요. 선택한 회차에서 바꿀 내용만 다시 적어 주세요.';

function warning(text:string){
  return questionWarning(text) || (/[?？“”"'‘’]|말고|말아|하지마|아니|않|금지|않고|지마|취소|안돼|내일|어제|지난|다음주|이번주|다음회차|이전회차|최대|이하|이내|이상|최소|제한|의사|처방|라는데|했어|했어요/.test(compact(text))?unsafe:undefined);
}

// Split only at explicit joins. Preserve the direction of each verb and keep
// every fragment, including unrecognised ones, until it is resolved or removed.
function split(text:string){
  return text.normalize('NFKC').trim()
    .replace(/(줄여|늘려|옮겨|바꿔|해)\s*주고/g,'$1,')
    .replace(/(바꾸|줄이|늘리|옮기|변경하|조정하|이동하|하)고/g,(_,v:string)=>
      ({바꾸:'바꿔',줄이:'줄여',늘리:'늘려',옮기:'옮겨',변경하:'변경해',조정하:'조정해',이동하:'이동해',하:'해'}[v]??'')+',')
    .replace(/(?:그리고|또한|및|[、;\n+])/g,',')
    .replace(/(분|세트|회|초|요일)(?:이랑|랑|와|과)/g,'$1,')
    .replace(/(분|세트|회|초|요일)(으로|로)\s+(?=[가-힣]+\s*(?:은|는|을|를)?\s*\d)/g,'$1$2,')
    .split(/(?:\s*,\s*)+/).map(s=>s.trim()).filter(Boolean);
}

function instruction(part:string){
  const q=compact(part).replace(/(?:수정해|해줘요)$/,'바꿔')
    .replace(/(은|는|을|를)(?=휴식|반복|세트수|시간)/,'');
  const verb=q.match(command)?.[1]??'바꿔';
  const body=q.replace(command,'');
  // "2분 줄여" may be a delta. Never treat it as a target of two minutes.
  if((verb==='줄여'||verb==='늘려') && !body.endsWith('로'))return;
  if(!/(?:\d(?:분|세트|회|초)|요일)(?:으로|로)?$/.test(body))return;
  return body.replace(/(?:으로|로)$/,'')+'로'+verb;
}

function incomplete(context:Context,part:string){
  const q=compact(part).replace(command,'').replace(/^(?:이번|선택한)(?=[월화수목금토일]요일)/,'').replace(/(?:조금|좀|더|짧게|적게)$/,'');
  const direction=compact(part).match(/(줄여|늘려)(?:줘|주세요|요)?$/)?.[1];
  const possible=context.session.exercises.filter(e=>CARDS.some(c=>c.id===e.cardId && c.name===e.name && c.kind===e.kind));
  const rest=q.match(/^휴식(?:시간)?[은는을를]?(\d+초)(?:로|으로)?$/);
  if(rest && direction && !q.endsWith('로')){
    return {question:'어떤 운동의 휴식을 최종 몇 초로 할까요?',direction,example:'예) 벽 밀기 휴식 45초',unit:'초'};
  }
  const dose=q.match(/^([1-9]\d{0,2}(세트|회))(?:로|으로)?$/);
  if(rest || (dose && (!direction || q.endsWith('로')))){
    const value=rest?.[1]??dose![1];
    const suffix=(rest?'휴식':'')+value+'로'+(direction??'바꿔');
    return {question:(rest?'어떤 운동의 휴식을 ':'어떤 운동을 ')+value+'로 바꿀까요?',
      direction,suffix,unit:rest?'초':dose![2],example:'예) 벽 밀기',
      choices:possible.filter(e=>e.kind==='resistance').map(e=>({label:e.name,part:e.name+suffix}))};
  }
  if(/^(?:(?:[월화수목금토일]요일)?(?:일정|운동|회차)?|요일)[은는을를]?$/.test(q) && /옮겨|요일|일정/.test(part))
    return {target:'date',question:'선택한 회차를 무슨 요일로 옮길까요?',example:'예) 화요일'};
  for(const e of possible){
    const name=compact(e.name);
    const alias=name.endsWith('스쿼트') && q.startsWith('스쿼트')?'스쿼트':name;
    if(!q.startsWith(alias))continue;
    if(alias==='스쿼트' && possible.filter(row=>row.name.endsWith(alias)).length>1)continue;
    const field=q.slice(alias.length).replace(/^[을를은는의]/,'').replace(/[을를은는]$/,'')
      .replace(/\d+(?:분|세트|회|초)(?:으로|로)?$/,'').replace(/[을를은는]$/,'');
    const rest=/^휴식(?:시간)?$/.test(field);
    if(field && !/^(?:시간|세트수?|반복(?:횟수)?|횟수|휴식(?:시간)?)$/.test(field))continue;
    const prefix=name+(rest?'휴식':field.startsWith('세트')?'세트수':field.includes('횟수')||field==='반복'?'반복':field);
    const what=rest?'휴식은 몇 초':e.kind==='aerobic'?'시간은 몇 분':prefix.endsWith('세트수')?'몇 세트':
      prefix.endsWith('반복')?'세트당 몇 회':'몇 세트 또는 세트당 몇 회';
    return {prefix,direction,question:e.name+' '+what+(what.endsWith('분')?'으로':'로')+' 바꿀까요?',
      example:rest?'예) 45초':e.kind==='aerobic'?'예) 6분':prefix.endsWith('반복')?'예) 6회':'예) 1세트'};
  }
}

function resolve(context:Context,parts:string[],revision:number):Result{
  if(!parts.length)return '남은 요청이 없어요. 계획은 그대로예요.';
  type Group={edit:Change;indexes:number[];choices:Choice[]};
  const edits=new Map<string,Group>();
  let ask:Clarification|undefined;
  const base={parts,kept:[],choices:[],example};
  for(const [index,raw] of parts.entries()){
    const q=compact(raw);
    const from=q.match(/([월화수목금토일])요일(?!로)/)?.[1];
    if(from && from!==weekdayNames[isoWeekday(context.session.date)-1])
      return '요청한 요일과 선택한 회차가 달라요. 변경할 회차를 먼저 선택해 주세요.';
    // A weekday can identify the selected session without requesting a move.
    const part=from && !/요일로|옮겨|이동해/.test(q)
      ? q.replace(/^(?:이번|이|선택한)?[월화수목금토일]요일(?:에는|에|의|은|는)?(?=[가-힣])/,'') : raw;
    const instructionText=instruction(part);
    const edit=instructionText && prepareChange(context,instructionText);
    if(edit===restricted)return restricted;
    if(!edit || typeof edit==='string'){
      const details=incomplete(context,part);
      if(edit && instructionText?.includes('요일로')){
        ask??={...base,indexes:[index],target:'date',question:edit+' 무슨 요일로 옮길까요?',example:'예) 화요일'};
        continue;
      }
      ask??={...base,indexes:[index],question:edit?'“'+raw+'” · '+edit:'“'+raw+'”에서 운동 이름과 바꿀 분량을 알려 주세요.',...details};
      continue;
    }
    const group:Group=edits.get(edit.target)??{edit,indexes:[],choices:[]};
    group.indexes.push(index);
    if(!group.choices.some(c=>c.label===edit.value))group.choices.push({label:edit.value,part});
    edits.set(edit.target,group);
  }
  const all=[...edits.values()];
  const kept=(except?:Change)=>all.filter(c=>c.edit!==except && c.choices.length===1)
    .map(({edit})=>edit.label+' '+edit.value);
  if(ask)return {...ask,kept:kept()};
  const conflict=all.find(c=>c.choices.length>1);
  if(conflict){
    const {edit,indexes,choices}=conflict;
    return {parts,indexes,choices,prefix:edit.prefix,target:edit.target,kept:kept(edit),
      question:edit.label+'에 서로 다른 값이 있어요. 어느 쪽으로 할까요?',
      example:'원하는 값을 선택하거나 입력하세요'};
  }
  const result=proposeChanges(context,all.map(c=>c.edit),revision);
  if(typeof result==='string'||!('adjust' in result))return result;
  const {adjust,message}=result;
  return {...base,indexes:edits.get(adjust.target)!.indexes,question:message+' '+adjust.label+'의 새 값을 알려 주세요.',
    prefix:adjust.prefix,target:adjust.target,kept:kept(adjust),example:'단위와 함께 입력하세요'};
}

export function startChanges(context:Context,text:string,revision:number):Result|undefined{
  const parts=split(text);
  if(parts.length<2 || !/(?:\d\s*(?:분|세트|초|회)|요일|줄이|줄여|늘려|늘리|바꾸|바꿔|옮겨|옮기|조정해|변경해)/.test(text))return;
  if(/^\D*\d+분밖에없는데,(?:운동|회차|세션|시간|줄여|단축)/.test(compact(text)) && parts.length===2)return;
  if(/왜|이유|궁금|인가요|어떻게/.test(text))return;
  return warning(text)??resolve(context,parts,revision);
}

export function answerChange(context:Context,ask:Clarification,answer:string|null,revision:number):Result{
  const parts=ask.parts.filter((_,i)=>!ask.indexes.includes(i));
  if(answer!==null){
    const danger=warning(answer);
    if(danger)return danger;
    const q=compact(answer);
    const choice=ask.choices.find(c=>compact(c.label)===q);
    const value=q.match(amount);
    const replacement=choice?.part??(day.test(q)?q+'로옮겨':value && ask.prefix?
      ask.prefix+value[1]+value[2]+'로'+(ask.direction??'바꿔'):ask.suffix && !/\d/.test(q)?q+ask.suffix:answer);
    const parsed=instruction(replacement);
    const edit=parsed && prepareChange(context,parsed);
    if(!edit || typeof edit==='string')return {...ask,error:edit||'이 항목의 값과 단위를 확인해 주세요.'};
    const match=ask.prefix && compact(ask.prefix);
    if((ask.direction==='줄여' && edit.increased) || (ask.direction==='늘려' && !edit.increased && !edit.unchanged))
      return {...ask,error:'현재 분량과 요청 방향이 달라요. 바꿀 값을 다시 확인해 주세요.'};
    if((edit.target==='date' && ask.target!=='date') || (ask.target && edit.target!==ask.target) ||
      (match && !compact(edit.prefix).startsWith(match)) ||
      (ask.unit && !edit.value.endsWith(ask.unit)))
      return {...ask,error:'지금 확인 중인 항목만 답해 주세요. 나머지 요청은 그대로 있어요.'};
    parts.splice(ask.indexes[0],0,replacement);
  }
  return resolve(context,parts,revision);
}
