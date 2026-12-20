import { OutputSaveNotice, StorageBar, WorkflowSteps } from './StudioFrame';
import { VisitReviewContext } from './ReviewContext';
import { useTransitionFocus } from './useTransitionFocus';
import { useAutosave } from './useAutosave';
import { RecordList, visitChoices, type WorkChoice } from './WorkspacePicker';
import { useVault } from './VaultProvider';
import { BackupButton } from './BackupDialog';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { seoulDate, validDate } from './model';
import { newVisit, editVisit, reviewVisit, type VisitDraft, visitReviewCurrent, finalizeVisit, type VisitReview } from './visitModel';
import { VisitEditor } from './VisitEditor';
import { VisitGuide, previewGuide } from './VisitGuide';
import { visitPrefix, canonicalVisit, readVisit, serializeVisit, type Receipt, type VisitRecord } from './visitStorage';
import { HandoutActions } from './Handout';
import './visit-shell.css';

type Context = NonNullable<Parameters<typeof newVisit>[1]>;
type Transition = { kind:'next' } | { kind:'exit' } | { kind:'load'; id:string; token:string };
const fresh = (context?:Context):VisitRecord => ({version:1,draft:newVisit(seoulDate(),context),entries:[],handoffAt:null});
const methods = { paper:'인쇄물 직접 전달', pdf:'PDF 파일 전달', screen:'확정 안내문을 방문자와 함께 읽음' } as const;
const errorText = (e:unknown) => e instanceof Error ? e.message : '작업을 완료하지 못했습니다. 현재 상담은 유지됩니다.';

export function VisitStudio({ initialContext,onExit,startMemo=false }:{initialContext:Context;startMemo?:boolean;onExit:()=>void}) {
  const vault=useVault();
  const [record,setRecord] = useState<VisitRecord>(()=>fresh(initialContext));
  const {draft,entries,handoffAt} = record;
  const [view,setView] = useState<'edit'|'review'|'guide'>('edit');
  const [review,setReview] = useState<VisitReview|null>(null);
  const [signing,setSigning]=useState(false);
  const signature=useRef<HTMLInputElement>(null);
  const [ack,setAck] = useState(false);
  const [shown,setShown] = useState('');
  const [method,setMethod] = useState<Receipt['method']|''>('');
  const [receivedBy,setReceivedBy] = useState('');
  const [bodyDirty,setBodyDirty] = useState(false);
  const [epoch,setEpoch] = useState(0);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [pending,setPending] = useState<Transition|null>(null);
  const confirmation = useTransitionFocus(!!pending, () => setPending(null));
  const [archive,setArchive] = useState<WorkChoice[]|null>(null);
  const archiveRequest=useRef(0);
  function closeArchive() {
    archiveRequest.current++;
    setArchive(null);
  }
  function toggleArchive() {
    if(archive)return closeArchive();
    const request=++archiveRequest.current;
    void vault.run(async db=>{
      const choices=await visitChoices(db);
      if(request===archiveRequest.current)setArchive(choices);
    },setError);
  }
  const token=useRef<string|null>(null);
  const [saved,setSaved] = useState(()=>draft.member.assessments?.length ? '' : canonicalVisit(record));
  const text=canonicalVisit(record);
  const unsaved = saved !== text || bodyDirty;
  const index = entries.findIndex(e=>e.final.id===shown), entry = entries[index];
  const undelivered = entries.filter(e=>!e.receipt).length;
  const current = visitReviewCurrent(review,draft);
  const blockers=review?.findings.filter(f=>f.blocking) ?? [];
  const findings=[...blockers,...(review?.findings.filter(f=>!f.blocking) ?? [])];
  const statusBox = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{ const leave = (e:BeforeUnloadEvent)=>{if(unsaved) e.preventDefault();}; window.addEventListener('beforeunload',leave); return ()=>window.removeEventListener('beforeunload',leave); },[unsaved]);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const delivery = useRef<HTMLHeadingElement>(null);
  const edition = useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    const target = view === 'review' ? reviewHeading.current : view === 'guide' ? edition.current : heading.current;
    if(view==='review' && signature.current) signature.current.focus({preventScroll:true});
    else target?.focus({preventScroll:true});
    window.scrollTo(0,0);
    if (view === 'guide') target?.scrollIntoView({block:'nearest'});
  },[view,epoch,shown]);
  useEffect(()=>{if(error || message) statusBox.current?.scrollIntoView({block:'nearest'});},[error,message]);
  function act(fn:()=>void){setError('');setMessage('');try{fn();}catch(e){setError(errorText(e));}}
  async function persist(db:import('./vault').VaultAccess){
    const before=token.current;
    const written=await db.write(visitPrefix+draft.id,serializeVisit(record),before);
    if(visitor.current!==draft.id)return;
    token.current=written;
    setSaved(text);
  }
  const visitor=useRef(draft.id);
  const automatic=useAutosave(draft.id,text,saved!==text,false,persist);
  function save(){
    setError('');setMessage('');
    void vault.run(async db=>{
      await persist(db);if(visitor.current===draft.id)setMessage('이 방문자의 상담·확정 이력·전달 기록을 이 브라우저에 저장했습니다. 작성 중인 TUG와 정정 이력도 저장했습니다. 체성분 원본과 확인 전 체성분 입력은 제외했습니다.');
    },setError);
  }
  function resetState(next:VisitRecord, nextToken:string|null){
    visitor.current=next.draft.id;
    setRecord(next);token.current=nextToken;setSaved(canonicalVisit(next));setView('edit');setReview(null);setAck(false);setShown('');setBodyDirty(false);setEpoch(v=>v+1);setMethod('');setReceivedBy('');setPending(null);closeArchive();
  }
  function validateTransition(t:Transition){
    if(draft.handoff.active && !handoffAt) throw new Error('현장 대응 중입니다. 기관 절차와 인계 내용을 기록하고 인계를 확인하세요.');
    if(t.kind==='load' && t.id===draft.id && (unsaved || handoffAt)) throw new Error('현재 방문자의 미저장 변경이나 인계 기록을 이전 저장본으로 교체할 수 없습니다. 먼저 현재 상담을 보관하세요.');
  }
  function transition(t:Transition, button:HTMLButtonElement){
    act(()=>{validateTransition(t);confirmation.remember(button);setPending(t);});
  }
  function completeTransition(){if(!pending)return;act(()=>{
    validateTransition(pending);
    if(pending.kind==='exit'){onExit();return;}
    if(pending.kind==='next'){resetState(fresh(),null);setMessage('새 방문자 상담을 시작했습니다. 이전 방문자의 내용은 가져오지 않았습니다.');return;}
    void vault.run(async db=>{
      const {raw,token:loaded}=await db.read(visitPrefix+pending.id);
      if(loaded!==pending.token)throw new Error('상담 저장본이 바뀌었습니다. 목록을 다시 열어 확인하세요.');
      const {value}=readVisit({getItem:()=>raw},pending.id);
      resetState(value,loaded);setMessage('선택한 상담만 열었습니다. 초안을 확정하려면 다시 검토하세요.');
    },setError);
  });}
  function inspectMemo(next:VisitDraft){
    const report=reviewVisit(next);
    setRecord(p=>({...p,draft:next}));
    setSigning(true);
    setReview(report);
    setAck(false);
    setView('review');
  }
  function inspect(){act(()=>{setSigning(false);setReview(reviewVisit(draft));setAck(false);setView('review');});}
  function openGuide(id:string){
    if(view==='guide' && entry?.final.id===id) return;
    setShown(id);setMethod('');setReceivedBy('');setView('guide');setError('');setMessage('');
  }
  function finish(){act(()=>{
    if(!ack || !current || handoffAt || draft.handoff.active) throw new Error('현재 상담의 검토와 상담자 확인이 필요합니다.');
    if(entries.some(e=>e.final.revision===draft.revision))throw new Error('이 버전은 이미 확정했습니다. 기존 안내문을 열거나 수정 후 재검토하세요.');
    const final=finalizeVisit(draft,review);setRecord(p=>({...p,entries:[...p.entries,{final,receipt:null}]}));openGuide(final.id);
  });}
  function delivered(){act(()=>{
    if(!entry || entry.receipt || !method || !receivedBy.trim() || draft.handoff.active || handoffAt)throw new Error('전달 방식과 실제 확인자가 필요합니다.');
    const receipt={method,by:receivedBy.trim(),at:new Date().toISOString()};
    if(receipt.at < entry.final.confirmedAt) throw new Error('기기 시각이 안내문 확정 시각보다 이릅니다. 시각을 확인한 뒤 다시 기록하세요.');
    setRecord(p=>({...p,entries:p.entries.map(e=>e.final.id===shown ? {...e,receipt} : e)}));setMessage('이 안내문의 실제 전달 확인을 기록했습니다.');
  });}
  function handoff(){act(()=>{
    if(!draft.handoff.active || !draft.handoff.procedure.trim() || !draft.handoff.record.trim() || !draft.professional.trim() || !validDate(draft.date))throw new Error('상담일·상담자와 기관 대응 절차/출처·실제 인계 내용을 입력하세요.');
    setRecord(p=>({...p,handoffAt:new Date().toISOString()}));setReview(null);setAck(false);setView('edit');setMessage('중단·인계를 기록했습니다. 일반 안내문 확정·전달로 처리하지 않았습니다.');
  });}
  return <main className="studio visit-shell"><div className="studio-content">
    {vault.dialogs}
    <header className="visit-toolbar no-print"><div><h1 tabIndex={-1} ref={heading}>1회 상담·실천 안내</h1></div>
      <div className="visit-control-row">
        <button disabled={!!pending} onClick={event=>transition({kind:'next'},event.currentTarget)}>다음 방문자 시작</button>
        <button disabled={!!pending} onClick={event=>transition({kind:'exit'},event.currentTarget)}>시작 화면으로</button>
      </div>
    </header>
    {!draft.handoff.active && <WorkflowSteps labels={['상담 입력','검토·확정','안내문 전달']}
      active={view==='edit'?0:view==='review'?1:2}/>}
    <div ref={statusBox} className="no-print">{error && <p className="studio-notice error" role="alert">{error}</p>}{message && <p role="status" className="studio-notice">{message}</p>}</div>
    {pending && <section {...confirmation.panelProps} className="visit-panel no-print" role="region" aria-label="방문자 전환 확인" aria-describedby="visit-transition"><h2>현재 상담을 닫을까요?</h2><p id="visit-transition">{unsaved?'저장하지 않은 변경 또는 확인 전 자료가 있습니다.':'현재 초안의 새 변경은 없습니다.'} 미전달 확정본 {undelivered}개. 체성분 원본과 확인 전 체성분 입력은 닫으면 사라집니다. 필요한 상담을 먼저 저장하세요. 시작 화면과 다음 방문자는 빈 자료로 시작하며 상담 제한을 기간 계획으로 자동 이전하지 않습니다. 명시적으로 저장한 기록은 유지합니다.</p><div className="visit-control-row"><button onClick={save}>닫기 전 상담 저장</button><button onClick={confirmation.cancel}>현재 상담 유지</button><button onClick={completeTransition}>현재 화면 닫고 전환</button></div></section>}
    <div inert={pending!==null} aria-hidden={pending ? true : undefined}>
    <div hidden={view!=='edit' || !!handoffAt} className="no-print"><VisitEditor startMemo={startMemo && !epoch && draft.revision===1} onMemoReview={inspectMemo} key={`${draft.id}:${epoch}`} draft={draft} onChange={next=>{setRecord(p=>({...p,draft:next}));setAck(false);}} onBodyDraftChange={setBodyDirty} onReview={inspect}/></div>
    {handoffAt && <section className="visit-panel no-print"><h2>중단·인계 기록</h2><p>{draft.date} · {draft.professional} · {draft.handoff.procedure}</p><p>{draft.handoff.record}</p><p>일반 상담 종결·전달이 아닙니다.</p></section>}
    {draft.handoff.active && !handoffAt && <div className="visit-panel no-print"><p>현장 담당자가 확인한 기관 절차를 따르세요. 일반 안내문으로 종결하지 않습니다.</p><button onClick={handoff}>실제 인계 기록 확정</button></div>}
    {view==='review' && review && <section className="visit-panel visit-conclusion no-print">
      <div className="visit-decision">
        <h2 ref={reviewHeading} tabIndex={-1}>안내문 확정 전 검토</h2>
        <button onClick={()=>setView('edit')}>상담 내용 수정</button>
      </div>
      {signing && <label className="studio-field"><span>검토 상담자 · 이름을 입력하면 다시 검사합니다</span>
        <input ref={signature} aria-label="검토 상담자" value={draft.professional}
          onChange={e=>inspectMemo(editVisit(draft,v=>{v.professional=e.target.value;}))}/></label>}
      <div role="status">
      <p className="visit-overview" data-blocked={blockers.length>0}>
        <strong>{!current ? '정보가 변경되어 재검토 필요' : blockers.length ? '확정 전 해결 '+blockers.length+'건' : '현재 상담 검토 완료'}</strong>
        <span>선택 {draft.actions.filter(a=>a.status==='selected').length}개 · 보류 {draft.actions.filter(a=>a.status==='held').length}개</span>
      </p>
      <ul className="visit-review-issues">{findings.map((f,i)=>
        <li key={i} data-blocked={f.blocking}><b>{f.blocking?'확정 전 해결 · ':''}{f.title}</b><span> {f.detail}</span></li>
      )}</ul>
      </div>
      {current && !draft.handoff.active && <VisitReviewContext member={draft.member} actions={draft.actions}/>}
      {!draft.handoff.active && <VisitGuide preview final={previewGuide(draft)} version={entries.length+1}/>}
      <div className="visit-approve">
        <label><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>상담자로서 요점·선택·보류 내용과 방문자의 질문 기회를 확인했습니다</label>
        {blockers.length>0 && <button type="button" onClick={()=>reviewHeading.current?.focus()}>해결할 항목 보기</button>}
        <button className="primary" disabled={!ack||!current||!!handoffAt||blockers.length>0} onClick={finish}>방문자 안내문 확정</button>
      </div>
    </section>}
    {entries.length>0 && !draft.handoff.active && <div className="guide-selector no-print"><b>이 방문자의 확정 이력</b><div className="visit-control-row">{entries.map((e,i)=><button key={e.final.id} ref={e.final.id===shown?edition:null} aria-pressed={view==='guide' && entry?.final.id===e.final.id} onClick={()=>openGuide(e.final.id)}>안내문 {i+1}판 · {e.receipt?'전달 확인':'미전달'}</button>)}</div></div>}
    {view==='guide' && entry && !draft.handoff.active && <>
      <OutputSaveNotice changed={text!==saved} bodyPending={bodyDirty} save={save}/>
      <div className="visit-control-row no-print">
        <HandoutActions key={entry.final.id} prepare={async signal=>(await import('./handoutPdf')).prepareVisitPdf(entry.final,index+1,signal)}/>
        <button type="button" onClick={()=>{
          delivery.current?.focus({preventScroll:true});
          delivery.current?.scrollIntoView({block:'start'});
        }}>전달 기록으로 이동</button>
      </div>
      <VisitGuide final={entry.final} version={index+1}/>
      <section className="visit-panel visit-delivery no-print">
        <h2 ref={delivery} className="visit-delivery-heading" tabIndex={-1}>전달 기록</h2>
        <p>안내문 {index+1}판 · PDF 다운로드나 인쇄 후 실제로 전달했을 때만 기록하세요.</p>
        <div className="visit-control-row"><button onClick={()=>{setView('edit');setAck(false);setReview(null);}}>현재 상담 초안 수정</button></div>{entry.receipt?<p>전달 확인 · {methods[entry.receipt.method]} · {entry.receipt.by} · {new Date(entry.receipt.at).toLocaleString('ko-KR')}</p>:<>
      {!method && !receivedBy && entry.final.draft.professional.trim() && <div>
        <p>선택한 판의 상담자와 PDF 전달 방식을 입력합니다. 아래에서 확인해야 기록됩니다.</p>
        <button type="button" onClick={()=>{setMethod('pdf');setReceivedBy(entry.final.draft.professional);}}>상담자가 PDF 전달</button>
      </div>}
      <div className="visit-pair"><label>실제 전달 방식<select aria-label="실제 전달 방식" value={method} onChange={e=>setMethod(e.target.value as Receipt['method'])}><option value="">선택하세요</option>{Object.entries(methods).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>전달 확인자<input value={receivedBy} onChange={e=>setReceivedBy(e.target.value)}/></label></div><button className="primary" disabled={!method || !receivedBy.trim()} onClick={delivered}>실제 전달 확인 기록</button></>}</section></>}
    <footer className="visit-save no-print">
      <StorageBar onCollapse={closeArchive} lock={vault.lock} save={<button className="save-current" onClick={save}>이 상담 저장</button>} automatic={automatic}
        info={<div className="frame-info"><details><summary>상담 저장 범위</summary><p>저장하지 않은 작업은 재시작 시 복구되지 않습니다. 회원 정보·측정값, 작성 중인 TUG와 정정 이력, 상담 초안·확정본·전달 기록은 암호화한 뒤 사이트 데이터를 삭제할 때까지 이 기기에 남습니다. 체성분 원본과 확인 전 입력은 저장하지 않습니다. 공용 기기에서는 저장하지 마세요.</p></details></div>}
        records={archive && <section><h3>이 브라우저에 보관한 상담</h3><p>보관 번호로 대상을 확인하세요. 다른 방문자를 열면 현재 자료와 합치지 않습니다. 현재 번호: {draft.id.slice(0,8)}</p>{archive.length>0 && <RecordList choices={archive} current={visitPrefix+draft.id} visit refresh={items=>setArchive(current=>current && items)}
        open={(item,button)=>transition({kind:'load',id:item.key.slice(visitPrefix.length),token:item.raw},button)}/>}{archive.length===0 && <p>보관한 상담이 없습니다.</p>}</section>}
        status={bodyDirty?'확인 전 체성분 자료는 저장되지 않습니다.':unsaved?'저장하지 않은 상담 변경이 있습니다.':
          token.current?'현재 화면에 새 변경이 없습니다.':undefined}>
        <button onClick={()=>act(toggleArchive)}>보관한 상담 열기</button>
        {vault.manage}
        <BackupButton source={{kind:"visit",key:visitPrefix+draft.id,data:record}} canExport restored={closeArchive}/>
      </StorageBar>
    </footer></div>
  </div></main>;
}
