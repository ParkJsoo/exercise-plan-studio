import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, MessageCircleQuestion } from 'lucide-react';
import { askComparison, comparisonAnswer, comparisonFacts, comparisonWarning, type Focus } from './comparisonAnswers';
import { localDevice } from './consultationHttp';
import { canAskLocal } from './bodyAdvice';
import type { Alternative, Member, Plan } from './plan/types';
import { askRetry, retryAdvice, retryAnswer, retryWarning, type RetryContext } from './retryAdvice';
import { askPriority, priorityAnswer, priorityFacts, priorityWarning } from './priorityAnswers';
import type { FollowUp } from './priorityConflict';
import './planReasonChat.css';

type Answer<T>={focus:T|undefined;matches?:number[];followUp?:FollowUp;lines:{label:string;text:string}[]};
type Turn<T>=Answer<T> & {question:string;source:string};
type Props={member:Member;plan:Plan;option:Alternative;index:number};
const prompts=['장단점은?', '유지되는 건?', '주간 합계는?', '원래대로 하면?'];

function Thread<T extends string>({id,subject,plan,member,initial,prompts,ask,warning,answer,goTo,children}:{
  id:string;subject:object;plan:Plan;member:Member;initial:ReactNode;prompts:string[];
  ask:(question:string,signal:AbortSignal)=>Promise<T[]>;warning:(question:string)=>string|undefined;
  answer:(question:string,topics:T[],previous?:T)=>Answer<T>;goTo?:(index:number)=>void;children?:ReactNode;
}){
  const retry=id==='retry-chat';
  const priority=id==='priority-chat';
  const [ai,setAI]=useState(false);
  const [text,setText]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [turns,setTurns]=useState<Turn<T>[]>([]);
  const followUp=turns.at(-1)?.followUp;
  const request=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    log.current?.closest('.comparison-chat')?.scrollIntoView({block:'nearest'});
    setTurns([]);setNotice('');setBusy(false);
    return ()=>{request.current?.abort();request.current=null;};
  },[plan,member,subject]);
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
    const hold=warning(question);
    setNotice(hold??'');
    if(hold){
      // Never echo blocked input into the transcript or keep an earlier
      // concession live when the message could be a correction.
      if(followUp)setTurns(old=>[...old.slice(-7),{question:'',source:'조건 확인 보류',...followUp.respond('')}]);
      return;
    }
    if(followUp){
      const reply=followUp.respond(question);
      setTurns(old=>[...old.slice(-7),{question,source:'조건 확인 · 비교표 대조',...reply}]);
      setText('');
      return;
    }
    let topics:T[]=[];
    let source='비교표 대조';
    let failed=false;
    if(ai && !/세트|반복/.test(question.replace(/\s/g,'')) && canAskLocal(question,'unknown')){
      const controller=new AbortController();
      request.current=controller;
      setBusy(true);
      const timer=window.setTimeout(()=>controller.abort(),11000);
      try{
        topics=await ask(question,controller.signal);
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
    const reply=answer(question,topics,turns.at(-1)?.focus);
    if(failed && reply.followUp){
      setNotice('AI 응답이 없어요. 질문을 다시 보내거나 AI를 끄고 조건을 확인해 주세요.');
      return;
    }
    setTurns(old=>[...old.slice(-7),{question,source,...reply}]);
    if(!failed)setText('');
    else setNotice('질문을 다시 보내거나 AI를 끄고 이어가세요.');
  }

  return <div className="reason-body" id={id}>
    <p>{priority?'지금 보이는 후보만 비교해요. 후보를 보러 가도 적용되지 않아요. 대화를 닫거나 조건을 바꾸면 대화가 지워져요.':retry?'입력란으로 이동해도 값은 그대로예요. 조건을 고치면 다시 비교하고 이전 대화는 지워져요.':
      <><strong>현재 계획 → 이 대안</strong> · 적용 전 비교예요. 대화를 닫거나 비교 대상이 바뀌면 대화가 지워져요.</>}</p>
    <div role="log" aria-label={priority?'우선순위별 후보 비교':retry?'다시 비교 안내':'대안 설명 대화'} ref={log}>
      {initial}
      {turns.map(({question,source,lines},i)=><div key={i}>
        {question && <p className="reason-question">{question}</p>}
        <small>{source}</small>
        {lines.map(({label,text})=><p key={label}><strong>{label}</strong><br/>{text}</p>)}
      </div>)}
    </div>
    {goTo && !!turns.at(-1)?.matches?.length && <div className="retry-actions" role="group" aria-label="해당 후보로 이동">
      {turns.at(-1)?.matches?.map(index=><button type="button" key={index} disabled={busy}
        onClick={()=>goTo(index)}>후보 {index+1} 보기</button>)}
    </div>}
    {children}
    <div className="reason-prompts" role="group" aria-label={followUp?'충돌 조건 확인':'추천 질문'}>
      {(followUp?.prompts??prompts).map(prompt=><button type="button" key={prompt}
      disabled={busy || !!text.trim()} onClick={()=>{setText(prompt);void submit(prompt);}}>{prompt}</button>)}</div>
    {localDevice() && <label className="check-line"><input type="checkbox" checked={ai}
      onChange={e=>{cancel();setAI(e.target.checked);}}/>이 기기의 AI로 비교 설명 고르기</label>}
    {ai && <p>{followUp?'필수·양보 조건은 이 화면에서만 확인하고 AI에 보내지 않아요.':'현재 질문만 로컬 AI에 보내요. 이름과 건강 정보는 빼 주세요. 숫자가 든 질문은 여기서 처리해요.'}</p>}
    <form onSubmit={e=>{e.preventDefault();void submit(text);}}>
      <input aria-label={priority?'우선순위 질문':retry?'다시 비교 질문':'대안 비교 질문'} type="text" autoComplete="off" maxLength={160} value={text} readOnly={busy}
        onChange={e=>{setText(e.target.value);setNotice('');}} placeholder={priority?'예) '+(followUp?.placeholder??prompts[0]):retry?'예) 어디부터 손보면 될까요?':'예) 어떤 점을 포기해야 해요?'}/>
      {busy?<button key="cancel" type="button" onClick={cancel}>질문 취소</button>:
        <button key="ask" type="submit" className="primary" disabled={!text.trim()}>비교 질문 보내기</button>}
    </form>
    <p role="status">{busy?'질문에 맞는 설명을 고르고 있어요.':notice}</p>
    {turns.length>0 && <button type="button" disabled={busy} onClick={()=>{setTurns([]);setNotice('');}}>비교 대화 지우기</button>}
  </div>;
}

function ComparisonChat({member,plan,option,index}:Props){
  const facts=useMemo(()=>comparisonFacts(plan,option,member),[plan,option,member]);
  return <Thread<Focus> id={'comparison-chat-'+index} subject={option.plan} plan={plan} member={member}
    initial={<div><strong>달라지는 점</strong><p>{facts.difference}</p></div>}
    ask={askComparison} warning={comparisonWarning} prompts={prompts}
    answer={(q,topics,previous)=>comparisonAnswer(facts,q,topics,previous)}/>;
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

function RetryChat({context,focus}:{context:RetryContext;focus:(target:string)=>void}){
  const {member,plan,request,options,spacingCount,needsConfirmation}=context;
  const guide=useMemo(()=>retryAdvice({member,plan,request,options,spacingCount,needsConfirmation}),
    [member,plan,request,options,spacingCount,needsConfirmation]);
  const specific=request.scope==='week'?'일정은?':request.objective==='use_start'?'비교 기준은?':request.scope==='exercise'?'장비는?':'운동량은?';
  return <Thread id="retry-chat" subject={request} plan={plan} member={member}
    initial={<div><strong>{options.length?'현재 비교 범위':'후보가 없는 이유'}</strong><p>{guide.reason}</p>
      <strong>다시 비교하려면</strong><p>{guide.adjust}</p></div>}
    ask={askRetry} warning={retryWarning}
    prompts={[options.length?'비교 조건은?':'왜 안 나오나요?', '어떻게 다시 비교해요?',specific,'직접 고치려면?']}
    answer={(q,topics,previous)=>retryAnswer(guide,q,topics,previous)}>
    <div className="retry-actions" role="group" aria-label="비교 조건으로 이동">
      {guide.steps.map(step=><button key={step.target} type="button" onClick={()=>focus(step.target)}>{step.label}</button>)}
    </div>
  </Thread>;
}

export function RetryDisclosure({open,toggle,focus,...context}:RetryContext & {
  open:boolean;toggle:()=>void;focus:(target:string)=>void;
}){
  return <section className="comparison-chat retry-chat no-print">
    <button className="comparison-toggle" type="button" aria-expanded={open}
      aria-controls={open?'retry-chat':undefined} onClick={toggle}>
      <MessageCircleQuestion size={19} aria-hidden="true"/>
      {context.options.length?'원하는 대안이 없나요?':'후보가 없는 이유와 조정 방법 묻기'}
      <ChevronDown size={18} aria-hidden="true"/>
    </button>
    {open && <RetryChat context={context} focus={focus}/>}
  </section>;
}

export function PriorityDisclosure({plan,member,options,open,toggle,focus}:{
  plan:Plan;member:Member;options:Alternative[];open:boolean;toggle:()=>void;focus:(target:string)=>void;
}){
  const facts=useMemo(()=>open?priorityFacts(plan,options,member):null,[plan,options,member,open]);
  return <section className="comparison-chat priority-chat no-print">
    <button className="comparison-toggle" type="button" aria-expanded={open}
      aria-controls={open?'priority-chat':undefined} onClick={toggle}>
      <MessageCircleQuestion size={19} aria-hidden="true"/>내 조건에 맞는 후보 묻기<ChevronDown size={18} aria-hidden="true"/>
    </button>
    {facts && <Thread id="priority-chat" plan={plan} member={member} subject={options}
      initial={<div><strong>무엇을 우선할까요?</strong><p>{facts.intro}</p></div>}
      prompts={facts.prompts} ask={askPriority} warning={priorityWarning}
      answer={(q,topics,previous)=>priorityAnswer(facts,q,topics,previous)}
      goTo={index=>focus('#choice-'+index)}/>}
  </section>;
}
