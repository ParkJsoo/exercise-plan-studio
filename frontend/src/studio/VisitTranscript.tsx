import { useEffect, useRef, useState } from 'react';
import { parseTranscript } from './visit/transcript';
import { askLocal } from './visit/localInterview';
import './visitTranscript.css';

type Answers = ReturnType<typeof parseTranscript>;
type Props = { date:string; apply:(answers:Answers, reason:string, original:string)=>void };
export const visitReasons = ['측정 결과 이해', '운동 시작', '현재 운동 조절', '생활 속 활동 방법'];

export function VisitTranscript(props: Props) {
  const [open,setOpen]=useState(false);
  return <div className="visit-transcript">
    <button type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <strong>회원의 말로 한 번에 입력</strong>
      <span>짧은 메모로 상담 요점과 안내문 초안을 만드세요.</span>
    </button>
    {open && <TranscriptDialog {...props} close={()=>setOpen(false)}/>}
  </div>;
}

function TranscriptDialog({date,apply,close}:Props & {close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [text,setText]=useState('');
  const [manualReason,setReason]=useState('');
  const [corrections,setCorrections]=useState<Answers|null>(null);
  const request=useRef<AbortController|null>(null);
  const [pending,setPending]=useState(false);
  const [ai,setAi]=useState<Awaited<ReturnType<typeof askLocal>>>();
  const [notice,setNotice]=useState('');
  useEffect(()=>()=>request.current?.abort(),[]);
  function stop(){
    request.current?.abort();
    request.current=null;
    setPending(false);
    setNotice('');
  }
  async function organize(){
    if(request.current || corrections || ai || !text.trim() || text.length>1000) return;
    const controller=new AbortController();
    request.current=controller;
    setPending(true);
    setNotice('');
    const timer=window.setTimeout(()=>controller.abort(),32000);
    try {
      const result=await askLocal(text,controller.signal);
      if(controller.signal.aborted) return;
      if(result.added.length) setAi(result);
      else setNotice('추가로 확인할 수 있는 인용이 없습니다. 기본 정리 내용을 확인하세요.');
    } catch(error) {
      if(request.current===controller) setNotice(error instanceof Error && /^(이름,|다른 메모)/.test(error.message)
        ? error.message : '로컬 AI에 연결하지 못했습니다. API와 Ollama 실행을 확인하거나 기본 정리로 계속하세요.');
    } finally {
      window.clearTimeout(timer);
      if(request.current===controller){
        request.current=null;
        setPending(false);
      }
    }
  }
  const values=corrections ?? ai?.values ?? parseTranscript(text);
  const walk=!!values.walkMinutes;
  const suggested=ai && walk && /걷기 시작|운동 시작/.test(values.question ?? '') ? '운동 시작' : walk && /(?:걷기|운동)\s*시작\s*[?？]$/.test(values.question ?? '') ? '운동 시작' : '';
  const reason=manualReason || suggested;
  const confirm=!!values.activity?.trim() && !!values.experience?.trim();
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    el.querySelector('textarea')?.focus();
    return ()=>el.close();
  },[]);
  useEffect(()=>{
    const leave=(e:BeforeUnloadEvent)=>e.preventDefault();
    if(text || corrections || reason) window.addEventListener('beforeunload',leave);
    return ()=>window.removeEventListener('beforeunload',leave);
  },[text,corrections,reason]);
  function cancel(){
    if(!(text || corrections || reason) || window.confirm('입력한 원문과 수정 내용을 버릴까요?')) close();
  }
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
    <form onKeyDown={e=>{
      if(e.key==='Enter' && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing) e.preventDefault();
    }} onSubmit={e=>{
      e.preventDefault();
      if(pending || !text.trim() || !reason || !values.question?.trim()) return;
      apply(values,reason,text);
      close();
    }}>
      <header><h2 id="transcript-heading">면담 내용 정리</h2><button type="button" onClick={cancel}>취소</button></header>
      <div className="transcript-columns">
        <div>
          <label>회원이 한 말
            <textarea aria-label="회원이 한 말" rows={7} maxLength={4000} value={text} readOnly={!!corrections}
              onKeyDown={e=>{
                if((e.ctrlKey || e.metaKey) && e.key==='Enter' && !e.nativeEvent.isComposing){
                  e.preventDefault();
                  organize();
                }
              }}
              placeholder="예) 46세 / 퇴근 후 걷기 시작? / 출근길 걸음 / 작년 수영 / 회사 복도 / 15분 가능 / 퇴근 직후 걷기 10분 희망 / 확인: 개방 시간"
              onChange={e=>{stop();setAi(undefined);setText(e.target.value);}}/>
          </label>
          <div className="local-assist">
            {!corrections && (pending ? <button type="button" onClick={stop}>정리 중단</button>
              : ai ? <button type="button" onClick={()=>setAi(undefined)}>기본 정리로 돌아가기</button>
              : <button type="button" disabled={!text.trim() || text.length>1000} onClick={organize}>로컬 AI로 정리</button>)}
            <p role="status">{pending ? 'Qwen3가 원문에서 관련 표현을 찾고 있습니다…' : notice ||
              (ai ? 'AI가 보완한 '+ai.added.length+'개 항목을 원문과 대조하세요. 해석이 틀릴 수 있습니다.'
                : text.length>1000 ? 'AI 정리는 1,000자까지 가능합니다.' : '버튼 또는 Ctrl/⌘ + Enter로 이 컴퓨터의 Ollama에 메모를 보냅니다.')}</p>
          </div>
          {corrections && <button type="button" onClick={()=>{
            if(window.confirm('수정한 항목을 원문 기준으로 되돌리고 다시 입력할까요?')) {setCorrections(null);setAi(undefined);}
          }}>원문 다시 편집</button>}
          <p>기본 정리는 / 또는 줄바꿈으로 나누세요. 확인할 일은 ‘확인: 개방 시간’처럼 적으세요. 이름과 내부 메모는 빼 주세요. 원문은 상담을 닫으면 사라집니다. 반영한 항목만 저장할 수 있습니다.</p>
          <b>방문 이유{!manualReason && suggested && ' · 질문에서 제안'}</b>
          <div className="transcript-reasons">{visitReasons.map(r=><button key={r} type="button" aria-pressed={reason===r} onClick={()=>setReason(r)}>{r}</button>)}</div>
          {(ai || values.check!==undefined) && field('check','안내문에 넣을 확인 사항')}
        </div>
        <div>
          <b>정리한 내용</b>
          {ai && <aside className="ai-outline">
            <strong>상담 요점 초안</strong>
            <p>{values.question || '질문을 보완하세요'}</p>
            {walk && <p>걷기 희망 · {[values.when,values.place,values.walkMinutes+'분'].filter(Boolean).join(' · ')}</p>}
            <p>불편과 제한을 확인한 뒤 안내 문구를 검토하세요.</p>
          </aside>}
          <p>빠지거나 잘못 읽은 내용을 고쳐 주세요. 질문과 실천 내용은 안내문에 표시될 수 있습니다.</p>
          {field('question','질문')}
          <div className="transcript-pair">{field('age','나이',true)}{field('minutes','가능 시간 (분)',true)}</div>
          {field('activity','현재 활동')}{field('experience','운동 경험')}
          {field('place','가능한 장소')}{field('preference','선호·여건')}
          {(ai || walk || values.walkMinutes!==undefined) && <>
            <b>걷기 후보 · 반복 실천, 합의 전</b>
            <div className="transcript-pair">{field('when','시작 시점')}{field('walkMinutes','휴식 포함 총시간 (분)',true)}</div>
            <p>총시간을 지우면 걷기 후보와 시작 시점을 제외합니다.</p>
          </>}
        </div>
      </div>
      <footer>
        <span>{walk && <strong>걷기 후보 · 휴식 포함 총 {values.walkMinutes}분<br/></strong>}{!text.trim() || !reason || !values.question?.trim() ? '원문과 질문을 입력하고 방문 이유를 선택하세요.' :
          confirm ? date+' 회원 면담으로 활동 여건을 확인합니다.' : '활동과 경험이 모두 있어야 여건을 확인할 수 있습니다.'}
          {' '}불편과 운동 제한은 다음 화면에서 별도로 확인하세요.</span>
        <button className="primary" disabled={pending || !text.trim() || !reason || !values.question?.trim()} type="submit">
          {confirm?'활동 여건 확인하고':'입력한 내용으로'} {walk?'걷기 후보 추가':'계속'}
        </button>
      </footer>
    </form>
  </dialog>;
}
