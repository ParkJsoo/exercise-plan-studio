import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ClipboardList, MessageCircleQuestion } from 'lucide-react';
import type { VisitDraft } from './visit/types';
import { startInterview, type InterviewEvent } from './visit/interview/session';
import { useInterviewAI } from './useInterviewAI';
import { questions } from './visit/interview/policy';
import type { Candidate, Topic, Turn } from './visit/interview/types';
import { fieldNames, InterviewComparison, type Choices } from './InterviewComparison';
import './guidedInterview.css';

type Props={
  draft:VisitDraft;epoch:number;active:boolean;
  onApply:(next:VisitDraft)=>void;onDiscard:(empty?:boolean)=>void;onHandoff:()=>void;
  onEditFacts:(field?:'health'|'restrictions',excerpt?:string)=>void;
};
const dispositions={deferred:'나중에 확인',unknown:'모름',refused:'답변 원치 않음'} as const;
const emptyChoices=():Choices=>({edits:{},checks:{}});
export function GuidedInterview({draft,epoch,active,onApply,onDiscard,onEditFacts,onHandoff}:Props){
  const [s,setSession]=useState(()=>startInterview(draft,epoch));
  const [buffer,setBuffer]=useState('');
  const [alias,setAlias]=useState('');
  const [ageBand,setAgeBand]=useState('');
  const [note,setNote]=useState(false);
  const [wording,setWording]=useState<string|null>(null);
  const [sameTopic,setSameTopic]=useState(false);
  const [target,setTarget]=useState<Candidate|null>(null);
  const [choices,setChoices]=useState<Choices>(emptyChoices);
  const input=useRef<HTMLTextAreaElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const composing=useRef(false);
  const ai=useInterviewAI(s,setSession,active,alias);
  const waiting=ai.mode==='waiting';
  const model=s.next.kind==='ask' && s.next.model;
  const current=!waiting && s.next.kind==='ask'?s.next.topic:null;
  const asking=!note && !target && current;
  const comparing=s.stopped;
  const empty=!buffer && !s.turns.length && !alias && !ageBand && !comparing && wording===null &&
    !Object.keys(choices.edits).length && !choices.restrictionNote && !s.token.revision;
  const raw=s.turns.map(t=>t.text).join('\n');
  const [message,explain]=useState('');
  function send(event:InterviewEvent){
    if(!active)return;
    ai.dispatch(event);
    setWording(null);setSameTopic(false);explain('');
  }
  useLayoutEffect(()=>{
    if(!active || draft.revision===s.token.draftRevision)return;
    const next=ai.dispatch({type:'rebase',draft}).next;
    setChoices(v=>({edits:v.edits,checks:{},restrictionNote:v.restrictionNote}));
    if(asking && (buffer || wording!==null) && (next.kind!=='ask' || next.topic!==asking)){
      setNote(true);setSameTopic(false);
      explain('질문 조건이 달라졌습니다. 작성 중이던 답변을 별도 메모로 대조하세요.');
    }else explain('기본 정보가 바뀌었어요. 현재 기록과 비교해 반영할 항목을 다시 선택하세요.');
  },[active,draft,s.token.draftRevision]);
  useLayoutEffect(()=>{
    if(comparing)panel.current?.scrollIntoView({block:'start'});
  },[comparing]);
  function submit(){
    if(composing.current || !buffer.trim() || !active)return;
    const asNote=note || (wording!==null && !sameTopic);
    const turn:Turn={id:s.turns.length+1,asked:asNote?null:asking||null,text:buffer.trim(),
      kind:target?'correction':asNote?'note':s.turns.length?'answer':'opening',
      actualQuestion:asking?wording??questions[asking][0]:wording??undefined,
      correction:target?{targetTurnId:target.turnId,field:target.field}:undefined};
    send({type:'submit',turn});
    setChoices(v=>({edits:v.edits,checks:{},restrictionNote:v.restrictionNote}));
    setBuffer('');setNote(false);setTarget(null);
    input.current?.focus({preventScroll:true});
  }
  function correct(c:Candidate){
    if(buffer.trim())return;
    ai.cancel();setTarget(c);setNote(false);setWording(null);
    input.current?.focus();
  }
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
  const changeMode=(asNote:boolean)=>{ai.cancel();setNote(asNote);setWording(null);setTarget(null);};
  const pending=!!buffer.trim() || !!target || wording!==null;
  return <div className="guided-interview" ref={panel}>
    <div className="guided-title">
      <h2>면담 도우미</h2>
      <div className="guided-row"><button type="button" onClick={onHandoff}>중단·인계</button>
      <button type="button" onClick={()=>onDiscard(empty)}>{empty?'항목별 입력으로':'면담 버리기'}</button></div>
    </div>
    <div className="guided-columns">
      <section className="guided-main" aria-label="면담 진행">
        {!comparing && <div className="guided-ai">
          <label><input type="checkbox" disabled={!ai.local} checked={ai.enabled}
            onChange={e=>ai.toggle(e.target.checked)}/>이 기기의 AI 사용</label>
          {!ai.local?<small>이 기기에서 로컬 주소로 열 때만 쓸 수 있어요.</small>:ai.enabled &&
            <small>기록할 때 이 답변과 질문 항목 상태를 이 기기의 모델에 보냅니다. 실명·건강 정보는 빼 주세요.</small>}
          {ai.enabled && <button type="button" className="guided-link" onClick={()=>ai.toggle(false)}>AI 중지</button>}
          {ai.notice && <p role="status">{ai.notice}</p>}
          {ai.mode==='retry' && <p role="status">다시 대조 중입니다. 지금 질문은 유지합니다.</p>}
          {ai.retry && !pending && !note && <button type="button" onClick={ai.retry}>이 답변 다시 시도</button>}
        </div>}
        {message && <p role="status" className="guided-warning">{message}</p>}
        {comparing?<InterviewComparison draft={draft} session={s} choices={choices} update={setChoices}
          apply={onApply} edit={()=>onEditFacts('health',raw)} back={()=>send({type:'continue'})}/>:
          <>
            <div className="guided-question" aria-live="polite" data-topic={current??s.next.kind} data-source={waiting?'waiting':model?'model':'rule'}>
              {waiting?<>
                <h3>다음 질문 정리 중</h3>
                <div className="guided-row">
                  <button type="button" onClick={ai.cancel}>기본 질문 바로 사용</button>
                  <button type="button" onClick={()=>changeMode(true)}>추가 메모</button>
                </div>
              </>:<>
              <div className="guided-tag"><MessageCircleQuestion size={17}/>{target?'답변 정정':note?'추가 메모':asking?model?'AI 추천':'기본 질문':'다음 단계'}</div>
              <h3>{target?fieldNames[target.field]+' · '+target.quote:note?'더 들은 내용을 적어 주세요.':
                asking?wording??questions[asking][0]:s.next.kind==='hold'?'전문가 확인이 필요해요':
                s.next.kind==='clarify'?'원문을 확인해 주세요':'여기까지 정리할까요?'}</h3>
              <p>{target?'선택한 항목만 바꿉니다. 다른 내용은 그대로 남아요.':note?'기존 질문과 연결하지 않고 기록합니다.':s.next.why}</p>
              {asking && <button type="button" className="guided-link" disabled={!!buffer.trim()}
                onClick={()=>{ai.cancel();setSameTopic(false);setWording(wording===null?questions[asking][0]:null);}}>{wording===null?'질문 다듬기':'원래 질문으로'}</button>}
              {asking && wording!==null && <><input aria-label="실제로 물은 질문" value={wording}
                onChange={e=>{setWording(e.target.value);setSameTopic(false);}}/>
                <label><input type="checkbox" checked={sameTopic} onChange={e=>setSameTopic(e.target.checked)}/>
                  원래 질문과 같은 항목으로 기록</label>
                {!sameTopic && <p>답변은 별도 메모로 남습니다.</p>}</>}
              </>}
            </div>
            <div className="guided-input">
              <div className="guided-title"><label htmlFor="guided-answer">{target?'정정할 값':asking?'내담자 답변':'면담 메모'}</label>
                {target?<button className="guided-link" type="button" disabled={!!buffer.trim()} onClick={()=>{setTarget(null);setBuffer('');}}>정정 취소</button>:
                  current && <button type="button" className="guided-link" disabled={pending} onClick={()=>changeMode(!note)}>{note?'질문으로':'추가 메모'}</button>}
              </div>
              <textarea id="guided-answer" aria-label="면담 답변" ref={input} rows={3}
                value={buffer} placeholder={target?'예) 10분':!s.turns.length?'이름과 연락처는 빼고, 오늘 나눈 이야기를 짧게 적으세요.':'들은 내용을 한 번에 적어도 돼요.'}
                onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}}
                onKeyDown={e=>{
                  if(e.key==='Enter' && !e.nativeEvent.isComposing && !e.shiftKey && !composing.current){
                    e.preventDefault();submit();
                  }
                }} onChange={e=>{ai.cancel();if(waiting)setNote(true);setBuffer(e.target.value);explain('');}}/>
              {asking && (wording===null||sameTopic) && <div className="guided-row">{questions[asking][2].map(option=>
                <button type="button" className="guided-chip" key={option} disabled={!!buffer && !questions[asking][2].includes(buffer)}
                  aria-pressed={buffer===option} onClick={()=>{ai.cancel();setBuffer(option);input.current?.focus({preventScroll:true});}}>{option}</button>)}</div>}
              <div className="guided-row guided-actions">
                <button type="button" className="primary" onClick={submit} disabled={!buffer.trim()}>답변 기록 <ArrowRight size={16}/></button>
                {asking && <button type="button" disabled={pending} onClick={()=>send({type:'other'})}>다른 질문</button>}
                {!asking && !target && !note && s.askedCount>=s.pauseAt && <button type="button" onClick={()=>send({type:'continue'})}>계속 질문하기</button>}
              </div>
              {asking && <div className="guided-row">{(Object.keys(dispositions) as (keyof typeof dispositions)[]).map(d=>
                <button type="button" className="guided-link" key={d} disabled={pending}
                  onClick={()=>send({type:'skip',topic:asking,disposition:d})}>{dispositions[d]}</button>)}</div>}
            </div>
            <div className="guided-bottom">
              <p>대화는 이 화면에만 남아요. 정리 후 선택한 내용만 상담에 옮깁니다.</p>
              <button type="button" className="guided-finish" onClick={finish}>여기까지 정리 <ArrowRight size={16}/></button>
            </div>
          </>}
      </section>
      <aside className="guided-record" aria-label="면담 기록">
        <div className="guided-title"><h3><ClipboardList size={18}/>면담 기록</h3><small>반영 전</small></div>
        <div className="guided-row">
          <button type="button" onClick={()=>onEditFacts()}>나이·측정 입력</button>
          {draft.member.age!=null && <b>{draft.member.age}세</b>}
          {draft.body && <span>{draft.body.measuredOn} 측정</span>}
        </div>
        <details><summary>임시 호칭·연령대{alias||ageBand?' · '+[alias,draft.member.age==null?ageBand:''].filter(Boolean).join(' / '):''}</summary>
          <label>호칭 (저장 안 함)<input value={alias} maxLength={25} onChange={e=>{ai.cancel();setAlias(e.target.value);}}/></label>
          {draft.member.age==null && <label>연령대 (참고용)<select value={ageBand} onChange={e=>{ai.cancel();setAgeBand(e.target.value);}}>
            <option value="">미확인</option>{['10대 이하','20대','30대','40대','50대','60대','70대 이상'].map(age=><option key={age}>{age}</option>)}
          </select></label>}
        </details>
        {(s.safety || s.hold || s.privateNote || s.clarify) && <p className="guided-warning">
          {[s.safety?'불편·제한 직접 확인':'',s.hold?'운동 보류':'',s.privateNote?'비공개 정보 대조':'',s.clarify?'정정 내용 대조':''].filter(Boolean).join(' · ')}</p>}
        {!s.turns.length && <p>답변을 기록하면 확인할 내용과 원문이 여기에 표시됩니다.</p>}
        {s.turns.slice().reverse().map(t=><article key={t.id}>
          <small>{t.id} · {t.actualQuestion || (t.kind==='correction'?'정정':'추가 메모')}</small>
          <p>{t.text}</p>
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
      </aside>
    </div>
  </div>;
}
