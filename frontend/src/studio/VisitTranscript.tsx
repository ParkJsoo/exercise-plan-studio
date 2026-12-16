import { useEffect, useRef, useState } from 'react';
import { VisitFieldNotes } from './VisitFieldNotes';
import type { VisitDraft } from './visitModel';
import { applyInterview, confirmFieldInterview, fieldEligible, visitorQuestion, reminderText, holdWording } from './visit/memo';
import { interviewCaution, parseTranscript } from './visit/transcript';
import { askLocal } from './visit/localInterview';
import './visitTranscript.css';

type Answers = ReturnType<typeof parseTranscript>;
type Props = { draft:VisitDraft; startMemo:boolean; apply:(draft:VisitDraft, original:string, review:boolean,explanation?:boolean)=>void };
export const visitReasons = ['측정 결과 이해', '운동 시작', '현재 운동 조절', '생활 속 활동 방법'];

export function VisitTranscript(props: Props) {
  const [open,setOpen]=useState(props.startMemo);
  return <div className="visit-transcript">
    <button type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <strong>회원의 말로 한 번에 입력</strong>
      <span>짧은 메모로 상담 요점과 안내문 초안을 만드세요.</span>
    </button>
    {open && <TranscriptDialog {...props} close={()=>setOpen(false)}/>}
  </div>;
}

function TranscriptDialog({draft,apply,close}:Props & {close:()=>void}) {
  const {date}=draft;
  const [fieldDraft,setFieldDraft]=useState<VisitDraft|null>(null);
  const [wording,setWording]=useState<string>();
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
      setAi(result);
      if(!result.added.length) setNotice('추가로 확인할 수 있는 인용이 없습니다. 기본 정리 내용을 확인하세요.');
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
  const suggested=walk && /(?:걷기|운동)\s*시작/.test(values.question ?? '') ? '운동 시작' : '';
  const question=wording ?? visitorQuestion(values);
  const caution=interviewCaution(text);
  const reason=manualReason || suggested;
  const confirm=!!values.activity?.trim() && !!values.experience?.trim();
  const hold=!walk && !draft.summary && !draft.nextCheck && !values.check && holdWording(text);
  const quick=reason && !pending && question.trim() && wording===undefined && !caution && fieldEligible(draft,values,text);
  function submit(path:string|null) {
    if(pending || !text.trim() || !reason || !question.trim()) return;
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
      if(checked){setFieldDraft(checked);return;}
    }
    apply(next,text,false);
    close();
  }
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
    if(!(text || corrections || reason || fieldDraft) || window.confirm('입력한 원문과 수정 내용을 버릴까요?')) close();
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
    {fieldDraft ? <VisitFieldNotes initial={fieldDraft} original={text} cancel={cancel}
      apply={(next,review)=>{apply(next,text,review);close();}}/> :
    <form onKeyDown={e=>{
      if(e.key==='Enter' && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing) e.preventDefault();
    }} onSubmit={e=>{
      e.preventDefault();
      submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('name') ?? null);
    }}>
      <header><h2 id="transcript-heading">한 번의 메모로 상담 준비</h2><button type="button" onClick={cancel}>취소</button></header>
      <div className="transcript-columns">
        <div>
          <label>회원이 한 말
            <small>이름·내부 메모 제외 · 원문은 저장되지 않습니다.</small>
            <textarea aria-label="회원이 한 말" rows={5} maxLength={4000} value={text} readOnly={!!corrections}
              onKeyDown={e=>{
                if((e.ctrlKey || e.metaKey) && e.key==='Enter' && !e.nativeEvent.isComposing){
                  e.preventDefault();
                  organize();
                }
              }}
              placeholder="예) 42세 운동 시작 고민. 평소 출근길 걸음. 작년 수영. 회사 복도, 점심 직후 15분 여유. 걷기 8분 희망. 개방 시간 확인"
              onChange={e=>{stop();setAi(undefined);setText(e.target.value);}}/>
          </label>
          {!corrections && <div className="local-assist">
            {pending ? <button type="button" onClick={stop}>정리 중단</button>
              : ai ? <button type="button" onClick={()=>{setAi(undefined);setNotice('');}}>기본 정리로 돌아가기</button>
              : <button type="button" disabled={!text.trim() || text.length>1000} onClick={organize}>로컬 AI로 정리</button>}
            <p role="status">{pending ? 'Qwen3가 원문에서 관련 표현을 찾고 있습니다…' : notice ||
              (ai ? 'AI가 보완한 '+ai.added.length+'개 항목을 원문과 대조하세요. 해석이 틀릴 수 있습니다.'
                : text.length>1000 ? 'AI 정리는 1,000자까지 가능합니다.' : '빈칸이 있으면 이 컴퓨터의 Ollama로 메모를 보내 보완하세요.')}</p>
          </div>}
          {corrections && <button type="button" onClick={()=>{
            if(window.confirm('수정한 항목을 원문 기준으로 되돌리고 다시 입력할까요?')) {setCorrections(null);setWording(undefined);setAi(undefined);}
          }}>원문 다시 편집</button>}

          <b>방문 이유{!manualReason && suggested && ' · 질문에서 제안'}</b>
          <div className="transcript-reasons">{visitReasons.map(r=><button key={r} type="button" aria-pressed={reason===r} onClick={()=>setReason(r)}>{r}</button>)}</div>
          {text.trim() && <aside className="ai-outline">
            <strong>상담 요점 초안</strong>
            <label>회원용 질문 · 수정 가능
              <textarea rows={2} aria-label="회원용 질문" value={question} placeholder="오늘 해결할 질문을 적으세요."
                onChange={e=>{stop();setCorrections(values);setWording(e.target.value);}}/></label>
            {walk && <p>걷기 희망 · {[values.when,values.place,values.walkMinutes+'분'].filter(Boolean).join(' · ')}</p>}
            {hold && <p>{hold.summary} {hold.nextCheck}</p>}
            {values.check && <p>{reminderText(values.check)}</p>}
          </aside>}
          {caution && <p role="alert" className="memo-warning">{caution}</p>}
        </div>
        <div>
          <b>원문 대조 · {ai?'기본 정리 + 로컬 AI':'기본 정리'}</b>
          <p>빠지거나 잘못 읽은 항목만 고치세요. 불편·제한과 합의는 직접 확인합니다.</p>
          {wording===undefined ? field('question','질문') : <p>회원용 질문을 직접 수정했습니다.</p>}
          <div className="transcript-pair">{field('age','나이',true)}{field('minutes','가능 시간 (분)',true)}</div>
          <div className="transcript-pair">{field('activity','현재 활동')}{field('experience','운동 경험')}</div>
          <div className="transcript-pair">{field('place','가능한 장소')}{field('preference','선호·여건')}</div>
          {!hold && <>
            <b>걷기 후보 · 반복 실천, 합의 전</b>
            <div className="transcript-pair">{field('when','시작 시점')}{field('walkMinutes','휴식 포함 총시간 (분)',true)}</div>
            <p>총시간을 지우면 걷기 후보와 시작 시점을 제외합니다.</p>
          </>}
          {field('check','안내문에 넣을 확인 사항')}
        </div>
      </div>
      <footer>
        <span>{date} 회원 면담<br/>{!text.trim() || !reason || !question.trim() ? '메모와 질문을 입력하고 방문 이유를 선택하세요.' :
          quick ? '현재 불편과 담당자의 운동 제한을 각각 물어보세요. 하나라도 있거나 미확인이면 개별 확인으로 진행하세요.' :
          '불편·제한은 다음 단계에서 기록하세요. 미확인 시 실천을 보류할 수 있습니다.'}</span>
        <div className="transcript-submit">
          <button className={quick?'':'primary'} disabled={pending || !text.trim() || !reason || !question.trim()} type="submit">
            {confirm?'활동 여건 확인하고':'입력한 내용으로'} {walk?'걷기 후보 추가':'계속'}
          </button>
          {hold && <button type="submit" className="primary" name="hold" disabled={pending || !reason || !question.trim()}>운동 보류 · 설명 초안 검토</button>}
          {quick && <button type="submit" name="field">활동 여건 확인 · 현재 불편과 운동 제한 모두 없음</button>}
        </div>
      </footer>
    </form>}
  </dialog>;
}
