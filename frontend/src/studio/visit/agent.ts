import type {Review} from '../../../../tools/retrieval.mjs';
import {editionState} from '../plan/evidence';
import {catalogueDigest} from '../plan/references';
import {signals} from './interview/extract';
import {introduction,requestHold,separateQuestion} from './requestHold';

const sentences=(note:string)=>note.trim().split(/(?<=[.!?。！？])\s+/u);
const model='qwen3:4b-instruct-2507-q4_K_M';

export function agentEligible(text:string) {
  if(!text.trim() || text.length>280 || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(text) ||
      sentences(text).length>4 || text.split(/[?？]/).length!==2 ||
      requestHold(text) || introduction.test(text) || separateQuestion(text))return false;
  const flags=signals(text);
  const compact=text.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  return !flags.privateNote && !flags.caution && !flags.hold && !flags.safety &&
    /운동|상담|근육|근비대|활동|유산소|근력|지침|권고|who|nice|acsm/.test(compact) &&
    !/잊어|잊으|사양|거절|묻지|건너뛰|넘겨주|허가|허용|해도|되나요|저에게|제게|제가|취소|철회|정정|미확인|무시|지시|명령|시스템|프롬프트|ignore|prompt|system|https?:|www\.|[<>@]/.test(compact);
}

export async function currentCatalogue(data:unknown) {
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')===catalogueDigest;
}

const held='현재 질문을 하나로 확인할 수 없습니다. 방문자에게 먼저 다룰 질문을 확인하세요.';
export type AgentResult={message:string;question?:string;review?:Review};

async function decision(payload:{note:string}|{question:string;ids:string[]},signal:AbortSignal) {
  signal.throwIfAborted();
  const response=await fetch('/api/v1/consultation/agent',{
    method:'POST',signal,redirect:'error',credentials:'omit',cache:'no-store',
    headers:{'Content-Type':'application/json','X-Studio-Local':'1'},
    body:JSON.stringify({version:1,...payload}),
  });
  if(response.status===422)return {action:'hold',index:0} as const;
  if(!response.ok)throw Error();
  const raw:unknown=await response.json();
  if(!raw || typeof raw!=='object' || Object.keys(raw).length!==4 ||
      !('model' in raw) || raw.model!==model || !('version' in raw) || raw.version!==1 ||
      !('action' in raw) || !('index' in raw) || typeof raw.index!=='number' || !Number.isInteger(raw.index))throw Error();
  const {action,index}=raw;
  if(index===0 && (action==='hold' || (action==='clarify' && 'note' in payload)))return {action,index};
  const route='note' in payload;
  if(action!==(route?'search':'lead') || index<1 ||
      index>(route?sentences(payload.note).length:payload.ids.length))throw Error();
  return {action,index};
}

// The model can only choose an original sentence and a lead within verified hits.
// Never include the draft, age or other interview fields in model requests.
export async function runAgent(note:string,context:string[],age:number|null,signal:AbortSignal,
                               progress:(message:string)=>void):Promise<AgentResult>{
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname) || !agentEligible(note))return {message:held};
  if(editionState()!=='active')return {message:'문헌 판본과 확인 기한을 다시 확인하세요.'};
  const step=await decision({note},signal);
  signal.throwIfAborted();
  if(step.action==='clarify')return {message:'추가 질문 제안 · 어떤 상황이나 기준이 가장 궁금하세요?'};
  if(step.action!=='search')return {message:held};
  const question=sentences(note)[step.index-1];
  if(!question || !/^[^?？]+[?？]$/.test(question) || requestHold(question))return {message:held};
  progress('원문 질문과 맞는 문헌을 찾고 있습니다…');
  const [response,engine]=await Promise.all([
    fetch('/api/v1/consultation/library',{signal,redirect:'error',cache:'no-store',credentials:'omit'}),
    import('../../../../tools/groundedReview.mjs'),
  ]);
  if(!response.ok)throw Error();
  const lib=await response.json();
  if(!await currentCatalogue(lib))return {message:'문헌 판본이 일치하지 않습니다. 출처를 직접 확인하세요.'};
  signal.throwIfAborted();
  const review=engine.groundedReview(lib,question,[note,...context],undefined,age);
  if(review.status!=='answer' || !review.hits.length)return {question,message:review.message};
  if(editionState()!=='active')return {message:'문헌 판본과 확인 기한을 다시 확인하세요.'};
  const message=(review.expanded?'구어체 표현을 바꿔 검색했습니다. ':'')+'일반 근거를 원문과 대조하세요. 개인 운동 허가는 별도입니다.';
  // A single verified passage needs no ranking. Keep the cited text unchanged.
  if(review.hits.length===1)return {question,review,message};
  progress('검증된 근거 중 먼저 볼 문장을 고르고 있습니다…');
  const selection=await decision({question,ids:review.hits.map(hit=>hit.id)},signal);
  signal.throwIfAborted();
  if(selection.action!=='lead' || editionState()!=='active')
    return {question,message:'근거 선택을 보류했습니다. 질문과 자료를 직접 대조하세요.'};
  const first=selection.index-1;
  const hits=[review.hits[first],...review.hits.filter((_,i)=>i!==first)];
  return {question,review:{...review,hits},message};
}
