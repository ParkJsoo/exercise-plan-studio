import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, MessageCircleQuestion } from 'lucide-react';
import { localDevice } from './consultationHttp';
import { askReasons, canAskReasons, explainPlan, questionDays, type Context } from './planReasons';
import { applicable, floorLabel } from './repeatConditions';
import { appliedAnswer, type AppliedChange } from './appliedAnswers';
import { planChange, type ChatChange } from './planChange';
import { conversationChange, type Proposal } from './conversationChange';
import { GOAL_LABELS } from './plan/types';
import { seoulDate } from './dates';
import './planReasonChat.css';

type Turn={days:number[]|null;question:string;lines:string[];source:string};
const prompts=['왜 이 요일인가요?', '시간은 어떻게 나눴나요?', '목표가 어떻게 반영됐나요?', '왜 이 운동들인가요?'];

export function PlanReasonChat(context:Context & {today:string;bodyRevision:number;apply:(proposal:Proposal)=>boolean;guidance?:{stop:()=>void;review:()=>void};applied?:AppliedChange;comparisonOpen:boolean;compare:(change:ChatChange)=>boolean}) {
  const {plan,member,session,original,today,applied}=context;
  const [pending,setPending]=useState<ChatChange|'minutes'>();
  const [proposal,setProposal]=useState<Proposal>();
  const [omit,setOmit]=useState<string[]>([]);
  const repeat=pending && pending!=='minutes' && applicable(applied?.repeat,pending.objective)?applied?.repeat:undefined;
  const confirmation=useRef<HTMLDivElement>(null);
  const [text,setText]=useState('');
  const [ai,setAI]=useState(false);
  const [busy,setBusy]=useState(false);
  const [turns,setTurns]=useState<Turn[]>([]);
  const [notice,setNotice]=useState('');
  const request=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null);
  // A restored or undone plan may reuse IDs. Bind replies to the actual inputs.
  useLayoutEffect(()=>{
    setProposal(undefined);
    setTurns([]);
    setPending(undefined);
    setNotice('');
    setBusy(false);
    return ()=>{
      request.current?.abort();
      request.current=null;
    };
  },[plan,member,session,original,today,applied,context.bodyRevision]);
  useLayoutEffect(()=>{if(context.comparisonOpen)setProposal(undefined);},[context.comparisonOpen]);
  useLayoutEffect(()=>{
    const panel=log.current;
    if(panel?.lastElementChild)panel.scrollTop=panel.lastElementChild.getBoundingClientRect().top-panel.getBoundingClientRect().top+panel.scrollTop-8;
  },[turns]);

  useLayoutEffect(()=>{
    // WebKit can scroll the previously focused session between pointer down and up.
    if(!proposal && (!pending || pending==='minutes'))return;
    confirmation.current?.focus({preventScroll:true});
    confirmation.current?.scrollIntoView({block:'nearest'});
  },[pending,proposal]);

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
    const updated=applied && today===seoulDate() && appliedAnswer(applied,question);
    if(updated){
      setPending(undefined);
      setTurns(previous=>[...previous.slice(-9),{question,days:[],lines:updated,source:'적용 전후 비교'}]);
      setText('');
      return;
    }
    const direct=conversationChange(context,question,context.bodyRevision);
    if(direct){
      if(typeof direct==='string'){setNotice(direct);return;}
      if(context.comparisonOpen){setNotice('진행 중인 비교를 마친 뒤 다시 요청해 주세요.');return;}
      setPending(undefined);
      setProposal(direct);
      return;
    }
    const reply=planChange(context,question,today,pending==='minutes');
    setPending(undefined);
    if(reply){
      if(!reply.change && !reply.askMinutes){setNotice(reply.message);return;}
      const turn:Turn={question,source:'변경 요청 · 적용 전',days:[],lines:[reply.message]};
      setTurns(previous=>[...previous.slice(-9),turn]);
      setOmit([]);
      setPending(reply.change??'minutes');
      setText('');
      return;
    }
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

  function openComparison(){
    if(!pending || pending==='minutes' || context.comparisonOpen)return;
    if(today!==seoulDate()){
      setPending(undefined);
      setNotice('날짜가 바뀌었어요. 회차를 확인하고 다시 요청해 주세요.');
      return;
    }
    try {
      const selected=repeat && {
        required:repeat.required.filter(r=>!omit.includes(r.key)),
        floor:omit.includes('floor')?undefined:repeat.floor,
      };
      if(context.compare(selected?{...pending,repeat:selected}:pending))setPending(undefined);
    } catch {
      setNotice('대안을 열지 못했어요. 조건을 확인하고 다시 시도해 주세요.');
    }
  }

  return <details className="plan-reasons no-print" open={!!context.guidance} onToggle={e=>{if(!e.currentTarget.open)cancel();}}>
    <summary><MessageCircleQuestion size={19} aria-hidden="true"/>운동계획 선정 이유 묻기 · 변경 요청<ChevronDown size={18} aria-hidden="true"/></summary>
    <div className="reason-body" tabIndex={-1} role="group" aria-label="운동계획 상담">
      {context.guidance && <div className="consultation-step">
        <strong>운동계획 상담 · {applied?'변경 결과 확인':'선택한 회차 살펴보기'}</strong>
        <p>{GOAL_LABELS[plan.goal]} · {plan.weeks}주 계획{member.daysPerWeek!=null && ' · 주 '+member.daysPerWeek+'회 가능'}
          {member.minutes!=null && ' · 회당 최대 '+member.minutes+'분'}</p>
        <p>{context.comparisonOpen?'열어 둔 비교에서 후보를 확인하거나 계획으로 돌아오세요.':
          '계획을 정한 이유를 묻거나 원하는 변경을 알려 주세요. 이대로 진행하려면 전문가 검토로 넘어가세요.'}</p>
      </div>}
      <p><strong>{session.date || '날짜 미확인'}</strong> · 선택한 회차 기준이에요. 회차나 초안, 회원 정보가 바뀌면 대화가 지워져요.</p>
      {applied && <div className="change-request">
        <strong>초안에 적용한 변경 · 확정본은 별도 관리</strong>
        <p>{applied.facts.difference}</p>
        <p>여기서 다시 변경을 요청하면 지금 초안을 기준으로 비교해요.</p>
      </div>}
      <div role="log" aria-label="운동계획 설명" ref={log}>
        {turns.map(({source,lines,question},i)=><div key={i}>
          <p className="reason-question">{question}</p>
          <strong>{source}</strong>
          {lines.map((line,j)=><p key={j}>{line}</p>)}
        </div>)}
      </div>
      {proposal ? <div ref={confirmation} tabIndex={-1} role="group" aria-label="변경 미리보기" className="change-request">
        <strong>{proposal.option.changed}</strong>
        <p>{session.date} 회차만 변경 · 예상 {proposal.total}</p>
        <div className="button-row">
          <button type="button" className="primary" onClick={()=>{
            if(today!==seoulDate() || context.comparisonOpen){
              setNotice('날짜와 비교 조건을 확인한 뒤 다시 요청해 주세요.');
              setProposal(undefined);
              return;
            }
            if(context.apply(proposal))setText('');
          }}>이대로 적용</button>
          <button type="button" onClick={()=>{setProposal(undefined);setNotice('변경하지 않았어요. 요청을 고쳐 다시 보낼 수 있어요.');}}>요청 취소</button>
        </div>
      </div> : pending ? <div ref={confirmation} tabIndex={-1} className="change-request" role="group" aria-label="변경 요청 확인">
        <strong>{session.date} · {pending==='minutes'?'목표 시간 입력':pending.scope==='week'?'선택한 회차가 속한 주':'선택한 회차만'}</strong>
        {pending!=='minutes' && <p>{context.comparisonOpen?'열어 둔 비교 조건을 보존했어요. 위의 대안 비교를 닫고 다시 시도하세요.':
          '대안을 선택해 적용하기 전까지 계획은 그대로예요.'}</p>}
        {repeat && <fieldset className="repeat-conditions" disabled={context.comparisonOpen}>
          <legend>이번에도 꼭 지킬 조건을 골라 주세요</legend>
          <p>{pending && pending!=='minutes' && pending.objective==='shorten_session'
            ? '새 목표는 '+pending.targetMinutes+'분 이내예요.':'이동량은 지금 일정에서 다시 계산해요.'}{' '}
            체크를 빼면 이번 비교에서만 제외해요.</p>
          {[...repeat.required.map(r=>({key:String(r.key),label:r.must})),
            ...(repeat.floor?[{key:'floor',label:floorLabel(repeat.floor)}]:[])].map(({key,label})=>
            <label key={key} className="check-line"><input type="checkbox" checked={!omit.includes(key)}
              onChange={e=>setOmit(e.target.checked?omit.filter(k=>k!==key):[...omit,key])}/>{label}</label>)}
        </fieldset>}
        {applied?.repeat && pending!=='minutes' && !repeat &&
          <p>변경 종류가 달라서 이전 비교 조건은 가져오지 않아요.</p>}
        <div className="button-row">
          {pending!=='minutes' && <button type="button" className="primary" disabled={context.comparisonOpen}
            onClick={openComparison}>{repeat
              ? omit.length===repeat.required.length+Number(!!repeat.floor)?'이전 조건 없이 비교':'선택한 조건으로 비교'
              :'대안 비교 열기'}</button>}
          <button type="button" onClick={()=>{
            setPending(undefined);
            setNotice('요청을 취소했어요. 계획은 그대로예요.');
          }}>요청 취소</button>
        </div>
      </div> : <div className="reason-prompts">{[...(applied?['적용 후 뭐가 달라졌어?',...(applied.repeat?['다시 쓸 조건은?']:[]),'양보한 점은?','주간 합계는?']:[]),...prompts,'운동 시간을 줄여 줘'].map(prompt=>
        <button type="button" key={prompt} disabled={busy || !!text.trim()} onClick={()=>{setText(prompt);void submit(prompt);}}>{prompt}</button>)}
      </div>}
      {!pending && !turns.length && <p>“걷기를 바꿔 줘”, “유산소를 3분 늘려 줘”, “주간 일정을 바꿔 줘”처럼 요청할 수 있어요.</p>}
      {localDevice() && <label className="check-line"><input type="checkbox" checked={ai}
        onChange={e=>{cancel();setAI(e.target.checked);}}/>이 기기의 AI로 설명 고르기</label>}
      {ai && <p>설명 질문만 로컬 AI에 보내요. 이름이나 건강 정보는 빼 주세요. 숫자가 든 질문과 인식한 변경 요청은 여기서 처리해요.</p>}
      <form onSubmit={e=>{e.preventDefault();void submit(text);}}>
        <input type="text" aria-label="운동계획 질문" autoComplete="off" maxLength={160} placeholder={pending==='minutes'?'예) 15분':'예) 15분으로 줄여 줘'}
          value={text} readOnly={busy} onChange={e=>{setProposal(undefined);setText(e.target.value);setNotice('');if(pending!=='minutes')setPending(undefined);}}/>
        {busy ? <button key="cancel" type="button" onClick={cancel}>취소</button> :
          <button key="send" className="primary" type="submit" disabled={!!proposal || !text.trim()}>묻기</button>}
      </form>
      <p role="status">{busy?'질문에 맞는 설명을 고르고 있어요.':notice}</p>
      {context.guidance && !context.comparisonOpen && <div className="button-row">
        <button type="button" disabled={busy || !!pending || !!text.trim()} onClick={context.guidance.review}>전문가 검토로 이동</button>
        <button type="button" onClick={context.guidance.stop}>상담 안내 끄기</button>
      </div>}
      {turns.length>0 && <button type="button" disabled={busy} onClick={()=>{setTurns([]);setNotice('');setProposal(undefined);setPending(undefined);setText('');}}>대화 지우기</button>}
    </div>
  </details>;
}
