import { OutputSaveNotice, StorageBar, StudioHeader, WorkflowSteps } from './StudioFrame';
import { historicalPractice, prepareResume } from './visit/interview/resume';
import { VisitPlanSetup, type VisitPlan } from './VisitPlanSetup';
import { GuidedInterview } from './GuidedInterview';
import { VisitReviewContext } from './ReviewContext';
import { choiceProblem } from './exerciseChoicesModel';
import { useTransitionFocus } from './useTransitionFocus';
import { useAutosave } from './useAutosave';
import { RecordList, visitChoices, type WorkChoice } from './WorkspacePicker';
import { useVault } from './VaultProvider';
import { vaultInfo } from './vault';
import { BackupButton } from './BackupDialog';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { blankMember, seoulDate, validDate } from './model';
import { newVisit, editVisit, reviewVisit, type VisitDraft, visitReviewCurrent, finalizeVisit, type VisitReview } from './visitModel';
import { VisitEditor, type VisitDestination, type VisitNavigation } from './VisitEditor';
import { unresolved } from './tools';
import { VisitGuide, previewGuide } from './VisitGuide';
import { visitPrefix, canonicalVisit, readVisit, serializeVisit, type Receipt, type VisitRecord } from './visitStorage';
import { HandoutActions } from './Handout';
import './visit-shell.css';

type Context = NonNullable<Parameters<typeof newVisit>[1]>;
type Transition = { kind:'next' } | { kind:'exit' } | { kind:'load'; id:string; token:string };
const fresh = (context?:Context):VisitRecord => ({version:1,draft:newVisit(seoulDate(),context),entries:[],handoffAt:null});
const methods = { paper:'인쇄물 직접 전달', pdf:'PDF 파일 전달', screen:'확정 안내문을 방문자와 함께 읽음' } as const;
const errorText = (e:unknown) => e instanceof Error ? e.message : '작업을 완료하지 못했습니다. 현재 상담은 유지됩니다.';

type InterviewInput = {mode:'interview'} | {mode:'facts'; initial?:boolean; field?:'health'|'restrictions'; excerpt?:string};
type InterviewPanel = InterviewInput | {mode:'handoff'; priorName:string; returnTo:InterviewInput};

function supportsInterview(d:VisitDraft){
  const m=d.member;
  return validDate(d.date) && d.date<=seoulDate() && !d.actions.length && !d.handoff.active &&
    !d.handoff.record && !d.handoff.procedure && !d.fromMemo && !d.summary && !d.nextCheck && !d.publicFacts &&
    !d.teachBack && !m.rehab && !m.assessments?.length && !m.inventory && !m.equipment.length &&
    !m.exerciseChoices?.length && [m.information,m.health,m.restrictions].every(f=>
      f.status==='unknown' && !f.value && !f.source && !f.confirmedAt);
}

// These are editor shortcuts for findings from the current review only.
// Keep navigation out of the signed review and saved visitor record.
function destination(finding:VisitReview['findings'][number],draft:VisitDraft):VisitDestination | undefined {
  if(!finding.blocking)return;
  if(finding.actionId){
    if(finding.detail===choiceProblem(draft.member))
      return {pane:'facts',field:'.exercise-choices',label:'운동 선호와 제외 확인'};
    const action=draft.actions.findIndex(a=>a.id===finding.actionId);
    if(action>=0)return {pane:'actions',action,label:`행동 ${action+1} 수정`};
  }
  switch(finding.title){
    case '상담일·상담자 확인 필요':
      if(validDate(draft.date))return {pane:'review',field:'#visit-professional',label:'상담자 입력'};
      return {pane:'question',field:'.visit-date input',label:'상담일 수정'};
    case '상담일이 미래입니다':
      return {pane:'question',field:'.visit-date input',label:'상담일 수정'};
    case '상담 이유·질문·요점 필요':
      if(unresolved(draft.question))return {pane:'question',field:'.visit-opening textarea',label:'질문 입력'};
      if(unresolved(draft.reason))return {pane:'question',field:'#visit-reason',label:'방문 이유 입력'};
      return {pane:'review',field:'[aria-label="오늘 상담의 요점"]',label:'요점 입력'};
    case '측정일 확인 필요':
    case '선택한 체성분 수치 확인 필요':
      return {pane:'facts',field:'.visit-body summary',label:'측정 자료 확인'};
    case '이해·질문 기회 확인 기록 필요':
      return {pane:'review',field:'[aria-label="방문자가 말한 내용·질문 기회 기록"]',label:'질문 기회 기록'};
    case '설명·추가 확인 내용 필요':
      return {pane:'review',field:'[aria-label="먼저 확인하거나 다시 상담할 내용"]',label:'확인 방법 입력'};
    case '안내문에 남은 실행 지시 확인':
    case '일반 지침 다시 확인':
      return {pane:'review',label:'안내 내용 수정'};
  }
}

export function VisitStudio({ initialContext,onExit,onPlan,suspended=false,startMemo=false,startArchive=false,startGuided=false }:{
  suspended?:boolean;onPlan?:(plan:VisitPlan,unsaved:boolean)=>void;
  initialContext:Context;startMemo?:boolean;startArchive?:boolean;startGuided?:boolean;onExit:()=>void;
}) {
  const vault=useVault();
  const [record,setRecord] = useState<VisitRecord>(()=>fresh(initialContext));
  const {draft,entries,handoffAt} = record;
  const [view,setView] = useState<'edit'|'review'|'guide'>('edit');
  const [review,setReview] = useState<VisitReview|null>(null);
  const [signatureMode,setSignatureMode]=useState<'memo'|'correction'|null>(null);
  const signature=useRef<HTMLInputElement>(null);
  const [ack,setAck] = useState(false);
  const [planning,setPlanning]=useState(false);
  const [shown,setShown] = useState('');
  const [method,setMethod] = useState<Receipt['method']|''>('');
  const [receivedBy,setReceivedBy] = useState('');
  const [bodyDirty,setBodyDirty] = useState(false);
  const [choicePending,setChoicePending] = useState(false);
  const [applied,setApplied]=useState(false);
  const [epoch,setEpoch] = useState(0);
  // Origin, not the revision counter, distinguishes a new visitor with basic
  // details already filled in from a restored or transferred record.
  const [newVisitor,setNewVisitor]=useState(!initialContext.member && !initialContext.body);
  const [previous,setPrevious]=useState<VisitDraft>();
  const [original,setOriginal]=useState('');
  const [opening,setOpening]=useState(false);
  const [stale,setStale]=useState(false);
  const [profile,setProfile]=useState({alias:'',ageBand:''});
  const [panel,setPanel]=useState<InterviewPanel|null>(()=>
    startGuided && newVisitor && supportsInterview(draft)?{mode:'facts',initial:true}:null);
  const guiding=panel!==null;
  const direct=panel?.mode==='handoff'?panel.returnTo:panel;
  const preparing=direct?.mode==='facts' && direct.initial;
  const openedGuide=useRef(startGuided);
  const [hidden,setHidden]=useState(document.hidden);
  const directEditor=useRef<HTMLDivElement>(null);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [pending,setPending] = useState<Transition|null>(null);
  const activeLoad = useRef<Transition|null>(null);
  const confirmation = useTransitionFocus(!!pending, () => {activeLoad.current=null;setPending(null);});
  const [archive,setArchive] = useState<WorkChoice[]|null>(null);
  const [browsing,setBrowsing]=useState(startArchive);
  const [reading,setReading]=useState(false);
  const archiveRequest=useRef(0);
  const archiveHeading=useRef<HTMLHeadingElement>(null);
  const retryArchive=useRef<HTMLButtonElement>(null);
  const firstArchive=useRef(startArchive);
  function closeArchive() {
    archiveRequest.current++;
    setArchive(null);
    setBrowsing(false);
  }
  function readArchive() {
    if(reading)return;
    const request=++archiveRequest.current;
    try {
      const {header,legacy}=vaultInfo(localStorage);
      if(header===null && !legacy.length){setArchive([]);return;}
    } catch { /* Delegate storage errors to the common vault handler. */ }
    setReading(true);
    void vault.run(async db=>{
      const choices=await visitChoices(db);
      if(request===archiveRequest.current)setArchive(choices);
    },setError).finally(()=>setReading(false));
  }
  useEffect(()=>{
    if(!firstArchive.current)return;
    firstArchive.current=false;
    readArchive();
  },[]);
  const archiveOpen=archive!==null;
  useLayoutEffect(()=>{
    if(reading)return;
    if(!archiveOpen){
      if(browsing)retryArchive.current?.focus();
      return;
    }
    archiveHeading.current?.focus({preventScroll:true});
    archiveHeading.current?.scrollIntoView({block:browsing?'nearest':'start'});
  },[archiveOpen,reading,browsing]);
  const token=useRef<string|null>(null);
  const [saved,setSaved] = useState(()=>{
    const transferred=draft.body || draft.bodyRevision || canonicalVisit(draft.member)!==canonicalVisit(blankMember());
    return transferred ? '' : canonicalVisit(record);
  });
  const text=canonicalVisit(record);
  const unsaved = saved !== text || bodyDirty || choicePending || (guiding && (!preparing || !!profile.alias || !!profile.ageBand));
  const index = entries.findIndex(e=>e.final.id===shown), entry = entries[index];
  const confirmed=entries.some(e=>e.final.revision===draft.revision);
  const undelivered = entries.filter(e=>!e.receipt).length;
  const current = !stale && !guiding && visitReviewCurrent(review,draft);
  const blockers=review?.findings.filter(f=>f.blocking) ?? [];
  const findings=[...blockers,...(review?.findings.filter(f=>!f.blocking) ?? [])];
  const selected=draft.actions.filter(a=>a.status==='selected').length;
  const held=draft.actions.filter(a=>a.status==='held').length;
  const statusBox = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(()=>{ const leave = (e:BeforeUnloadEvent)=>{if(unsaved || planning) e.preventDefault();}; window.addEventListener('beforeunload',leave); return ()=>window.removeEventListener('beforeunload',leave); },[unsaved,planning]);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const acknowledgement = useRef<HTMLInputElement>(null);
  const delivery = useRef<HTMLHeadingElement>(null);
  const methodField=useRef<HTMLSelectElement>(null);
  const edition = useRef<HTMLButtonElement>(null);
  const editor=useRef<VisitNavigation>(null);
  const correction=useRef<VisitDestination|null>(null);
  function correct(target:VisitDestination){
    if(target.field==='#visit-professional' && signature.current){
      signature.current.focus();
      return;
    }
    correction.current=target;
    setAck(false);
    setView('edit');
  }
  useLayoutEffect(()=>{
    if(view==='edit' && correction.current){
      editor.current?.go(correction.current);
      correction.current=null;
      return;
    }
    const target = view === 'review' ? reviewHeading.current : view === 'guide' ? edition.current : heading.current;
    if(view==='review' && signatureMode==='memo' && signature.current) signature.current.focus({preventScroll:true});
    else target?.focus({preventScroll:true});
    window.scrollTo(0,0);
    if (view === 'guide') target?.scrollIntoView({block:'nearest'});
  },[view,epoch,shown,browsing,signatureMode,planning,suspended]);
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
  const currentRecord=useRef(record);
  useLayoutEffect(()=>{currentRecord.current=record;},[record]);
  const automatic=useAutosave(draft.id,text,saved!==text || choicePending,choicePending,persist,guiding || opening || stale || planning || suspended);
  const canStart=!stale && !opening && !guiding && newVisitor && !entries.length && !review && !handoffAt && supportsInterview(draft);
  const canResume=!canStart && !stale && !opening && !guiding && !handoffAt &&
    !draft.handoff.active && validDate(draft.date) && draft.date<=seoulDate() && view==='edit';
  const panelActive=!stale && panel?.mode==='interview' && !hidden && !vault.covered && !pending && !reading;
  useLayoutEffect(()=>{
    if(!guiding && !planning)return;
    const slot=vault.beforeClose;
    slot.current=()=>window.confirm(planning?'작성 중인 계획 조건과 저장하지 않은 상담을 닫고 잠글까요?':'면담 입력과 저장하지 않은 상담을 버리고 잠글까요? 취소하면 면담으로 돌아갑니다.');
    const visibility=()=>setHidden(document.hidden);
    visibility();
    document.addEventListener('visibilitychange',visibility);
    return ()=>{slot.current=null;document.removeEventListener('visibilitychange',visibility);};
  },[guiding,planning,vault.beforeClose]);
  useLayoutEffect(()=>{
    if(!panel || panel.mode==='interview')return;
    const field=panel.mode==='facts' && panel.initial?'#visit-basics-heading':panel.mode==='handoff'?'#visit-professional':panel.field?
      panel.field==='health'?'[aria-label="확인 상태 · 불편·건강 상태"]':'[aria-label="확인 상태 · 담당자 운동 제한"]':
      'input[type=number]';
    directEditor.current?.querySelector<HTMLElement>(field)?.focus({preventScroll:true});
    if(panel.mode==='facts' && panel.initial)window.scrollTo(0,0);
    else directEditor.current?.scrollIntoView({block:'start'});
  },[panel]);
  // A different tab can revoke the exercise check even while an edition
  // is open here. Keep unsaved text, but retire review and delivery controls.
  useLayoutEffect(()=>{
    const check=()=>{
      if(token.current===null)return;
      try{if(localStorage.getItem(visitPrefix+draft.id)===token.current)return;}catch{/* Block stale use. */}
      setStale(true);setReview(null);setAck(false);
      if(!planning){setShown('');setView('edit');}
    };
    const changed=(e:StorageEvent)=>{if(!e.key || e.key===visitPrefix+draft.id)check();};
    window.addEventListener('storage',changed);
    window.addEventListener('pageshow',check);
    document.addEventListener('visibilitychange',check);
    return ()=>{
      window.removeEventListener('storage',changed);
      window.removeEventListener('pageshow',check);
      document.removeEventListener('visibilitychange',check);
    };
  },[draft.id,planning]);
  function resumeInterview(){act(()=>{
    if((!canResume && !(canStart && token.current)) || pending || vault.covered || reading || vault.busy)return;
    if(choicePending || bodyDirty)throw new Error('측정 자료와 운동 조건을 먼저 적용하거나 취소하세요.');
    const next=prepareResume(record);
    const enter=()=>{
      setPrevious(draft);openedGuide.current=true;
      setRecord(next);setReview(null);setAck(false);setShown('');
      setPanel({mode:'interview'});window.scrollTo(0,0);
    };
    const before=token.current;
    if(before===null){enter();return;}
    // Apply the same precaution to the stored version only. Never silently
    // persist local edits or begin a new interview on a failed write.
    setOpening(true);
    void vault.run(async db=>{
      const key=visitPrefix+draft.id;
      const stored=await db.read(key);
      if(stored.token!==before || currentRecord.current!==record)throw new Error('상담이 변경되었습니다. 최신 상담을 다시 열어 주세요.');
      const base=readVisit({getItem:()=>stored.raw},draft.id).value;
      const safe=prepareResume(base);
      // Rotate the token even for an already unconfirmed draft. Another
      // tab might still have a locally approved, unsaved exercise.
      const written=await db.write(key,serializeVisit(safe),before);
      if(visitor.current!==draft.id)return;
      token.current=written;
      setSaved(canonicalVisit(safe));
      if(currentRecord.current!==record)return;
      enter();
    },setError).finally(()=>setOpening(false));
  });}
  function startInterview(){act(()=>{
    if(!canStart || vault.covered || pending)return;
    if(vault.busy || reading)throw new Error('저장소 작업이 끝난 뒤 면담을 시작하세요.');
    if(bodyDirty || choicePending)throw new Error('측정 자료와 운동 조건을 먼저 적용하거나 취소하세요.');
    if(token.current){resumeInterview();return;}
    openedGuide.current=true;
    setReview(null);setAck(false);setPanel({mode:'interview'});
    window.scrollTo(0,0);
  });}
  function clearAlias(member:VisitDraft['member']){
    // The age band narrows lookups only in this visitor's open session.
    setProfile(p=>({alias:'',ageBand:member.age==null?p.ageBand:''}));
  }
  function applyInterviewResult(next:VisitDraft){
    if(!panelActive || currentRecord.current!==record || next.id!==draft.id || document.hidden)return;
    clearAlias(next.member);setPrevious(undefined);
    setApplied(!previous && next!==draft && !!next.reason.trim() && !!next.question.trim());
    setPanel(null);setNewVisitor(false);changeDraft(next);setError('');setMessage('');
    window.scrollTo(0,0);
  }
  function discardInterview(empty=false){
    if(!panelActive)return;
    if(previous){
      if(!empty && !window.confirm('반영하지 않은 면담 답변을 버릴까요? 이전 건강 확인과 운동 합의는 재확인 상태로 남습니다.'))return;
      setApplied(false);setRecord(prepareResume);setPrevious(undefined);setPanel(null);clearAlias(draft.member);setError('');return;
    }
    if(empty){setPanel(null);setError('');return;}
    if(window.confirm('반영 전 면담과 이 상담의 미저장 변경을 버리고 시작 화면으로 돌아갈까요?'))onExit();
  }
  function startHandoff(){
    if(!panel || panel.mode==='handoff' || draft.handoff.active)return;
    setPanel({mode:'handoff',priorName:draft.professional,returnTo:panel});
    changeDraft(editVisit(draft,v=>{v.handoff.active=true;}));
    setError('');
  }
  function backToInterview(){
    if(panel?.mode==='handoff'){
      if((draft.handoff.record || draft.handoff.procedure || panel.priorName!==draft.professional) &&
          !window.confirm('인계에 입력한 내용을 버리고 면담으로 돌아갈까요?'))return;
      changeDraft(editVisit(draft,v=>{
        v.handoff={active:false,procedure:'',record:''};v.professional=panel.priorName;
      }));
    } else if(panel?.mode==='facts' && !panel.field && draft.member.age!==null &&
        (!Number.isInteger(draft.member.age) || draft.member.age<0 || draft.member.age>120)){
      setError('나이는 0~120 사이의 정수로 입력하거나 비워 주세요.');return;
    } else if(bodyDirty){
      setError('측정 자료를 확인하거나 체성분 없이 계속을 선택하세요.');return;
    }
    setPanel(panel?.mode==='handoff'?panel.returnTo:{mode:'interview'});
    setError('');setMessage('');window.scrollTo(0,0);
  }
  function pendingDates(){
    if(!choicePending)return false;
    setMessage('');
    editor.current?.go({pane:'facts',field:'.choice-warning',label:'운동 조건 적용 또는 취소'});
    return true;
  }
  function save(){
    if(stale){setError('다른 화면에서 변경된 상담을 덮어쓰지 않았습니다. 최신 저장본을 다시 여세요.');return;}
    if(guiding){setError('면담을 정리해 적용하거나 인계를 확정한 후 저장하세요. 면담 원문은 저장되지 않습니다.');return;}
    if(pendingDates())return;
    setError('');setMessage('');
    void vault.run(async db=>{
      await persist(db);
      if(currentRecord.current===record)setMessage('이 방문자의 상담·확정 이력·전달 기록을 이 브라우저에 저장했습니다. 작성 중인 TUG와 정정 이력도 저장했습니다. 체성분 원본과 확인 전 체성분 입력은 제외했습니다.');
    },setError);
  }
  function resetState(next:VisitRecord, nextToken:string|null){
    visitor.current=next.draft.id;setStale(false);setOriginal('');setPrevious(undefined);
    setProfile({alias:'',ageBand:''});
    setPanel(startGuided && nextToken===null?{mode:'facts',initial:true}:null);
    setApplied(false);setNewVisitor(nextToken===null);
    setRecord(next);token.current=nextToken;setSaved(canonicalVisit(next));setView('edit');setReview(null);setAck(false);setShown('');setBodyDirty(false);setEpoch(v=>v+1);setMethod('');setReceivedBy('');setPending(null);closeArchive();
  }
  function validateTransition(t:Transition){
    if(draft.handoff.active && !handoffAt) throw new Error('현장 대응 중입니다. 기관 절차와 인계 내용을 기록하고 인계를 확인하세요.');
    if(t.kind==='load' && t.id===draft.id && (unsaved || handoffAt)) throw new Error('현재 방문자의 미저장 변경이나 인계 기록을 이전 저장본으로 교체할 수 없습니다. 먼저 현재 상담을 보관하세요.');
  }
  function transition(t:Transition, button:HTMLButtonElement){
    if(pendingDates())return;
    // Only an untouched, empty visit has nothing to leave behind. This
    // excludes imported context, unsaved measurements and restored visits.
    if(t.kind==='exit' && !unsaved && !token.current && draft.revision===1 && !entries.length &&
        !draft.handoff.active && !handoffAt && !archive && !reading){
      onExit();
      return;
    }
    act(()=>{validateTransition(t);confirmation.remember(button);setPending(t);});
  }
  function completeTransition(){if(!pending)return;act(()=>{
    validateTransition(pending);
    if(pending.kind==='exit'){onExit();return;}
    if(pending.kind==='next'){resetState(fresh(),null);setMessage('새 상담을 시작했습니다. 이전 기록은 가져오지 않았습니다.');return;}
    if(activeLoad.current===pending)return;
    activeLoad.current=pending;
    void vault.run(async db=>{
      const {raw,token:loaded}=await db.read(visitPrefix+pending.id);
      if(activeLoad.current!==pending)return;
      if(loaded!==pending.token)throw new Error('상담 저장본이 바뀌었습니다. 목록을 다시 열어 확인하세요.');
      const {value}=readVisit({getItem:()=>raw},pending.id);
      resetState(value,loaded);setMessage('선택한 상담만 열었습니다. 초안을 확정하려면 다시 검토하세요.');
    },detail=>{if(activeLoad.current===pending)setError(detail);}).finally(()=>{
      if(activeLoad.current===pending)activeLoad.current=null;
    });
  });}
  function changeDraft(next:VisitDraft){
    setRecord(p=>({...p,draft:next}));
    setMessage('');
    setAck(false);
  }
  function reviewChangedDraft(next:VisitDraft){
    const report=reviewVisit(next);
    changeDraft(next);
    setReview(report);
  }
  function inspectMemo(next:VisitDraft){
    if(stale || guiding || opening)return;
    reviewChangedDraft(next);
    setSignatureMode('memo');
    setView('review');
  }
  function inspect(){act(()=>{
    if(stale || guiding || opening || pendingDates())return;
    setNewVisitor(false);
    setSignatureMode(unresolved(draft.professional)?'correction':null);
    setReview(reviewVisit(draft));
    setAck(false);
    setView('review');
  });}
  function resumeEditing(){setView('edit');setAck(false);setReview(null);setError('');setMessage('');}
  function openGuide(id:string){
    if(stale || guiding || opening || historicalPractice(record,entries.findIndex(e=>e.final.id===id)) || pendingDates())return;
    if(view==='guide' && entry?.final.id===id) return;
    setShown(id);setMethod('');setReceivedBy('');setView('guide');setError('');setMessage('');
  }
  const firstInterviewGuide=applied && !entries.length && !!draft.reason.trim() && !!draft.question.trim();
  function finish(confirmation:'signed'|'checked'){act(()=>{
    const confirmedHere=firstInterviewGuide ? confirmation==='signed' : confirmation==='checked' && ack;
    if(stale || guiding || opening || !confirmedHere || !current || handoffAt || draft.handoff.active ||
       view!=='review' || blockers.length || document.hidden || pending || vault.covered)
      throw new Error('현재 상담의 검토와 상담자 확인이 필요합니다.');
    if(entries.some(e=>e.final.revision===draft.revision))throw new Error('이 버전은 이미 확정했습니다. 기존 안내문을 열거나 수정 후 재검토하세요.');
    const final=finalizeVisit(draft,review);setRecord(p=>({...p,entries:[...p.entries,{final,receipt:null}]}));openGuide(final.id);
  });}
  function delivered(){act(()=>{
    if(stale || guiding || opening || historicalPractice(record,index) || !entry || entry.receipt || !method || !receivedBy.trim() || draft.handoff.active || handoffAt)throw new Error('전달 방식과 실제 확인자가 필요합니다.');
    const receipt={method,by:receivedBy.trim(),at:new Date().toISOString()};
    if(receipt.at < entry.final.confirmedAt) throw new Error('기기 시각이 안내문 확정 시각보다 이릅니다. 시각을 확인한 뒤 다시 기록하세요.');
    delivery.current?.focus({preventScroll:true});
    setRecord(p=>({...p,entries:p.entries.map(e=>e.final.id===shown ? {...e,receipt} : e)}));
  });}
  function handoff(){act(()=>{
    if(pendingDates())return;
    if(!draft.handoff.active || !draft.handoff.procedure.trim() || !draft.handoff.record.trim() || !draft.professional.trim() || !validDate(draft.date))throw new Error('상담일·상담자와 기관 대응 절차/출처·실제 인계 내용을 입력하세요.');
    if(guiding){setBodyDirty(false);clearAlias(draft.member);}
    setPanel(null);
    setRecord(p=>({...p,handoffAt:new Date().toISOString()}));setReview(null);setAck(false);setView('edit');setMessage('중단·인계를 기록했습니다. 일반 안내문 확정·전달로 처리하지 않았습니다.');
  });}
  const canPlan=view==='guide' && !!entry && !historicalPractice(record,index) && !guiding &&
    !stale && !opening && !handoffAt && !draft.handoff.active && !pending && !browsing;
  if(suspended)return null;
  if(planning && entry && onPlan)return <VisitPlanSetup stale={stale} key={entry.final.id} final={entry.final}
    edition={index+1} draft={draft} back={()=>{
      setPlanning(false);
      if(stale){setShown('');setView('edit');}
    }} open={plan=>{
      if(!canPlan || vault.covered || vault.busy || document.hidden || currentRecord.current!==record || plan.origin.finalId!==shown)
        throw Error('현재 상담의 확정판을 다시 확인하세요.');
      if(token.current!==null && localStorage.getItem(visitPrefix+draft.id)!==token.current)
        throw Error('저장한 상담이 변경되었습니다. 최신 저장본을 다시 여세요.');
      setPlanning(false);onPlan(plan,unsaved);window.scrollTo(0,0);
    }}/>;
  // Publish the search field and move focus only after the vault request has settled.
  const records=!reading && archive && <section>
    <h3 tabIndex={-1} ref={archiveHeading}>이 브라우저에 보관한 상담</h3>
    {archive.length ? <>
      <p>보관 번호로 대상을 확인하세요.{!browsing && ` 다른 방문자를 열면 현재 자료와 합치지 않습니다. 현재 번호 ${draft.id.slice(0,8)}`}</p>
      <RecordList choices={archive} current={visitPrefix+draft.id} visit refresh={items=>setArchive(current=>current && items)}
        open={(item,button)=>transition({kind:'load',id:item.key.slice(visitPrefix.length),token:item.raw},button)}/>
    </> : <p>보관한 상담이 없습니다.</p>}
  </section>;
  return <main className="studio visit-shell" onKeyDown={event=>{
    if(!browsing || pending || reading || event.defaultPrevented || event.nativeEvent.isComposing || event.key!=='Escape' ||
      (event.target as Element).closest('dialog'))return;
    event.preventDefault();
    onExit();
  }}>
    <StudioHeader visit title={<h1 tabIndex={-1} ref={heading}>{browsing?'저장한 상담':'1회 상담·실천 안내'}</h1>}
      home={browsing?onExit:event=>transition({kind:'exit'},event.currentTarget)}
      newMember={browsing?undefined:event=>transition({kind:'next'},event.currentTarget)}
      disabled={opening || !!pending || (browsing && reading)} save={browsing || guiding?undefined:save} dirty={unsaved}>
      {browsing && !pending && vault.lock}
    </StudioHeader>
    <div className="studio-content">
    {vault.dialogs}
    {stale && <p role="alert" className="studio-notice error">다른 화면에서 저장한 상담이 변경됐습니다. 입력을 확인한 뒤 최신 저장본을 다시 여세요. 이 화면에서는 확정하거나 전달할 수 없습니다.</p>}
    {opening && <p role="status">기존 확인 기록을 대조할 준비를 하고 있습니다.</p>}
    {!browsing && !draft.handoff.active && !pending && <WorkflowSteps labels={['상담 입력','검토·확정','안내문 전달']}
      active={view==='edit'?0:view==='review'?1:2}
      links={[
        view==='edit'?undefined:{name:'상담 입력',open:resumeEditing},
        undefined,
        view==='edit' && !guiding && !stale && !opening && entries.length && !historicalPractice(record,entries.length-1) ? {name:`확정본 ${entries.length}판`,open:()=>openGuide(entries[entries.length-1].final.id)} : undefined,
      ]}/>}
    <div ref={statusBox} className="no-print">{error && <p className="studio-notice error" role="alert">{error}</p>}{message && !choicePending && <p role="status" className="studio-notice">{message}</p>}</div>
    {pending && <section {...confirmation.panelProps} className="switch-panel no-print" role="region" aria-label="방문자 전환 확인" aria-describedby="visit-transition">
      <h2>{pending.kind==='load'?'저장한 상담을 열까요?':pending.kind==='next'?'다음 방문자의 상담을 시작할까요?':'시작 화면으로 돌아갈까요?'}</h2>
      {browsing && pending.kind==='load' ? <p id="visit-transition">보관 번호 {pending.id.slice(0,8)}의 상담과 확정 이력을 엽니다.</p> :
      <div id="visit-transition">
        <p><strong>{unsaved?'닫으면 저장하지 않은 변경이 사라집니다.':'현재 초안에 새 변경은 없습니다.'}</strong>{undelivered>0 && ` 미전달 확정본 ${undelivered}개`}</p>
        {guiding && <p>입력 중인 답변과 면담 기록은 저장되지 않았습니다. 남기려면 현재 상담을 유지하고 면담을 정리하세요.</p>}
        {bodyDirty && <p>체성분 원본과 확인 전 입력은 저장해도 사라집니다. 상담에서 먼저 확인하세요.</p>}
        <p>{pending.kind==='load'?'선택한 상담만 열고 현재 자료와 합치지 않습니다.':
          pending.kind==='next'?'다음 상담에는 이전 방문자의 정보를 가져오지 않습니다.':'저장한 내용은 시작 화면의 ‘저장한 상담’에서 다시 열 수 있습니다. 기간 계획은 확정한 안내문에서 시작할 수 있습니다.'}</p>
      </div>}
      <div className="visit-control-row">
        {!browsing && !guiding && saved!==text && <button className="primary" onClick={save}>닫기 전 상담 저장</button>}
        <button className={unsaved && saved===text?'primary':undefined} onClick={confirmation.cancel}>{browsing?'목록으로 돌아가기':'현재 상담 유지'}</button>
        <button className={unsaved?'discard-action':'primary'} onClick={completeTransition}>
          {guiding?'면담과 미저장 변경 버리기':unsaved?'저장하지 않고 닫기':pending.kind==='load'?'선택한 상담 열기':pending.kind==='next'?'빈 상담 시작':'시작 화면으로 돌아가기'}
        </button>
      </div>
    </section>}
    <div hidden={!!pending} inert={opening}>
    {browsing ? <div className="visit-panel visit-archive no-print">
      {reading ? <p role="status">보관한 상담을 확인하고 있습니다.</p> : records || <p>목록을 열려면 저장소 잠금을 해제하세요.</p>}
      <div className="visit-control-row">
        <button type="button" ref={retryArchive} disabled={reading} onClick={()=>act(readArchive)}>목록 다시 열기</button>
        <button type="button" disabled={reading} className="primary" onClick={()=>act(closeArchive)}>빈 상담 시작</button>
      </div>
    </div> : <>
    {panel && <div className="no-print">
      {panel.mode==='facts' && !preparing && <div className="visit-control-row">
        <button type="button" onClick={startHandoff}>중단·인계</button>
      </div>}
      {!preparing && <div hidden={panel.mode!=='interview'}>
        <GuidedInterview key={epoch} previous={previous} original={original} alias={profile.alias} ageBand={profile.ageBand} draft={draft} epoch={epoch} active={panelActive}
          onApply={applyInterviewResult} onDiscard={discardInterview} onHandoff={startHandoff}
          onEditFacts={(field,excerpt)=>{if(panelActive)setPanel({mode:'facts',field,excerpt});}}/>
      </div>}
    </div>}
    {panel?.mode!=='interview' && <div hidden={view!=='edit' || !!handoffAt} ref={directEditor} className="no-print">
      <VisitEditor ref={editor} ageBand={profile.ageBand} lookupActive={view==='edit' && !stale && !vault.covered && !handoffAt && !panel} fromGuided={applied && !panel} original={original} setOriginal={setOriginal} onResume={canResume?resumeInterview:undefined} startMemo={startMemo && !openedGuide.current && !epoch && draft.revision===1} onMemoReview={inspectMemo}
        key={`${draft.id}:${epoch}`} draft={draft} onChange={changeDraft} onBodyDraftChange={setBodyDirty}
        onChoicePending={setChoicePending} onReview={inspect} onGuided={canStart ? startInterview : undefined}
        direct={panel ? {mode:panel.mode,profile,setProfile,initial:preparing,handoff:startHandoff,measurement:direct?.mode==='facts' && !direct.field,
          excerpt:panel.mode==='facts'?panel.excerpt:undefined,back:backToInterview}:undefined}/>
    </div>}
    {handoffAt && <section className="visit-panel no-print"><h2>중단·인계 기록</h2><p>{draft.date} · {draft.professional} · {draft.handoff.procedure}</p><p>{draft.handoff.record}</p><p>일반 상담 종결·전달이 아닙니다.</p></section>}
    {draft.handoff.active && !handoffAt && <div className="visit-panel no-print"><p>현장 담당자가 확인한 기관 절차를 따르세요. 일반 안내문으로 종결하지 않습니다.</p><button className="primary" onClick={handoff}>실제 인계 기록 확정</button></div>}
    {view==='review' && review && <section className="visit-panel visit-conclusion no-print">
      <div className="visit-review-tools">
        <div className="visit-decision">
          <h2 ref={reviewHeading} tabIndex={-1}>안내문 확정 전 검토</h2>
          <button onClick={resumeEditing}>상담 내용 수정</button>
        </div>
        {signatureMode && <label className="studio-field"><span>검토 상담자 · 이름을 입력하면 다시 검사합니다</span>
          <input ref={signature} aria-label="검토 상담자" value={draft.professional}
            onChange={e=>reviewChangedDraft(editVisit(draft,v=>{v.professional=e.target.value;}))}/></label>}
        <div role="status">
        <p className="visit-overview" data-blocked={blockers.length>0}>
          <strong>{!current ? '정보가 변경되어 재검토 필요' : blockers.length ? '확정 전 해결 '+blockers.length+'건' : '현재 상담 검토 완료'}</strong>
          <span>{selected ? '선택 '+selected+'개' : '실천 합의 없음'}{held>0 && ' · 보류 '+held+'개'}</span>
        </p>
        <ul className="visit-review-issues">{findings.map((f,i)=>{
          const target=current && destination(f,draft);
          return <li key={i} data-blocked={f.blocking}>
            <b>{f.blocking?'확정 전 해결 · ':''}{f.title}</b>
            <span> {f.detail}</span>
            {target && <button type="button" onClick={()=>correct(target)}>{target.label}</button>}
          </li>;
        })}</ul>
        </div>
        {current && !draft.handoff.active && <VisitReviewContext member={draft.member} actions={draft.actions}/>}
        {!firstInterviewGuide && current && !confirmed && !handoffAt && !draft.handoff.active && !blockers.length &&
          <button type="button" className="visit-ack-jump" onClick={()=>{
            acknowledgement.current?.focus({preventScroll:true});
            acknowledgement.current?.scrollIntoView({block:'center'});
          }}>안내문 대조 후 확인란으로 이동 <ArrowDown size={16} aria-hidden="true"/></button>}
      </div>
      {confirmed ? <p>이미 확정한 내용입니다. 아래에서 안내문을 선택하거나 상담 내용을 수정한 뒤 다시 검토하세요.</p> : <>
      {!draft.handoff.active && <VisitGuide preview final={previewGuide(draft)} version={entries.length+1}/>}
      <div className="visit-approve">
        {firstInterviewGuide ?
          <p id="interview-attestation">상담자로서 안내문의 요점, 선택·보류한 내용과 방문자의 질문 기회를 확인하고 확정합니다.</p> :
          <label><input ref={acknowledgement} type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/>상담자로서 요점·선택·보류 내용과 방문자의 질문 기회를 확인했습니다</label>}
        {blockers.length>0 && <button type="button" onClick={()=>reviewHeading.current?.focus()}>해결할 항목 보기</button>}
        <button type="button" className="primary" disabled={(!firstInterviewGuide && !ack)||!current||!!handoffAt||blockers.length>0}
          aria-describedby={firstInterviewGuide?'interview-attestation':undefined}
          onClick={()=>finish(firstInterviewGuide?'signed':'checked')}>
          {firstInterviewGuide?'확인하고 안내문 확정':'방문자 안내문 확정'}
        </button>
      </div></>}
    </section>}
    <div className={view==='guide'?'visit-delivery-layout':undefined}>
      <div className="visit-editions no-print">
        {entries.length>0 && !guiding && !stale && !draft.handoff.active && <section className="guide-selector no-print" aria-label="확정 이력">
          <div className="visit-decision">
            <b>{view==='guide'?'방문자 안내문':'이 방문자의 확정 이력'}</b>
            {view==='guide' && <button type="button" onClick={resumeEditing}>현재 상담 초안 수정</button>}
          </div>
          {!!record.priorPracticeThrough && <p className="visit-hint">면담을 다시 시작하기 전의 운동 안내문은 이력으로만 남습니다. 현재 확인 내용으로 새 안내문을 확정하세요.</p>}
          <div className="visit-control-row">{entries.map((e,i)=>
            <button key={e.final.id} disabled={historicalPractice(record,i)} ref={e.final.id===shown?edition:null} aria-pressed={view==='guide' && entry?.final.id===e.final.id}
              onClick={()=>openGuide(e.final.id)}>안내문 {i+1}판 · {e.receipt?'전달 확인':'미전달'}</button>
          )}</div>
          {view==='guide' && !guiding && !stale && !historicalPractice(record,index) && entry && <div className="visit-control-row visit-export">
            <HandoutActions key={entry.final.id} prepare={async signal=>(await import('./handoutPdf')).prepareVisitPdf(entry.final,index+1,signal)}/>
            <button type="button" onClick={()=>{
              delivery.current?.focus({preventScroll:true});
              delivery.current?.scrollIntoView({block:'start'});
            }}>전달 기록으로 이동</button>
          </div>}
          {canPlan && onPlan && <button type="button" className="visit-to-plan" disabled={vault.busy || reading}
            onClick={()=>act(()=>{
              if(bodyDirty || choicePending)throw Error('상담에서 측정 자료와 운동 조건을 먼저 확인하거나 취소하세요.');
              closeArchive();setPlanning(true);
            })}>기간 계획 만들기 <ArrowRight size={17}/></button>}
        </section>}
        {view==='guide' && !guiding && !stale && !historicalPractice(record,index) && entry && !draft.handoff.active &&
          <OutputSaveNotice changed={text!==saved} bodyPending={bodyDirty} save={save}/>}
      </div>
      {view==='guide' && !guiding && !stale && !historicalPractice(record,index) && entry && !draft.handoff.active && <>
        <VisitGuide final={entry.final} version={index+1}/>
        <section className="visit-panel visit-delivery no-print">
          <h2 ref={delivery} className="visit-delivery-heading" tabIndex={-1}>전달 기록</h2>
          {entry.receipt?<div className="visit-receipt">
            <p role="status"><strong>안내문 {index+1}판 전달 확인</strong>
              {methods[entry.receipt.method]} · {entry.receipt.by} · {new Date(entry.receipt.at).toLocaleString('ko-KR')}</p>
            <button type="button" onClick={()=>{window.scrollTo(0,0);edition.current?.focus();}}>확정본 선택으로 돌아가기</button>
          </div>:<>
          <p>안내문 {index+1}판을 실제로 전달했을 때만 기록하세요.</p>
        {!method && !receivedBy && entry.final.draft.professional.trim() && <div>
          <button type="button" onClick={()=>{setMethod('pdf');setReceivedBy(entry.final.draft.professional);methodField.current?.focus();}}>상담자가 PDF 전달</button>
          <p>상담자와 전달 방식을 채운 뒤 아래에서 확인해야 기록됩니다.</p>
        </div>}
        <div className="visit-pair"><label>실제 전달 방식<select ref={methodField} aria-label="실제 전달 방식" value={method} onChange={e=>setMethod(e.target.value as Receipt['method'])}><option value="">선택하세요</option>{Object.entries(methods).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>전달 확인자<input value={receivedBy} onChange={e=>setReceivedBy(e.target.value)}/></label></div><button className="primary" disabled={!method || !receivedBy.trim()} onClick={delivered}>실제 전달 확인 기록</button></>}</section></>}
    </div>
    <footer className="visit-save no-print">
      <StorageBar onCollapse={closeArchive} lock={vault.lock} save={!guiding && <button className="save-current" onClick={save}>이 상담 저장</button>} automatic={automatic}
        info={<div className="frame-info"><details><summary>상담 저장 범위</summary><p>저장하지 않은 작업은 재시작 시 복구되지 않습니다. 회원 정보·측정값, 작성 중인 TUG와 정정 이력, 상담 초안·확정본·전달 기록은 암호화한 뒤 사이트 데이터를 삭제할 때까지 이 기기에 남습니다. 체성분 원본과 확인 전 입력은 저장하지 않습니다. 공용 기기에서는 저장하지 마세요.</p></details></div>}
        records={records}
        status={guiding?'면담을 정리한 뒤 선택한 내용을 저장할 수 있습니다.':choicePending?'운동 조건의 날짜를 적용하거나 취소한 뒤 저장하세요.':bodyDirty?'확인 전 체성분 자료는 저장되지 않습니다.':unsaved?'저장하지 않은 상담 변경이 있습니다.':
          token.current?'현재 화면에 새 변경이 없습니다.':undefined}>
        <button disabled={reading} onClick={()=>act(archive?closeArchive:readArchive)}>보관한 상담 열기</button>
        {vault.manage}
        {stale ? <span>최신 저장본을 다시 열어 백업하세요.</span> : guiding ? <span>면담을 정리하거나 인계를 확정한 후 백업·복원을 이용하세요.</span> :
          <BackupButton source={{kind:"visit",key:visitPrefix+draft.id,data:record}} canExport={!choicePending} restored={closeArchive}/>}
      </StorageBar>
    </footer></>}
    </div>
  </div></main>;
}
