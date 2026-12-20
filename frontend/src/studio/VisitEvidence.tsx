import {useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref} from 'react';
import {privateInterview} from './visit/transcript';
import {guidelineQuestion, referenceAnswer, type Answer} from './visit/answer';
import type {Review} from '../../../tools/retrieval.mjs';

function Source({url,label}:{url:string;label:string}){
  return /^https:\/\//i.test(url)
    ? <a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{label} ↗</a>
    : null;
}

export type EvidenceRecovery = {onEmpty:(allowSearch:boolean)=>string|undefined};

type Preview = {reply?:Answer;writing:boolean;contextLine:string;replaceCheck:boolean;choose:(answer:Answer)=>void};

export function AnswerCard({answer,preview}:{answer?:Answer;preview?:Preview}){
  if(!answer || !preview) return null;
  return <section className="answer-card" aria-label="답변 미리보기">
    <strong>{answer.reference?'일반 지침 · '+answer.reference.author:'답변 예시'} · 설명 안내용</strong>
    <p>{preview.contextLine && preview.contextLine+' '}{answer.summary}</p>
    <b>먼저 확인할 내용</b>
    <p>{answer.check}</p>
    <small>{preview.writing?'가져오면 진행 중인 AI 작성을 중단합니다. ':''}{preview.replaceCheck?'현재 확인 문구를 위 내용으로 바꿉니다. ':''}상황과 맞지 않으면 직접 작성하세요.</small>
    <button type="button" onClick={()=>preview.choose(answer)}>답변과 확인 방법 가져오기</button>
  </section>;
}

// Remount on any edit. Only an explicit choice can leave this panel.
export function VisitEvidence({question,context,preview,ref,onSearch}:{
  question:string;context:string[];preview?:Preview;ref?:Ref<EvidenceRecovery>;onSearch:()=>void;
}){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const lookup=useRef<HTMLButtonElement>(null);
  const status=useRef<HTMLParagraphElement>(null);
  const manual=useRef(false);
  const [result,setResult]=useState<Review>();
  const active=useRef<AbortController|null>(null);
  useEffect(()=>()=>{active.current?.abort();active.current=null;},[]);
  useLayoutEffect(()=>{
    const button=lookup.current;
    const focused=document.activeElement;
    if(!result?.hits.length || !button || !focused) return;
    if(manual.current && focused===button){
      status.current?.focus({preventScroll:true});
      status.current?.scrollIntoView({block:'start'});
    } else if(button.closest('.memo-preview')?.contains(focused) &&
      (button.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING)){
      // Results inserted above the next control must not push it out of view.
      focused.scrollIntoView({block:'nearest'});
    }
  },[result]);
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
  async function search(byUser=false){
    if(active.current) return;
    manual.current=byUser;
    if(byUser) lookup.current?.focus({preventScroll:true});
    onSearch();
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
  // Respond once to this completion, never on a later render or retry of a
  // cancelled search. A lookup fetches the catalogue, never the visitor's note.
  useImperativeHandle(ref,()=>({
    onEmpty(allowSearch){
      if(!preview || privateInterview(question)) return;
      if(preview.reply) return '답변 예시와 확인 방법을 원문과 대조하세요.';
      if(!result && !busy && !message){
        if(!allowSearch || !guidelineQuestion(question)) return;
        void search();
      }
      return '문헌 검토에서 검색 상태와 근거를 확인하세요.';
    },
  }));
  if(!question.trim() || privateInterview(question)) return null;
  return <aside className="visit-evidence" aria-label="문헌 검토">
    <div><strong>문헌 근거</strong><small>검토용 · 전달 제외</small></div>
    <p>{question}</p>
    <button ref={lookup} type="button" onClick={busy?stop:()=>search(true)}>{busy?'검색 중단':result?'근거 다시 찾기':'이 질문의 근거 찾기'}</button>
    <p role="status" ref={status} tabIndex={-1}>{busy?'등록된 문헌을 확인하고 있습니다…':
      message || result?.message || '브라우저에서 일반 지침과 연구 결과를 찾습니다. 개인의 운동 허가는 별도 확인하세요.'}</p>
    {result?.hits.map(hit=><article key={hit.id}>
      <strong>{hit.sentence}</strong>
      <p>{hit.population.split(' / ')[0]}</p>
      <p>{hit.exclusion.split(' / ')[0]}</p>
      <Source url={hit.url} label={hit.version+' · '+hit.location}/>
      {preview && <AnswerCard answer={referenceAnswer(result,hit)} preview={preview}/>}
    </article>)}
    {result?.conflict && <Source url={result.conflict.url}
      label={result.conflict.version+' · '+result.conflict.locations.join(' / ')}/>}
    {!!result?.hits.length && <small>자료 재확인 기한 {result.review_through} · 출처는 외부 사이트에서 열립니다.</small>}
  </aside>;
}
