import { QUESTION_LIMIT } from '../chat/question';
import rules from '../../../../data/consultation-history.json' with {type:'json'};
import { minutesValue, signals } from '../visit/interview/extract';
import { aboutSomeoneElse } from './history';
import { equipmentValues, frequencyValue, parsePlanAnswers, weekdayValues } from './planAnswers';
import { interviewFields, isPlanField } from './fields';
import { fields, type Answers, type Field, type Interview } from './interview';

type Single =
  | {kind:'replace'; field:Field; value:string}
  | {kind:'ask'; field:Field}
  | {kind:'unclear'};

type Decision = {field:Field; accept:boolean};

export type Correction = Single
  | {kind:'batch'; changes:Answers; retry:Field[]}
  | {kind:'review'; decisions:Decision[]};

// Field names and complete answers are separate. A label never authorizes
// extracting a fragment of a longer, uncertain or negative answer.
const names:Record<Field,RegExp>={
  place:/^(?:운동\s*)?장소/,
  minutes:/^(?:한\s*번에\s*)?(?:운동\s*)?(?:가능\s*)?시간(?!\s*(?:대|이?\s*부족))/,
  availability:/^(?:(?:운동\s*)?(?:가능한?\s*)?시간대|가능한\s*때)/,
  goal:/^(?:운동\s*)?목표/,
  activity:/^(?:(?:평소|현재)\s*)?활동/,
  experience:/^(?:운동\s*)?경험/,
  barrier:/^(?:이어가기\s*어려운\s*이유|중단\s*이유|이유)/,
  frequency:/^(?:주당\s*|주간\s*|운동\s*)?(?:가능\s*)?(?:횟수|빈도)/,
  weekdays:/^(?:운동\s*)?(?:가능한?\s*)?요일/,
  equipment:/^(?:운동\s*|사용\s*)?(?:장비|기구)(?!\s*사용법)/,
  support:/^도움이\s*필요한\s*부분/,
};
const values:Record<typeof interviewFields[number],RegExp>={
  place:/^(?:집|공원|야외|헬스장|거실|실내|운동시설|체육관|산책로|사무실|회사복도)$/,
  minutes:/^[1-9]\d{0,2}분$/,
  availability:/^(?:퇴근후|아침|점심(?:식후)?|저녁|주말(?:오전|오후)?|오전|오후|평일)$/,
  goal:/^(?:(?:체력|근력|지구력|유연성)(?:키우기|향상|강화)?|(?:체중|체지방)(?:관리|감량)|건강관리|근비대)$/,
  activity:new RegExp('^(?:생활속걷기|규칙적인운동|거의하지않아요|(?:요즘은?|평소에?|매일|주말마다)?'+rules.sport+'(?:'+rules.current+'|안해요)?)$'),
  experience:new RegExp('^(?:운동처음|운동경험이없어요|평지보행가능|맨몸운동경험|'+rules.sport+rules.past+')$'),
  barrier:/^(?:(?:잦은)?(?:야근|교대근무)(?:때문|때문에|이잦아요)?|시간이?부족(?:해요|했어요)?|(?:기구사용|운동기구|운동)[이가]?(?:막막해요|막막했어요|낯설어요)|혼자하니재미가없어요)$/,
  support:/^(?:기구사용법|운동선택|자세익히기|운동자세|운동순서)$/,
};
const compact=(s:string)=>s.replace(/\s/g,'').replace(/[.!。]+$/,'');
const plain=(s:string)=>compact(s).replace(/(?:이에요|예요|입니다|이요|가능해요|요)$/,'');
function identify(text:string){
  const field=interviewFields.find(key=>values[key].test(compact(text)) || values[key].test(plain(text)));
  if(field)return field;
  if(frequencyValue(text))return 'frequency';
  if(weekdayValues(text) || compact(text)==='요일상관없음')return 'weekdays';
  if(equipmentValues(text))return 'equipment';
}
function equivalent(field:Field,source:string,old:string){
  const normalize=(s:string)=>{
    const q=plain(s);
    if(isPlanField(field)){
      if(field==='frequency')return frequencyValue(s)?.toString()??q;
      if(field==='weekdays')return weekdayValues(s)?.join(',')??q;
      return equipmentValues(s)?.sort().join(',')??q;
    }
    if(field==='barrier')return q.replace(/^잦은/,'').replace(/때문에?$/,'');
    if(field==='goal')return q.replace(/(?:키우기|향상|강화)$/,'');
    return q;
  };
  return normalize(source)===normalize(old);
}

const request=/(?:으)?로\s*(?:바꿔\s*(?:줘요?|주세요|줄래요)?|바꿀게요|바꿀래요|(?:수정|정정|변경)(?:해\s*(?:줘요?|주세요)?|할게요))$/;
const again=/^(?:다시\s*(?:답할게요|알려드릴게요|말할게요)|(?:수정|정정|변경)(?:할게요|하고\s*싶어요|해\s*(?:줘요?|주세요))|바꾸고\s*싶어요|바꿔\s*(?:줘요?|주세요)|바꿀게요|잘못\s*(?:말했어요|답했어요|입력했어요))$/;

// Reconfirm tools when a user edits their load. A second clause about
// body mass must still reach the measurement correction path.
export function isEquipmentLoadEdit(text:string) {
  const line=text.normalize('NFKC').replace(/\s/g,'').replace(/[.!。]+$/,'');
  if(!/(?:덤벨|바벨)/.test(line) || !/아니라|아니고|말고|바꿔|정정|수정|변경/.test(line))return false;
  const parts=line.replace(/^(?:장비|기구)[는은를]?/,'')
    .replace(/(?:으로|로)?(?:(?:바꿔|정정해|수정해|변경해)(?:줘요?|주세요)?|이요|이에요|입니다)$/,'')
    .split(/[이가]?(?:아니라|아니고|말고)/);
  return parts.length<=2 && parts.every((part,index)=>
    (index===1 && /^\d+(?:\.\d+)?kg$/i.test(part)) ||
    /^(?:\d+(?:\.\d+)?kg(?:덤벨|바벨)|(?:덤벨|바벨)[은는를]?\d+(?:\.\d+)?kg)$/i.test(part));
}

// Only a complete contrast between two values of the same plan field
// distinguishes a replacement from a request to avoid an exercise.
export function isPlanContrast(text:string) {
  const parts=text.trim().replace(/[.!。]+$/,'').split(/말고|아니고|아니라/);
  if(parts.length!==2)return false;
  const before=parts[0].trim().replace(/[이가]$/,'');
  const field=identify(parts[1].trim().replace(request,'').trim());
  return isPlanField(field) && identify(before.replace(names[field],'').replace(/^\s*[은는을를]/,'').trim())===field;
}

// Compare against the proposal currently on screen first. Never use a stale
// reference to replace a more recent proposal or a different confirmed field.
function single(s:Interview,text:string,grouped=false):Single|undefined {
  const line=text.trim().replace(/[.!。?？]+$/,'').trim()
    .replace(/^(?:아까|방금|앞에서)(?:\s*말한|\s*말했던)?\s*/,'');
  const label=fields.find(key=>names[key].test(line));
  const rest=label ? line.replace(names[label],'').replace(/^\s*(?:은|는|을|를|만)?\s*/,'') : line;
  const againOnly=!!label && again.test(rest);
  const change=rest.match(/^(.+?)\s*(?:아니라|아니고|말고)\s*(.*)$/);
  const replacement=(change?.[2] ?? rest).trim();
  if(!grouped && !change && !againOnly && !request.test(replacement))return;
  const suffix=grouped && !request.test(replacement) ? groupedRequest : request;
  const value=grouped && identify(replacement) ? replacement : replacement.replace(suffix,'').trim();
  // A final 가 can be part of the word (요가). Compare the literal
  // before attempting a reading with a subject particle removed.
  const old=change?.[1]?.trim();
  const previous=old ? [old,old.replace(/[이가]$/,'')] : undefined;
  const match=(source:string)=>fields.find(key=>{
    const known=s.pending?.[key] ?? s.answers[key];
    return known && equivalent(key,known,source);
  });
  const known=previous && previous.map(match).find(Boolean);
  const target=label || known || (previous ? previous.map(identify).find(Boolean) : identify(value));
  if(!target)return;
  if(aboutSomeoneElse(text) || signals(text).privateNote || /[?？]/.test(text))return {kind:'unclear'};
  const ask:Single={kind:'ask',field:target};
  if(againOnly || (old && known!==target) || identify(value)!==target)return ask;
  if(isPlanField(target)){
    const normalized=parsePlanAnswers(value,target)[target];
    return normalized?{kind:'replace',field:target,value:normalized}:ask;
  }
  if(target==='minutes'){
    const minutes=value.match(/^([1-9]\d{0,2}\s*분)/)?.[1];
    if(!minutes || !minutesValue(minutes))return ask;
    return {kind:'replace',field:target,value:minutes};
  }
  return {kind:'replace',field:target,value};
}

// Require complete item-level decisions. In particular, a partial refusal
// must not reach the general "discard all" command.
function decision(text:string):Decision|undefined {
  const field=fields.find(key=>names[key].test(text));
  if(!field)return;
  const action=compact(text.replace(names[field],''))
    .replace(/^(?:의?제안|항목)?(?:만|은|는|을|를|이|가)?/,'');
  const accept=/^(?:맞아요|맞습니다|확인(?:할게요|해줘요?|해주세요|합니다)|반영해(?:줘요?|주세요))$/.test(action);
  const reject=/^(?:그대로(?:둘게요|요|유지할게요|두세요)?|(?:제외|취소)(?:할게요|해줘요?|해주세요)?|빼(?:줘요?|주세요)|틀렸어요|아니에요)$/.test(action);
  if(accept || reject)return {field,accept};
}

// General dismissals may also mention an excluded exercise. Only exempt
// complete decisions with no free text from the plan handoff's safety check.
export function isProposalDecision(text:string) {
  if(text.length>QUESTION_LIMIT)return false;
  const line=text.trim().replace(/[.!。]+$/,'').trim();
  return review(line)?.kind==='review' ||
    /^(?:(?:이|그)?제안(?:은|을)?(?:전부|모두)?|전부|모두)(?:제외해|빼)(?:줘요?|주세요)$/.test(compact(line));
}

function review(text:string):Correction|undefined {
  const field=fields.find(key=>names[key].test(text));
  if(!field)return;
  const rest=compact(text.replace(names[field],''));
  if(!/^(?:의?제안|항목)?(?:만|은|는|을|를|이|가)?(?:맞|확인|반영|그대로|제외|취소|빼|틀렸|아니에요)/.test(rest))return;
  const parts=text.split(/\s*[,，]\s*|(?<=맞고|확인하고|그대로 두고|그대로두고)\s+/);
  const decisions:Decision[]=[];
  for(const [index,part] of parts.entries()){
    const clause=index===parts.length-1 ? part : part.replace(/맞고$/,'맞아요')
      .replace(/확인하고$/,'확인할게요').replace(/그대로\s*두고$/,'그대로');
    const item=decision(clause);
    if(!item || decisions.some(d=>d.field===item.field))return {kind:'unclear'};
    decisions.push(item);
  }
  return {kind:'review',decisions};
}

const groupedRequest=/(?:으)?로(?:\s*(?:바꾸고|하고|변경하고|수정하고|정정하고|해\s*(?:줘요?|주세요)))?$/;
const boundary=/\s*[,，]\s*(?:그리고\s*)?|(?<=바꾸고|변경하고|수정하고|정정하고|로\s하고|로하고)\s+|\s+그리고\s+/;

// An uncertain ending can govern every preceding clause. Only a complete
// request, an explicit contrast, or a bare value may close the group.
function completeEnding(part:string) {
  if(request.test(part) || groupedRequest.test(part))return true;
  const key=fields.find(k=>names[k].test(part));
  const value=key ? part.replace(names[key],'').replace(/^\s*(?:은|는|을|를|만)?\s*/,'') : part;
  return !!identify(value.split(/아니라|아니고|말고/).at(-1) ?? '');
}

function batch(s:Interview,line:string):Correction|undefined {
  const parts=line.split(boundary);
  if(parts.length<2 || !parts.some(p=>request.test(p) || groupedRequest.test(p) || /아니라|아니고|말고/.test(p)))return;
  if(aboutSomeoneElse(line) || signals(line).privateNote || !completeEnding(parts.at(-1) ?? '') ||
    /[?？]|\d[.,，]\d|취소|철회|아니에요|지마|지않|말아|말았|할까요|될까요|바꿀까요/.test(compact(line)))return {kind:'unclear'};
  const changes:Answers={};
  const retry=new Set<Field>();
  for(const part of parts){
    const item=single(s,part,true);
    // Never split away an unrecognized subject, qualification or condition.
    if(!item || item.kind==='unclear')return {kind:'unclear'};
    const key=item.field;
    if(item.kind==='ask' || changes[key] || retry.has(key)){
      delete changes[key];
      retry.add(key);
    }else changes[key]=item.value;
  }
  return {kind:'batch',changes,retry:[...retry]};
}

export function correctionFor(s:Interview,text:string):Correction|undefined {
  if(text.length>QUESTION_LIMIT)return;
  const line=text.trim().replace(/[.!。]+$/,'').trim();
  return (s.pending && review(line)) || batch(s,line) || single(s,line);
}
