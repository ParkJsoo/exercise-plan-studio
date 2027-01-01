import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, MessageCircleQuestion } from 'lucide-react';
import { askComparison, comparisonAnswer, comparisonFacts, comparisonWarning, type Focus } from './comparisonAnswers';
import { localDevice } from './consultationHttp';
import { canAskLocal } from './bodyAdvice';
import type { Alternative, Member, Plan } from './plan/types';
import { askRetry, retryAdvice, retryAnswer, retryWarning, type RetryContext } from './retryAdvice';
import { askPriority, priorityAnswer, priorityFacts, priorityWarning, revisesConditions, volumeRequest } from './priorityAnswers';
import type { FollowUp, Requirement } from './priorityConflict';
import { sessionTimingReady, totals } from './plan/timing';
import { matchingOptions } from './requiredSearch';
import { SearchActions, type SearchProps } from './SearchActions';
import { searchReport, type SearchContext } from './searchReport';
import './planReasonChat.css';

type Answer<T>={confirmed?:Requirement[];preferred?:Requirement[];paused?:boolean;unmet?:Requirement[];focus:T|undefined;matches?:number[];followUp?:FollowUp;lines:{label:string;text:string}[]};
type Turn<T>=Answer<T> & {question:string;source:string};
type Props={select:()=>void;search?:SearchContext;member:Member;plan:Plan;option:Alternative;index:number};
const prompts=['장단점은?', '유지되는 건?', '주간 합계는?', '원래대로 하면?'];

function Thread<T extends string>({id,subject,plan,member,initial,prompts,ask,warning,answer,goTo,choice,recovery,children}:{
  id:string;subject:object;plan:Plan;member:Member;initial:ReactNode;prompts:string[];
  ask:(question:string,signal:AbortSignal)=>Promise<T[]>;warning:(question:string)=>string|undefined;
  choice?:{index?:number;count:number;select:(index:number)=>void};
  recovery?:Pick<SearchProps,'request'|'again'> & {confirmConditions?:(rules?:Requirement[])=>void};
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
  const unmet=turns.at(-1)?.unmet;
  const preferred=turns.at(-1)?.preferred;
  const paused=turns.at(-1)?.paused;
  const checking=!!recovery && !!(unmet || paused);
  const restart='필수 조건 다시 묻기';
  const checkPrompts=paused?[restart]:['어떻게 다시 비교해요?',recovery?.request.scope==='week'?'일정은?':'운동량은?',restart];
  const displayed=checking?checkPrompts:followUp?.prompts??prompts;
  // Never offer an unfiltered shortcut in response to a free-form constraint.
  const lastQuestion=turns.at(-1)?.question;
  const general=!lastQuestion || prompts.includes(lastQuestion) ||
    /^(그럼)?(몇분으로바꾸면좋을까요|어떻게다시비교해요|첫운동일은|시간은|일정은)[?!.]*$/.test(lastQuestion.replace(/\s/g,''));
  const request=useRef<AbortController|null>(null);
  const log=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    // Debounced searches can mount a thread while a condition is still being edited.
    const active=document.activeElement;
    const editing=active?.matches('input,textarea,select') && active.closest('.alternative-panel') &&
      !active.closest('.alternative-results');
    if(!editing)log.current?.closest('.comparison-chat')?.scrollIntoView({block:'nearest'});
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
    // Selection is an explicit local command. A model reply is never a vote.
    if(choice && !checking && !followUp){
      const q=question.normalize('NFKC').replace(/\s/g,'').replace(/[.!]+$/,'');
      const numbered=/^(?:후보([1-9]\d?)|([1-9]\d?)번(?:후보)?)(?:을|를|으로|로)?(?:선택|선택할게요?|선택해줘|할게요?)$/.exec(q);
      const here=/^이(?:대안|후보)(?:을|를|으로|로)?(?:선택|선택할게요?|할게요?)$/.test(q);
      if(numbered || here){
        const index=numbered?Number(numbered[1]??numbered[2])-1:choice.index;
        if(index==null || index>=choice.count || (choice.index!=null && choice.index!==index)){
          setNotice('비교표에 표시된 후보를 확인하고 해당 대안에서 선택해 주세요.');
          return;
        }
        setNotice('');setText('');choice.select(index);
        return;
      }
    }
    if(priority && revisesConditions(question))recovery?.confirmConditions?.();
    const hold=warning(question);
    setNotice(hold??'');
    if(hold){
      if(priority)recovery?.confirmConditions?.();
      // Never echo blocked input into the transcript or keep an earlier
      // concession live when the message could be a correction.
      if(checking)setTurns(old=>[...old.slice(-7),{question:'',source:'조건 확인 보류',focus:undefined,paused:true,
        lines:[{label:'다시 확인할 조건',text:'입력한 내용은 검색에 반영하지 않았어요. 필수 조건을 다시 알려 주세요.'}]}]);
      if(followUp)setTurns(old=>[...old.slice(-7),{question:'',source:'조건 확인 보류',...followUp.respond('')}]);
      return;
    }
    if(checking){
      if(question===restart){setTurns([]);setText('');return;}
      const q=question.normalize('NFKC').replace(/\s/g,'');
      if(paused && /필수|유지|지켜야/.test(q)){
        const reply=answer(question,[]);
        if(reply.unmet || reply.followUp || reply.matches?.length){
          recovery.confirmConditions?.(reply.confirmed);
          setTurns(old=>[...old.slice(-7),{question,source:'조건 확인',...reply}]);
          setText('');
          return;
        }
      }
      const help=/^(?:그럼|그러면)?(?:어떻게다시비교해요|다시비교하려면|몇분(?:으로바꾸면좋을까요)?|시간은|목표시간은|운동량은|일정은|첫운동일은|언제|왜요|왜안나오나요)[?!.]*$/.test(q);
      const keep=unmet && help;
      const line=keep?{label:'계속 지킬 조건',text:unmet.map(r=>r.must).join(' · ')+
        (q.startsWith('운동량')?' · 기존 최소량과 함께 지켜요.':' · 아래에서 조건을 선택해 다시 찾거나 직접 수정하세요.')}:
        {label:'필수 조건 확인',text:'검색을 보류했어요. ‘필수 조건 다시 묻기’를 누른 뒤 원하는 조건을 다시 알려 주세요.'};
      setTurns(old=>[...old.slice(-7),{question,source:'조건 확인',focus:undefined,paused:!keep,preferred,unmet:keep?unmet:undefined,lines:[line]}]);
      setText('');
      return;
    }
    if(followUp){
      const reply=followUp.respond(question);
      recovery?.confirmConditions?.(reply.confirmed);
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
    if(reply.followUp || !reply.matches?.length || reply.confirmed)recovery?.confirmConditions?.(reply.confirmed);
    if(failed && reply.followUp){
      setNotice('AI 응답이 없어요. 질문을 다시 보내거나 AI를 끄고 조건을 확인해 주세요.');
      return;
    }
    setTurns(old=>[...old.slice(-7),{question,source,...reply}]);
    if(!failed)setText('');
    else setNotice('질문을 다시 보내거나 AI를 끄고 이어가세요.');
  }

  return <div className="reason-body" id={id}>
    <p>{priority?'현재 후보부터 비교해요. 새 검색은 선택한 조건만 바꾸고 계획에 적용하지 않아요. 대화를 닫거나 조건을 바꾸면 대화가 지워져요.':retry?'입력란으로 이동하면 값은 그대로예요. 새 검색을 선택하면 해당 값이 바뀌고 대화가 지워져요.':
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
      {turns.at(-1)?.matches?.map(index=><span key={index} className="candidate-actions">
        <button type="button" disabled={busy} onClick={()=>goTo(index)}>후보 {index+1} 보기</button>
        {choice && <button type="button" disabled={busy || !!text.trim()} onClick={()=>choice.select(index)}>후보 {index+1} 선택</button>}
      </span>)}
    </div>}
    {recovery && unmet && <SearchActions {...recovery} member={member} plan={plan} required={unmet} preferred={preferred}
      disabled={busy || !!text.trim()}/>}
    {recovery && retry && !checking && general && <SearchActions {...recovery} member={member} plan={plan}
      manual={false} disabled={busy || !!text.trim()}/>}
    {choice?.index!=null && <button type="button" className="primary" disabled={busy || !!text.trim()}
      onClick={()=>choice.select(choice.index!)}>이 대안 선택</button>}
    {!checking && children}
    <div className="reason-prompts" role="group" aria-label={followUp?'충돌 조건 확인':'추천 질문'}>
      {displayed.map(prompt=><button type="button" key={prompt}
      disabled={busy || !!text.trim()} onClick={()=>{setText(prompt);void submit(prompt);}}>{prompt}</button>)}</div>
    {localDevice() && <label className="check-line"><input type="checkbox" checked={ai}
      onChange={e=>{cancel();setAI(e.target.checked);}}/>이 기기의 AI로 비교 설명 고르기</label>}
    {ai && <p>{followUp || checking?'필수·양보 조건은 이 화면에서만 확인하고 AI에 보내지 않아요.':'현재 질문만 로컬 AI에 보내요. 이름과 건강 정보는 빼 주세요. 숫자가 든 질문은 여기서 처리해요.'}</p>}
    <form onSubmit={e=>{e.preventDefault();void submit(text);}}>
      <input aria-label={priority?'우선순위 질문':retry?'다시 비교 질문':'대안 비교 질문'} type="text" autoComplete="off" maxLength={160} value={text} readOnly={busy}
        onChange={e=>{setText(e.target.value);setNotice('');}} placeholder={checking?displayed[0]:priority?'예) '+(followUp?.placeholder??prompts[0]):retry?'예) 어디부터 손보면 될까요?':'예) 어떤 점을 포기해야 해요?'}/>
      {busy?<button key="cancel" type="button" onClick={cancel}>질문 취소</button>:
        <button key="ask" type="submit" className="primary" disabled={!text.trim()}>비교 질문 보내기</button>}
    </form>
    <p role="status">{busy?'질문에 맞는 설명을 고르고 있어요.':notice}</p>
    {turns.length>0 && <button type="button" disabled={busy} onClick={()=>{recovery?.confirmConditions?.();setTurns([]);setNotice('');}}>비교 대화 지우기</button>}
  </div>;
}

function ComparisonChat({member,plan,option,index,search,select}:Props){
  const report=search && searchReport(member,plan,option,search);
  const facts=useMemo(()=>comparisonFacts(plan,option,member),[plan,option,member]);
  return <Thread<Focus> choice={{index,count:index+1,select}} id={'comparison-chat-'+index} subject={option.plan} plan={plan} member={member}
    initial={<div><strong>달라지는 점</strong><p>{facts.difference}</p>
      {report && <><strong>새 검색에서 지킨 조건</strong><p>{report.keep}</p><strong>양보한 점</strong><p>{report.cost}</p></>}
    </div>}
    ask={askComparison} warning={comparisonWarning} prompts={report?['필수 조건은 지켰나요?','무엇을 양보했나요?',...prompts]:prompts}
    answer={(q,topics,previous)=>{
      if(report && /필수|조건|양보|선호|절충|다시 찾/.test(q))return {focus:undefined,lines:[
        {label:'지킨 조건',text:report.keep},{label:'양보한 점',text:report.cost}]};
      return comparisonAnswer(facts,q,topics,previous);
    }}/>;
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

function RetryChat({context,focus,again}:{again:SearchProps['again'];context:RetryContext;focus:(target:string)=>void}){
  const {member,plan,request,options,spacingCount,needsConfirmation}=context;
  const guide=useMemo(()=>retryAdvice({member,plan,request,options,spacingCount,needsConfirmation}),
    [member,plan,request,options,spacingCount,needsConfirmation]);
  const specific=request.scope==='week'?'일정은?':request.objective==='use_start'?'비교 기준은?':request.scope==='exercise'?'장비는?':'운동량은?';
  const session=request.objective==='shorten_session'?plan.sessions.find(s=>s.id===request.sessionId):undefined;
  const adjust=!!session || (request.scope==='week' && !!request.targetFirstDate);
  return <Thread id="retry-chat" recovery={adjust?{request,again}:undefined} subject={request} plan={plan} member={member}
    initial={<div><strong>{options.length?'현재 비교 범위':'후보가 없는 이유'}</strong><p>{guide.reason}</p>
      <strong>다시 비교하려면</strong><p>{guide.adjust}</p></div>}
    ask={askRetry} warning={retryWarning}
    prompts={[options.length?'비교 조건은?':'왜 안 나오나요?', '어떻게 다시 비교해요?',specific,'직접 고치려면?']}
    answer={(q,topics,previous)=>{
      const reply=retryAnswer(guide,q,topics,previous);
      if(session && sessionTimingReady(session,member.rehab)){
        const unmet=volumeRequest(q,totals([session]));
        if(unmet.length && !matchingOptions(member,plan,options,unmet).length)
          return {focus:undefined,unmet,lines:[{label:'필수 조건을 지키는 후보가 없어요',text:unmet.map(r=>r.must).join(' · ')}]};
        if(unmet.length)return {focus:undefined,lines:[{label:'필수 조건 충족',text:unmet.map(r=>r.must).join(' · ')+' 조건에 맞는 후보가 이미 있어요.'}]};
        if(/필수|꼭|반드시|유지|그대로|지켜|지키|보존|남겨|남기|최소|이상|고정/.test(q.replace(/\s/g,'')))
          return {focus:undefined,paused:true,lines:[{label:'필수 조건 확인',text:'세트 수나 유산소 시간 중 유지할 조건을 분명하게 알려 주세요. 특정 수치는 비교 조건에 직접 입력하세요.'}]};
      }
      return reply;
    }}>
    <div className="retry-actions" role="group" aria-label="비교 조건으로 이동">
      {guide.steps.map(step=><button key={step.target} type="button" onClick={()=>focus(step.target)}>{step.label}</button>)}
    </div>
  </Thread>;
}

export function RetryDisclosure({open,toggle,focus,again,...context}:RetryContext & {
  open:boolean;toggle:()=>void;focus:(target:string)=>void;again:SearchProps['again'];
}){
  return <section className="comparison-chat retry-chat no-print">
    <button className="comparison-toggle" type="button" aria-expanded={open}
      aria-controls={open?'retry-chat':undefined} onClick={toggle}>
      <MessageCircleQuestion size={19} aria-hidden="true"/>
      {context.options.length?'원하는 대안이 없나요?':'후보가 없는 이유와 조정 방법 묻기'}
      <ChevronDown size={18} aria-hidden="true"/>
    </button>
    {open && <RetryChat context={context} focus={focus} again={again}/>}
  </section>;
}

export function PriorityDisclosure({plan,member,options,open,toggle,focus,request,again,select,confirmConditions}:SearchProps & {
  confirmConditions:(rules?:Requirement[])=>void;
  select:(index:number)=>void;
  options:Alternative[];open:boolean;toggle:()=>void;focus:(target:string)=>void;
}){
  const facts=useMemo(()=>open?priorityFacts(plan,options,member):null,[plan,options,member,open]);
  return <section className="comparison-chat priority-chat no-print">
    <button className="comparison-toggle" type="button" aria-expanded={open}
      aria-controls={open?'priority-chat':undefined} onClick={toggle}>
      <MessageCircleQuestion size={19} aria-hidden="true"/>내 조건에 맞는 후보 묻기<ChevronDown size={18} aria-hidden="true"/>
    </button>
    {facts && <Thread id="priority-chat" recovery={request.objective==='shorten_session'||request.scope==='week'?{request,again,confirmConditions}:undefined} plan={plan} member={member} subject={options}
      initial={<div><strong>무엇을 우선할까요?</strong><p>{facts.intro}</p></div>}
      prompts={facts.prompts} ask={askPriority} warning={priorityWarning}
      answer={(q,topics,previous)=>priorityAnswer(facts,q,topics,previous)}
      choice={{count:options.length,select}} goTo={index=>focus('#choice-'+index)}/>}
  </section>;
}
