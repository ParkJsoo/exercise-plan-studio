import { domeMentions } from './facility';
import {CARDS} from './model';
import { validDate } from './dates';
import { visitLoan } from './visitEquipment';
import { isoWeekday, weekdayNames } from './weekdays';
import {activeChoices,positiveMention} from './exerciseChoicesModel';
import { restrictionIssue, walkingCue } from './restrictionNotes';
import type { VisitAction, VisitDraft } from './visitModel';

const compact=(value:string)=>domeMentions(value.normalize('NFKC').replace(/\s/g,''));
const exerciseName=(value:string)=>compact(value).replace(/^(맨몸|머신|고정식)/,'');
const movements=CARDS.map(card=>({name:exerciseName(card.name),kind:card.kind}));
// Match an instruction to act, not a request to confirm, stop, or hold.
function directsExercise(text:string,quote:string) {
  return /(?:을|를|은|는|회|분|초|세트|씩|기|로|운동|시행|수행|실시|시작|반복|진행|추가|실천|연습|교체)(?:하세요|하십시오|하시오|해보세요|해주세요|할것)|(?:걸으|걸어보|걸어주|걸어가|타|타보|해보|바꾸)세요|합시다|(?:분|초|회|세트|걷기|실시|시작|반복)하기로했|걷기로했|걸어보기로했|실천하기로|권장합니다/.test(text)
    || /\s(?:하세요|하십시오|하시오|해\s*보세요|해\s*주세요|할\s*것)/.test(quote)
    || [...text.matchAll(/하세요|하십시오|하시오|해보세요|해주세요|할것/g)].some(m=>
      movements.some(({name})=>text.endsWith(name,m.index)));
}
function named(text:string,a:VisitAction) {
  const name=exerciseName(a.title);
  return (name.length>1 && text.includes(name)) ||
    ((a.cardId==='walk'||walkingCue(name)) && walkingCue(text)) ||
    ((a.cardId==='cycle'||/자전거|사이클/.test(name)) && /자전거|사이클/.test(text));
}

// Each replacement has already been split off. A cancelled dose belongs
// to the negative clause, not to the new instruction that follows it.
function instructionClauses(quote:string) {
  const text=compact(quote)
    .replace(/(?:하지말고|말고|대신)$/,'제외')
    .replace(/(제외|보류|금지|중단|중지)(?:하고|하되)$/,'$1')
    .replace(/(?:\d+(?:\.\d+)?(?:세트|분|회|초)씩?)+[은는을를]?(?=(?:제외|보류|금지|중단|중지)$)/,'')
    .replace(/[,，·]?(?:통증|불편|증상|어지럼)(?:이|을)?(?:시|발생시|있으면|생기면|심해지면|하면)(?:즉시)?(?:운동)?(?:중단|중지)(?:하세요|합니다)?$/,'');
  // Evaluate the exercise before a subsequent symptom check, regardless
  // of how the check is phrased. Keep history and uncertainty in the prefix.
  const boundary=/((?:세트|분|회|초)씩?|실시|수행|시행|반복|진행|실천)(?:한?(?:후|뒤)에?|하고)[,，·]?(?=(?:통증|불편|증상|어지럼|이상|상태).*(?:확인|점검))/.exec(text);
  if (!boundary) return [{quote,text}];
  // A second instruction can follow the check. Inspect it independently
  // while retaining the original sentence for the review message.
  const rest=text.slice(boundary.index+boundary[0].length);
  const parts=rest.split(/(?<=(?:확인|점검)(?:하고|한뒤|한후|후|뒤|한뒤에|한후에))/);
  return [text.slice(0,boundary.index)+boundary[1]+'후',...parts].map(text=>({quote,text}));
}

function plannedExercise(text:string,dose:boolean) {
  const schedule=/오늘|내일|모레|부터|매일|매주|요일|이번주|다음주|점심|아침|저녁|식후|퇴근/.test(text);
  const action=/(?:실시|시행|수행|진행|반복|시작|실천|연습)(?:예정|계획|합니다|하기|할것|후|뒤)?$/.test(text);
  if (schedule && action) return true;
  return dose && (schedule || action || /권장|권유|추천|걷도록|실시|진행|시작|(?:세트|분|회|초)씩?(?:후|뒤)$/.test(text));
}

// Only an unambiguous single date can rule out a future exclusion. A weekday
// or a relative date alone does not establish when a one-off action occurs.
export function datedStart(when:string,visitDate:string) {
  const text=when.normalize('NFKC').replace(/\s/g,'').replace(/[.。]$/,'');
  const match=/^(\d{4}-\d{2}-\d{2})(?:\(?([일월화수목금토])(?:요일)?\)?)?(.*)$/.exec(text);
  if (!match) return;
  const [,date,weekday,suffix]=match;
  if (!validDate(date) || date<visitDate || weekday && weekday!==weekdayNames[isoWeekday(date)-1]) return;
  const clock=/^(?:오전|오후)?(?:[01]?\d|2[0-3])(?::[0-5]\d|시(?:반|[0-5]?\d분)?)에?$/;
  const event=/^(?:(?:아침|점심|저녁)(?:식사)?|식사|기상|출근|퇴근|취침)(?:직전|직후|전|뒤|후)?에?$/;
  if (!suffix || clock.test(suffix) || event.test(suffix)) return {date,suffix};
}

// Both review and handout checks must use the date of the same action.
// A previous repeat end date is hidden in the editor for one-off actions.
export function actionPeriod(draft:VisitDraft,action:VisitAction) {
  const borrowed=visitLoan(draft,action);
  const once=action.recurrence==='once';
  const explicit=once ? datedStart(action.when,draft.date)?.date : undefined;
  const start=borrowed ? action.useFrom : explicit;
  const until=once ? start : borrowed ? action.useUntil : undefined;
  const mentionsDate=/\d(?:년|월|일|[-./‐‑–—]\d)|\d{6}|오늘|내일|모레|익일|당일|다음주|이번주/.test(compact(action.when));
  const loanMismatch=borrowed && once && mentionsDate && (!explicit || explicit!==action.useFrom);
  return {date:start || draft.date,until,needsDate:once && !start,loanMismatch};
}

// Reconcile visitor-facing instructions, not the visitor's original question.
// Leave past observations and explicit hold/stop instructions in the handout.
export function excludedDirections(draft:VisitDraft) {
  const exercises=draft.actions.filter(a=>a.kind==='exercise');
  const excluded=exercises.filter(a=>a.status!=='selected');
  const selected=exercises.filter(a=>a.status==='selected');
  const messages:string[]=[];
  const fields:[label:string,value:string,date?:string,held?:boolean][]=[['오늘 상담의 요점',draft.summary],['확인 사실·출처',draft.publicFacts??''],['먼저 확인할 내용',draft.nextCheck]];
  for(const action of draft.actions.filter(a=>a.status==='held')){
    fields.push([action.title+' · 보류 사유',action.holdReason,undefined,true]);
  }
  for(const action of draft.actions.filter(a=>a.status==='selected')){
    const date=action.kind==='exercise' ? actionPeriod(draft,action).date : draft.date;
    for(const [label,field] of [['시작 시점',action.when],['장소',action.where],
        ['시작 방법',action.method],['대안',action.alternative],['조절 안내',action.adjustment],
        ['강도',action.intensity],['휴식',action.rest],['실행량',action.amount]])
      fields.push([action.title+' · '+label,field,date]);
  }
  for(const [label,field,date,held] of fields) {
    const inAction=date!==undefined;
    const conflicts=activeChoices(draft.member,date ?? draft.date).filter(c=>c.kind==='exclude'||c.kind==='unable');
    for(const {quote,text} of field.split(/[\r\n;。!]|\.(?!\d)|(?<=말고|대신|(?:제외|보류|금지|중단|중지)(?:하고|하되))/).map(s=>s.trim()).filter(Boolean).flatMap(instructionClauses)) {
      if (/하기로했(?:으나|지만)|걷기로했(?:으나|지만)/.test(text) &&
          /(?:보류|금지|중단|제외)(?:합니다|했습니다|입니다|함)?$/.test(text)) continue;
      const directive=directsExercise(text,quote);
      const dose=/\d+(?:\.\d+)?(?:분|초|회|세트)/.test(text);
      const actionable=!/지난|기존|과거|어제|했습|했음|기록|설명|확인|가능한지|여부|문의|금지|중단|중지|보류|미실시|제외|하지않|하지마|하지말|걷지마|걷지말|[?]/.test(text);
      const scheduled=actionable && plannedExercise(text,dose)
        && !/이전|저번주|예전|걸었|했었|하셨|완료|하던|했어요|해왔|하였|였음|하심|쉴때|하지못/.test(text);
      // A reason for holding an exercise can name it without prescribing it.
      if (held && !directive && !scheduled) continue;
      for(const c of conflicts){
        const card=CARDS.find(item=>item.id===c.cardId);
        if(card && text.split(/[,，]/).some(part=>positiveMention(card,part,true)))
          messages.push(label+' · '+card.name+' 제외 기간의 안내를 대조하세요.');
      }
      if (!directive && !scheduled && !(dose && actionable)) continue;
      const conflict=excluded.find(a=>named(text,a));
      if (!conflict) {
        const movement=movements.find(m=>text.includes(m.name));
        const exercise=movement || walkingCue(text) || /자전거|사이클|근력운동|유산소|저항운동/.test(text);
        if (!(directive || (exercise && scheduled)) || !(exercise || (!inAction && dose))) continue;
        const matches=selected.filter(a=>named(text,a));
        if (matches.length) {
          // A selected movement can share a sentence with a second, prohibited one.
          if (movement) {
            const issue=restrictionIssue(draft.member,{name:quote,kind:movement.kind},draft.preference,draft.question,draft.reason);
            if (issue) { messages.push(label+' · '+issue.detail); break; }
          }
          if (inAction || !walkingCue(text) || !dose) continue;
          const times=[...text.matchAll(/(\d+(?:\.\d+)?)분/g)];
          if (times.length===1 && !/\d+초/.test(text) && matches.every(a=>a.minutes===Number(times[0][1]))) continue;
          messages.push(label+' “'+quote+'”의 시간과 합의한 걷기 분량을 대조하세요. 시점별 실행량은 선택한 행동에 적어 주세요.');
          break;
        }
        messages.push(label+' “'+quote+'”의 실행 지시를 확인하세요. 합의한 운동을 선택하거나 안내에서 실행 지시를 지우세요.');
        break;
      }
      const active=selected.filter(a=>a.cardId && a.cardId===conflict.cardId || exerciseName(a.title)===exerciseName(conflict.title));
      if (active.length && (!dose || active.some(a=>a.minutes!=null && Number(text.match(/(\d+(?:\.\d+)?)분/)?.[1])===a.minutes || a.amount && text.includes(compact(a.amount))))) continue;
      messages.push(label+' “'+quote+'”에 선택하지 않은 '+conflict.title+' 실행 지시가 남았는지 확인하세요. 보류한 행동은 실행 지시를 지우고 확인할 내용만 남기세요.');
      break;
    }
  }
  return messages;
}
