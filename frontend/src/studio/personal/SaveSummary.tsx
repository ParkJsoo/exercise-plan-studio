import { PlanHandoff } from './PlanHandoff';
import { useEffect, useRef, useState, type ReactElement, type Ref } from 'react';
import { X, Bookmark } from 'lucide-react';
import type { Session } from '../bodyChat/session';
import { fields, labels, type Field } from '../bodyChat/fields';
import { metricName, measurementWarning } from '../bodyMeasurement';
import { hasRecords, saveRecord, storageKey } from './records';

export function Summary({session,view='all',selection}:{session:Session;view?:'all'|'body'|'exercise';
  selection?:{hidden:Field[];toggle:(field:Field)=>void}}) {
  const {body,answers,phase}=session;
  const warning=body && measurementWarning(body);
  return <>
    {view!=='exercise' && body && <>
      <h3>체성분 · {body.measuredOn} 측정</h3>
      <dl>{body.values.map(row=><div key={row.metric}>
        <dt>{metricName(row.metric)}</dt><dd>{row.value} {row.unit}</dd>
      </div>)}</dl>
      {warning && <p className="ph-warn">{warning}</p>}
      {body.conditions && <p>측정 조건 · {body.conditions}</p>}
    </>}
    {view!=='body' && phase!=='questions' && <>
      <h3>운동 상담에서 확인한 내용</h3>
      <dl>{fields.map(field=>answers[field] && <div key={field}><dt>{selection ? <label><input type="checkbox" aria-label={labels[field]+' 함께 보기'}
          checked={!selection.hidden.includes(field)} onChange={()=>selection.toggle(field)}/>{labels[field]}</label> : labels[field]}</dt><dd>{answers[field]}</dd></div>)}</dl>
      {!!session.skipped.length && <p>나중에 확인 · {session.skipped.map(key=>labels[key]).join(', ')}</p>}
    </>}
    {phase==='held' && <p className="ph-warn">운동 상담 보류 · 증상과 운동 제한을 먼저 전문가와 확인하세요.</p>}
  </>;
}

export function PasswordForm({action,submit,create=false,busy=false}:{
  action:string;submit:(password:string)=>Promise<void>;create?:boolean;busy?:boolean;
}) {
  const [error,setError]=useState('');
  const submitting=useRef(false);
  const [waiting,setWaiting]=useState(false);
  return <form className="ph-password" autoComplete="off" onSubmit={async event=>{
    event.preventDefault();
    if(submitting.current || busy)return;
    const form=event.currentTarget;
    const values=new FormData(form);
    const password=String(values.get('secret'));
    if(create && password!==values.get('repeat'))return setError('두 비밀번호가 일치하지 않아요.');
    submitting.current=true;
    setWaiting(true);
    setError('');
    try { await submit(password); form.reset(); }
    catch(e) {setError(e instanceof Error ? e.message : '처리하지 못했어요. 다시 시도해 주세요.');}
    finally {submitting.current=false;setWaiting(false);}
  }}>
    {create && <p>비밀번호를 잊으면 기록을 복구할 수 없어요. 공용 기기에서는 저장하지 마세요.</p>}
    <label>개인 상담 비밀번호<input type="password" required minLength={12} name="secret"
      autoComplete={create?'new-password':'current-password'} placeholder="12자 이상" disabled={waiting}/></label>
    {create && <label>비밀번호 확인<input type="password" required name="repeat" autoComplete="new-password" disabled={waiting}/></label>}
    {error && <p role="alert">{error}</p>}
    <button className="ph-primary" disabled={waiting||busy}>{waiting?'처리 중…':action}</button>
  </form>;
}

export function SaveSummary({session,enter,trigger}:{trigger:Ref<HTMLButtonElement>;session:Session;enter:(screen:ReactElement)=>void}) {
  const [includeBody,setIncludeBody]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const [opened,setOpened]=useState(false);
  const [review,setReview]=useState(false);
  const [saving,setSaving]=useState(false);
  const [saved,setSaved]=useState<Session>();
  const [hidden,setHidden]=useState<Field[]>([]);
  const [external,setExternal]=useState(false);
  useEffect(()=>{
    function storage(event:StorageEvent) {
      if(event.key===storageKey || !event.key) {
        setSaved(undefined);
        setExternal(true);
      }
    }
    window.addEventListener('storage',storage);
    return ()=>window.removeEventListener('storage',storage);
  },[]);
  useEffect(()=>{
    if(!opened)return;
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[opened]);
  if(!session.turns.length && !session.body && !Object.keys(session.answers).length)return null;
  const canReview=!session.pending && !session.editing && session.phase!=='questions' && Object.keys(session.answers).length>0;
  const shared={...session.answers};
  for(const field of hidden)delete shared[field];
  const question=session.turns.filter(turn=>turn.question && turn.topic!=='finish' && turn.topic!=='exercise').at(-1);
  return <>
    <button type="button" ref={trigger} onClick={()=>{setReview(false);setIncludeBody(false);setHidden([]);setExternal(false);setOpened(true);}} aria-haspopup="dialog"><Bookmark size={17} aria-hidden="true"/>요약·저장</button>
    {opened && <dialog className="ph-summary" ref={dialog} aria-label={review?'전문가와 함께 보기':'상담 요약'} data-review={review}
      onCancel={event=>{event.preventDefault();if(!saving)setOpened(false);}}>
      <div className="ph-row"><h2>{review?'운동 상담 검토용':'상담 요약'}</h2>
        <button type="button" aria-label="요약 닫기" disabled={saving} onClick={()=>setOpened(false)}><X size={20}/></button>
      </div>
      {review ? <>
        <Summary session={{...session,answers:shared,skipped:[]}} view="exercise"/>
        {includeBody && session.body && <p>{session.body.measuredOn} 측정 · {session.body.values.map(row=>
          metricName(row.metric)+' '+row.value+row.unit).join(' · ')}</p>}
        <p>본인이 공유한 항목만 표시합니다. 증상과 제한 사항은 별도로 확인해 주세요. 종목·강도·분량은 아직 정하지 않았습니다.</p>
        <PlanHandoff session={session} hidden={hidden} includeBody={includeBody} enter={enter}/>
        <button type="button" onClick={()=>setReview(false)}>내 요약으로 돌아가기</button>
      </> : <>
      {question && <><h3>최근 질문</h3><p>{question.question}</p><p>{question.answer}</p></>}
      {canReview && <p>함께 볼 답변을 고르고 아래에서 ‘전문가와 함께 보기’를 누르세요. 답변에 직접 적은 수치나 개인정보도 함께 보여요.</p>}
      <Summary session={session} selection={canReview ? {hidden,toggle:field=>setHidden(old=>
        old.includes(field)?old.filter(item=>item!==field):[...old,field])} : undefined}/>
      {canReview && <>
        {session.body && !measurementWarning(session.body) && <label className="ph-share-values">
          <input type="checkbox" checked={includeBody} onChange={e=>setIncludeBody(e.target.checked)}/>
          측정일과 확인한 수치도 함께 보기</label>}
        <p>‘함께 보기’를 눌러도 개인 기록에 자동 저장되지 않아요.</p>
        {session.body && !measurementWarning(session.body) && <p>측정일과 수치를 선택하면 전문가와 만든 회원용 계획과 PDF에도 표시돼요.</p>}
        <button type="button" disabled={saving || !Object.keys(shared).length} onClick={()=>{setReview(true);dialog.current?.scrollTo(0,0);}}>전문가와 함께 보기</button>
      </>}
      <hr/>
      {session.pending || session.editing ? <p>수정 중인 답변을 확인하거나 취소한 뒤 저장해 주세요.</p> :
        saved===session ? <p role="status">이 브라우저에 저장했어요. 홈의 상담 기록에서 다시 열 수 있어요.</p> : <>
          <h3>개인 기록으로 저장</h3>
          <p>보낸 질문을 포함한 대화, 확인한 측정 정보와 운동 답변을 새 기록으로 암호화해요. 원본 파일과 작성 중인 입력은 제외해요.</p>
          {external && <p role="alert">다른 창에서 기록이 바뀌었어요. 현재 기록을 확인한 뒤 저장하세요.</p>}
          <PasswordForm busy={saving} action="이 브라우저에 저장" create={!hasRecords()} submit={async password=>{
            setSaving(true);setExternal(false);
            try {await saveRecord(password,session);setSaved(session);}
            finally {setSaving(false);}
          }}/>
        </>}
      </>}
    </dialog>}
  </>;
}
