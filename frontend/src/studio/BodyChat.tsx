import { useEffect, useRef, useState } from 'react';
import { ArrowUp, FilePlus2, X } from 'lucide-react';
import { BodyInput } from './BodyInput';
import { ReplyButtons } from './ReplyButtons';
import { localDevice } from './consultationHttp';
import { source } from './bodyAdvice';
import { ExercisePanel } from './bodyChat/ExercisePanel';
import { useBodyChat } from './bodyChat/useBodyChat';
import './bodyChat.css';

const suggestions = ['체지방량과 체지방률의 차이는?', '골격근량이 뭔가요?', '지난 검사와 비교하려면?'];

export function BodyChat({close}: {close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const [editing,setEditing] = useState(false);
  const [dirty,setDirty] = useState(false);
  const {session,busy,ai,setAI,input,status,cancel,changeBody,type,send,quick,select,resume,confirm,exclude,skip}=useBodyChat();
  const {body,turns,done}=session;
  const held=session.phase==='held';
  const exercise=session.phase==='exercise';

  useEffect(()=>{
    const panel = dialog.current!;
    panel.showModal();
    return ()=>panel.close();
  },[]);
  useEffect(()=>{
    if(chat.current) chat.current.scrollTop=chat.current.scrollHeight;
  },[session,editing,busy,status]);

  function leave() {
    if ((input || body || dirty || turns.length) && !window.confirm('현재 상담과 입력한 자료가 모두 지워집니다. 닫을까요?')) return;
    cancel();
    close();
  }
  const button = (label:string) => <button type="button" key={label} disabled={busy} onClick={()=>void quick(label)}>{label}</button>;
  return <dialog className="body-chat" ref={dialog} aria-label="체성분 상담" onCancel={event=>{event.preventDefault();leave();}}>
    <div className="bc-head">
      <h2>체성분 상담</h2>
      <button type="button" aria-label="상담 닫기" onClick={leave}><X size={22}/></button>
    </div>
    <div hidden={!editing} className="bc-editor">
      <button type="button" onClick={()=>setEditing(false)}>← 질문으로 돌아가기</button>
      <BodyInput self value={body} onChange={value=>{changeBody(value);if (value) setEditing(false);}} onDraftChange={setDirty} onInvalidate={()=>{}}/>
    </div>
    {!editing && <>
      <div className="bc-measure">
        <button type="button" onClick={()=>{if(busy)cancel(); setEditing(true);}}>
          <FilePlus2 size={18} aria-hidden="true"/>{body?'결과지 입력 수정':'결과지 입력'}
        </button>
        <span>{body?body.measuredOn+' · '+body.values.length+'개 항목 확인':dirty?'확인 전 · 일반 설명만 가능':'사진, PDF 또는 직접 입력'}</span>
      </div>
      <div className="bc-scroll" ref={chat} tabIndex={0} aria-label="상담 대화" role="log">
        <div className="bc-answer">
          <strong>결과지에서 어떤 부분이 궁금하세요?</strong>
          <p>체성분 항목을 쉽게 설명해 드릴게요. 결과지 없이 질문만 해도 괜찮아요.</p>
        </div>
        {!turns.length && <div className="bc-choices"><ReplyButtons options={suggestions} disabled={busy} onSelect={quick}/></div>}
        {turns.map((turn,i)=><div key={i}>
          {turn.question && <p className="bc-question">{turn.question}</p>}
          <div className="bc-answer">
            <small>{turn.method}</small>
            <p>{turn.answer}</p>
            {turn.method==='이전 질문' && <button type="button" disabled={busy} onClick={()=>{if(!input || window.confirm('작성 중인 질문을 바꿀까요?'))type(turn.question);}}>질문 불러오기</button>}
          </div>
        </div>)}
        <ExercisePanel session={session} busy={busy} select={select} confirm={confirm} exclude={exclude} skip={skip}/>
        {busy && <p role="status">로컬 AI가 질문을 읽고 있어요…</p>}
        {status && <p role="status">{status}</p>}
        <div className="bc-choices">
          {done ? <button type="button" onClick={resume}>대화 이어가기</button> : <>
            {!exercise && !held && button('운동 상담 이어가기')}
            {turns.length>0 && button('여기까지 들을게요')}
          </>}
        </div>
      </div>
      {!done && <form onSubmit={event=>{event.preventDefault();void send();}}>
        <div className="bc-compose">
          <input aria-label="체성분 질문" maxLength={160} readOnly={busy} value={input} autoComplete="off"
            onKeyDown={e=>{if(e.key==='Enter' && e.nativeEvent.isComposing)e.preventDefault();}}
            placeholder={exercise?'답변을 적거나 체성분을 물어보세요':'체성분에 대해 물어보세요'} onChange={event=>{type(event.target.value);}}/>
          {busy ? <button type="button" key="cancel" onClick={cancel}>중단</button> :
            <button className="primary" type="submit" key="send" disabled={!input.trim()} aria-label="질문 보내기"><ArrowUp size={20}/></button>}
        </div>
        {localDevice() && <label><input type="checkbox" checked={ai} disabled={busy} onChange={event=>setAI(event.target.checked)}/>
          로컬 AI로 질문 분류·다음 질문 선택</label>}
        {ai && <small>현재 한글 문장과 질문 항목, 응답 여부, 일정과 운동을 이어가기 어려운 점에 관한 단서를 이 기기의 서버로 보내요. 이름과 연락처는 빼주세요.</small>}
      </form>}
      <div className="bc-foot"><span>닫으면 대화와 입력 자료가 지워져요.</span>
        <a href={source} target="_blank" rel="noopener noreferrer">인바디 지표 설명 근거 ↗</a></div>
    </>}
  </dialog>;
}
