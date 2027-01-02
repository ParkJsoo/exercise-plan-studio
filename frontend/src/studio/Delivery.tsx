import { Button } from '../components/Controls';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { handout, type Handout } from './handout';
import { verified } from './weekCheck';
import type { Week } from './week';

import { useField, type Stage } from '../sessionStore';

function Download({w,copy,stop}:{w:Week;copy:Handout;stop:RefObject<(()=>void)|null>}) {
  const [status,set]=useState<'idle'|'working'|'error'|'ready'>('idle');
  const active=useRef<Worker|null>(null);
  const timeout=useRef<number>(undefined);
  const url=useRef('');
  function clear() {
    clearTimeout(timeout.current);
    active.current?.terminate();
    active.current=null;
    if(url.current) URL.revokeObjectURL(url.current);
    url.current='';
  }
  function cancel() {clear();set('idle');}
  useLayoutEffect(()=>{
    stop.current=cancel;
    return ()=>{stop.current=null;clear();};
  },[stop]);
  function build() {
    if(active.current||url.current||!verified(w.input,w.settings,w)) return;
    set('working');
    try {
      const worker=new Worker(new URL('./handout.worker.ts',import.meta.url),{type:'module'});
      active.current=worker;
      const fail=()=>{if(active.current===worker){clear();set('error');}};
      timeout.current=window.setTimeout(fail,30000);
      worker.onerror=fail;
      worker.onmessage=({data})=>{
        if(active.current!==worker) return;
        clearTimeout(timeout.current);
        if(!(data instanceof Uint8Array)||!verified(w.input,w.settings,w)) return fail();
        try {
          url.current=URL.createObjectURL(new Blob([new Uint8Array(data)],{type:'application/pdf'}));
          worker.terminate();active.current=null;set('ready');
        } catch {fail();}
      };
      worker.postMessage(copy);
    } catch {clear();set('error');}
  }
  return <div className="ready">
    <strong>{copy.summary}</strong>
    <p>PDF에는 적용한 일정과 방법, 주의사항과 재평가 기준만 담아요. 인쇄는 내려받은 파일에서 해 주세요. 종료해도 내려받은 파일은 남아요. 변경 전 파일은 폐기하세요.</p>
    {status==='ready'?<a className="download" href={url.current} download={'첫주-적용'+copy.edition+'판.pdf'}>적용한 PDF 내려받기</a>:
      status==='working'?<Button onClick={cancel}>PDF 준비 취소</Button>:
      <Button variant="primary" onClick={build}>{status==='error'?'PDF 다시 준비':'PDF 준비하기'}</Button>}
    {status==='error' && <p role="alert">PDF를 만들지 못했어요. 로컬 서버 연결을 확인하고 다시 시도하세요.</p>}
  </div>;
}

type Props={w:Week;edition:number;updates:string[];stop:RefObject<(()=>void)|null>};
export function Delivery({w,edition,updates,stop}:Props) {
  const [session,setSession]=useField('delivery');
  const {stage,skipped,message}=session;
  const set=(stage:Stage)=>setSession(old=>({...old,stage}));
  const heading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{heading.current?.focus();},[stage,message]);
  const x=w.sessions[0], first=x.blocks[0], lift=!!first;
  const copy=handout(w,edition,updates);
  const resistance=w.sessions.flatMap(day=>day.blocks)[0];
  const next=stage==='first' && resistance?'effort':
    (stage==='first'||stage==='effort') && w.walking?'walk':
    stage==='stop'?'review':'stop';
  const questions={
    first:[x.day+'요일, 시작하기 전에 무엇을 확인하고 어떻게 몸을 풀 건가요?',
      lift?'바닥과 도구 고정을 확인하고 제자리 걷기부터 해요':'평지와 짐을 확인하고 편하게 걷기부터 해요',
      lift?'바로 '+first.move+'부터 시작해요':'처음부터 빠르게 걸어요'],
    effort:resistance?[resistance.move+' 중 자세가 흔들리거나 몇 번 더 할 여유만 남으면요?',
      '횟수를 덜 채워도 멈추고 충분히 쉬어요',resistance.reps+'회씩 끝내고 나서 쉬어요']:null,
    walk:['걷다가 몇 마디마다 숨을 골라야 한다면요?','속도를 낮추고 평소와 다른 숨참이면 즉시 멈춰요','정한 속도를 끝까지 유지해요'],
    stop:['운동 중 눈앞이 캄캄했다 바로 나아지면 다음 걷기는 어떻게 할까요?',
      '즉시 멈추고 신속히 진료받아요. 재개 범위를 확인할 때까지 걷기도 쉬어요','나아졌으니 다음 날엔 가볍게 걸어요'],
  };
  const q=stage==='first'||stage==='effort'||stage==='walk'||stage==='stop'?questions[stage]:null;
  function answer(ok:boolean) {
    if(ok) {set(next);return;}
    setSession({...session,retry:true,stage:'hold',
      message:stage==='effort'&&resistance?resistance.reps+'회는 상한이에요. 약 3회 더 할 여유를 남기세요. 자세가 흔들리면 더 일찍 멈추세요.':q![1]});
  }
  return <div className="delivery">
    <h3 ref={heading} tabIndex={-1}>적용 {edition}판 · {stage==='delivered'?'화면 전달 완료':'내 말로 되짚기'}</h3>
    {q && <>
      <p>먼저 소리 내어 본인 말로 답한 다음, 말한 내용과 가까운 쪽을 고르세요. 음성은 수집하지 않아요.</p>
      <strong>{q[0]}</strong>
      <div className="answers">{(stage==='effort'?[2,1]:[1,2]).map(i=>
        <Button key={q[i]} onClick={()=>answer(i===1)}>{q[i]}</Button>)}</div>
      <Button onClick={()=>session.retry?set('hold'):setSession({...session,stage:'skip',skipped:true})}>{session.retry?'다시 답하지 않기':'이해 확인 건너뛰기'}</Button>
    </>}
    {stage==='hold' && <>
      <p role="alert">전달과 출력 보류 · {message||'앞서 확인한 오해를 먼저 풀어야 해요.'}</p>
      <Button onClick={()=>setSession({...session,stage:'first',message:'',skipped:false})}>처음부터 다시 답하기</Button>
    </>}
    {['review','skip','delivered'].includes(stage) && <>
      <p>{skipped?'이해 확인 미실시':'첫 행동·강도·중단 기준 응답 대조 완료'} · 본인 응답이며 운동 허가가 아니에요.</p>
      {stage==='delivered'?<Download {...{w,copy,stop}}/>:<>
        <Button variant="primary" onClick={()=>{
          if(!verified(w.input,w.settings,w)||session.edition!==edition||(session.retry&&skipped)) return;
          // Keep re-checks mandatory on subsequent editions after any unsafe answer.
          set('delivered');
        }}>이 판으로 전달받기</Button>
      </>}
    </>}
  </div>;
}
