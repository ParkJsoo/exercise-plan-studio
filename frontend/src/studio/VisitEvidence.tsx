import {useEffect, useRef, useState} from 'react';
import {privateInterview} from './visit/transcript';
import type {Review} from '../../../tools/retrieval.mjs';

function Source({url,label}:{url:string;label:string}){
  return /^https:\/\//i.test(url)
    ? <a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{label} ↗</a>
    : null;
}

// Remount on any edit. Never attach reference material to a VisitDraft.
export function VisitEvidence({question,context}:{question:string;context:string[]}){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [result,setResult]=useState<Review>();
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  useEffect(()=>{
    if(!result?.review_through) return;
    const handle=window.setInterval(()=>{
      const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
      if(today>result.review_through!){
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
    const timeout=setTimeout(()=>controller.abort(),10000);
    try {
      // The only request is for the same catalogue for every question.
      const [response,engine]=await Promise.all([
        fetch('/api/v1/consultation/library',{signal:controller.signal,redirect:'error',cache:'no-store',credentials:'omit'}),
        import('../../../tools/retrieval.mjs'),
      ]);
      if(!response.ok) throw Error();
      const library=await response.json();
      if(active.current!==controller || controller.signal.aborted) throw Error();
      const review=engine.reviewQuestion(library,question.trim(),context);
      setResult(review);
    } catch {
      if(active.current===controller) setMessage('문헌 자료를 불러오지 못했습니다. 다시 검색하거나 직접 작성하세요.');
    } finally {
      clearTimeout(timeout);
      if(active.current===controller){active.current=null;setBusy(false);}
    }
  }
  if(!question.trim() || privateInterview(question)) return null;
  return <aside className="visit-evidence" aria-label="문헌 검토">
    <div><strong>문헌 근거</strong><small>검토용 · 전달 제외</small></div>
    <p>{question}</p>
    <button type="button" onClick={busy?stop:search}>{busy?'검색 중단':result?'근거 다시 찾기':'이 질문의 근거 찾기'}</button>
    <p role="status">{busy?'등록된 문헌을 확인하고 있습니다…':
      message || result?.message || '브라우저에서 일반 지침과 연구 결과를 찾습니다. 개인의 운동 허가는 별도 확인하세요.'}</p>
    {result?.hits.map(hit=><article key={hit.id}>
      <strong>{hit.sentence}</strong>
      <p>{hit.population.split(' / ')[0]}</p>
      <p>{hit.exclusion.split(' / ')[0]}</p>
      <Source url={hit.url} label={hit.version+' · '+hit.location}/>
    </article>)}
    {result?.conflict && <Source url={result.conflict.url}
      label={result.conflict.version+' · '+result.conflict.locations.join(' / ')}/>}
    {!!result?.hits.length && <small>자료 재확인 기한 {result.review_through} · 출처는 외부 사이트에서 열립니다.</small>}
  </aside>;
}
