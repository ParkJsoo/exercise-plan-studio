import { addDays, daysBetween, validDate } from './dates';
import { mentionsDose, writtenLimit } from './doseLimits';
import { applyExercisePatch } from './exerciseEdit';
import { briefMinutes } from './impactTotals';
import { aerobicExtension } from './plan/aerobic';
import { CARDS } from './plan/catalog';
import { executionTextFields } from './plan/constraints';
import { editPlan, standardProgression } from './plan/edit';
import { replacementLimit } from './plan/replace';
import { reviewKey, reviewPlan } from './plan/review';
import { sessionMinutes, sessionTimingReady } from './plan/timing';
import type { Alternative } from './plan/types';
import type { Context } from './planReasons';
import { questionWarning } from './chat/questionWarning';
import { matchesRecord, selectedRecords } from './resistanceDose';
import { scheduledDoses } from './scheduledDose';
import { isoWeekday, weekdayNames } from './weekdays';

export type Proposal={option:Alternative;total:string;lines?:string[]};
const compact=(s:string)=>s.normalize('NFKC').replace(/\s/g,'');
export const restricted='이 회차에는 별도로 확인할 수행 조건이 있어요. 전문가와 조건을 먼저 확인해 주세요.';
const select='변경할 회차를 먼저 선택해 주세요.';
const dayName=(day:number)=>weekdayNames[day-1]+'요일';

export type Change={
  target:string;label:string;prefix:string;value:string;difference:string;unchanged:boolean;increased?:boolean;
  write:(draft:Alternative['plan'])=>void;
  extension?:{id:string;added:number;minutes:number};
};

// Bind each explicit instruction to the original session, never to a partially
// changed plan. Keep all professional restrictions common to single and grouped edits.
export function prepareChange({member,plan,session}:Context,text:string):Change|string|undefined {
  const q=compact(text).replace(/[.!]+$/,'');
  const move=q.match(/^(?:이번|이|선택한)?(?:([월화수목금토일])요일)?(?:운동|회차|일정)?[을를은는]?([월화수목금토일])요일로(?:옮겨|바꿔|변경해|이동해)(?:줘|주세요|요)?$/);
  const dose=q.match(/^([가-힣a-zA-Z]+?)(?:의)?(세트수|반복횟수|반복|휴식시간|휴식|시간)?[을를은는]?([1-9]\d{0,2})(분|세트|회|초)(?:으로|로)(바꿔|조정해|변경해|해|줄여|늘려)(?:줘|주세요|요)?$/);
  if(!move && (!dose || /^(?:운동|운동시간|회차|세션|전체|총|유산소|시간|오늘|이번회차|이회차|선택한회차)$/.test(dose[1])))return;
  const warning=questionWarning(text);
  if(warning)return warning;
  if(!plan.sessions.includes(session) || !validDate(session.date) || !validDate(plan.startDate))return select;
  if(plan.origin!=='generated' || !plan.sourceConfirmed || member.rehab || member.goal==='rehab' || plan.goal==='rehab' ||
     !standardProgression(plan) || session.circuit || !sessionTimingReady(session) || !member.minutes)return restricted;
  // A professional's written limits can use other units or words (e.g. 한 분).
  // Keep these instructions out of automatic changes even if review cannot parse them.
  const doseNote=(value:string)=>writtenLimit(value) ||
    /휴식|쉬는\s*시간|세트\s*사이|회복\s*시간|간격|고정|유지|그대로|지켜|줄이지|바꾸지|늘리지/.test(value.normalize('NFKC'));
  if(member.restrictions.status==='confirmed' || member.restrictions.value.trim() || mentionsDose(member.health.value) || mentionsDose(member.information.value) ||
     [member.information.value,member.health.value,member.activity,member.experience,plan.sourceText,session.title].some(doseNote) ||
     session.exercises.some(e=>doseNote(e.sourceQuote) || executionTextFields.some(key=>writtenLimit(e[key]) || /휴식|쉬는\s*시간/.test(e[key]))))
    return restricted;
  if(move){
    if([member.information.value,member.health.value,member.activity,member.experience,plan.sourceText,session.title,
      ...session.exercises.flatMap(e=>[e.sourceQuote,...executionTextFields.map(k=>e[k])])].some(value=>
      /요일|평일|주말|[월화수목금토일][·,ㆍ][월화수목금토일]|불가|날짜|일정/.test(compact(value))))return restricted;
    const from=isoWeekday(session.date);
    if(move[1] && move[1]!==weekdayNames[from-1])return select;
    const to=weekdayNames.findIndex(day=>day===move[2])+1;
    const week=Math.floor(daysBetween(plan.startDate,session.date)/7);
    const start=addDays(plan.startDate,week*7);
    const date=addDays(start,(to-isoWeekday(start)+7)%7);
    if(week<0 || week>=plan.weeks)
      return '이번 계획 주에 포함된 다른 요일을 골라 주세요.';
    if(member.availableWeekdays && !member.availableWeekdays.includes(to))return '운동 가능한 요일에 포함되지 않아요. 가능한 요일을 먼저 확인해 주세요.';
    if(plan.sessions.some(row=>row!==session && row.date===date))return '그날은 이미 운동이 있어요. 다른 요일을 골라 주세요.';
    if(plan.sessions.some(s=>s!==session && (s.date<session.date)!==(s.date<date)))
      return '회차 순서가 바뀌어요. “주간 일정을 바꿔 줘”로 주 전체를 비교해 주세요.';
    if(session.exercises.some(e=>e.startBinding || e.orderId) || scheduledDoses(plan,session).length)return restricted;
    return {target:'date',label:'운동 요일',prefix:'',value:dayName(to),unchanged:from===to,
      difference:session.date+' '+dayName(from)+' → '+date+' '+dayName(to),
      write:draft=>{draft.sessions.find(row=>row.id===session.id)!.date=date;}};
  } else {
    const [,name,field,raw,unit,verb]=dose!;
    const rows=session.exercises.filter(e=>compact(e.name)===name || (name==='스쿼트' && e.name.endsWith('스쿼트')));
    if(!rows.length)return;
    if(rows.length!==1)return '이 회차에서 운동 하나를 찾을 수 있도록 운동 이름과 바꿀 분량을 적어 주세요.';
    const ex=rows[0];
    const key=unit==='세트'?'sets':unit==='회'?'reps':unit==='분'?'minutes':'restSeconds';
    const expected=field?.startsWith('휴식')?'restSeconds':field?.startsWith('반복')?'reps':field==='세트수'?'sets':field?'minutes':undefined;
    if((expected && key!==expected) || (key==='restSeconds' && !expected) ||
       (key==='minutes'?ex.kind!=='aerobic':ex.kind!=='resistance'))
      return '유산소는 분, 근력 운동은 세트·반복 횟수 또는 휴식 초로 알려 주세요.';
    const before=ex[key], value=Number(raw);
    if(before==null || ex.startBinding || ex.orderId || ex.sideDose || ex.blockMinutes!=null ||
       !CARDS.some(c=>c.id===ex.cardId && c.name===ex.name && c.kind===ex.kind) ||
       selectedRecords(member).some(r=>matchesRecord(r,session,ex)) ||
       scheduledDoses(plan,session).some(d=>d.rows.includes(ex)) || replacementLimit(member,plan,session,ex) ||
       [ex.instructions,ex.load,ex.adjustment,ex.intensity,session.title.replace(/^\d+주 · \d+회$/,'')].some(mentionsDose))return restricted;
    if((verb==='줄여' && value>before) || (verb==='늘려' && value<before))return '현재 분량과 요청 방향이 달라요. 바꿀 값을 다시 확인해 주세요.';
    const amount=(v:number)=>key==='minutes'?briefMinutes(v):v+unit;
    const label=ex.name+(key==='restSeconds'?' 휴식':key==='reps'?' 세트당 반복':'');
    const prefix=ex.name+(key==='restSeconds'?'휴식':key==='reps'?'반복':key==='sets'?'세트수':'시간');
    return {target:ex.id+':'+key,label,prefix,value:amount(value),unchanged:before===value,increased:value>before,
      difference:label+' · '+amount(before)+' → '+amount(value),
      write:draft=>applyExercisePatch(draft,session.id,ex.id,{[key]:value}),
      extension:key==='minutes' && value>before?{id:ex.id,added:value-before,minutes:value}:undefined};
  }
}

// Check the joint duration once. A shorter resistance block can make room for
// walking regardless of word order. Only the resulting single revision is offered.
export function proposeChanges({member,plan,session}:Context,changes:Change[],bodyRevision:number):Proposal|string|{adjust:Change;message:string} {
  const edits=changes.filter(c=>!c.unchanged);
  const move=edits.some(c=>c.target==='date');
  if(!edits.length)return changes[0]?.target==='date' && changes.length===1?'이미 그 요일에 운동이 있어요.':'이미 요청한 분량으로 되어 있어요.';
  const next=editPlan(plan,draft=>{for(const edit of edits)edit.write(draft);});
  const changed=next.sessions.find(row=>row.id===session.id)!;
  if(!member.minutes || !sessionTimingReady(changed))return restricted;
  const duration=sessionMinutes(changed);
  if(duration>member.minutes+1e-9){
    const message='휴식까지 합하면 '+briefMinutes(duration)+'으로 회당 '+member.minutes+'분을 넘어요. 분량을 줄여 주세요.';
    const adjust=edits.find(c=>c.extension)??edits.find(c=>c.increased);
    return adjust?{adjust,message}:message;
  }
  for(const adjust of edits){
    const {extension}=adjust;
    if(!extension)continue;
    const base=editPlan(plan,draft=>{for(const edit of edits)if(!edit.extension)edit.write(draft);});
    const row=base.sessions.find(s=>s.id===session.id)!;
    const extended=aerobicExtension(member,base,row,{scope:'session',sessionId:session.id,
      objective:'extend_aerobic',goal:'유산소 시간 조정',reason:'상담 요청',maxAddedAerobicMinutes:extension.added});
    if(typeof extended==='string')return {adjust,message:'지금은 요청한 시간까지 늘릴 수 없어요. 가능한 시간과 운동 조건을 확인해 주세요.'};
    if(extended.aerobic.id!==extension.id || extended.minutes!==extension.minutes)return restricted;
  }
  const issue=reviewPlan(member,next).findings.find(f=>f.blocking);
  if(issue)return '현재 조건으로는 변경할 수 없어요. 검토 결과를 전문가와 먼저 확인해 주세요.';
  const lines=changes.map(c=>c.unchanged?c.label+' · '+c.value+' 유지':c.difference);
  const difference=lines.join(' / ');
  return {total:briefMinutes(duration),lines,option:{
    id:'request-'+session.id,baseKey:reviewKey(member,plan,bodyRevision),scope:move?'week':'session',objective:'manual',
    title:'요청한 변경',reason:'상담에서 선택한 조건',requestedGoal:difference,changed:difference,plan:next,
    preserved:'이 회차의 다른 항목과 나머지 회차는 그대로예요.',tradeoff:'변경한 조건이 맞는지 전문가와 검토해 주세요.',
  }};
}

export function conversationChange(context:Context,text:string,bodyRevision=0):Proposal|string|undefined {
  const edit=prepareChange(context,text);
  if(!edit || typeof edit==='string')return edit;
  const result=proposeChanges(context,[edit],bodyRevision);
  return typeof result==='object' && 'adjust' in result?result.message:result;
}
