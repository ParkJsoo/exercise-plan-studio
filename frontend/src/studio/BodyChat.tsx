import { useEffect, useRef, useState } from 'react';
import { ArrowUp, FilePlus2, X } from 'lucide-react';
import { BodyInput, type BodyMeasurement } from './BodyInput';
import { askLocal, canAskLocal, classify, correctsMeasurement, explain, setting, source, type Topic } from './bodyAdvice';
import './bodyChat.css';

const steps = [
  ['목표', '운동으로 가장 바라는 변화가 뭔가요?', '체력 키우기', '체지방 관리', '근력 키우기'],
  ['평소 활동', '요즘 주로 어떤 활동을 하세요?', '거의 하지 않아요', '생활 속 걷기', '규칙적인 운동'],
  ['장소', '어디에서 할 수 있나요?', '집', '야외', '운동 시설'],
  ['가능 시간', '한 번에 낼 수 있는 시간은 얼마인가요?', '10분', '20분', '30분', '아직 몰라요'],
];
type Turn = { question: string; topic: Topic; method: string; answer: string };
const suggestions = ['체지방량과 체지방률의 차이는?', '골격근량이 뭔가요?', '지난 검사와 비교하려면?'];
const loopback = ['127.0.0.1','localhost','[::1]'].includes(location.hostname);

export function BodyChat({close}: {close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const chat = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [busy,setBusy] = useState(false);
  const [ai,setAI] = useState(false);
  const [input,setInput] = useState('');
  const [status,setStatus] = useState('');
  const [body,setBody] = useState<BodyMeasurement | null>(null);
  const [editing,setEditing] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [turns,setTurns] = useState<Turn[]>([]);
  const [done,setDone] = useState(false);
  const [exercise,setExercise] = useState(false);
  const [answers,setAnswers] = useState(['','','','']);
  const held = turns.some(turn=>turn.topic==='safety');
  const index = answers.indexOf('');
  const step = steps[index];
  function choose(i:number,value:string) {
    setAnswers(old=>old.map((answer,j)=>i===j ? value : answer));
  }

  useEffect(()=>{
    const panel = dialog.current!;
    panel.showModal();
    return ()=>{ pending.current?.abort(); pending.current=null; panel.close(); };
  },[]);
  useEffect(()=>{
    if(chat.current) chat.current.scrollTop=chat.current.scrollHeight;
  },[turns,editing,busy,status,answers,done]);

  function cancel() {
    pending.current?.abort();
    pending.current=null;
    setBusy(false);
    setStatus('대기를 중단했어요. 입력한 질문은 그대로 두었어요.');
  }
  function leave() {
    if ((input || body || dirty || turns.length) && !window.confirm('현재 상담과 입력한 자료가 모두 지워집니다. 닫을까요?')) return;
    cancel();
    close();
  }
  function measurement(value: BodyMeasurement | null) {
    setStatus('');
    setBody(value);
    // Retain the questions and safety context, retire all old interpretations.
    setTurns(old=>old.filter(t=>t.question).map(t=>
      ['mass','fat','ratio','muscle','weight','overview'].includes(t.topic)
        ? {...t,method:'이전 질문',answer:'측정 자료가 바뀌어 이전 설명을 지웠어요.'}
        : t));
    if (value) {
      setEditing(false);
      setTurns(old=>[...old,{question:'',topic:'overview',method:value.measuredOn+' 확인값',answer:explain('overview',value)}]);
    }
  }
  async function submit(text:string, quick=false) {
    const question=text.trim();
    if (!question || pending.current) return;
    setStatus('');
    let topic = classify(question,body,turns.at(-1)?.topic);
    const schedule=topic!=='safety' && !correctsMeasurement(question) &&
      (exercise || question.includes('운동')) && setting(question,answers[3]);
    if (schedule) topic='exercise';
    if (topic==='restriction' && held) topic='safety';
    let method='기본 안내';
    if (!quick && ai && canAskLocal(question,topic)) {
      const controller = new AbortController();
      pending.current=controller;
      setBusy(true);
      const timer = window.setTimeout(()=>controller.abort(),12000);
      try {
        const choice=await askLocal(question,controller.signal);
        if (pending.current!==controller || controller.signal.aborted) return;
        if (choice!=='unknown' && (topic==='unknown' || topic===choice)) {
          topic=choice;
          method='로컬 AI가 고른 설명';
        }
      } catch {
        if (pending.current!==controller) return;
        setStatus('로컬 AI가 질문을 처리하지 못했어요. 다시 보내거나 기본 안내로 물어보세요.');
        return;
      } finally {
        clearTimeout(timer);
        if (pending.current===controller) { pending.current=null; setBusy(false); }
      }
    }
    if (!quick) setInput('');
    if (body && !schedule && correctsMeasurement(question)) {
      measurement(null);
      setStatus('이전 수치 사용을 멈췄어요. 결과지 입력에서 정정한 값을 다시 확인해 주세요.');
    }
    if (topic==='exercise') {
      if (held) topic='safety';
      else {
        setExercise(true);
        if (schedule) {
          if (schedule.place) choose(2,schedule.place);
          choose(3,schedule.time);
        }
      }
    }
    if (topic==='safety') setExercise(false);
    if (topic==='finish') setDone(true);
    const answer = schedule && !held
      ? schedule.time ? '말씀하신 운동 여건을 아래에 반영했어요. 다르면 해당 항목을 수정해 주세요.'
        : '기존 시간은 제외했어요. 가능한 시간을 다시 알려 주세요.'
      : explain(topic,body);
    setTurns(old=>[...old,{question,topic,method,answer}]);
  }
  const button = (label:string) => <button type="button" key={label} disabled={busy} onClick={()=>void submit(label,true)}>{label}</button>;
  return <dialog className="body-chat" ref={dialog} aria-label="체성분 상담" onCancel={event=>{event.preventDefault();leave();}}>
    <div className="bc-head">
      <h2>체성분 상담</h2>
      <button type="button" aria-label="상담 닫기" onClick={leave}><X size={22}/></button>
    </div>
    <div hidden={!editing} className="bc-editor">
      <button type="button" onClick={()=>setEditing(false)}>← 질문으로 돌아가기</button>
      <BodyInput self value={body} onChange={measurement} onDraftChange={setDirty} onInvalidate={()=>{}}/>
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
        {!turns.length && <div className="bc-choices">{suggestions.map(button)}</div>}
        {turns.map((turn,i)=><div key={i}>
          {turn.question && <p className="bc-question">{turn.question}</p>}
          <div className="bc-answer">
            <small>{turn.method}</small>
            <p>{turn.answer}</p>
            {turn.method==='이전 질문' && <button type="button" disabled={busy} onClick={()=>{if(!input || window.confirm('작성 중인 질문을 바꿀까요?'))setInput(turn.question);}}>질문 불러오기</button>}
          </div>
        </div>)}
        {(exercise || (held && answers.some(Boolean))) && <div className="bc-answer">
          {answers.map((answer,i)=>answer && <div key={i} className="bc-line">
            <span>{steps[i][0]} · {answer}</span>
            {!done && !held && <button type="button" disabled={busy} aria-label={steps[i][0]+' 수정'} onClick={()=>choose(i,'')}>수정</button>}
          </div>)}
          {held ? <p>기존에 선택한 여건이에요. 제한을 먼저 확인해야 하므로 운동 상담은 보류했어요.</p> : !done && step ? <>
            <strong>{step[1]}</strong>
            <div className="bc-choices">{step.slice(2).map(option=><button type="button" key={option}
              disabled={busy} onClick={()=>choose(index,option)}>{option}</button>)}</div>
          </> : <p>전문가와 상의할 내용이에요. 운동 경험과 현재 불편한 증상, 운동 제한을 함께 확인한 뒤 종목과 분량을 정하세요.</p>}
        </div>}
        {busy && <p role="status">로컬 AI가 질문을 읽고 있어요…</p>}
        {status && <p role="status">{status}</p>}
        <div className="bc-choices">
          {done ? <button type="button" onClick={()=>setDone(false)}>대화 이어가기</button> : <>
            {!exercise && !held && button('운동 상담 이어가기')}
            {turns.length>0 && button('여기까지 들을게요')}
          </>}
        </div>
      </div>
      {!done && <form onSubmit={event=>{event.preventDefault();void submit(input);}}>
        <div className="bc-compose">
          <input aria-label="체성분 질문" maxLength={160} readOnly={busy} value={input} autoComplete="off"
            placeholder="체성분에 대해 물어보세요" onChange={event=>{setInput(event.target.value);setStatus('');}}/>
          {busy ? <button type="button" key="cancel" onClick={cancel}>중단</button> :
            <button className="primary" type="submit" key="send" disabled={!input.trim()} aria-label="질문 보내기"><ArrowUp size={20}/></button>}
        </div>
        {loopback && <label><input type="checkbox" checked={ai} disabled={busy} onChange={event=>setAI(event.target.checked)}/>
          로컬 AI로 질문 분류</label>}
        {ai && <small>한글 질문만 이 기기의 서버에 보냅니다. 이름 등 개인정보는 빼주세요. 숫자가 든 질문은 기본 안내를 사용해요.</small>}
      </form>}
      <div className="bc-foot"><span>닫으면 대화와 입력 자료가 지워져요.</span>
        <a href={source} target="_blank" rel="noopener noreferrer">인바디 지표 설명 근거 ↗</a></div>
    </>}
  </dialog>;
}
