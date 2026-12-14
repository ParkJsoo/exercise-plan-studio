import {CARDS} from './model';
import { validDate } from './dates';
import { visitLoan } from './visitEquipment';
import { isoWeekday, weekdayNames } from './weekdays';
import {activeChoices,positiveMention} from './exerciseChoicesModel';
import { walkingCue } from './restrictionNotes';
import type { VisitAction, VisitDraft } from './visitModel';

const compact=(value:string)=>value.normalize('NFKC').replace(/\s/g,'');
const exerciseName=(value:string)=>compact(value).replace(/^(맨몸|머신|고정식)/,'');
function named(text:string,a:VisitAction) {
  const name=exerciseName(a.title);
  return (name.length>1 && text.includes(name)) ||
    ((a.cardId==='walk'||walkingCue(name)) && walkingCue(text)) ||
    ((a.cardId==='cycle'||/자전거|사이클/.test(name)) && /자전거|사이클/.test(text));
}

// Only an unambiguous single date can rule out a future exclusion. A weekday
// or a relative date alone does not establish when a one-off action occurs.
function oneOffDate(when:string,visitDate:string) {
  const text=when.normalize('NFKC').replace(/\s/g,'').replace(/[.。]$/,'');
  const match=/^(\d{4}-\d{2}-\d{2})(?:\(?([일월화수목금토])(?:요일)?\)?)?(.*)$/.exec(text);
  if (!match) return;
  const [,date,weekday,suffix]=match;
  if (!validDate(date) || date<visitDate || weekday && weekday!==weekdayNames[isoWeekday(date)-1]) return;
  const clock=/^(?:오전|오후)?(?:[01]?\d|2[0-3])(?::[0-5]\d|시(?:반|[0-5]?\d분)?)에?$/;
  const event=/^(?:(?:아침|점심|저녁)(?:식사)?|식사|기상|출근|퇴근|취침)(?:직전|직후|전|뒤|후)?에?$/;
  if (!suffix || clock.test(suffix) || event.test(suffix)) return date;
}

// Both review and handout checks must use the date of the same action.
// A previous repeat end date is hidden in the editor for one-off actions.
export function actionPeriod(draft:VisitDraft,action:VisitAction) {
  const borrowed=visitLoan(draft,action);
  const once=action.recurrence==='once';
  const explicit=once ? oneOffDate(action.when,draft.date) : undefined;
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
  const fields:[string,string,string?][]=[['오늘 상담의 요점',draft.summary],['확인 사실·출처',draft.publicFacts??''],['먼저 확인할 내용',draft.nextCheck]];
  for(const action of draft.actions.filter(a=>a.status==='selected')){
    const date=action.kind==='exercise' ? actionPeriod(draft,action).date : draft.date;
    for(const [label,field] of [['시작 방법',action.method],['대안',action.alternative],['조절 안내',action.adjustment],
        ['강도',action.intensity],['휴식',action.rest],['실행량',action.amount]])
      fields.push([action.title+' · '+label,field,date]);
  }
  for(const [label,field,date] of fields) {
    const inAction=date!==undefined;
    const conflicts=activeChoices(draft.member,date ?? draft.date).filter(c=>c.kind==='exclude'||c.kind==='unable');
    for(const quote of field.split(/[\r\n;。!]|\.(?!\d)/).map(s=>s.trim()).filter(Boolean)) {
      // A conditional stop appended to an instruction does not cancel it.
      const text=compact(quote).replace(/[,，·]?(?:통증|불편|증상|어지럼)(?:이|을)?(?:시|발생시|있으면|생기면|심해지면|하면)(?:즉시)?(?:운동)?(?:중단|중지)(?:하세요|합니다)?$/,'');
      if (/하기로했(?:으나|지만)|걷기로했(?:으나|지만)/.test(text) &&
          /(?:보류|금지|중단|제외)(?:합니다|했습니다|입니다|함)?$/.test(text)) continue;
      // Even without a selected action an instruction can reach the handout.
      // Keep isolated historical facts, questions and hold instructions.
      for(const c of conflicts){
        const card=CARDS.find(item=>item.id===c.cardId);
        if(card && quote.split(/[,，]/).some(part=>positiveMention(card,part,true)))
          messages.push(label+' · '+card.name+' 제외 기간의 안내를 대조하세요.');
      }
      const directive=/(?:걸으|걸어보|걸어주|걸어가|타|타보|걷기하|운동하|해보|반복하|시행하|실시하|진행하|시작하|실천하)세요|합시다|(?:분|초|회|세트|걷기)하기로했|실시하기로했|시작하기로했|반복하기로했|걷기로했|걸어보기로했|실천하기로|하시오|권장합니다/.test(text);
      const dose=/\d+(?:\.\d+)?(?:분|초|회|세트)/.test(text);
      if (!directive && (!dose || /지난|기존|과거|어제|했습|했습니다|했음|기록|설명|확인|가능한지|여부|문의|금지|중단|보류|미실시|제외|하지않|하지마|하지말|걷지마|걷지말|[?]/.test(text))) continue;
      const conflict=excluded.find(a=>named(text,a));
      if (!conflict) {
        const exercise=walkingCue(text) || /자전거|사이클|스쿼트|근력운동|유산소|저항운동/.test(text);
        const scheduled=dose && exercise && /오늘부터|내일|부터|매일|매주|요일|점심|아침|저녁|식후|퇴근|권장|권유|추천|걷도록|실시|진행|시작/.test(text)
          && !/했습니다|했습니다만|걸었|했었|하셨|완료|하던|했어요|해왔|하였|였음|하심|쉴때|하지못|하지마/.test(text);
        if (!(directive || scheduled) || !(exercise || (!inAction && dose))) continue;
        const matches=selected.filter(a=>named(text,a));
        if (matches.length) {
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
