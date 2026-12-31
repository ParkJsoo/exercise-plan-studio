import type { PreviousFacts } from './resume';
import type { VisitDraft } from '../types';
import { createEntryId } from '../../entryId';
import { allowedQuote, excerpt, extract, facilityQuestion, minutesValue, signals, suggestedMinutes } from './extract';
import { currentTurns, decideNext, has } from './policy';
import { modelReasons, quoteFields, type Candidate, type Disposition, type InterviewSession, type Proposal,
  type Token, type Topic, type Turn } from './types';

export function startInterview(d:VisitDraft,epoch=0,sessionId=createEntryId(),previous?:PreviousFacts):InterviewSession {
  const initial=[d.question,d.reason,d.preference,d.place,d.member.activity,d.member.experience].join(' ');
  const {hold,safety,privateNote}=signals(initial);
  const s:InterviewSession={
    previous,
    token:{visitId:d.id,epoch,draftRevision:d.revision,sessionId,revision:0,requestSeq:0},
    turns:[],candidates:[],shown:[],skipped:{},askedCount:0,stopped:false,handoff:false,
    known:{purpose:d.question||d.reason,place:d.place,minutes:d.member.minutes?.toString(),
      activity:d.member.activity,experience:d.member.experience,preference:d.preference},
    safety,hold,privateNote,clarify:false,purpose:purpose(initial),
    next:{kind:'review',why:''},
  };
  s.next=decideNext(s);
  return s;
}

function purpose(text:string):InterviewSession['purpose'] {
  if(facilityQuestion(text) || /요금|이용료|운영 시간|시설.*문의|회비/.test(text))return 'facility';
  if(/설명만|결과만|측정 결과|인바디.*궁금/.test(text))return 'explanation';
  return text.trim()?'practice':'unknown';
}

function merge(s:InterviewSession,c:Candidate) {
  const existing=s.candidates.filter(a=>a.field===c.field && a.state!=='superseded');
  if(existing.some(a=>a.quote===c.quote))return;
  const prior=s.known[c.field as Topic];
  if(existing.length || (!s.previous && prior && prior!==c.quote && prior+'분'!==c.quote)){
    for(const a of existing)a.state='conflict';
    c.state='conflict';
  }
  s.candidates.push(c);
}

function submit(s:InterviewSession,t:Turn) {
  const flags=signals(t.text);
  s.safety ||= flags.safety || t.asked==='currentDiscomfort' || t.asked==='restriction';
  s.privateNote ||= flags.privateNote || !!t.containsAlias;
  s.hold ||= flags.hold;
  const intent=purpose(t.text);
  if(intent!=='practice' || t.asked==='purpose' || s.purpose==='unknown' || t.asked==='priority' || t.correction?.field==='request' || t.correction?.field==='whole')s.purpose=intent;
  // A change of visit purpose is not an answer to the previous setting question.
  const redirected=!t.correction && (intent==='facility' || intent==='explanation');
  let items=t.containsAlias?[]:extract(redirected?{...t,asked:'purpose'}:t);
  if(redirected && s.turns.length){
    for(const c of s.candidates)if(c.field==='request')c.state='superseded';
    s.known.purpose=t.text;
  }
  if(t.correction){
    const {targetTurnId,field}=t.correction;
    const targets=s.candidates.filter(a=>a.state!=='superseded' && a.turnId===targetTurnId &&
      (field==='whole'||field===a.field));
    if(!targets.length || (field!=='whole' && !items.some(c=>c.field===field)))s.clarify=true;
    // Superseded excerpts remain visible alongside the original note.
    for(const a of targets)a.state='superseded';
    if(!targets.length)items=[];
  } else if(/정정|아니라|잘못 말|취소|철회/.test(t.text)){
    s.clarify=true;
    for(const a of s.candidates)if(a.state==='proposed')a.state='conflict';
  }
  // A new estimate cannot silently leave a different, exact value selected.
  const estimate=suggestedMinutes(t);
  if(estimate){
    const previous=s.candidates.filter(c=>c.field==='minutes' && c.state==='proposed');
    const [first]=previous;
    const value=first?minutesValue(first.quote):Number.parseFloat(s.known.minutes??'');
    if(Number.isFinite(value) && value!==minutesValue(estimate)){
      for(const c of previous)c.state='conflict';
      s.clarify=true;
    }
  }
  for(const item of items)merge(s,t.quick?{...item,source:'choice'}:item);
  s.turns.push(t);
  if(t.asked){
    s.askedCount++;
    delete s.skipped[t.asked];
    // An answer to one question may also describe several unrelated fields.
    const unknown=/^(?:잘\s*)?(?:모르|몰라|미정|미확인|기억이?\s*안)/.test(t.text);
    if(unknown && !items.some(c=>c.field===t.asked))s.skipped[t.asked]='unknown';
    else if(!has(s,t.asked)){
      if(t.asked==='purpose' || t.asked==='priority' || t.asked==='support')s.known[t.asked]=t.text;
      // Offer one clarification for an estimate. Do not loop if the reply is still approximate.
      else if(t.asked!=='minutes' || !estimate || suggestedMinutes(s.turns.at(-2)))
        s.skipped[t.asked]='deferred';
    }
  }
  s.shown=[];
}

export function matchesToken(a:Token,b:Token) {
  return a.visitId===b.visitId && a.epoch===b.epoch && a.draftRevision===b.draftRevision &&
    a.sessionId===b.sessionId && a.revision===b.revision && a.requestSeq===b.requestSeq;
}

export type InterviewEvent =
  | {type:'submit'; turn:Turn}
  | {type:'skip';topic:Topic; disposition:Disposition}
  | {type:'reopen';topic:Topic}
  | {type:'revisit';topic:'place'|'minutes'|'activity'|'preference'|'experience'|'purpose'}
  | {type:'rebase';draft:VisitDraft;containsAlias?:boolean}
  | {type:'other'|'stop'|'continue'|'handoff'|'request'|'cancel'}
  | {type:'proposal';token:Token;proposal:Proposal};

export function reduceInterview(state:InterviewSession,e:InterviewEvent):InterviewSession {
  if(state.handoff)return state;
  const s=structuredClone(state);
  if(e.type==='request' || e.type==='cancel'){
    s.token.requestSeq++;
    return s;
  }
  if(e.type==='proposal'){
    const t=s.turns.at(-1);
    if(!matchesToken(s.token,e.token) || !t || s.stopped || s.safety || s.privateNote || s.hold ||
        s.clarify || s.next.kind!=='ask' || s.purpose!=='practice')return state;
    for(const {field,quote} of e.proposal.quotes){
      if(!quoteFields.includes(field) || has(s,field) || s.skipped[field] || !allowedQuote(t,field,quote))continue;
      const c=excerpt(t,field,quote,'model');
      if(c)merge(s,c);
    }
    s.token.requestSeq++;
    s.next=decideNext(s,e.proposal);
    return s;
  }
  s.token.revision++;
  switch(e.type){
    case 'submit':
      if(s.stopped || !e.turn.text.trim() || e.turn.id!==s.turns.length+1)return state;
      submit(s,structuredClone(e.turn));
      break;
    case 'stop':s.stopped=true;break;
    case 'continue':
      s.stopped=false;
      s.shown=[];
      if(state.next.kind==='review' && state.next.ready)s.extended=true;
      break;
    case 'handoff':s.handoff=true;break;
    case 'skip':
      s.skipped[e.topic]=e.disposition;
      if(e.topic==='currentDiscomfort'||e.topic==='restriction')s.safety=true;
      break;
    case 'revisit':
      if(!s.previous || s.stopped || s.safety || s.hold || s.privateNote || s.clarify ||
          !s.known[e.topic] || s.candidates.some(c=>c.state==='conflict'))return state;
      s.next={kind:'ask',topic:e.topic,why:'기존 기록에서 바뀐 내용만 답변으로 남겨 주세요.'};
      return s;
    case 'reopen':
      delete s.skipped[e.topic];
      s.shown=s.shown.filter(t=>t!==e.topic);
      break;
    case 'other':
      if(s.next.kind!=='ask')return state;
      s.shown.push(s.next.topic);
      break;
    case 'rebase': {
      if(e.draft.id!==s.token.visitId || e.draft.revision<s.token.draftRevision)return state;
      if(e.draft.revision===s.token.draftRevision && !e.containsAlias)return state;
      const fresh=startInterview(e.draft,s.token.epoch,s.token.sessionId);
      s.token.draftRevision=e.draft.revision;
      s.safety ||= fresh.safety;
      s.hold ||= fresh.hold;
      s.privateNote ||= fresh.privateNote || !!e.containsAlias;
      for(const topic of Object.keys(fresh.known) as Topic[]){
        if(!currentTurns(s).some(t=>t.asked===topic))s.known[topic]=fresh.known[topic];
      }
      // Keep an already displayed model question if it is still eligible.
      const prior=state.next;
      if(prior.kind==='ask' && prior.model && Object.hasOwn(modelReasons,prior.topic)){
        const id=prior.topic as keyof typeof modelReasons;
        s.next=decideNext(s,{questionId:id,reasonCode:modelReasons[id],quotes:[]});
        return s;
      }
      break;
    }
  }
  s.next=decideNext(s);
  return s;
}
