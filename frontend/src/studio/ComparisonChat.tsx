import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MessageCircleQuestion } from 'lucide-react';
import { askComparison, comparisonAnswer, comparisonFacts, comparisonWarning, type Focus } from './comparisonAnswers';
import { localDevice } from './consultationHttp';
import { canAskLocal } from './bodyAdvice';
import type { Alternative, Member, Plan } from './plan/types';
import './planReasonChat.css';

type Turn=ReturnType<typeof comparisonAnswer> & {question:string;source:string};
type Props={member:Member;plan:Plan;option:Alternative;index:number};
const prompts=['장단점은?', '유지되는 건?', '주간 합계는?', '원래대로 하면?'];

function ComparisonChat({member,plan,option,index}:Props){
  const [ai,setAI]=useState(false);
  const [text,setText]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [turns,setTurns]=useState<Turn[]>([]);
  const request=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null);
  const facts=useMemo(()=>comparisonFacts(plan,option,member),[plan,option,member]);
  useLayoutEffect(()=>{
    log.current?.closest('.comparison-chat')?.scrollIntoView({block:'nearest'});
    setTurns([]);setNotice('');setBusy(false);
    return ()=>{request.current?.abort();request.current=null;};
  },[plan,member,option.plan]);
  useLayoutEffect(()=>{
    const panel=log.current;
    if(panel?.lastElementChild)panel.scrollTop=panel.lastElementChild.getBoundingClientRect().top-panel.getBoundingClientRect().top+panel.scrollTop-8;
  },[turns]);
  function cancel(){
    if(!request.current)return;
    request.current.abort();
    request.current=null;
    setBusy(false);
    setNotice('질문은 그대로 두었어요. 다시 보내거나 AI를 끄고 확인하세요.');
  }
  async function submit(input:string){
    const question=input.trim();
    if(!question || request.current)return;
    const warning=comparisonWarning(question);
    setNotice(warning??'');
    if(warning)return;
    let topics:Focus[]=[];
    let source='비교표 대조';
    let failed=false;
    if(ai && !/세트|반복/.test(question.replace(/\s/g,'')) && canAskLocal(question,'unknown')){
      const controller=new AbortController();
      request.current=controller;
      setBusy(true);
      const timer=window.setTimeout(()=>controller.abort(),11000);
      try{
        topics=await askComparison(question,controller.signal);
        controller.signal.throwIfAborted();
        source=topics.length?'로컬 AI · 비교표 대조':'AI 주제 미확인 · 비교표 대조';
      }catch{
        failed=true;
        source='AI 응답 없음 · 비교표 대조';
      }finally{clearTimeout(timer);}
      if(request.current!==controller)return;
      request.current=null;
      setBusy(false);
    }
    const answer=comparisonAnswer(facts,question,topics,turns.at(-1)?.focus);
    setTurns(old=>[...old.slice(-7),{question,source,...answer}]);
    if(!failed)setText('');
    else setNotice('질문을 다시 보내거나 AI를 끄고 이어가세요.');
  }

  return <div className="reason-body" id={'comparison-chat-'+index}>
    <p><strong>현재 계획 → 이 대안</strong> · 적용 전 비교예요. 대화를 닫거나 비교 대상이 바뀌면 대화가 지워져요.</p>
    <div role="log" aria-label="대안 설명 대화" ref={log}>
      <div><strong>달라지는 점</strong><p>{facts.difference}</p></div>
      {turns.map(({question,source,lines},i)=><div key={i}>
        <p className="reason-question">{question}</p>
        <small>{source}</small>
        {lines.map(({label,text})=><p key={label}><strong>{label}</strong><br/>{text}</p>)}
      </div>)}
    </div>
    <div className="reason-prompts">{prompts.map(prompt=><button type="button" key={prompt}
      disabled={busy || !!text.trim()} onClick={()=>{setText(prompt);void submit(prompt);}}>{prompt}</button>)}</div>
    {localDevice() && <label className="check-line"><input type="checkbox" checked={ai}
      onChange={e=>{cancel();setAI(e.target.checked);}}/>이 기기의 AI로 비교 설명 고르기</label>}
    {ai && <p>현재 질문만 로컬 AI에 보내요. 이름과 건강 정보는 빼 주세요. 숫자가 든 질문은 여기서 처리해요.</p>}
    <form onSubmit={e=>{e.preventDefault();void submit(text);}}>
      <input aria-label="대안 비교 질문" type="text" autoComplete="off" maxLength={160} value={text} readOnly={busy}
        onChange={e=>{setText(e.target.value);setNotice('');}} placeholder="예) 어떤 점을 포기해야 해요?"/>
      {busy?<button key="cancel" type="button" onClick={cancel}>질문 취소</button>:
        <button key="ask" type="submit" className="primary" disabled={!text.trim()}>비교 질문 보내기</button>}
    </form>
    <p role="status">{busy?'이 대안에서 질문에 맞는 설명을 고르고 있어요.':notice}</p>
    {turns.length>0 && <button type="button" disabled={busy} onClick={()=>{setTurns([]);setNotice('');}}>비교 대화 지우기</button>}
  </div>;
}

export function ComparisonDisclosure({open,toggle,...props}:Props & {open:boolean;toggle:()=>void}){
  return <section className="comparison-chat no-print">
    <button className="comparison-toggle" type="button" aria-expanded={open}
      aria-controls={open?'comparison-chat-'+props.index:undefined} onClick={toggle}>
      <MessageCircleQuestion size={19} aria-hidden="true"/>차이와 장단점 묻기<ChevronDown size={18} aria-hidden="true"/>
    </button>
    {open && <ComparisonChat {...props}/>}
  </section>;
}
