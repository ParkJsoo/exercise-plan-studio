import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ArrowUp, CircleAlert, FilePlus2, MessagesSquare, X } from 'lucide-react';
import { BodyInput } from './BodyInput';
import { ReplyButtons } from './ReplyButtons';
import { localDevice } from './consultationHttp';
import { source } from './bodyAdvice';
import { nextField } from './bodyChat/interview';
import { ExercisePanel } from './bodyChat/ExercisePanel';
import {storageKey, type PersonalWeek} from './personal/records';
import type {WeekPanel} from './personal/WeekPanel';
import { asksForWeek, initial as emptySession, type Session } from './bodyChat/session';
import { useBodyChat } from './bodyChat/useBodyChat';
import './bodyChat.css';

const suggestions = ['체지방량과 체지방률의 차이는?', '골격근량이 뭔가요?', '지난 검사와 비교하려면?'];

type Props = {
  close:()=>void;
  start?:'question'|'measure'|'exercise';
  prompt?:string;
  initial?:Session;
  initialWeek?:PersonalWeek;
  renderActions?:(session:Session,chooseAnswers:Ref<()=>void>)=>ReactNode;
};

export function BodyChat({close,start,prompt,initial,initialWeek,renderActions}:Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const entry=useRef<HTMLInputElement>(null);
  const feedback=useRef<HTMLDivElement>(null);
  const chooseAnswers=useRef<()=>void>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [editing,setEditing] = useState(!initial && start==='measure');
  const [weekView,setWeekView]=useState<{Panel:typeof WeekPanel}>();
  const [lastSave,setLastSave]=useState(initialWeek && initial ? {week:initialWeek,session:initial,valid:true}:undefined);
  useEffect(()=>{
    const invalidate=(e:StorageEvent)=>{
      if(!e.key || e.key===storageKey)setLastSave(prev=>prev && {...prev,valid:false});
    };
    window.addEventListener('storage',invalidate);
    return ()=>window.removeEventListener('storage',invalidate);
  },[]);
  const [planning,setPlanning]=useState(!!initialWeek);
  const [loadError,setLoadError]=useState(false);
  const [dirty,setDirty] = useState(false);
  const {session,busy,ai,setAI,input,status,retry,cancel,changeBody,type,send,quick,select,resume,hold,confirm,exclude,skip}=
    useBodyChat(initial ?? (start==='exercise' ? {...emptySession,phase:'exercise'} : emptySession),initial ? undefined : prompt);
  const {body,turns,done}=session;
  const held=session.phase==='held';
  const exercise=session.phase==='exercise';
  const inputError=input.length>160 ? '답변이 160자를 넘었어요. 내용을 나눠서 보내 주세요.' :
    input && !input.trim() ? '공백만 입력했어요. 답변을 적어 주세요.' : '';
  const issue=inputError || retry?.message;
  const welcome=!turns.length && !exercise && !held && !done;

  useEffect(()=>{
    const panel = dialog.current!;
    panel.showModal();
    return ()=>panel.close();
  },[]);
  useEffect(()=>{
    if(editing) back.current?.focus();
    else chat.current?.focus({preventScroll:true});
  },[editing]);
  useEffect(()=>{
    if(chat.current) {
      const panel=chat.current;
      panel.scrollTop=welcome ? 0 : panel.scrollHeight;
      if(document.activeElement===document.body) chat.current.focus({preventScroll:true});
    }
    if(issue)feedback.current?.scrollIntoView({block:'nearest'});
  },[session,editing,busy,status,welcome,ai,issue,retry]);

  const savedWeek=lastSave?.session===session?lastSave.week:undefined;
  const complete=!!renderActions && exercise && !busy && !session.pending && !session.editing &&
    (done || !nextField(session)) && Object.keys(session.answers).length>0;
  const ready=complete && !input.trim();
  const prior=useRef(turns.at(-1));
  useEffect(()=>{
    const latest=turns.at(-1);
    if(latest!==prior.current && ready && latest?.topic==='exercise' && asksForWeek(latest.question) && !nextField(session))
      setPlanning(true);
    prior.current=latest;
  },[session,turns,ready]);
  useEffect(()=>{
    if(!planning || weekView)return;
    let active=true;
    setLoadError(false);
    // Resolve the validator before editing so a later offline save needs no new chunk.
    Promise.all([import('./personal/WeekPanel'),import('./personal/recordsSchema')]).then(([{WeekPanel}])=>{
      if(active)setWeekView({Panel:WeekPanel});
    }).catch(()=>{if(active){setLoadError(true);setPlanning(false);}});
    return ()=>{active=false;};
  },[planning,weekView]);

  const changed=Boolean(input || dirty || (savedWeek && !lastSave?.valid) || (!savedWeek && (initial ? initial!==session :
    body || turns.length || session.skipped.length || Object.keys(session.answers).length)));
  useEffect(()=>{
    if(!changed)return;
    const protect=(event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener('beforeunload',protect);
    return ()=>window.removeEventListener('beforeunload',protect);
  },[changed]);
  function leave() {
    if (changed && !window.confirm('저장한 기록은 그대로 남고 저장하지 않은 대화와 입력 자료는 지워져요. 상담을 닫을까요?')) return;
    cancel();
    dialog.current?.close();
    close();
  }
  const button = (label:string) => <button type="button" key={label} disabled={busy} onClick={()=>void quick(label)}>{label}</button>;
  const answering=exercise && !session.pending ? nextField(session) : undefined;
  const composer=!done && <form className={exercise?"bc-inline":"bc-form"} onSubmit={event=>{event.preventDefault();void send();}}>
        {exercise && <label htmlFor="bc-answer-input">{answering?'직접 답하기':'질문하거나 답변 바꾸기'}</label>}
        <div className="bc-compose">
          <input id="bc-answer-input" ref={entry} aria-label={exercise?'운동 상담 답변 또는 체성분 질문':'체성분 질문'}
            aria-invalid={issue?true:undefined} aria-describedby={issue?'bc-feedback':undefined} readOnly={busy} value={input} autoComplete="off"
            onKeyDown={e=>{if(e.key==='Enter' && e.nativeEvent.isComposing)e.preventDefault();}}
            placeholder={answering==='minutes'?'예) 35분, 한 시간':exercise?'여기에 입력하세요':'체성분에 대해 물어보세요'} onChange={event=>{type(event.target.value);}}/>
          {busy ? <button type="button" key="cancel" onClick={cancel}>중단</button> :
            <button className="primary" type="submit" key="send" disabled={!input.trim() || !!inputError} aria-label="질문 보내기">{exercise?'보내기':<ArrowUp size={20}/>}</button>}
        </div>
        {issue ? <div className="bc-feedback" ref={feedback}>
          <CircleAlert size={19} aria-hidden="true"/>
          <p id="bc-feedback" role="status" aria-atomic="true">
            <b>아직 반영하지 않았어요.</b> {issue}{status && ' '+status}
          </p>
          <button type="button" onClick={()=>{type('');entry.current?.focus();}}>입력 지우기</button>
        </div> : (busy || status || (complete && !ready)) && <p role="status">
          {busy?'로컬 AI가 질문을 읽고 있어요…':status || '작성 중인 내용을 보내거나 지우면 내 계획을 열 수 있어요.'}
        </p>}
      </form>;
  return <dialog className="body-chat" ref={dialog} aria-label={exercise?'운동 상담 및 체성분 상담':'체성분 상담'} onCancel={event=>{
    if (event.target!==event.currentTarget) return;
    event.preventDefault();
    leave();
  }}>
    <div className="bc-head">
      <h2>{exercise ? '운동 상담' : '체성분 상담'}</h2>
      <div className="bc-tools">
        {!editing && !busy && renderActions?.(session,chooseAnswers)}
        <button type="button" className="bc-close" aria-label="상담 닫기" onClick={leave}><X size={22} aria-hidden="true"/></button>
      </div>
    </div>
    <div hidden={!editing} className="bc-editor">
      <button type="button" ref={back} onClick={()=>setEditing(false)}>← 질문으로 돌아가기</button>
      <BodyInput self value={body} onChange={value=>{changeBody(value);if (value) setEditing(false);}}
        onSkip={()=>setEditing(false)} onDraftChange={setDirty} onInvalidate={()=>{}}/>
    </div>
    {!editing && <>
      <div className="bc-measure">
        <button type="button" onClick={()=>{if(busy)cancel(); setEditing(true);}}>
          <FilePlus2 size={18} aria-hidden="true"/>{body?'결과지 입력 수정':'결과지 입력'}
        </button>
        <span>{body?body.measuredOn+' · '+body.values.length+'개 항목 확인':dirty?'확인 전 · 일반 설명만 가능':'사진, PDF 또는 직접 입력'}</span>
      </div>
      <div className="bc-scroll" ref={chat} tabIndex={0} aria-label="상담 대화" role="log">
        {welcome && <div className="bc-welcome">
          <MessagesSquare size={32} aria-hidden="true"/>
          <h3>체성분에서 어떤 부분이 궁금하세요?</h3>
          <p>결과지가 없어도 괜찮아요. 질문을 직접 쓰거나 아래에서 골라 보세요.</p>
          <div className="bc-choices"><ReplyButtons options={suggestions} disabled={busy} onSelect={quick}/></div>
        </div>}
        {turns.map((turn,i)=>retry?.recorded && i===turns.length-1 ? null : <div key={i}>
          {turn.question && <p className="bc-question">{turn.question}</p>}
          <div className="bc-answer">
            <small>{turn.method}</small>
            <p>{turn.answer}</p>
            {turn.method==='이전 질문' && <button type="button" disabled={busy} onClick={()=>{if(!input || window.confirm('작성 중인 질문을 바꿀까요?'))type(turn.question);}}>질문 불러오기</button>}
          </div>
        </div>)}
        <ExercisePanel session={session} retry={retry} busy={busy} select={select} confirm={confirm} exclude={exclude} skip={skip}>
          {exercise && composer}
        </ExercisePanel>
        <div className="bc-choices">
          {ready && <>
            <button type="button" className="bc-continue" disabled={planning} aria-haspopup="dialog" onClick={()=>setPlanning(true)}>
              {planning?'계획 여는 중…':savedWeek?'내 계획 열기':'내 계획 만들기'}
            </button>
            <button type="button" aria-haspopup="dialog" onClick={()=>chooseAnswers.current?.()}>계획 상담에 쓸 답변 고르기</button>
          </>}
          {done ? <button type="button" onClick={resume}>대화 이어가기</button> : <>
            {!exercise && !held && button('운동 상담 이어가기')}
            {(turns.length>0 || exercise) && button('여기까지 들을게요')}
          </>}
        </div>
        {loadError && <p role="alert">계획을 열지 못했어요. 연결을 확인한 뒤 다시 시도하세요.</p>}
      </div>
      {!exercise && composer}
      {!done && localDevice() && <div className="bc-settings">
        <label><input type="checkbox" checked={ai} disabled={busy} onChange={event=>setAI(event.target.checked)}/>
          이 기기의 AI로 설명과 다음 질문 고르기</label>
        {ai && <small>현재 한글 문장과 질문 항목, 응답 여부, 일정과 운동을 이어가기 어려운 점에 관한 단서를 이 기기의 서버로 보내요. 이름과 연락처는 빼주세요.</small>}
      </div>}
      <div className="bc-foot"><span>닫으면 저장하지 않은 대화와 입력 자료가 지워져요.</span>
        <a href={source} target="_blank" rel="noopener noreferrer">인바디 지표 설명 근거 ↗</a></div>
    </>}
    {planning && weekView && ready && <weekView.Panel session={session} initial={savedWeek} saved={lastSave?.valid?savedWeek:undefined} onSave={week=>setLastSave({week,session,valid:true})}
      ai={ai} setAI={setAI} back={()=>setPlanning(false)} onHold={question=>{
        setPlanning(false);
        hold(question);
      }}/>}
  </dialog>;
}
