import { useLayoutEffect, useRef, useState } from 'react';
import { askNext, localDevice, nextRequest } from './visit/interview/client';
import { matchesToken, reduceInterview, type InterviewEvent } from './visit/interview/session';
import { decideNext } from './visit/interview/policy';
import type { InterviewSession, Proposal } from './visit/interview/types';

const deadline=2000;
const timeoutText='2초가 지나 기본 질문을 사용합니다.';
type Job={controller:AbortController;timer:number};

export function useInterviewAI(s:InterviewSession, save:(s:InterviewSession)=>void, active:boolean, alias:string){
  const [enabled,setEnabled]=useState(false);
  const [notice,setNotice]=useState('');
  const [mode,setMode]=useState<'idle'|'waiting'|'retry'>('idle');
  const [retryable,setRetryable]=useState(false);
  const pending=useRef<Job|null>(null);
  const alternate=useRef<Proposal|null>(null);
  const latest=useRef(s);
  useLayoutEffect(()=>{latest.current=s;},[s]);
  const local=localDevice();

  function clear(){
    const j=pending.current;
    if(!j)return;
    pending.current=null;
    window.clearTimeout(j.timer);
    j.controller.abort();
  }
  function cancel(){
    if(!pending.current)return;
    clear();
    save(reduceInterview(latest.current,{type:'cancel'}));
    setRetryable(true);setNotice('');setMode('idle');
  }
  useLayoutEffect(()=>{
    if(!active)cancel();
  },[active]);
  useLayoutEffect(()=>{
    const hide=()=>{if(document.hidden)cancel();};
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',cancel);
    return ()=>{
      clear();
      document.removeEventListener('visibilitychange',hide);
      window.removeEventListener('pagehide',cancel);
    };
  },[]);

  function start(state:InterviewSession,retry:boolean,at:number){
    const body=nextRequest(state);
    const name=alias.normalize('NFKC').replace(/\s/g,'').toLowerCase();
    if(!body || !local || (name && body.latest.text.normalize('NFKC').replace(/\s/g,'').toLowerCase().includes(name))){
      if(state.next.kind==='ask')setNotice('이 답변은 AI에 보내지 않고 기본 질문을 사용합니다.');
      save(state);return;
    }
    const requested=reduceInterview(state,{type:'request'});
    const controller=new AbortController();
    const job:Job={controller,timer:window.setTimeout(()=>finish(undefined,timeoutText),Math.max(0,deadline-(performance.now()-at)))};
    pending.current=job;
    save(requested);
    setMode(retry?'retry':'waiting');setNotice('');setRetryable(false);
    function finish(proposal?:Proposal,problem=''){
      if(pending.current!==job)return;
      if(document.hidden || !matchesToken(latest.current.token,requested.token)){cancel();return;}
      clear();setMode('idle');
      if(performance.now()-at>=deadline){problem=timeoutText;proposal=undefined;}
      if(!proposal){
        setNotice(problem);setRetryable(true);
        save(reduceInterview(requested,{type:'cancel'}));return;
      }
      const accepted=reduceInterview(requested,{type:'proposal',token:requested.token,proposal});
      if(retry){
        // A question already visible may be in the middle of being read aloud.
        if(accepted.next.kind==='ask' && accepted.next.model && requested.next.kind==='ask' &&
           accepted.next.topic!==requested.next.topic){
          alternate.current=proposal;
          setNotice('다른 추천이 있습니다. ‘다른 질문’에서 확인하세요.');
        }else setNotice('다시 대조했습니다. 지금 질문을 유지합니다.');
        save({...accepted,next:requested.next});
      }else save(accepted);
    }
    void askNext(body,controller.signal).then(result=>finish(result),e=>finish(undefined,e.message));
  }

  function dispatch(event:InterviewEvent){
    const at=performance.now();
    clear();setMode('idle');setNotice('');setRetryable(false);
    const next=reduceInterview(s,event);
    if(event.type==='other' && alternate.current)next.next=decideNext(next,alternate.current);
    alternate.current=null;
    if(event.type==='submit' && enabled && active && !document.hidden && next!==s)start(next,false,at);
    else save(next);
    return next;
  }
  return {local,enabled,notice,mode,dispatch,cancel,
    toggle:(value:boolean)=>{cancel();alternate.current=null;setEnabled(value);setNotice('');},
    retry:enabled && retryable && active && mode==='idle'?()=>start(s,true,performance.now()):null};
}
