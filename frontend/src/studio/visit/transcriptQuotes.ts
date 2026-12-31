import { isRecord } from '../jsonValue';
import { privateInterview } from './interviewPrivacy';
import { parseTranscript, type Excerpts } from './transcriptParser';
import {
  activity, interviewCaution, pastActivity, placeNoun, privateContext, reminder,
  thirdParty, timeCue, uncertain,
} from './transcriptSignals';

function only<T>(values: readonly T[]): T | undefined {
  return values.length === 1 ? values[0] : undefined;
}

// Never use a model to override a conflicting duration or the walk veto.
// Reviewable quotations only. No decisions, instructions or generated prose.
export function interviewQuotes(text:string, raw:unknown): Excerpts {
  if (privateInterview(text) || thirdParty.test(text) || !isRecord(raw) || privateContext.test(text)) return {};
  const read=(key:keyof Excerpts)=>{
    const s=raw[key];
    return typeof s==='string' && s.trim() && s.length<=140 && text.includes(s) ? s : '';
  };
  const out:Excerpts={};
  const question=read('question');
  const clauses=text.split(/[.。,，/／|；;\n]/).map(s=>s.trim());
  const context=(s:string)=>{
    const hits=clauses.filter(c=>s && c.includes(s));
    return only(hits) ?? '';
  };
  const rejected=(s:string)=>!s || uncertain.test(s.replace(/아파트/g,'')) || /아님|안함|안해|취소|거절|수정|정정|바꿈|철회/.test(s);
  const sentence=context(question.replace(/[.。]$/, ''));
  if(sentence && !rejected(sentence) && !/담당|비밀|메모|기록/.test(sentence) && sentence.length<=80 && /걷|걸을|운동|시작|고민|부담|궁금|[?？]/.test(sentence)) out.question=sentence;
  const age=read('age');
  const ages=[...text.matchAll(/(?<![\d.])([1-9]\d{0,2})\s*(?:살|세)/g)];
  const ageMatch=only(ages);
  if(ageMatch?.[1] && !rejected(context(ageMatch[0]))
    && [ageMatch[0],ageMatch[1]].includes(age) && Number(ageMatch[1])<=120) out.age=ageMatch[1];
  for(const k of ['activity','experience'] as const){
    const s=read(k);
    const clause=context(s);
    const past=pastActivity.test(clause) || /전에|경험/.test(clause);
    if(activity.test(s) && !rejected(clause) && !/희망|고민|걱정|시작|예정|계획|싶/.test(clause)
        && (k==='experience' ? past : !past && /요즘|평소|매일|지금|현재|출근|주\s*\d|해요|합니다/.test(clause))) out[k]=s;
  }
  const pref=read('preference');
  if(!rejected(context(pref)) && /선호|부담|까지만|편해|원함|좋아/.test(pref)) out.preference=pref;
  const check=read('check');
  if(!rejected(context(check)) && reminder.test(check) && text.includes(check+' 확인')) out.check=check;
  if(interviewCaution(text) || rejected(text) || /취소|말고|변경|보류|대신|정정|과거에는|철회|거절|다시|금지|번복|빼고|[~∼～–—-]/.test(text)) return out;
  const place=read('place');
  if(placeNoun.test(place) && place.length<=50 && !/[.。/\n;]|\d+분|작년|예전|지난|폐쇄|휴무|거나/.test(place)
      && context(place) && !/작년|예전|지난|폐쇄|휴무|못|말고/.test(context(place))
      && text.split(/[.。,/\n;]/).filter(part=>placeNoun.test(part.trim())).length<2) out.place=place;
  const start=read('when');
  const startClause=context(start);
  const timingClauses=clauses.filter(c=>timeCue.test(c) && /직후|식후|퇴근 후|출근 전|아침|점심|저녁|오전|오후|[0-9]시|한 뒤/.test(c));
  if(startClause && timingClauses.length<=1 && timeCue.test(start) && !/작년|예전|지난|과거|고민|질문/.test(startClause) && !/[.。/\n;]|작년|예전|지난|거나|분|희망/.test(start) && start.length<=32) out.when=start;
  const available=read('minutes');
  const slots=[...text.matchAll(/(?<![\d./])([1-9]\d{0,2})\s*분/g)].filter(m=>
    /^\s*(?:여유|가능|비어|남아|남음|낼 수)/.test(text.slice(m.index+m[0].length)) ||
    /여유(?:는|가)?\s*$/.test(text.slice(0,m.index)));
  const times=[...text.matchAll(/(\d+)\s*분/g)];
  const wish=read('walkMinutes');
  const wishes=[...text.matchAll(/(?:^|[.。/;,\n])\s*([1-9]\d{0,2})\s*분\s*(?:걷고\s*싶음|걷고\s*싶어|걸을래|걷기\s*원함)\s*(?=$|[.。/;,\n])/g)];
  const wishedMinutes=only(wishes)?.[1];
  if(wishedMinutes && times.length===1+slots.length && slots.length<=1 &&
      [wishedMinutes,wishedMinutes+'분'].includes(wish) && !/단발|한 번|한번|하루만|그만|보행|중지/.test(text)){
    const normalized=text.replace(/걷고\s*싶음|걷고\s*싶어(?=\s*(?:$|[.。/;,\n]))|걸을래(?=\s*(?:$|[.。/;,\n]))|걷기\s*원함/g,'걷기 희망');
    if(parseTranscript(normalized).walkMinutes===wishedMinutes) out.walkMinutes=wishedMinutes;
  }
  if(!out.walkMinutes && out.place && out.when && times.length===1+slots.length && slots.length<=1){
    const prefix=out.when+' '+out.place+'에서 ';
    const phrase=clauses.find(c=>c.startsWith(prefix));
    const amount=phrase?.slice(prefix.length).match(/^([1-9]\d{0,2})\s*분\s*걷고\s*싶어요$/);
    if(phrase && amount?.[1] && !/한번|단발|하루만|한 번|그만|보행|중지|한정|일회/.test(text) && [amount[1],amount[1]+'분'].includes(wish)
        && parseTranscript(text.replace(phrase,amount[1]+'분 걷고 싶어요')).walkMinutes===amount[1])
      out.walkMinutes=amount[1];
  }
  const slot=only(slots);
  if(!slot?.[1])return out;
  const otherTimes=times.filter(t=>t.index!==slot.index);
  const walk=out.walkMinutes ?? parseTranscript(text).walkMinutes;
  const slotClause=context(slot[0]);
  if(slotClause && !/어제|과거|작년|예전|지난|한때|전엔|이전|였|했었|까진/.test(slotClause)
      && (!otherTimes.length || (otherTimes.length===1 && otherTimes[0]?.[1]===walk))
      && [slot[1],slot[0]].includes(available))
    out.minutes=slot[1];
  return out;
}
