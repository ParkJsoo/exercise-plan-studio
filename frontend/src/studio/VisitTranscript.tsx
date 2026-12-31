import { localDevice } from './consultationHttp';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ClipboardList, NotebookPen } from 'lucide-react';
import { VisitFieldNotes } from './VisitFieldNotes';
import { guideSummary } from './visit/guideDraft';
import { answerEligible, type Answer } from './visit/answer';
import { editionState } from './plan/evidence';
import { MemoAgent } from './MemoAgent';
import { agentEligible } from './visit/agent';
import { lookupContext } from './visit/questionLookup';
import { VisitEvidence } from './VisitEvidence';
import { askLocation, quoteContext, type Located } from './visit/localInterview';
import type { VisitDraft } from './visitModel';
import { applyInterview, confirmFieldInterview, fieldEligible, visitorQuestion, reminderText, holdWording } from './visit/memo';
import { interviewCaution, parseTranscript } from './visit/transcript';
import { askLocal, askWording, RequestHeld, reviewPhrases, type ProposedWording, type Wording } from './visit/localInterview';
import { editVisit } from './visit/edit';
import { sourcePair, twoQuestions } from './visit/sourcePair';
import { holdMessage, requestHold, separateQuestion } from './visit/requestHold';
import './visitTranscript.css';

type Answers = ReturnType<typeof parseTranscript>;
function OptionalFields({filled,label,children}:{filled:boolean;label:string;children:ReactNode}){
  if(filled)return <>{children}</>;
  return <details className="transcript-options"><summary>{label}</summary>{children}</details>;
}
type Props = { draft:VisitDraft; ageBand?:string; startMemo:boolean; apply:(draft:VisitDraft, original:string, review:boolean,explanation?:boolean)=>void };
export const visitReasons = ['측정 결과 이해', '운동 시작', '현재 운동 조절', '생활 속 활동 방법'];
const memoReasons = [...visitReasons, '시설·이용 문의'];

export function VisitTranscript(props: Props) {
  const [open,setOpen]=useState(props.startMemo);
  const trigger=useRef<HTMLButtonElement>(null);
  return <div className="visit-transcript">
    <button ref={trigger} type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <NotebookPen size={17} aria-hidden="true"/>회원의 말로 한 번에 입력
    </button>
    {open && <TranscriptDialog {...props} close={cancelled=>{
      setOpen(false);
      if(cancelled)requestAnimationFrame(()=>{
        if(document.activeElement===document.body) trigger.current?.focus();
      });
    }}/>}
  </div>;
}

function TranscriptDialog({draft,ageBand='',apply,close}:Props & {close:(cancelled?:boolean)=>void}) {
  const {date}=draft;
  const [session,setSession]=useState<{draft:VisitDraft;minutes:number|null}>();
  const [wording,setWording]=useState<string>();
  const dialog=useRef<HTMLDialogElement>(null);
  const original=useRef<HTMLTextAreaElement>(null);
  const reasons=useRef<HTMLDivElement>(null);
  const memberQuestion=useRef<HTMLTextAreaElement>(null);
  const [toolsOpen,setToolsOpen]=useState(false);
  const toolsButton=useRef<HTMLButtonElement>(null);
  const stopButton=useRef<HTMLButtonElement>(null);
  const status=useRef<HTMLParagraphElement>(null);
  const found=useRef<HTMLElement>(null);
  const [text,setText]=useState('');
  const [manualReason,setReason]=useState('');
  const [corrections,setCorrections]=useState<Answers|null>(null);
  const request=useRef<AbortController|null>(null);
  const [pending,setPending]=useState<'quotes'|'write'|'locate'|null>(null);
  const [located,setLocated]=useState<Located>();
  const [prose,setProse]=useState<ProposedWording>();
  const [answer,setAnswer]=useState<{reference:Answer['reference'];previous?:ProposedWording;contextLine:string}>();
  const heading=useRef<HTMLElement>(null);
  const hasProse=!!prose;
  useEffect(()=>{
    if(hasProse) heading.current?.focus();
  },[hasProse,answer]);
  const [edits,setEdits]=useState<Partial<Wording>>({});
  const [quoteChecked,setQuoteChecked]=useState(false);
  const written=prose && {...prose,...edits};
  const reminders=written ? reviewPhrases(text,written) : [];
  const edited=Object.keys(edits).length>0;
  const canWrite=!draft.summary && !draft.nextCheck && !draft.teachBack;
  function clearResult(){
    setLocated(undefined);
    setProse(undefined);
    setAnswer(undefined);
    setEdits({});
    setQuoteChecked(false);
    setAi(undefined);
    setNotice('');
  }
  const [ai,setAi]=useState<Awaited<ReturnType<typeof askLocal>>>();
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    // A completed or rejected request can remove the focused action. Do not
    // move focus away from anyone already correcting the original or results.
    if(document.activeElement!==document.body && document.activeElement!==dialog.current) return;
    if(pending) stopButton.current?.focus();
    else if(located) found.current?.focus();
    else if(notice || ai) status.current?.focus();
  },[pending,located,notice,ai]);
  useEffect(()=>()=>request.current?.abort(),[]);
  function stop(){
    setLocated(undefined);
    request.current?.abort();
    request.current=null;
    setPending(null);
    setNotice('');
  }
  async function organize(mode:'quotes'|'write'|'locate'='quotes'){
    if(request.current || corrections || ai || prose || !text.trim() || text.length>1000) return;
    if(mode==='locate' && (!canWrite || draft.question || text.length>280)) return;
    setToolsOpen(true);
    setLocated(undefined);
    const controller=new AbortController();
    request.current=controller;
    setPending(mode);
    setNotice('');
    const timer=window.setTimeout(()=>controller.abort(),32000);
    try {
      if(mode==='locate'){
        const proposal=await askLocation(text,controller.signal);
        if(request.current!==controller || controller.signal.aborted) return;
        if(proposal) setLocated(proposal);
        else setNotice('한 가지 질문과 배경을 분리하지 못했습니다. 질문을 나누거나 직접 입력하세요.');
        return;
      }
      if(mode==='write'){
        const proposal=await askWording(text,controller.signal);
        if(request.current!==controller || controller.signal.aborted) return;
        if(![proposal.question,proposal.summary,proposal.check].some(value=>value.trim())){
          setNotice('작성할 문장을 찾지 못해 기본 정리를 유지했습니다. 원문과 대조해 직접 수정하거나 다시 시도하세요.');
          return;
        }
        setProse(proposal);
        return;
      }
      const result=await askLocal(text,controller.signal);
      if(controller.signal.aborted) return;
      setAi(result);
      if(!result.added.length) setNotice('추가로 확인할 수 있는 인용이 없습니다. 기본 정리 내용을 확인하세요.');
    } catch(error) {
      if(request.current===controller) setNotice(error instanceof RequestHeld || error instanceof Error && /^(이름,|다른 메모)/.test(error.message)
        ? error.message : '로컬 AI에 연결하지 못했습니다. API와 Ollama 실행을 확인하거나 기본 정리로 계속하세요.');
    } finally {
      window.clearTimeout(timer);
      if(request.current===controller){
        request.current=null;
        setPending(null);
      }
    }
  }
  const pair=canWrite && !draft.question && !corrections && !pending && !ai && !edited && !located &&
    !answer && !prose?.sourceQuote && sourcePair(text);
  const isolated=separateQuestion(text);
  const multiple=!draft.question && !corrections && !pending && !prose && !located && requestHold(text)==='multiple';
  const both=multiple && twoQuestions(text);
  function useSource(){
    if(!pair || request.current) return;
    setQuoteChecked(false);
    // A check chosen for the previous interpretation might no longer apply.
    setProse({...pair,sourceQuote:true,evidence:'',check:'',fallback:['question','summary']});
    setNotice('');
  }
  const suggestedValues=ai?.values ?? parseTranscript(text);
  const values=corrections ?? suggestedValues;
  // Keep edited fields mounted while the counselor types. Only groups with
  // no information from the original memo start collapsed.
  const hasBackground=!!(suggestedValues.age || suggestedValues.minutes || suggestedValues.activity ||
    suggestedValues.experience || suggestedValues.place || suggestedValues.preference);
  const hasWalk=!!(suggestedValues.when || suggestedValues.walkMinutes);
  const walk=!!values.walkMinutes;
  const suggested=walk && /(?:걷기|운동)\s*시작/.test(values.question ?? '') ? '운동 시작' : '';
  const question=wording ?? visitorQuestion(values);
  // Show a separate source field only when the visitor wording differs or
  // a model located the phrase. Keep it mounted while the source is edited.
  const compareQuestion=!!suggestedValues.question &&
    (suggestedValues.question!==visitorQuestion(suggestedValues) || ai?.added.includes('question'));
  const caution=interviewCaution(text);
  const reason=manualReason || suggested;
  const evidenceQuestion=written?.question ?? located?.question ?? question;
  const evidenceContext=[text,...Object.values(corrections ?? {}).map(String),written?.summary ?? '',written?.check ?? '',
    values.age ? values.age+'세' : '',draft.member.age===null?ageBand:draft.member.age+'세'];
  const contextLine=written?.summary || (pair && pair.question===evidenceQuestion ? pair.summary : '');
  const offer=canWrite && !pending && !corrections && !edited && !answer && !located && !ai &&
    !walk && !values.check && answerEligible(draft,text,evidenceQuestion);
  const agentContext=canWrite && !pending && !corrections && !edited && !prose && !located && !ai &&
    !draft.question && !draft.reason && !draft.actions.length && !walk && !values.check && wording===undefined &&
    localDevice() && agentEligible(text)
    ? lookupContext(draft,ageBand,values.age?[values.age+'세']:[]) : undefined;
  function choose({summary,check,reference}:Answer,selected?:string){
    if(request.current || (reference && editionState()!=='active'))return;
    if(selected ? !agentContext || !reference || !answerEligible(draft,text,selected) : !offer)return;
    const background=selected?'':contextLine;
    setQuoteChecked(false);
    setAnswer({reference,previous:prose,contextLine:background});
    setProse({question:selected??evidenceQuestion,summary:[background,summary].filter(Boolean).join(' '),check,
      evidence:'',fallback:['question','summary','check']});
  }
  // Remove only untouched suggestions when the basis of the reply changes.
  function retireAnswer(){
    if(!answer || !prose) return;
    setAnswer(undefined);
    setQuoteChecked(false);
    setProse({...prose,summary:answer.previous && !answer.previous.sourceQuote?'':answer.contextLine,
      check:'',sourceQuote:true});
  }
  const canCarry=!!written && !caution && !written.fallback.includes('summary') &&
    !interviewCaution(written.question+' '+written.summary);
  const facts=canCarry ? [values.age && values.age+'세',values.activity,values.experience,
    values.place,values.preference,values.minutes && '가능 '+values.minutes+'분',
    values.walkMinutes && [values.when,'걷기 희망 '+values.walkMinutes+'분'].filter(Boolean).join(' ')].filter(Boolean) : [];
  const confirm=!!values.activity?.trim() && !!values.experience?.trim();
  const hold=!walk && !draft.summary && !draft.nextCheck && !values.check && holdWording(text);
  const quick=reason && !pending && question.trim() && wording===undefined && !caution && fieldEligible(draft,values,text);
  const hasText=!!text.trim();
  const canExplain=hasText && canWrite && !walk && !hold && !draft.actions.length && !caution &&
    !interviewCaution([question,...Object.values(values)].join(' ')) && (wording!==undefined || !requestHold(text));
  // Field order follows the source, never the deferral option that changes
  // as soon as the first character is typed into the follow-up field.
  const checkFirst=!hasBackground && !hasWalk;
  const missing=!hasText ? '회원이 한 말을 적으세요.' : !reason ? '방문 이유를 선택하세요.' :
    !question.trim() ? '방문자에게 확인한 질문을 회원용 질문에 적으세요.' : '';
  const complete=written && (!(written.sourceQuote || answer) || quoteChecked) &&
    [written.question,written.summary,written.check].every(v=>v.trim());
  function submit(path:string|null) {
    if(written){
      if(!complete || !reason || pending || !canWrite || (path!=='explain' && path!=='details')) return;
      if(answer?.reference && editionState()!=='active'){
        retireAnswer();
        window.alert('문헌 확인 기한과 기기 날짜를 확인한 뒤 다시 작성하세요.');
        return;
      }
      // Carry only visible candidates into the individual interview. No
      // health answers, clearance, observations or agreement are inferred.
      const base=path==='details' && facts.length
        ? applyInterview(draft,{...values,question:written.question,check:undefined},reason,false) : draft;
      const next=editVisit(base,v=>{
        v.fromMemo=true;
        v.reason=reason;
        v.question=written.question.trim();
        v.summary=written.summary.trim();
        v.nextCheck=written.check.trim();
        if(written.summary===prose?.summary) v.suggestedSummary=true;
        if(written.check===prose?.check) v.suggestedCheck=true;
      });
      apply(next,text,false,path==='explain');
      close();
      return;
    }
    if(pending || missing) return;
    if(path==='explain'){
      if(!canExplain) return;
      // Retain the entries for later discussion without attesting to activity.
      const next=applyInterview(draft,{...values,question},reason,false);
      next.summary=guideSummary(next);
      apply(next,text,false,true);
      close();
      return;
    }
    const next=applyInterview(draft,{...values,question},reason,path!=='hold');
    if(path==='hold' && hold){
      next.summary=hold.summary;
      next.nextCheck=hold.nextCheck;
      apply(next,text,false,true);
      close();
      return;
    }
    if(path==='field' && quick){
      const checked=confirmFieldInterview(next);
      if(checked){setSession({draft:checked,minutes:checked.actions[0].minutes});return;}
    }
    apply(next,text,false);
    close();
  }
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    original.current?.focus();
    return ()=>el.close();
  },[]);
  useEffect(()=>{
    const leave=(e:BeforeUnloadEvent)=>e.preventDefault();
    if(text || corrections || reason) window.addEventListener('beforeunload',leave);
    return ()=>window.removeEventListener('beforeunload',leave);
  },[text,corrections,reason]);
  function cancel(){
    if(session){
      const [action]=session.draft.actions;
      if((session.minutes!==action.minutes || action.fieldCheck || session.draft.teachBack || session.draft.previousTeachBack) &&
        !window.confirm('시간 변경과 현장 기록, 회원 답변을 지우고 메모로 돌아갈까요? 원문과 정리한 항목은 유지됩니다.')) return;
      // Leaving this step also withdraws both provisional health answers.
      setSession(undefined);
      requestAnimationFrame(()=>original.current?.focus());
      return;
    }
    if(!(text || corrections || reason) || window.confirm('입력한 원문과 수정 내용을 버릴까요?')) close(true);
  }
  function goToMissing(){
    const target=!hasText ? original.current : !reason ? reasons.current?.querySelector('button') : memberQuestion.current;
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center'});
  }
  const missingLink=missing && hasText
    ? <button type="button" className="memo-missing" onClick={goToMissing}>{missing}<ArrowUp size={16} aria-hidden="true"/></button>
    : missing;
  function field(key:keyof Answers,label:string,numeric=false){
    const props={
      value:values[key] ?? '', placeholder:'직접 보완', 'aria-label':'정리한 '+label,
      onChange:(e:React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>)=>{stop();setCorrections({...values,[key]:e.target.value});},
    };
    return <label><span>{label} {ai?.added.includes(key) && values[key]===ai.values[key] && <small className="ai-tag">AI 인용</small>}</span>
      {['question','activity','experience','preference','when','place','check'].includes(key)
        ? <textarea rows={2} {...props}/>
        : numeric ? <input type="number" min={key==='age'?0:1} max={key==='age'?120:undefined} {...props}/> : <input {...props}/>}
    </label>;
  }
  return <dialog ref={dialog} aria-labelledby="transcript-heading" onCancel={e=>{e.preventDefault();cancel();}}>
    {session ? <VisitFieldNotes draft={session.draft} setDraft={next=>setSession({...session,draft:next})} original={text} back={cancel}
      apply={(next,review)=>{apply(next,text,review);close();}}/> :
    <form onKeyDown={e=>{
      if(e.key==='Enter' && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing) e.preventDefault();
    }} onSubmit={e=>{
      e.preventDefault();
      submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('name') ?? null);
    }}>
      <header><h2 id="transcript-heading">한 번의 메모로 상담 준비</h2><button type="button" onClick={cancel}>취소</button></header>
      <div className="transcript-columns">
        <div className="transcript-source">
          <label>회원이 한 말
            <small>이름과 내부 기록은 빼세요. 안내문에 옮긴 문장은 저장됩니다.</small>
            <textarea ref={original} aria-label="회원이 한 말" rows={4} maxLength={4000} value={text} readOnly={!!corrections || edited}
              onKeyDown={e=>{
                if((e.ctrlKey || e.metaKey) && e.key==='Enter' && !e.nativeEvent.isComposing){
                  e.preventDefault();
                  organize();
                }
              }}
              placeholder="예) 42세 운동 시작 고민. 평소 출근길 걸음. 작년 수영. 회사 복도, 점심 직후 15분 여유. 걷기 8분 희망. 개방 시간 확인"
              onChange={e=>{stop();clearResult();setText(e.target.value);}}/>
          </label>
          {caution && <p role="alert" className="memo-warning">{caution}</p>}
          <b>방문 이유{!manualReason && suggested && ' · 질문에서 제안'}</b>
          <div className="transcript-reasons" ref={reasons} role="group" aria-label="방문 이유">{memoReasons.map(r=><button key={r} type="button" aria-pressed={reason===r} onClick={()=>{if(reason && reason!==r) retireAnswer();setReason(r);}}>{r}</button>)}</div>
          {agentContext && <MemoAgent key={JSON.stringify([text,reason,agentContext,draft.revision])}
            note={text} context={agentContext} draft={draft}
            choose={(q,a)=>choose(a,q)}/>}
          {hasText && <button className="transcript-jump" type="button" onClick={()=>{
            heading.current?.focus({preventScroll:true});
            heading.current?.scrollIntoView({block:'start'});
          }}>{written?'안내문 초안 보기':'정리한 항목 보기'}<ArrowDown aria-hidden="true" size={16}/></button>}
          {corrections && <button type="button" onClick={()=>{
            if(window.confirm('수정한 항목을 원문 기준으로 되돌리고 다시 입력할까요?')) {setCorrections(null);setWording(undefined);setAi(undefined);}
          }}>원문 다시 편집</button>}

          {hasText && !corrections && (pending || prose || ai || notice || multiple || isolated) && <div className="local-assist">
            {pending ? <button type="button" ref={stopButton} onClick={()=>{stop();toolsButton.current?.focus();}}>정리 중단</button>
              : (ai || prose) && <button type="button" className="quote-only" onClick={()=>{
                if(!edited || window.confirm('수정한 안내 문장을 버리고 원문으로 돌아갈까요?')) {clearResult();original.current?.focus();}
              }}>기본 정리로 돌아가기</button>}
            <p ref={status} tabIndex={-1} role="status">{pending==='locate'?'Qwen3가 원문에서 질문의 위치를 찾고 있습니다…':
              pending==='write' ? '로컬 AI가 질문과 요점, 확인할 내용을 쓰고 있습니다. 첫 실행은 조금 더 걸릴 수 있습니다…' :
              prose ? (edited ? '수정한 문장을 보호하고 있습니다. 원문을 바꾸려면 기본 정리로 돌아가세요.' :
                isolated ? '원문에서 질문만 옮겼습니다. 방문자의 질문인지 확인하고 요점과 확인할 내용을 직접 적으세요.' :
                '회원용 안내문 초안을 원문과 대조하세요. 운동량과 합의는 별도로 확인합니다.') :
              pending ? 'Qwen3가 원문에서 관련 표현을 찾고 있습니다…' : notice || (multiple && holdMessage.multiple) ||
              (isolated && '앞선 대화는 제외했습니다. 뒤의 질문이 방문자의 현재 요청인지 확인하세요. 모델은 호출하지 않습니다.') ||
              (ai && 'AI가 보완한 '+ai.added.length+'개 항목을 원문과 대조하세요. 해석이 틀릴 수 있습니다.')}</p>
          </div>}
          {located && canWrite && !draft.question && !corrections && !prose && <aside ref={found} tabIndex={-1} className="source-pair">
            <strong>{located.questionOnly?'원문에서 구분한 질문':'Qwen3가 찾은 질문'} · 원문 대조</strong>
            <p>{located.before}<mark>{located.question}</mark>{located.after}</p>
            <p>{located.questionOnly ? '강조한 질문만 옮깁니다. 앞선 대화는 요점에 포함하지 않습니다.' :
              '강조한 구절 외의 내용은 요점으로 인용됩니다. 다른 질문이나 내부 기록이 섞였는지 확인하세요.'}</p>
            <button type="button" onClick={()=>{
              setProse({question:located.question,summary:located.questionOnly?'':quoteContext(located),
                check:'',model:located.questionOnly?undefined:'Qwen3 4B',
                sourceQuote:true,evidence:'',fallback:['question','summary']});
              setLocated(undefined);
              setQuoteChecked(false);
            }}>선택한 구절로 초안 채우기</button>
          </aside>}
          {both && <aside className="source-pair">
            <strong>원문에서 이어지는 두 질문</strong>
            <p>{both}</p>
            <button type="button" onClick={()=>{
              stop();
              setCorrections(values);
              setWording(both);
            }}>두 질문 함께 옮기기</button>
            <p>두 질문이 모두 방문자의 현재 요청인지 확인하세요.</p>
          </aside>}
          {reminders.length>0 && <aside className="memo-gaps">
            <strong>초안에 그대로 남지 않은 표현</strong>
            <p>{reminders.join(' · ')}</p>
            <p>누구의 말인지, 이전 기록인지 확인하고 필요한 내용만 보완하세요.</p>
          </aside>}
          {prose?.evidence && !prose.sourceQuote && <aside className="ai-outline">
            <strong>AI가 짚은 원문 · 전달 제외</strong>
            <p>{prose.evidence}</p>
          </aside>}
          {!!facts.length && <aside className="ai-outline">
            <strong>여건·실천 검토 시 가져올 후보</strong>
            <p>{facts.join(' · ')}</p>
          </aside>}
          <button type="button" ref={toolsButton} className="memo-tools-toggle" aria-controls="memo-tools" aria-expanded={toolsOpen}
            onClick={()=>{
              setToolsOpen(!toolsOpen);
              if(!toolsOpen) requestAnimationFrame(()=>toolsButton.current?.scrollIntoView({block:'start'}));
            }}>
            AI · 원문 인용 · 문헌 근거 <ChevronDown size={18} aria-hidden="true"/>
          </button>
          <div id="memo-tools" hidden={!toolsOpen}>
            {!hasText && <p>메모를 입력하면 질문에 맞는 도구를 사용할 수 있습니다.</p>}
            {corrections && <p>수정한 항목을 유지하고 있습니다. AI로 다시 정리하려면 원문 다시 편집을 선택하세요.</p>}
            {hasText && !corrections && !pending && !ai && !prose && <div className="local-assist">
                {canWrite && <button type="button" disabled={!text.trim() || text.length>1000}
                  onClick={()=>organize('write')}>AI로 안내문 작성</button>}
                {canWrite && !draft.question && <button type="button" className="quote-only"
                  disabled={!text.trim() || text.length>280} onClick={()=>organize('locate')}>
                  AI로 원문 질문 찾기</button>}
                <button type="button" className="quote-only" disabled={!text.trim() || text.length>1000}
                  onClick={()=>organize()}>로컬 AI로 정리</button>
                <p>{text.length>1000 ? 'AI 정리는 1,000자까지 가능합니다.' : 'AI 기능은 이 컴퓨터의 Ollama로 메모를 보냅니다. 질문 찾기는 한 줄 280자까지 가능합니다.'}</p>
            </div>}
            {pair && <aside className="source-pair">
              <strong>원문 속 마지막 질문</strong>
              <p>{pair.question}</p>
              <button type="button" onClick={useSource}>원문으로 질문과 요점 채우기</button>
              <p>앞 문장은 요점에 그대로 인용합니다. {prose?'현재 초안을 바꾸고 확인할 내용은 비웁니다.':'AI 호출 없이 확인할 내용은 직접 적습니다.'}</p>
            </aside>}
            {toolsOpen && !pending && hasText && <VisitEvidence
              key={JSON.stringify([evidenceQuestion,evidenceContext,reason,corrections,draft.revision])}
              question={evidenceQuestion} context={evidenceContext}
              preview={offer?{contextLine,replaceCheck:!!written?.check,choose}:undefined}/>}
          </div>
        </div>
        {!hasText ? <div className="transcript-empty">
          <ClipboardList size={32} strokeWidth={1.6} aria-hidden="true"/>
          <b>메모를 쓰면 여기에 정리됩니다</b>
          <p>원문과 대조해 필요한 문장을 고치고 건강 상태와 운동 제한은 직접 확인하세요.</p>
        </div> : <div className={written?'member-wording':'transcript-results'}>
          <div className="transcript-result-title">
            <b ref={heading} tabIndex={-1}>{written?'회원용 안내문 초안':ai?'원문 대조 · 기본 정리 + 로컬 AI':'원문 대조 · 기본 정리'}</b>
            <button className="transcript-jump" type="button" onClick={()=>{
              original.current?.focus({preventScroll:true});
              original.current?.scrollIntoView({block:'center'});
            }}>메모로 돌아가기<ArrowUp aria-hidden="true" size={16}/></button>
          </div>
          {written ? <>
          {answer && <aside className="memo-gaps">
            <strong>{answer.reference?'일반 지침 · '+answer.reference.author:'답변 예시'}를 가져왔습니다.</strong>
            {answer.previous?.model && !answer.previous.sourceQuote && answer.previous.summary &&
              <small>앞부분에는 기존 AI 요점이 포함되어 있습니다.</small>}
            <p>질문에 답했는지, 빠진 배경이나 조건은 없는지 확인하세요. 개인의 운동 허가나 실천 합의는 별도입니다.</p>
          </aside>}
          {written.model && <small className="ai-tag">로컬 · {written.model}</small>}
          <p>원문과 다른 부분을 고치고 빠진 수치나 제한을 보완하세요. 아래 내용은 회원에게 전달됩니다.</p>
          {([['question','회원의 질문'],['summary','상담 요점'],['check','먼저 확인할 내용']] as const).map(([key,label])=>
            <label key={key}><span>{label} <small className="ai-tag">{edits[key]!==undefined?'직접 수정':
              !written[key]?'직접 보완':answer && key!=='question'?'검토할 답변':written.sourceQuote && key==='summary'?'원문 인용':
              text.includes(written[key])?'원문':written.fallback.includes(key)?'기본 문구':'AI 작성'}</small></span>
              <textarea rows={(written.sourceQuote || answer) && key==='summary'?5:3} value={written[key]} aria-label={label} placeholder="원문을 대조하고 직접 적어 주세요."
                onChange={e=>{if(key==='question') retireAnswer();setQuoteChecked(false);setEdits({...edits,[key]:e.target.value});}}/>
            </label>)}
          {(written.sourceQuote || answer) && <label className="quote-review">
            <input type="checkbox" checked={quoteChecked} onChange={e=>setQuoteChecked(e.target.checked)}/>
            <span>회원에게 보여 줄 문장만 남겼고, 수치와 제한을 원문과 대조했습니다.</span>
          </label>}
          {[written.question,written.summary,written.check].some(v=>!v.trim()) &&
            <p role="alert" className="memo-warning">근거와 표현을 확인하지 못한 문장은 비워 두었습니다.</p>}
        </> : <>
          <aside className="ai-outline">
            {(walk || hold || values.check || ai) && <strong>상담 요점 초안</strong>}
            <label>회원용 질문 · 수정 가능
              <textarea ref={memberQuestion} rows={2} aria-label="회원용 질문" value={question} placeholder="오늘 해결할 질문을 적으세요."
                onChange={e=>{stop();setCorrections(values);setWording(e.target.value);}}/></label>
            {walk && <p>걷기 희망 · {[values.when,values.place,values.walkMinutes+'분'].filter(Boolean).join(' · ')}</p>}
            {hold && <p>{hold.summary} {hold.nextCheck}</p>}
            {values.check && <p>{reminderText(values.check)}</p>}
          </aside>
          <p>빠지거나 잘못 읽은 항목만 고치세요. 불편·제한과 합의는 직접 확인합니다.</p>
          {wording===undefined && compareQuestion && <div className="source-question">
            {field('question','질문')}
            <p>원문에서 읽은 표현입니다. 수정하면 회원용 질문도 바뀝니다.</p>
          </div>}
          {checkFirst && field('check','안내문에 넣을 확인 사항')}
          <OptionalFields filled={hasBackground} label="활동과 여건 추가">
            <div className="transcript-pair">{field('age','나이',true)}{field('minutes','가능 시간 (분)',true)}</div>
            <div className="transcript-pair">{field('activity','현재 활동')}{field('experience','운동 경험')}</div>
            <div className="transcript-pair">{field('place','가능한 장소')}{field('preference','선호·여건')}</div>
          </OptionalFields>
          {!hold && <OptionalFields filled={hasWalk} label="걷기 후보 추가">
            <b>걷기 후보 · 반복 실천, 합의 전</b>
            <div className="transcript-pair">{field('when','시작 시점')}{field('walkMinutes','휴식 포함 총시간 (분)',true)}</div>
            <p>총시간을 지우면 걷기 후보와 시작 시점을 제외합니다.</p>
          </OptionalFields>}
          {!checkFirst && field('check','안내문에 넣을 확인 사항')}
        </>}
        </div>}
      </div>
      {written ? <footer>
        <span>{!reason && missingLink}원문과 세 문장을 대조한 뒤 선택하세요. 건강·제한과 실천 합의는 기록되지 않습니다.</span>
        <div className="transcript-submit">
          {!answer && <button type="submit" name="details" disabled={!reason || !complete}>문장 반영 후 여건·실천 검토</button>}
          <button type="submit" name="explain" className="primary" disabled={!reason || !complete}>실천 미정 · 설명 안내 검토</button>
        </div>
      </footer> : <footer>
        <span>{date} 회원 면담<br/>{missingLink || (canExplain ? '운동을 정하지 않으면 설명 안내만 작성하세요. 활동 여건과 제한을 확인하려면 계속하세요.' :
          quick ? '현재 불편과 담당자의 운동 제한을 각각 물어보세요. 하나라도 있거나 미확인이면 개별 확인으로 진행하세요.' :
          '불편·제한은 다음 단계에서 기록하세요. 미확인 시 실천을 보류할 수 있습니다.')}</span>
        <div className="transcript-submit">
          <button className={hold || canExplain?'':'primary'} disabled={!!pending || !!missing} type="submit">
            {confirm?'활동 여건 확인하고':'입력한 내용으로'} {walk?'걷기 후보 추가':'계속'}
          </button>
          {canExplain && <button type="submit" className="primary" name="explain" disabled={!!pending || !!missing}>설명 안내만 작성</button>}
          {hold && <button type="submit" className="primary" name="hold" disabled={!!pending || !!missing}>운동 보류 · 설명 초안 검토</button>}
          {quick && <button type="submit" name="field">활동 여건 확인 · 현재 불편과 운동 제한 모두 없음</button>}
        </div>
      </footer>}
    </form>}
  </dialog>;
}
