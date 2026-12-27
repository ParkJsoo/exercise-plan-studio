import { BookOpen } from 'lucide-react';
import type { VisitDraft } from './visit/types';
import { generalQuestion, lookupContext } from './visit/questionLookup';
import { catalogueDigest, edition } from './plan/references';
import { editionState } from './plan/evidence';
import './visitChecks.css';
import {useEffect, useRef, useState} from 'react';
import {privateInterview} from './visit/transcript';
import {practicalAnswer, referenceAnswer, type Answer} from './visit/answer';
import type {Review} from '../../../tools/retrieval.mjs';

function Source({url,label}:{url:string;label:string}){
  return /^https:\/\//i.test(url)
    ? <a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{label} ↗</a>
    : null;
}

type Preview = {contextLine:string;replaceCheck:boolean;choose:(answer:Answer)=>void};

function AnswerCard({answer,preview}:{answer?:Answer;preview?:Preview}){
  if(!answer || !preview) return null;
  return <section className="answer-card" aria-label="답변 미리보기">
    <strong>{answer.reference?'일반 지침 · '+answer.reference.author:'답변 예시'} · 설명 안내용</strong>
    <p>{preview.contextLine && preview.contextLine+' '}{answer.summary}</p>
    <b>먼저 확인할 내용</b>
    <p>{answer.check}</p>
    <small>{preview.replaceCheck?'현재 확인 문구를 위 내용으로 바꿉니다. ':''}상황과 맞지 않으면 직접 작성하세요.</small>
    <button type="button" onClick={()=>preview.choose(answer)}>답변과 확인 방법 가져오기</button>
  </section>;
}

export function QuestionEvidence({draft,question,ageBand,notes}:{
  draft:VisitDraft;question:string;ageBand:string;notes:string[];
}){
  const query=question.trim();
  if(!query || query.length>400 || /[\r\n]|[?？].*[?？]/.test(query) ||
    !(generalQuestion(query) || /[?？]$/.test(query) && /몇\s*(분|회|세트|일)|주당|며칠|빈도|효과|기준/.test(query) &&
      /운동|활동|걷기|근력|유산소|근육|근비대|강도|상담/.test(query)))return null;
  const context=lookupContext(draft,ageBand,notes);
  if(!context)return generalQuestion(query)?<p className="visit-check-note">개인 조건과 제한을 먼저 직접 확인하세요.</p>:null;
  return <VisitEvidence key={JSON.stringify([query,context])} question={query} context={context} inline age={draft.member.age}/>;
}

// The engine consults the full source table, including population bounds and
// URLs. Compare its contents as well as the claimed registry version.
async function currentCatalogue(data:unknown){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(hash,v=>v.toString(16).padStart(2,'0')).join('')===catalogueDigest;
}

// Remount on any edit. Only an explicit choice can leave this panel.
export function VisitEvidence({question,context,preview,inline=false,age=null}:{
  question:string;context:string[];preview?:Preview;inline?:boolean;age?:number|null;
}){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [result,setResult]=useState<Review>();
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  useEffect(()=>{
    if(!result?.review_through) return;
    const handle=window.setInterval(()=>{
      const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
      if(today<edition.registry || today>result.review_through!){
        setResult(undefined);
        setMessage('자료 확인 기한이 지났습니다. 새 판본을 확인하세요.');
      }
    },1000);
    return ()=>window.clearInterval(handle);
  },[result]);
  function stop(){
    active.current?.abort();
    active.current=null;
    setBusy(false);
    setMessage('검색을 중단했습니다. 입력은 유지됩니다.');
  }
  async function search(){
    if(active.current) return;
    const controller=new AbortController();
    active.current=controller;
    setBusy(true);
    setResult(undefined);
    setMessage('');
    const timeout=setTimeout(()=>{
      if(active.current!==controller)return;
      stop();
      setMessage('검색 시간이 초과됐습니다. 다시 찾거나 직접 확인하세요.');
    },10000);
    try {
      // The only request is for the same catalogue for every question.
      const [response,engine]=await Promise.all([
        fetch('/api/v1/consultation/library',{signal:controller.signal,redirect:'error',cache:'no-store',credentials:'omit'}),
        import('../../../tools/retrieval.mjs'),
      ]);
      if(!response.ok) throw Error();
      const library=await response.json();
      if(active.current!==controller || controller.signal.aborted) throw Error();
      const valid=await currentCatalogue(library);
      if(active.current!==controller || controller.signal.aborted)return;
      if(!valid){
        setMessage('자료가 등록된 판본과 일치하지 않습니다. 출처를 직접 확인하세요.');
        return;
      }
      const review=engine.reviewQuestion(library,question.trim(),context,undefined,age);
      if(editionState()!=='active' && review.status==='answer')throw Error();
      setResult(review);
    } catch {
      if(active.current===controller) setMessage('문헌 자료를 불러오지 못했습니다. 다시 검색하거나 직접 작성하세요.');
    } finally {
      clearTimeout(timeout);
      if(active.current===controller){active.current=null;setBusy(false);}
    }
  }
  if(!question.trim() || privateInterview(question)) return null;
  const expanded=!!(busy || message || result);
  function toggle(){
    if(busy)stop();
    else if(expanded){setResult(undefined);setMessage('');}
    else void search();
  }
  return <>
    {preview && <AnswerCard answer={practicalAnswer(question,context[0])} preview={preview}/>}
    {inline && <button type="button" className="question-lookup" aria-expanded={expanded} onClick={toggle}>
      <BookOpen size={17} aria-hidden="true"/>{busy?'검색 중단':expanded?'근거 닫기':'질문 근거 찾기'}</button>}
    {(!inline || expanded) && <aside className="visit-evidence no-print" aria-label="문헌 검토">
    <div><strong>문헌 근거</strong><small>검토용 · 전달 제외</small></div>
    <p>{question}</p>
    {!inline && <button type="button" onClick={busy?stop:search}>{busy?'검색 중단':result?'근거 다시 찾기':'이 질문의 근거 찾기'}</button>}
    <p role="status">{busy?'등록된 문헌을 확인하고 있습니다…':
      message || result?.message || '브라우저에서 일반 지침과 연구 결과를 찾습니다. 개인의 운동 허가는 별도 확인하세요.'}</p>
    {result?.hits.map(hit=><article key={hit.id}>
      <strong>{inline?hit.sentence.split(' [')[0]:hit.sentence}</strong>
      <p>{hit.population.split(' / ')[0]}</p>
      <p>{hit.exclusion.split(' / ')[0]}</p>
      <Source url={hit.url} label={hit.version+' · '+hit.location}/>
      {preview && <AnswerCard answer={referenceAnswer(result,hit)} preview={preview}/>}
    </article>)}
    {result?.conflict && <Source url={result.conflict.url}
      label={result.conflict.version+' · '+result.conflict.locations.join(' / ')}/>}
    {!!result?.hits.length && <small>자료 재확인 기한 {result.review_through} · 출처는 외부 사이트에서 열립니다.</small>}
    {inline && message && <button type="button" onClick={search}>근거 다시 찾기</button>}
  </aside>}</>;
}
