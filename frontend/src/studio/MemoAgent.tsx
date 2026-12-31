import {useLayoutEffect, useRef, useState} from 'react';
import {BookOpen} from 'lucide-react';
import {editionState} from './plan/evidence';
import {runAgent,type AgentResult} from './visit/agent';
import {answerEligible,referenceAnswer,type Answer} from './visit/answer';
import type {VisitDraft} from './visit/types';
import {Source} from './VisitEvidence';

export function MemoAgent({note,context,draft,choose}:{
  note:string;context:string[];draft:VisitDraft;choose:(question:string,answer:Answer)=>void;
}){
  const button=useRef<HTMLButtonElement>(null);
  const active=useRef<AbortController|null>(null);
  const [busy,setBusy]=useState('');
  const [result,setResult]=useState<AgentResult>();
  const expired='문헌 확인 기한이 지났습니다. 새 판본을 확인하세요.';
  useLayoutEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  useLayoutEffect(()=>{
    if(!result?.review)return;
    if(document.activeElement===button.current)button.current?.scrollIntoView({block:'start'});
    const check=()=>{if(editionState()!=='active')setResult({message:expired});};
    const timer=window.setInterval(check,1000);
    window.addEventListener('focus',check);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',check);};
  },[result]);
  function stop(message:string){
    active.current?.abort();
    active.current=null;
    setBusy('');
    setResult({message});
  }
  async function run(){
    if(active.current)return;
    const controller=new AbortController();
    active.current=controller;
    setBusy('로컬 AI가 원문에서 질문을 찾고 있습니다…');
    setResult(undefined);
    const timer=window.setTimeout(()=>{
      if(active.current===controller)stop('시간이 초과됐습니다. 다시 시도하거나 직접 확인하세요.');
    },30000);
    try {
      const next=await runAgent(note,context,draft.member.age,controller.signal,setBusy);
      if(active.current===controller)setResult(next);
    } catch {
      if(active.current===controller)setResult({message:'로컬 AI나 자료를 확인할 수 없습니다. 직접 입력하거나 아래 문헌 검색을 이용하세요.'});
    } finally {
      clearTimeout(timer);
      if(active.current===controller){active.current=null;setBusy('');}
    }
  }
  const {question,review}=result??{};
  return <aside className="visit-evidence no-print" aria-label="AI 질문과 근거">
    <button type="button" ref={button} onClick={busy?()=>stop('중단했습니다. 입력한 메모는 유지됩니다.'):run}>
      <BookOpen size={16} aria-hidden="true"/> {busy?'AI 검색 중단':result?'AI로 다시 찾기':'AI로 질문과 근거 찾기'}</button>
    {!busy && !result && <small>선택하면 이 메모를 이 컴퓨터의 Qwen3에 보내고 등록된 문헌을 대조합니다.</small>}
    {(busy || result) && <span role="status">{busy || result?.message}</span>}
    {question && <strong>원문 질문 · {question}</strong>}
    {review && question && <>
      <small>검토용 · {review.hits.length}건 · 자료 확인 기한 {review.review_through}</small>
      {review.hits.map((hit,i)=>{
        const answer=answerEligible(draft,note,question) && referenceAnswer(review,hit);
        return <article key={hit.id}>
          <b>{review.hits.length===1?'관련 근거':i===0?'AI가 먼저 고른 근거':'함께 볼 근거'}</b>
          <p>{hit.sentence.split(' [')[0]}</p>
          <small>{hit.population.split(' / ')[0]} · {hit.exclusion.split(' / ')[0]}</small>
          <Source url={hit.url} label={hit.version+' · '+hit.location}/>
          {answer && <button type="button" onClick={()=>{
            if(editionState()!=='active')return stop(expired);
            choose(question,answer);
          }}>질문과 일반 지침을 초안으로</button>}
        </article>;
      })}
      <small>출처 링크는 외부 사이트에서 열립니다. 안내문으로 옮길 수 있는 지침만 버튼이 표시됩니다.</small>
    </>}
  </aside>;
}
