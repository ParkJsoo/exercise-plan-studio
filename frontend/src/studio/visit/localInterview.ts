import { fixedModel, modelNames } from '../consultationModels';
import { postConsultation } from '../consultationHttp';
import { isRecord } from '../jsonValue';
import { interviewQuotes, parseTranscript, privateAttribution, privateInterview } from './transcript';
import {holdMessage, requestHold, separateQuestion} from './requestHold';

export function combineInterview(text:string, raw:unknown){
  const question=separateQuestion(text);
  if(question) return {values:parseTranscript(text),added:[]};
  const ambiguous=new Set<keyof ReturnType<typeof parseTranscript>>();
  const base=parseTranscript(text,ambiguous);
  const extra=interviewQuotes(text,raw);
  for(const key of ambiguous) delete extra[key];
  if(!base.walkMinutes && !extra.walkMinutes) delete extra.when;
  if(!base.minutes && extra.minutes && Number(extra.minutes)<Number(base.walkMinutes ?? extra.walkMinutes))
    delete extra.minutes;
  const added=Object.keys(extra).filter(k=>!(k in base));
  return {values:{...extra,...base},added};
}

async function send(text:string, signal:AbortSignal, task:'excerpts'|'wording'|'locate'){
  if(privateInterview(text)) throw new Error('이름, 연락처, 내부 기록을 빼고 다시 시도하세요.');
  if(task!=='excerpts'){
    const hold=requestHold(text);
    if(hold) throw new RequestHeld(holdMessage[hold]);
  }
  const response=await postConsultation({task,text},signal);
  if(response.status===422) throw new Error('이름, 연락처, 내부 기록을 빼고 다시 시도하세요.');
  if(response.status===429) throw new Error('다른 메모를 처리 중입니다. 잠시 후 다시 시도하세요.');
  if(!response.ok) throw new Error('연결 실패');
  const result=await response.json();
  if(!isRecord(result))throw new Error('연결 실패');
  if(result.hold==='multiple' || result.hold==='unclear'){
    const hold:'multiple'|'unclear'=result.hold;
    throw new RequestHeld(holdMessage[hold]);
  }
  return result;
}

export class RequestHeld extends Error {}

export type Located={before:string;question:string;after:string;questionOnly?:boolean};
export async function askLocation(text:string,signal:AbortSignal):Promise<Located|null>{
  const compact=text.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  if(privateAttribution.test(compact) ||
      /님|씨(?:는|가|의|에게|께|도|[.,]|$)|라고(?:해요|합니다)|내부|메모|회원|고객|성함|번호|관리용|아이디|코드|차트|연락|전화|카톡|계좌|비번|\d{5}|[a-z]{1,8}[-_]?\d{3,}/.test(compact))
    throw new Error('이름, 연락처, 내부 기록을 빼고 다시 시도하세요.');
  const isolated=separateQuestion(text);
  if(isolated) return {before:text.trim().slice(0,-isolated.length),question:isolated,after:'',questionOnly:true};
  const {note,model}=await send(text,signal,'locate');
  if(model!==fixedModel) throw Error();
  if(note===null) return null;
  if(!isRecord(note))throw Error();
  const {before,question,after}=note;
  if(typeof before!=='string' || typeof question!=='string' || typeof after!=='string')throw Error();
  if(![before,question,after].every(s=>!privateInterview(s) && !/[<>@]/.test(s))
      || before+question+after!==text.trim() || !question.trim() || question.length>140
      || (/\d$/.test(before) && /^\d/.test(question)) || (/\d$/.test(question) && /^\d/.test(after))
      || ![before,after].join('').trim() || quoteContext({before,question,after}).length>140) throw Error();
  return {before,question,after};
}

export function quoteContext({before,after}:Located){
  return '“'+[before.trim(),after.trim()].filter(Boolean).join(' ')+'”';
}

export async function askLocal(text:string, signal:AbortSignal){
  if(separateQuestion(text)) return combineInterview(text,{});
  const {quotes}=await send(text,signal,'excerpts');
  return combineInterview(text,quotes);
}

export type Wording = {question:string; summary:string; check:string};
export type ProposedWording = Wording & {model?:string; evidence:string; fallback:(keyof Wording)[]; sourceQuote?:boolean};

// Only an entire statement and its original final question can carry numbers.
// A substring match would allow dropping a negation or trimming a digit.
function exactAccount(text:string, draft:ProposedWording){
  const note=text.trim();
  if(!draft.evidence || !/^“[^“”?]+(?:(?:요|죠|니다)\.|[라다]는데)”$/.test(draft.summary) ||
      !/^[^?]+[?]$/.test(draft.question) || !note.endsWith(draft.question)) return false;
  const context=note.slice(0,-draft.question.length).trimEnd();
  if(/[가-힣]\./.test(draft.question) || (!context.endsWith('.') && !note.startsWith(context+' '))) return false;
  return draft.summary==='“'+context+'”' && draft.fallback.includes('summary') &&
    draft.fallback.includes('question') && !/합의|승인|시연|처방|권장/.test(note);
}

export async function askWording(text:string, signal:AbortSignal):Promise<ProposedWording>{
  const question=separateQuestion(text);
  if(question) return {question,summary:'',check:'',evidence:'',sourceQuote:true,fallback:['question']};
  const {draft,model}=await send(text,signal,'wording');
  if(!isRecord(draft)) throw new Error('invalid wording');
  const {summary,check,evidence,fallback,sourceQuote}=draft;
  const validPhrase=(v:unknown):v is string=>typeof v==='string' && v.length<=140 && !privateInterview(v) && !/[<>@]/.test(v);
  if(typeof evidence!=='string' || !text.includes(evidence) ||
      !Array.isArray(fallback) || !fallback.every((k:unknown)=>k==='question'||k==='summary'||k==='check') ||
      !validPhrase(draft.question) || !validPhrase(summary) || !validPhrase(check) ||
      (sourceQuote!==undefined && sourceQuote!==true)) throw new Error('invalid wording');
  const parsed:ProposedWording={question:draft.question,summary,check,evidence,fallback,...(sourceQuote && {sourceQuote})};
  const guarded=sourceQuote ? [check] : [check,summary,draft.question];
  if((sourceQuote && !exactAccount(text,parsed)) || guarded.some(s=>/[0-9]|합의|확정|승인|시연|처방|권장/.test(s)))
    throw new Error('invalid wording');
  return {...parsed,model:typeof model==='string'?modelNames.get(model):undefined};
}

// Lexical reminders only. A matching phrase does not establish that its
// meaning, attribution or time frame survived a rewrite.
export function reviewPhrases(text:string, draft:Wording){
  const markers=/(?:\d+(?:[.,]\d+)?|한|두|석|넉|세|네|다섯|여섯|일곱|여덟|아홉|열|스무|서른|삼십)\s*(?:%p|%|kg|킬로그램|분|초|회|번|세트|시간|게임|정거장|달(?!리)|개월|개(?!방)|주일|살|세)(?:씩|만|뿐)?(?:\s*(?:이내|이하|미만|이상|초과))?|(?:월|화|수|목|금|토|일)요일|한꺼번에|처음|지난번|작년|예전|전엔|오늘만|아직|당분간|못\s*물어|못\s*들었|안\s*물어|말고|정정|금지|보류|쉬라|지\s*말(?:라|랬)|피하(?:라|랬)|싫고|못해|안\s*(?:돼|된대|된다고|된|됩)|(?:다고|라고|라)\s*했(?:나요|죠|던가요)/gi;
  const normalize=(phrase:string)=>phrase.replace(/\s/g,'').toLowerCase();
  const found=new Set([draft.question,draft.summary,draft.check].flatMap(value=>
    (value.match(markers)??[]).map(normalize)));
  return [...new Set((text.match(markers)??[]).filter(phrase=>!found.has(normalize(phrase))))];
}
