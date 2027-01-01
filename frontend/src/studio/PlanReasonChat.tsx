import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, MessageCircleQuestion } from 'lucide-react';
import { localDevice } from './consultationHttp';
import { askReasons, canAskReasons, explainPlan, holdReason, questionDays, type Context } from './planReasons';
import './planReasonChat.css';

type Turn={days:number[]|null;question:string;lines:string[];source:string};
const prompts=['왜 이 요일인가요?', '시간은 어떻게 나눴나요?', '목표가 어떻게 반영됐나요?', '왜 이 운동들인가요?'];

export function PlanReasonChat(context:Context) {
  const {plan,member,session,original}=context;
  const [text,setText]=useState('');
  const [ai,setAI]=useState(false);
  const [busy,setBusy]=useState(false);
  const [turns,setTurns]=useState<Turn[]>([]);
  const [notice,setNotice]=useState('');
  const request=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null);
  // A restored or undone plan may reuse IDs. Bind replies to the actual inputs.
  useLayoutEffect(()=>{
    setTurns([]);
    setNotice('');
    setBusy(false);
    return ()=>{
      request.current?.abort();
      request.current=null;
    };
  },[plan,member,session,original]);
  useLayoutEffect(()=>{
    const panel=log.current;
    if(panel?.lastElementChild)panel.scrollTop=panel.lastElementChild.getBoundingClientRect().top-panel.getBoundingClientRect().top+panel.scrollTop-8;
  },[turns]);

  function cancel(){
    if(!request.current)return;
    request.current.abort();
    request.current=null;
    setBusy(false);
    setNotice('질문을 그대로 두었어요. 다시 보내거나 AI를 끄고 확인하세요.');
  }

  async function submit(input:string){
    const question=input.trim();
    if(!question || request.current)return;
    setNotice('');
    const hold=holdReason(question);
    if(hold){setNotice(hold);return;}
    let source='초안 대조';
    let order:Awaited<ReturnType<typeof askReasons>>=[];
    let retry=false;
    const days=questionDays(question,turns.at(-1)?.days);
    if(days && ai && canAskReasons(question)){
      const controller=new AbortController();
      request.current=controller;
      setBusy(true);
      const timeout=window.setTimeout(()=>controller.abort(),11000);
      try {
        order=await askReasons(question,controller.signal);
        controller.signal.throwIfAborted();
        source=order.length?'로컬 AI · 초안 대조':'AI 주제 미확인 · 초안 대조';
      } catch {
        source='AI 응답 없음 · 초안 대조';
        retry=true;
      } finally {
        clearTimeout(timeout);
      }
      if(request.current!==controller)return;
      request.current=null;
      setBusy(false);
    }
    const lines=explainPlan(context,question,order,days);
    setTurns(previous=>[...previous.slice(-9),{question,days,lines,source}]);
    if(!retry)setText('');
    else setNotice('질문을 다시 보내거나 AI를 끄고 이어가세요.');
  }

  return <details className="plan-reasons no-print" onToggle={e=>{if(!e.currentTarget.open)cancel();}}>
    <summary><MessageCircleQuestion size={19} aria-hidden="true"/>운동계획 선정 이유 묻기<ChevronDown size={18} aria-hidden="true"/></summary>
    <div className="reason-body">
      <p><strong>{session.date || '날짜 미확인'}</strong> · 선택한 회차 기준이에요. 회차나 초안, 회원 정보가 바뀌면 대화가 지워져요.</p>
      <div role="log" aria-label="운동계획 설명" ref={log}>
        {turns.map(({source,lines,question},i)=><div key={i}>
          <p className="reason-question">{question}</p>
          <strong>{source}</strong>
          {lines.map((line,j)=><p key={j}>{line}</p>)}
        </div>)}
      </div>
      <div className="reason-prompts">{prompts.map(prompt=>
        <button type="button" key={prompt} disabled={busy || !!text.trim()} onClick={()=>{setText(prompt);void submit(prompt);}}>{prompt}</button>)}
      </div>
      {localDevice() && <label className="check-line"><input type="checkbox" checked={ai}
        onChange={e=>{cancel();setAI(e.target.checked);}}/>이 기기의 AI로 설명 고르기</label>}
      {ai && <p>현재 질문만 로컬 AI에 보내요. 이름이나 건강 정보는 빼 주세요. 숫자가 든 질문은 여기서 바로 답해요.</p>}
      <form onSubmit={e=>{e.preventDefault();void submit(text);}}>
        <input type="text" aria-label="운동계획 질문" autoComplete="off" maxLength={160} placeholder="왜 이날 걷기가 있나요?"
          value={text} readOnly={busy} onChange={e=>{setText(e.target.value);setNotice('');}}/>
        {busy ? <button key="cancel" type="button" onClick={cancel}>취소</button> :
          <button key="send" className="primary" type="submit" disabled={!text.trim()}>묻기</button>}
      </form>
      <p role="status">{busy?'질문에 맞는 설명을 고르고 있어요.':notice}</p>
      {turns.length>0 && <button type="button" disabled={busy} onClick={()=>{setTurns([]);setNotice('');}}>대화 지우기</button>}
    </div>
  </details>;
}
