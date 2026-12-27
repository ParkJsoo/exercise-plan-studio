import { QuestionEvidence } from './VisitEvidence';
import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, ChevronLeft, ChevronDown, Ellipsis, Pencil, Undo2 } from 'lucide-react';
import { clinicalFields, describeFact, factNames } from './visit/interview/resume';
import type { VisitDraft } from './visit/types';
import { startInterview, type InterviewEvent } from './visit/interview/session';
import { useInterviewAI } from './useInterviewAI';
import { mentionsAlias } from './visit/interview/client';
import { suggestedMinutes } from './visit/interview/extract';
import { currentTurns, questions } from './visit/interview/policy';
import type { Candidate, Topic, Turn } from './visit/interview/types';
import { fieldNames, InterviewComparison, type Choices } from './InterviewComparison';
import './guidedInterview.css';

type Props={
  previous?:VisitDraft;original?:string;
  draft:VisitDraft;epoch:number;active:boolean;alias:string;ageBand:string;
  onApply:(next:VisitDraft)=>void;onDiscard:(empty?:boolean)=>void;onHandoff:()=>void;
  onEditFacts:(field?:'health'|'restrictions',excerpt?:string)=>void;
};
const dispositions={deferred:'나중에 확인',unknown:'모름',refused:'답변 원치 않음'} as const;
const emptyChoices=():Choices=>({edits:{},checks:{}});
const inquiryPrompt='새로 문의하신 내용은 무엇인가요?';
const inquiries=['요금 문의','주말 요금 문의','운영 시간 문의','주말 운영 시간 문의','시설 이용 문의','결과 설명만'];

function QuickReplies({options,disabled,more,expanded,toggle,submit}:{
  options:string[];disabled:boolean;more:boolean;expanded:boolean;toggle:()=>void;
  submit:(text:string,inquiry?:boolean)=>void;
}){
  return <div className="guided-quick" role="group" aria-label="빠른 답변">
    <div className="guided-row">
      {options.map(option=>
        <button type="button" className="guided-chip" key={option} disabled={disabled}
          onClick={()=>submit(option)}>{option}</button>)}
      {more && <button type="button" className="guided-chip guided-inquiries" disabled={disabled}
        aria-expanded={expanded} onClick={toggle}>
        다른 문의 <ChevronDown size={15}/>
      </button>}
    </div>
    {expanded && <div role="group" aria-label="다른 문의">
      <p>{inquiryPrompt}</p>
      <div className="guided-row">{inquiries.map(option=>
        <button type="button" className="guided-chip" key={option} disabled={disabled}
          onClick={()=>submit(option,true)}>{option}</button>)}</div>
    </div>}
  </div>;
}
export function GuidedInterview({draft,previous,original,epoch,active,alias,ageBand,onApply,onDiscard,onEditFacts,onHandoff}:Props){
  const [s,setSession]=useState(()=>startInterview(draft,epoch,undefined,previous && {
    health:previous.member.health,restrictions:previous.member.restrictions,
  }));
  const [inquiriesOpen,setInquiriesOpen]=useState(false);
  const [changing,setChanging]=useState(false);
  const [prior,setPrior]=useState<{session:typeof s;wording:string|null;sameTopic:boolean}|null>(null);
  const [buffer,setBuffer]=useState('');
  const [tools,setTools]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [note,setNote]=useState(false);
  const [wording,setWording]=useState<string|null>(null);
  const [sameTopic,setSameTopic]=useState(false);
  const [target,setTarget]=useState<Candidate|null>(null);
  const [choices,setChoices]=useState<Choices>(emptyChoices);
  const history=useRef<HTMLElement>(null);
  const input=useRef<HTMLTextAreaElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const composing=useRef(false);
  const ai=useInterviewAI(s,setSession,active,alias);
  const previousRows=previous && {
    purpose:previous.question||previous.reason,place:previous.place,
    minutes:previous.member.minutes==null?'':previous.member.minutes+'분',
    preference:previous.preference,activity:previous.member.activity,experience:previous.member.experience,
  };
  const waiting=ai.mode==='waiting';
  const model=s.next.kind==='ask' && s.next.model;
  const current=!waiting && s.next.kind==='ask'?s.next.topic:null;
  const asking=!note && !target && current;
  const estimate=asking==='minutes' && !s.privateNote && !s.safety && !s.hold ? suggestedMinutes(s.turns.at(-1)) : undefined;
  const promptText=estimate ? '한 번에 '+estimate+' 정도라고 하셨는데, 몇 분으로 기록할까요?' : asking?questions[asking][0]:'';
  const more=wording===null && !previous && !s.privateNote && !s.hold && !s.safety && !s.clarify;
  const newInquiry=!!asking && more && inquiriesOpen;
  const defaults=asking==='purpose' && !more ? ['운동 시작','운동 조절','결과 설명만','시설 이용 문의'] :
    asking?questions[asking][2]:[];
  const options=estimate && wording===null?[estimate,...defaults.filter(x=>x!==estimate)]:defaults;
  const automatic=s.next.kind==='review' && !!s.next.ready && !s.extended && !previous &&
    !s.privateNote && !s.safety && !s.clarify && !s.hold && !s.candidates.some(c=>c.state==='conflict') &&
    !buffer && !note && !target && wording===null && !!s.turns.length;
  const comparing=s.stopped || automatic;
  const empty=!buffer && !s.turns.length && !alias && !ageBand && !comparing && wording===null &&
    !Object.keys(choices.edits).length && !choices.restrictionNote && !s.token.revision;
  const raw=s.turns.map(t=>t.text).join('\n');
  const [message,explain]=useState('');
  // A second tap can land on a different answer when the question changes
  // in place. Click counts can also span two distinct touch targets.
  useLayoutEffect(()=>{
    if(!changing)return;
    const timer=window.setTimeout(()=>setChanging(false),240);
    return ()=>window.clearTimeout(timer);
  },[changing]);
  function send(event:InterviewEvent){
    if(!active)return;
    setInquiriesOpen(false);setTools(false);setExpanded(event.type==='stop' && !!(s.hold || s.clarify || s.safety));
    setPrior(event.type==='submit' && event.turn.quick?{session:s,wording,sameTopic}:null);
    ai.dispatch(event);
    setWording(null);setSameTopic(false);explain('');
  }
  useLayoutEffect(()=>{
    if(!active)return;
    const containsAlias=!s.privateNote && s.turns.some(t=>mentionsAlias(t.text,alias));
    if(!containsAlias && draft.revision===s.token.draftRevision)return;
    setPrior(null);
    setInquiriesOpen(false);
    const next=ai.dispatch({type:'rebase',draft,containsAlias}).next;
    setChoices(v=>({edits:v.edits,checks:{},restrictionNote:v.restrictionNote}));
    if(asking && (buffer || wording!==null) && (newInquiry || next.kind!=='ask' || next.topic!==asking)){
      setNote(true);setSameTopic(false);
      explain('질문 조건이 달라졌습니다. 작성 중이던 답변을 별도 메모로 대조하세요.');
    }else explain('기본 정보가 바뀌었어요. 현재 기록과 비교해 반영할 항목을 다시 선택하세요.');
  },[active,alias,draft,s.turns,s.privateNote,s.token.draftRevision]);
  useLayoutEffect(()=>{
    if(comparing)panel.current?.scrollIntoView({block:'start'});
  },[comparing]);
  function submit(option?:string,inquiry=!option && newInquiry){
    const text=(option??buffer).trim();
    if(composing.current || !text || !active || (option && (buffer || !asking)))return;
    const asNote=note || !asking || (wording!==null && !sameTopic);
    const turn:Turn={id:s.turns.length+1,asked:asNote?null:inquiry?'purpose':asking||null,text,quick:!!option,
      containsAlias:mentionsAlias(text,alias),
      kind:target?'correction':asNote?'note':!s.turns.length && asking==='purpose'?'opening':'answer',
      actualQuestion:inquiry?inquiryPrompt:asking?wording??promptText:wording??undefined,
      correction:target?{targetTurnId:target.turnId,field:target.field}:undefined};
    if(option)setChanging(true);
    send({type:'submit',turn});
    setChoices(v=>({edits:v.edits,checks:{},restrictionNote:v.restrictionNote}));
    setBuffer('');setNote(false);setTarget(null);
    if(option)panel.current?.querySelector<HTMLElement>('.guided-question')?.focus({preventScroll:true});
    else input.current?.focus({preventScroll:true});
  }
  function correct(c:Candidate){
    if(buffer.trim())return;
    setInquiriesOpen(false);setExpanded(false);ai.cancel();setTarget(c);setNote(false);setWording(null);
    input.current?.focus();
  }
  const undo=prior && <button type="button" className="guided-link" aria-label="방금 답변 취소" onClick={()=>{
    setInquiriesOpen(false);ai.undo(prior.session);setWording(prior.wording);setSameTopic(prior.sameTopic);setPrior(null);
    setChoices(v=>({edits:v.edits,checks:{},restrictionNote:v.restrictionNote}));explain('');
  }}><Undo2 size={15}/> 취소</button>;
  function finish(){
    if(wording!==null && !buffer.trim()){
      explain('다듬은 질문에 대한 답변을 기록하거나 원래 질문으로 돌아가세요.');return;
    }
    if(buffer.trim() || target){
      explain('작성 중인 답변을 기록하거나 비워 주세요. 정정 중이면 먼저 정정을 마쳐 주세요.');
      input.current?.focus();return;
    }
    send({type:'stop'});
  }
  const changeMode=(asNote:boolean)=>{setInquiriesOpen(false);setTools(false);ai.cancel();setNote(asNote);setWording(null);setTarget(null);};
  const pending=!!buffer.trim() || !!target || wording!==null;
  const turns=currentTurns(s);
  const request=s.candidates.find(c=>c.field==='request' && c.state==='proposed');
  const question=turns.find(t=>t.id===request?.turnId)?.text || draft.question;
  const hasRecord=!!s.turns.length || !!Object.keys(s.skipped).length;
  const recordToggle=hasRecord && <button type="button" className="guided-link" aria-expanded={expanded}
    aria-label={comparing?'면담 원문':'면담 기록 보기 및 수정'} onClick={()=>setExpanded(!expanded)}>
    {comparing?'면담 원문':`답변 ${s.turns.length}개 · 보기 및 수정`} <ChevronDown size={16}/>
  </button>;
  const record=<div hidden={!expanded} className="guided-transcript">
    {s.turns.slice().reverse().map(t=><article key={t.id}>
          <small>{t.id} · {t.quick?'빠른 답변 · ':''}{t.actualQuestion || (t.kind==='correction'?'정정':'추가 메모')}</small>
          {!s.candidates.some(c=>c.turnId===t.id && c.quote===t.text && c.state==='proposed') && <p>{t.text}</p>}
          {s.candidates.filter(c=>c.turnId===t.id).map(c=><div className="guided-fact" key={c.field}>
            <span>{fieldNames[c.field]}</span><b>{c.state==='superseded'?<s>{c.quote}</s>:c.quote}
              {c.state==='conflict'?' · 상충':''}{c.source==='model'?' · AI 인용':''}</b>
            {!comparing && c.state!=='superseded' && <button type="button" disabled={pending} aria-label={fieldNames[c.field]+' 정정'}
              className="guided-link" onClick={()=>correct(c)}>정정</button>}
          </div>)}
        </article>)}
        {(Object.keys(s.skipped) as Topic[]).map(t=><div className="guided-skip" key={t}>
          <span>{questions[t][0]} · {dispositions[s.skipped[t]!]}</span>
          {!comparing && <button type="button" disabled={pending} onClick={()=>send({type:'reopen',topic:t})}><ChevronLeft size={14}/>다시 열기</button>}
        </div>)}
  </div>;
  return <div className="guided-interview" ref={panel}>
    <div className="guided-title">
      <div className="guided-person">
        <h2>{alias.trim()?alias.trim()+' · ':''}면담</h2>
        <button className="guided-link" type="button" aria-label="기본 정보 수정" title="기본 정보 수정" onClick={()=>onEditFacts()}>
          {draft.member.age!=null?draft.member.age+'세':ageBand && '연령대 · '+ageBand}{draft.body && ' · '+draft.body.measuredOn+' 측정'} <Pencil size={15}/>
        </button>
      </div>
      <div className="guided-row">
        <button type="button" className="guided-link" onClick={onHandoff}>중단·인계</button>
        <button type="button" className="guided-link" aria-label="면담 더보기" title="면담 더보기" aria-expanded={tools}
          onClick={()=>setTools(!tools)}><Ellipsis size={22}/></button>
      </div>
    </div>
    {tools && <div className="guided-row guided-tools">
      {asking && !comparing && <>
        <button type="button" disabled={pending} onClick={()=>send({type:'other'})}>다른 질문</button>
        {wording===null && <button type="button" disabled={!!buffer.trim()}
          onClick={()=>{setTools(false);ai.cancel();setSameTopic(false);setInquiriesOpen(false);setWording(promptText);}}>질문 다듬기</button>}
        {(['unknown','refused'] as const).map(d=><button type="button" key={d} disabled={pending}
          onClick={()=>send({type:'skip',topic:asking,disposition:d})}>{dispositions[d]}</button>)}
      </>}
      {current && !comparing && !note && !target && <button type="button" disabled={pending}
        onClick={()=>changeMode(!note)}>추가 메모</button>}
      {!comparing && ai.local && <button type="button" onClick={()=>{ai.toggle(!ai.enabled);setTools(false);}}>{ai.enabled?'AI 중지':'AI 다시 사용'}</button>}
      <button type="button" onClick={()=>onDiscard(empty)}>{empty?'항목별 입력으로':'면담 버리기'}</button>
      {asking && !comparing && <small>{model?'AI 추천':'기본 질문'} · {s.next.why}</small>}
    </div>}
    <div className="guided-columns">
      <section className="guided-main" aria-label="면담 진행">
        {previous && <button type="button" className="guided-link guided-history-link"
          onClick={()=>{history.current?.focus({preventScroll:true});history.current?.scrollIntoView({block:'start'});}}>
          이전 상담 기록 보기 · {previous.date}
        </button>}
        {!comparing && (ai.notice || ai.mode==='retry' || ai.retry) && <div className="guided-ai">
          {ai.notice && <p role="status">{ai.notice}</p>}
          {ai.mode==='retry' && <p role="status">다시 대조 중입니다. 지금 질문은 유지합니다.</p>}
          {ai.retry && !pending && !note && <button type="button" onClick={ai.retry}>이 답변 다시 시도</button>}
        </div>}
        {message && <p role="status" className="guided-warning">{message}</p>}
        {comparing && hasRecord && <div className="guided-original">
          <div className="guided-row">{recordToggle}
            {automatic && prior && <span className="guided-last">{s.turns.at(-1)?.text}{undo}</span>}
          </div>{record}</div>}
        {comparing?<InterviewComparison automatic={automatic} changing={changing} alias={alias} draft={draft} session={s} choices={choices} update={setChoices}
          apply={onApply} edit={()=>onEditFacts('health',raw)} back={()=>send({type:'continue'})}/>:
          <>
            <div className="guided-question" tabIndex={-1} aria-live="polite" data-topic={current??s.next.kind} data-source={waiting?'waiting':model?'model':'rule'}>
              {waiting?<>
                <h3>다음 질문 정리 중</h3>
                <div className="guided-row">
                  <button type="button" onClick={ai.cancel}>기본 질문 바로 사용</button>
                  <button type="button" onClick={()=>changeMode(true)}>추가 메모</button>
                </div>
              </>:<>
              {asking && <div className="guided-tag">{model?'AI 추천 · ':''}질문 {s.turns.length+1}</div>}
              <h3>{target?fieldNames[target.field]+' · '+target.quote:note?'더 들은 내용을 적어 주세요.':
                asking?wording??promptText:s.next.kind==='hold'?'전문가 확인이 필요해요':
                s.next.kind==='clarify'?'원문을 확인해 주세요':previous && !s.turns.length?'이전에 비해 달라진 점이 있나요?':'여기까지 정리할까요?'}</h3>
              {!asking && <p>{target?'선택한 항목만 바꿉니다. 다른 내용은 그대로 남아요.':note?'기존 질문과 연결하지 않고 기록합니다.':s.next.why}</p>}
              {asking && wording!==null && <button type="button" className="guided-link" disabled={!!buffer.trim()} onClick={()=>setWording(null)}>원래 질문으로</button>}
              {asking && wording!==null && <><input aria-label="실제로 물은 질문" value={wording}
                onChange={e=>{setWording(e.target.value);setSameTopic(false);}}/>
                <label><input type="checkbox" checked={sameTopic} onChange={e=>setSameTopic(e.target.checked)}/>
                  원래 질문과 같은 항목으로 기록</label>
                {!sameTopic && <p>답변은 별도 메모로 남습니다.</p>}</>}
              </>}
            </div>
            <div className="guided-input">
              {asking && (wording===null || sameTopic) && !!options.length &&
                <QuickReplies key={s.token.revision} options={options} disabled={!!buffer || changing} submit={submit}
                  more={more} expanded={newInquiry} toggle={()=>setInquiriesOpen(!newInquiry)}/>}
              {target && <button className="guided-link" type="button" disabled={!!buffer.trim()} onClick={()=>{setTarget(null);setBuffer('');}}>정정 취소</button>}
              {note && current && <button type="button" className="guided-link" disabled={pending} onClick={()=>changeMode(false)}>질문으로</button>}
              <div className="guided-compose">
              <textarea id="guided-answer" aria-label="면담 답변" ref={input} rows={1}
                value={buffer} placeholder={target?'정정할 값 입력':newInquiry?'다른 문의 직접 입력':asking?'답변 직접 입력':'추가로 들은 내용이 있다면 입력하세요'}
                onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}}
                onKeyDown={e=>{
                  if(e.key==='Enter' && !e.nativeEvent.isComposing && !e.shiftKey && !composing.current){
                    e.preventDefault();submit();
                  }
                }} onChange={e=>{ai.cancel();if(waiting)setNote(true);setBuffer(e.target.value);explain('');}}/>
                <button type="button" className="primary" aria-label="답변 기록" title="답변 기록 (Enter)"
                  onClick={()=>submit()} disabled={!buffer.trim()}><ArrowUp size={21}/></button>
              </div>
              {prior && !pending && !note && <div className="guided-last">
                <span role="status">{s.turns.at(-1)?.text} 기록됨</span>
                {undo}
              </div>}
            </div>
            <div className="guided-bottom">
              {asking && <button type="button" className="guided-link" disabled={pending}
                onClick={()=>send({type:'skip',topic:asking,disposition:'deferred'})}>나중에 확인</button>}
              <button type="button" className={current || waiting?'guided-link guided-finish':'primary guided-finish'} onClick={finish}>여기까지 정리 <ArrowRight size={16}/></button>
            </div>
          </>}
      </section>
      <aside className="guided-record" aria-label="면담 기록">
        {active && !comparing && !pending && !waiting && !s.privateNote && !s.clarify && !s.safety && !s.hold &&
          !s.candidates.some(c=>c.state==='conflict') && s.purpose!=='facility' &&
          <QuestionEvidence key={s.token.revision} draft={draft} question={question} ageBand={ageBand}
            notes={[original ?? '',...turns.map(t=>t.text)]} />}
        {!comparing && hasRecord && <div>{recordToggle}{record}</div>}
        {(s.safety || s.hold || s.privateNote || s.clarify) && <p className="guided-warning">
          {[s.safety?'불편·제한 직접 확인':'',s.hold?'운동 보류':'',s.privateNote?'비공개 정보 대조':'',s.clarify?'정정 내용 대조':''].filter(Boolean).join(' · ')}</p>}
        {previous && previousRows && <section className="guided-prior" ref={history} tabIndex={-1} aria-label="이전 상담 기록">
          <strong>이전 상담 기록 · {previous.date}</strong>
          {(Object.keys(previousRows) as (keyof typeof previousRows)[]).map(key=>{
            if(!previousRows[key])return null;
            const label=key==='purpose'?'상담 목적':fieldNames[key];
            const askedAlready=s.candidates.some(c=>c.field===(key==='purpose'?'request':key) && c.state!=='superseded');
            return <div className="guided-fact" key={key}>
              <span>{label}</span><b>{previousRows[key]}</b>
              {!askedAlready && !comparing && !s.safety && !s.hold && !s.privateNote && !s.clarify &&
               !s.candidates.some(c=>c.state==='conflict') &&
                <button className="guided-link" type="button" disabled={pending} aria-label={label+' 다시 묻기'}
                  onClick={()=>{
                    setNote(false);send({type:'revisit',topic:key});
                    panel.current?.scrollIntoView({block:'start'});
                  }}>다시 묻기</button>}
            </div>;
          })}
          {clinicalFields.map(key=><p key={key}>{factNames[key]} · {describeFact(previous.member[key])}</p>)}
          <small>이번 면담과 대조하기 전에는 이전 건강 확인과 운동 합의를 사용하지 않습니다.</small>
          <button className="guided-link guided-history-link" type="button" onClick={()=>panel.current?.scrollIntoView({block:'start'})}>
            {comparing?'반영할 내용으로':'면담 질문으로'}
          </button>
          {original && <details><summary>이전 메모 원문 대조</summary><p>{original}</p></details>}
        </section>}
      </aside>
    </div>
  </div>;
}
