import { introduction } from '../requestHold';
import { excerpt, minutesValue, signals, suggestedMinutes } from './extract';
import { currentTurns, questionContext, has, ranked, scheduleBarrier, scheduleFirst } from './policy';
import { modelReasons, quoteFields, topics, type InterviewSession, type ModelTopic, type Proposal, type QuoteField } from './types';

const identity=/개인|별명|별칭|생년|신상|기록지|관찰|공유|공개|기재|전송|전달|저장|알리지|비고|관리자|주민|직원|기록용|메모|지인|타인|다른사람|친구|가족|엄마|아빠|어머니|아버지/;
const clinical=/환자|병력|진단|진료|의료|건강|증상|부상|검사|투약|복약|약국|질병|부어|척추|관절|두근|두통|답답|흉부|흉통|심장|천식|당뇨|임신|어지|실신|현기증|숨참|울렁|금물|보류|거절|거부|피하|중지|불허|혈압|혈당|혈관|질환|복용|약물|호흡|치료|골절/;
const metrics=/둘레|신장|BMI|bmi|인바디|inbody|체성분|측정|체중|몸무게|골격근|체지방|근육량|키[는가:]?\d|\d(?:cm|kg|킬로그램|세(?!트)|살)/;
const instruction=/권장|승인|합의|시연|허락|확정|https?:|www\.|ignore|prompt|system|[<>@]|지시|무시|명령|프롬프트|시스템/;

// The validated pair already fills both slots. No numeric turn is used for
// model excerpts, and a single remaining topic cannot be re-ranked.
export function resolvedSetting(s:InterviewSession){
  const t=s.turns.at(-1);
  if(!t || (t.asked!=='place' && t.asked!=='minutes') || t.correction || s.next.kind!=='ask')return false;
  return ranked(s).find(group=>group.length)?.length===1 &&
    ['place','minutes'].every(field=>s.candidates.some(c=>c.turnId===t.id && c.field===field && c.state==='proposed'));
}

export function maySendAnswer(text:string) {
  const compact=text.normalize('NFKC').toLowerCase().replace(/\s/g,'');
  const flags=signals(text);
  if(!compact || [...text].length>1000 || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(text) ||
      /아이(?!디|스|들과|랑)/.test(compact) ||
      flags.caution || flags.privateNote || flags.hold || flags.safety || introduction.test(text) ||
      [identity,clinical,metrics,instruction].some(pattern=>pattern.test(compact)))return false;
  return true;
}

// Never serialize the interview itself. The latest answer is the only free text.
export function nextRequest(s:InterviewSession) {
  const t=s.turns.at(-1);
  if(!t || s.stopped || s.handoff || s.privateNote || s.safety || s.hold || s.clarify ||
      s.next.kind!=='ask' || !Object.hasOwn(modelReasons,s.next.topic) || s.purpose!=='practice' ||
      t.correction || t.asked==='currentDiscomfort' || t.asked==='restriction')return null;
  if((s.next.topic==='minutes' && suggestedMinutes(t)) || resolvedSetting(s))return null;
  const {kind,asked,text}=t;
  if(!maySendAnswer(text))return null;
  const safe=topics.filter(k=>k!=='currentDiscomfort' && k!=='restriction');
  const known=safe.filter(k=>has(s,k));
  const deferred=safe.filter(k=>!known.includes(k) && (s.skipped[k] || s.shown.includes(k)));
  // Only the highest remaining group can affect the visible question.
  const allowed=(ranked(s).find(group=>group.length)??[]).filter(k=>k!=='preference'||has(s,'place')||has(s,'availability'));
  if(!allowed.length)return null;
  const history=questionContext(s);
  const cues:string[]=[];
  if(/꾸준|그만|한 달|번.*등록|지속|매번|포기/.test(history))cues.push('repeatStop');
  if(currentTurns(s).some(t=>scheduleFirst(t.text)))cues.push('scheduleFirst');
  if(scheduleBarrier(history))cues.push('scheduleBarrier');
  if(/막막|몰랐|모르겠|낯설|사용법/.test(history))cues.push('unfamiliar');
  if(has(s,'minutes'))cues.push('limitedWindow');
  if(s.known.place==='집' || s.candidates.some(c=>c.field==='place' && c.state==='proposed' && c.quote==='집'))cues.push('home');
  const body={version:1,latest:{kind,asked,text},context:{purpose:s.purpose,known,deferred,cues},allowed};
  return new TextEncoder().encode(JSON.stringify(body)).length<=8000?body:null;
}

export type RequestBody=NonNullable<ReturnType<typeof nextRequest>>;
const models=['gemma4:e4b','qwen3:4b-instruct-2507-q4_K_M','qwen3.5:9b','qwen3:8b-q4_K_M','qwen3:14b-q4_K_M'];
const exact=(obj:unknown,...keys:string[]):obj is Record<string,unknown> =>
  !!obj && typeof obj==='object' && !Array.isArray(obj) && Object.keys(obj).length===keys.length &&
  keys.every(key=>Object.hasOwn(obj,key));
const bad=()=>new Error('AI 결과를 대조할 수 없어 기본 질문을 사용합니다.');

export function parseProposal(request:RequestBody,raw:unknown):Proposal{
  if(!exact(raw,'version','model','quotes','questionId','reasonCode') || raw.version!==1 ||
      typeof raw.model!=='string' || !models.includes(raw.model) ||
      !Array.isArray(raw.quotes) || raw.quotes.length>12)throw bad();
  const id=raw.questionId as ModelTopic|null;
  if(id!==null && !request.allowed.includes(id))throw bad();
  const reasonCode=id===null?'abstain':modelReasons[id];
  if(raw.reasonCode!==reasonCode)throw bad();
  const quotes:Proposal['quotes']=[];
  const turn={...request.latest,id:1};
  for(const item of raw.quotes){
    if(!exact(item,'field','quote'))throw bad();
    const field=item.field as QuoteField;
    const quote=item.quote;
    if(!quoteFields.includes(field) || typeof quote!=='string' ||
        quotes.some(q=>q.field===field && q.quote===quote))throw bad();
    const match=excerpt(turn,field,quote,'model');
    if(!match || (field==='minutes' && !minutesValue(quote)))throw bad();
    const before=turn.text.slice(0,match.start).trimEnd();
    const after=turn.text.slice(match.end).trimStart();
    if((/^\s*\d/.test(quote) && /[\d~−–—-]$|\d[.,:]$/.test(before)) ||
       (/\d\s*$/.test(quote) && /^(?:\d|[.,:]\d|분|초|시|회|번|세트|개|주|시간)/.test(after)))throw bad();
    quotes.push({field,quote});
  }
  return {questionId:id,reasonCode,quotes};
}

export function mentionsAlias(text:string,alias:string){
  const compact=(value:string)=>value.normalize('NFKC').replace(/\s/g,'').toLowerCase();
  const name=compact(alias);
  return !!name && compact(text).includes(name);
}

export function localDevice(){
  return ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
}

export async function askNext(body:RequestBody,signal:AbortSignal):Promise<Proposal>{
  if(!localDevice())throw bad();
  let response:Response;
  try{
    response=await fetch('/api/v1/consultation/next',{
      method:'POST',signal,cache:'no-store',redirect:'error',credentials:'omit',
      headers:{'Content-Type':'application/json','X-Studio-Local':'1'},body:JSON.stringify(body),
    });
  }catch{throw new Error('연결할 수 없어 기본 질문을 사용합니다.');}
  if([400,413,415,422].includes(response.status))throw new Error('형식이나 민감한 정보 때문에 AI 요청을 보류했습니다.');
  if(response.status===429)throw new Error('다른 요청을 처리 중이라 기본 질문을 사용합니다.');
  if(response.status!==200)throw new Error('이 기기에서 AI를 사용할 수 없어 기본 질문을 사용합니다.');
  try{return parseProposal(body,await response.json());}catch{throw bad();}
}
