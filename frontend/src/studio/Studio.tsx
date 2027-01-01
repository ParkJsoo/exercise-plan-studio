import { PlanApproval, usePlanApproval } from './workspace/PlanApproval';
import { usePlanPanels } from './workspace/usePlanPanels';
import { PlanDelivery } from './workspace/PlanDelivery';
import { usePlanSetup } from './workspace/usePlanSetup';
import { PlanSetup } from './workspace/PlanSetup';
import { useUnsavedChanges } from './ui/useUnsavedChanges';
import { type PerformanceEntry, performanceProblem } from './performance';
import { ArrowRight, ClipboardCheck, ListChecks } from 'lucide-react';
import { useSeoulDay } from './useSeoulDay';
import { DraftPreview, ReviewEvidence } from './PeriodEvidence';
import { ReviewFindings } from './ReviewFindings';
import { useTransitionFocus } from './useTransitionFocus';
import { createEntryId } from './entryId';
import { useAutosave } from './useAutosave';
import { VaultProvider, useVault } from './VaultProvider';
import type { VaultAccess } from './vault';
import { BackupButton } from './BackupDialog';
import { WorkspacePicker } from './WorkspacePicker';
import { newKey, workNumber, type WorkChoice } from './workspaceArchive';
import { usePlanArchive } from './useWorkspaceArchive';
import { choiceProblem } from './exerciseChoicesModel';
import { memoChecks } from './memoDose';
import { repeatConditions } from './repeatConditions';
import { comparisonChanges } from './impactTotals';
import type { AppliedChange } from './appliedAnswers';
import { comparisonFacts } from './comparisonAnswers';
import { searchReport } from './searchReport';
import { AlternativeUndo } from './AlternativeImpact';
import { ComparisonPanel } from './ComparisonPanel';
import { useComparison } from './useComparison';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CARDS, blankMember, emptyPlan, generatePlan, editPlan, reviewPlan, reviewIsCurrent, applyAlternative, restorePlan, seoulDate, type Finding, type Member, type Plan, type Review, type Alternative, type ExerciseField } from './model';
import { MemberEditor, goals } from './MemberEditor';
import { RehabChanges } from './RehabChanges';
import { PlanConversation, type PlanFocusTarget } from './PlanConversation';
import type { BodyMeasurement } from './bodyMeasurement';
import { PlanInputError } from './plan/edit';
import { readPlanText } from './importer';
import { canonical, reopenAfterCorrection, restoreDraft } from './restoreDraft';
import { serializeWorkspace, loadWorkspace, type SavedWorkspace } from './storage';
import type { VisitPlan } from './VisitPlanSetup';
import { VisitStudio } from './VisitStudio';
import { WorkMember, WorkSummary } from './WorkMember';
import { StudioHeader, StudioFooter, WorkflowSteps, type Entry, type VisitMode } from './StudioFrame';
import { StartChoices } from './StartChoices';
import './planSetup.css';
import './workFlow.css';
import './reviewFlow.css';
import './planTasks.css';


type SavedPlan = SavedWorkspace['finals'][number];

type VisitContext = { member: Member; body: BodyMeasurement | null; bodyRevision: number };
export { PersonalPlanSetup } from './personal/PersonalPlanSetup';
export type PersonalDraft=Omit<VisitPlan,'origin'> & {origin?:never};
type StudioStart={entry?:Entry;personalDraft?:PersonalDraft};

export function Studio(props:StudioStart) {
  return <VaultProvider>{initial=><StudioSession {...(initial?props:{})}/>}</VaultProvider>;
}
function StudioSession({entry,personalDraft}:StudioStart) {
  const [generation,reset]=useState(0);
  const seed = useRef<VisitContext | null>(null);
  const [visiting, setVisiting] = useState(entry==='visit' || entry==='memo' || entry==='guided' || entry==='archive' ? entry : null);
  useEffect(() => { if (visiting) seed.current = null; }, [visiting,generation]);
  // Keep the consultation in memory while the new plan is being drafted.
  // Only the plan's allowlisted data reaches its autosave and backup.
  const [linked,setLinked]=useState<{initial:VisitPlan;unsaved:boolean}|null>(null);
  function releaseVisit(){
    if(linked?.unsaved && !window.confirm('저장하지 않은 상담 변경도 닫을까요? 취소한 뒤 상담으로 돌아가면 저장할 수 있습니다.'))return false;
    setLinked(null);setVisiting(null);return true;
  }
  return <>
    {visiting && <VisitStudio key={generation} initialContext={visiting==='archive'?{}:seed.current ?? {}} startMemo={visiting==='memo'} startGuided={visiting==='guided'} startArchive={visiting==='archive'}
        suspended={!!linked} onPlan={(initial,unsaved)=>setLinked({initial,unsaved})}
        onExit={()=>{reset(v=>v+1);setVisiting(null);}} />}
    {(!visiting || linked) && <PlanStudio entry={generation===0 && !linked?entry:undefined} key={'plan'+generation}
      initial={linked?.initial ?? (generation===0 ? personalDraft : undefined)} unsavedVisit={!!linked?.unsaved} back={()=>setLinked(null)}
      releaseVisit={releaseVisit} onNew={()=>{if(releaseVisit())reset(v=>v+1);}}
      onArchive={()=>{if(releaseVisit()){reset(v=>v+1);setVisiting('archive');}}}
      onVisit={(context,mode)=>{if(!releaseVisit())return;seed.current=context;reset(v=>v+1);setVisiting(mode);}} />}
  </>;
}
function watchStorage(notify:()=>void) {
  window.addEventListener('storage',notify);
  window.addEventListener('pageshow',notify);
  document.addEventListener('visibilitychange',notify);
  return ()=>{
    window.removeEventListener('storage',notify);
    window.removeEventListener('pageshow',notify);
    document.removeEventListener('visibilitychange',notify);
  };
}

function PlanStudio({ entry,onVisit,onNew,onArchive,initial,unsavedVisit,back,releaseVisit }: {
  entry?:Entry; onArchive:()=>void; onNew:()=>void; onVisit:(context:VisitContext|null,mode:VisitMode)=>void;
  initial?:VisitPlan|PersonalDraft;unsavedVisit:boolean;back:()=>void;releaseVisit:()=>boolean;
}) {
  const vault=useVault();
  const [origin,setOrigin]=useState(initial?.origin);
  const [personal,setPersonal]=useState(!!initial && !initial.origin);
  const [workKey,setWorkKey]=useState(newKey);
  const baseline=useRef<string|null>(null);
  const [switching, setSwitching] = useState<VisitMode|'archive'|null>(null);
  const transition = useTransitionFocus(!!switching, () => setSwitching(null));
  const [step, setStep] = useState<'start' | 'setup' | 'work' | 'output'>(initial?'work':entry==='new'||entry==='import'?'setup':'start');
  const [resumeStage,setResumeStage]=useState<'setup'|'work'|'output'>('setup');
  const [member, setMember] = useState<Member>(()=>initial?.member??blankMember());
  const setup = usePlanSetup(member, entry==='import', initial?.plan);
  const {fields: {mode, source, startDate, weeks}, choicePending, setChoicePending,
    bodyDraftDirty, setShowRequirements, requirements: {required}} = setup;
  const [plan, setPlan] = useState<Plan | null>(initial?.plan??null);
  const [review, setReview] = useState<Review | null>(null);
  const [body, setBody] = useState<BodyMeasurement | null>(initial?.body??null);
  const [bodyRevision, setBodyRevision] = useState(initial?.body?1:0);
  const [selectedId, setSelectedId] = useState(initial?.plan.sessions[0]?.id??'');
  const [focusTarget, setFocusTarget] = useState<PlanFocusTarget | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState<string | PlanInputError>('');
  const inputError = error instanceof PlanInputError ? error : null;
  useLayoutEffect(() => {
    if (!inputError) return;
    const input = document.getElementById('setup-' + inputError.field);
    input?.focus({preventScroll:true});
    input?.scrollIntoView({block:'center'});
  }, [inputError]);
  const [message, setMessage] = useState<string | {saved: string}>('');
  const [pendingSource,setPendingSource]=useState<Plan|null>(null);
  const today = useSeoulDay();
  const [lastChange,setPrevious]=useState<{previous:Plan;next:Plan;member:Member;day:string;bodyRevision:number;direct:boolean;details?:AppliedChange & {date?:string}}|null>(null);
  const previous=lastChange?.previous;
  const applied=lastChange && lastChange.next===plan && lastChange.member===member && lastChange.day===today &&
    lastChange.bodyRevision===bodyRevision ? lastChange.details : undefined;
  // Only the exact generated object can identify its inputs. Edits, restored
  // workspaces and manual plans never inherit a comparison by plan ID.
  const [draftInputs]=useState(()=>new WeakMap<Plan,{member:Member;day:string}>());
  const [preview,setPreview]=useState<Plan|null>(null);
  const [continuation,setContinuation]=useState<{draftId:string;finalId:string}>();
  const [performances,setPerformances]=useState<PerformanceEntry[]>([]);
  const [finals, setFinals] = useState<SavedPlan[]>([]);
  const [shownFinal, setShownFinal] = useState<string | null>(null);
  const [workspaceEpoch, setWorkspaceEpoch] = useState(0);
  // Personal handoff opens the plan conversation, without carrying over text or AI consent.
  const conversationKey=plan && plan.id+'-'+workspaceEpoch;
  const guided=plan?.origin==='generated' && !member.rehab && member.goal!=='rehab' && plan.goal!=='rehab';
  const {setupPanel, setSetupPanel, workPanel, setWorkPanel, movePanel,
    returnFromMember, fromReview, memberChanged} = usePlanPanels(entry, member.revision);
  const workspace: SavedWorkspace = { version: 1, setup: { ...setup.fields, ...(personal?{personal:true as const}:{}), ...(origin?{visitOrigin:origin}:{}) }, member, plan, body, bodyRevision, finals, ...(continuation?{continuation}:{}), ...(performances.length?{performances}:{}) };
  const workspaceText = useMemo(()=>canonical(workspace),[origin,personal,mode,source,startDate,weeks,member,plan,body,bodyRevision,finals,performances,continuation]);
  const [savedText, setSavedText] = useState(initial?'':workspaceText);
  useLayoutEffect(()=>{
    if(!unsavedVisit)return;
    const slot=vault.beforeClose;
    slot.current=()=>window.confirm('저장하지 않은 상담과 계획을 닫고 잠글까요?');
    return ()=>{slot.current=null;};
  },[unsavedVisit,vault.beforeClose]);
  useEffect(()=>setPreview(null),[member,bodyRevision,plan,startDate,weeks,mode,step,workspaceEpoch,choicePending,today]);
  function pendingChoice() {
    if(!choicePending)return false;
    movePanel(step==='work'?'work':'setup','member','#'+(step==='work'?'work':'setup')+'-member .exercise-choices');
    setError('입력한 운동 조건을 적용하거나 취소하세요.');
    return true;
  }
  const dirty = choicePending || workspaceText !== savedText || bodyDraftDirty;
  // A matching in-memory draft does not guarantee the saved edition still exists.
  const staleOutput=useSyncExternalStore(watchStorage,()=>{
    if(step!=='output' || baseline.current===null)return false;
    try {return localStorage.getItem(workKey)!==baseline.current;}
    catch {return true;}
  });
  useEffect(()=>{
    if (typeof message !== 'string' && (staleOutput || message.saved !== workspaceText || choicePending)) setMessage('');
  },[message,workspaceText,choicePending,staleOutput]);
  useUnsavedChanges(dirty);
  const returning = useRef(false);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) returning.current = true;
      else if (returning.current) { returning.current = false; if (dirty) setMessage('작업 화면으로 돌아왔습니다. 저장하지 않은 변경은 현재 화면에만 있습니다. 기기에 저장한 뒤 종료하세요.'); }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, [dirty]);
  const current = useMemo(()=>!choicePending && plan ? reviewIsCurrent(review,member,plan,bodyRevision) : false,
    [choicePending,review,member,plan,bodyRevision,today]);
  const approval = usePlanApproval(member, plan, review, current, body, bodyRevision);
  const blockers = review?.findings.filter(f => f.blocking) ?? [];
  const comparison=useComparison(member,plan,bodyRevision,goals[member.goal],setError,today);
  const {alternativeRequest}=comparison;
  const focused=personal && guided;
  const guidedComparison=focused && !!comparison.chatDay;
  function resumeChat(sessionId?:string){
    if(sessionId)setSelectedId(sessionId);
    movePanel('work','plan','.plan-reasons .reason-body');
  }
  const output = finals.find(f => f.snapshot.id === shownFinal);
  // Follow changes of screen, leaving in-panel edits and field jumps alone.
  useLayoutEffect(() => {
    if (step !== 'start') setSwitching(null);
    if (step === 'output' || document.querySelector('dialog[open]')) return;
    const target = step === 'start' ? '#task-heading' : step === 'work' ? '#work-' + workPanel : '#setup-' + setupPanel;
    const panel = document.querySelector<HTMLElement>(
      target==='#setup-prepare' && mode==='import' ? '#setup-source' :
      target==='#setup-member' ? '#member-heading' : target
    );
    panel?.focus({preventScroll:true});
    window.scrollTo(0,0);
    if (panel && panel.getBoundingClientRect().top > window.innerHeight - 64) {
      panel.scrollIntoView({block:'start'});
    }
  }, [step, workspaceEpoch]);
  useLayoutEffect(()=>{
    if(step==='setup' && typeof error==='string' && error)
      document.getElementById('setup-error')?.scrollIntoView({block:'nearest'});
  },[error,step]);
  function closeComparison() { setPendingSource(null); comparison.close(); }
  const modifyMember = (next: Member) => {
    if (canonical(member.rehab)!==canonical(next.rehab)) {
      setPrevious(null);
      if (plan?.origin==='imported' && plan.sourceConfirmed) {
        setPlan(editPlan(plan,draft=>{draft.sourceConfirmed=false;draft.sourceComparedWithOrders=false;}));
        setMessage('재활 지시가 바뀌었습니다. 지시를 확인한 뒤 가져온 원문과 현재 회차를 다시 대조하세요.');
      }
    }
    setMember(next); closeComparison(); approval.invalidate();
  };
  const modifyBody = (next: BodyMeasurement | null) => { setBody(next); closeComparison(); setBodyRevision(v => v + 1); approval.invalidate(); };
  const attempt = (action: () => void) => {
    setError(''); setMessage('');
    try { action(); }
    catch (e) {
      if (e instanceof PlanInputError) setError(e);
      else setError(e instanceof Error ? e.message : '작업을 완료하지 못했습니다. 입력을 유지했으니 다시 시도하세요.');
    }
  };
  function changePlan(update: (draft: Plan) => void) { if (plan) { setPlan(editPlan(plan, draft=>{
    update(draft);
    if (draft.origin==='imported' && (
      plan.sessions.length!==draft.sessions.length || draft.sessions.some((s,i)=>{
        const before=plan.sessions[i];
        return !before || s.id!==before.id || s.date!==before.date || s.placeId!==before.placeId ||
          canonical(s.exercises)!==canonical(before.exercises) || canonical(s.circuit)!==canonical(before.circuit);
      }) ||
      (member.rehab && (canonical(plan.sessions)!==canonical(draft.sessions) || draft.progression!==plan.progression))
    )) { draft.sourceConfirmed=false; draft.sourceComparedWithOrders=false; }
  })); closeComparison(); setPrevious(null); approval.invalidate(); } }
  function enterVisit(mode:VisitMode) { onVisit(structuredClone({ member, body, bodyRevision }),mode); }
  const hasWork=!!plan || dirty || !!baseline.current;
  function chooseArchive(button:HTMLButtonElement) {
    if(!hasWork)return onArchive();
    transition.remember(button);
    setMessage('');
    setSwitching('archive');
  }
  function chooseVisit(button: HTMLButtonElement,mode:VisitMode) {
    if (hasWork) {
      setMessage('');
      transition.remember(button);
      setSwitching(mode);
    }
    else onVisit(null,mode);
  }
  function begin(kind: 'new' | 'import') {
    setMessage('');
    setSetupPanel(kind==='import'?'prepare':'member');
    setShowRequirements(false);
    setup.update({mode:kind}); setStep('setup'); setError('');
    window.scrollTo(0,0);
  }
  function responseTarget(detail:string) {
    const card=CARDS.find(c=>detail.startsWith(c.name+' · '));
    return card ? '[data-response="'+card.id+'"]' : '.resistance-settings';
  }
  function openDraft(next:Plan,checked:Review|null,fromFinal?:string) {
    setContinuation(fromFinal?{draftId:next.id,finalId:fromFinal}:undefined);
    if (!fromFinal && next.origin==='generated') draftInputs.set(next,{member,day:today});
    setPlan(next); setReview(checked); setPrevious(null); closeComparison();
    setSelectedId(next.sessions[0]?.id ?? ''); approval.invalidate();
    setWorkPanel('plan'); setStep('work'); window.scrollTo(0,0);
  }
  function compose(kind: 'generate' | 'manual' | 'read', previewOnly=false) {
    if (error && typeof error==='string') requestAnimationFrame(()=>{
      document.getElementById('setup-error')?.scrollIntoView({block:'nearest'});
    });
    if(pendingChoice())return;
    if (kind==='generate' && required.length) {
      setError(''); setShowRequirements(true);
      movePanel('setup','member','#setup-member '+required[0].selector);
      return;
    }
    setShowRequirements(false);
    const problem=choiceProblem(member);
    if(kind==='generate' && problem){
      movePanel('setup','member','#setup-member .exercise-choices');
      setError(problem);
      return;
    }
    if (kind==='generate' && memoChecks(member).some(c=>c.status!=='linked')) {
      movePanel('setup','member','.memo-dose');
      setError('회원 정보에서 메모의 합의량과 시작량을 대조하세요.');
      return;
    }
    attempt(() => {
      let next: Plan;
      if (kind === 'read') { const imported = readPlanText(source, member, startDate, weeks); next = imported.plan; setNotices(imported.notices); }
      else {
        try { next = kind === 'generate' ? generatePlan(member, startDate, weeks) : emptyPlan(member, startDate, weeks); }
        catch (e) {
          if (e instanceof Error && e.message.startsWith('수행 반응 확인 · '))
            movePanel('setup','member',responseTarget(e.message.slice('수행 반응 확인 · '.length)));
          throw e;
        }
        if (previewOnly) { setPreview(next); return; }
        setNotices([]);
      }
      openDraft(next,null);
    });
  }
  function navigateFinding(finding: Finding, field?: ExerciseField) {
    if (finding.sessionId) {
      if (alternativeRequest?.sessionId!==finding.sessionId) closeComparison();
      setSelectedId(finding.sessionId);
      setWorkPanel('plan');
      setFocusTarget({ date:finding.planField==='schedule', circuit:finding.planField==='circuit', sessionId: finding.sessionId, exerciseId: finding.exerciseId, field });
    } else if (finding.memberField) {
      const controls:Record<string,string>={
        exerciseChoices:'.exercise-choices',age:'.intake-basics input',daysPerWeek:!member.daysPerWeek || !Number.isInteger(member.daysPerWeek) || member.daysPerWeek<1 || member.daysPerWeek>7
          ? '.intake-availability input' : '.intake-availability .quick-number:last-child input',
        experience:'#member-experience',activity:'#member-activity',equipment:'.equipment-editor',rehab:'.rehab-editor',
        restrictions:'select[aria-label="확인 상태 · 운동 제한"]',health:'select[aria-label="확인 상태 · 현재 증상·건강 확인"]',
        memoDose:'.memo-dose',recentSessions:'.recent-sessions',recentResistanceDays:'.recent-sessions .quick-number input',resistanceRecords:'.resistance-settings',information:'select[aria-label="확인 상태 · 기본 정보·환경"]',availableWeekdays:'.weekday-editor',
      };
      const control=finding.title==='수행 반응과 시작량 확인'?responseTarget(finding.detail):controls[finding.memberField];
      movePanel('work','member',control?'#work-member '+control:undefined);
    }
    else if (finding.planField === 'setup') { if(pendingChoice())return;setStep('setup'); movePanel('setup', 'prepare'); }
    else movePanel('work', 'plan', finding.planField === 'source' ? '.source-review' : finding.planField === 'period' ? '.period-notes' : '.plan-conversation');
  }
  function startAlternative(...args:Parameters<typeof comparison.start>) {
    if(typeof args[0]==='object' && pendingChoice())return false;
    setPendingSource(null);
    const selector=comparison.start(...args);
    if (selector) movePanel('work','plan',selector);
    return !!selector;
  }
  function runReview(next = plan) { if(pendingChoice())return; if (next) { setReview(reviewPlan(member, next, bodyRevision)); approval.invalidate(); setMessage(''); } }
  function chooseAlternative(option:Alternative,goToReview:boolean) {
    if(pendingChoice())return;
    if (!plan) return;
    if(comparison.chatDay && comparison.chatDay!==seoulDate()){
      setError('날짜가 바뀌었습니다. 대상 회차와 비교 조건을 다시 확인하세요.');
      return;
    }
    const next=applyAlternative(member,plan,option,bodyRevision);
    const changes=comparisonChanges(plan,option);
    const changed=changes.find(c=>c.after.id===alternativeRequest?.sessionId)??changes[0];
    const direct=changed && !alternativeRequest && option.objective==='manual';
    const details=direct ? {sessionId:changed.after.id,facts:{
      ...comparisonFacts(plan,option,member),difference:option.changed,keep:option.preserved,
      benefit:'요청한 조건을 반영했어요.',cost:option.tradeoff,
    }} : changed && alternativeRequest && plan.origin==='generated' && !member.rehab && member.goal!=='rehab' && plan.goal!=='rehab'
      ? {sessionId:changed.after.id,facts:comparisonFacts(plan,option,member),
        repeat:repeatConditions(member,plan,option,alternativeRequest,comparison.required??comparison.confirmed),
        report:comparison.note && searchReport(member,plan,option,{
          note:comparison.note,request:alternativeRequest,required:comparison.required??[]})} : undefined;
    setPrevious({previous:plan,next,member,bodyRevision,day:today,direct:!!direct,
      details:details && {...details,date:changes.length===1?changed.after.date:undefined}});
    setPlan(next); closeComparison(); runReview(next);
    if (!goToReview && (direct || focused) && details) {resumeChat(details.sessionId);return true;}
    if (!goToReview) { movePanel('work','plan','.alternative-undo'); return; }
    if (next.origin==='imported' && !next.sourceConfirmed) {
      setPendingSource(next);
      movePanel('work','plan','.source-review');
    } else movePanel('work','review');
  }
  const undo=plan && previous && <AlternativeUndo plan={plan} previous={previous} direct={lastChange.direct}
    onContinue={applied && !alternativeRequest && (!focused || selectedId!==applied.sessionId) ? ()=>{
      setSelectedId(applied.sessionId);
      movePanel('work','plan','.plan-reasons input[type="text"]');
    } : undefined}
    findings={workPanel==='plan' && current ? blockers : []} onNavigate={navigateFinding} onUndo={()=>attempt(()=>{
    const next=restorePlan(plan,previous);
    closeComparison(); setPrevious(null); setPlan(next); runReview(next);
    movePanel('work','plan');
  })}/>;
  function compareSource(checked:boolean) {
    if (!plan) return;
    const update=(p:Plan)=>{p.sourceConfirmed=checked; p.sourceComparedWithOrders=!!member.rehab && checked;};
    if (!checked) { changePlan(update); return; }
    const next=editPlan(plan,update);
    setPlan(next); closeComparison(); approval.invalidate();
    if (pendingSource===plan) { runReview(next); movePanel('work','review'); }
  }
  function finish() {
    if(pendingChoice())return;
    attempt(() => {
      const snapshot = approval.finalize();
      setContinuation(undefined);
      setFinals(old => [...old, { snapshot, body: structuredClone(body) }]); setShownFinal(snapshot.id); setStep('output');
    });
  }
  async function persist(db:VaultAccess) {
    baseline.current=await db.write(workKey,serializeWorkspace(workspace),baseline.current);
    setSavedText(workspaceText);
  }
  const automatic=useAutosave(workKey,workspaceText,workspaceText!==savedText,choicePending,persist,staleOutput);
  function saveLocal() {
    if(pendingChoice())return;
    setError('');setMessage('');
    void vault.run(async db=>{
      await persist(db);
      setMessage({saved:workspaceText});
    },setError);
  }
  function checkRecording() {
    if(!output || output!==finals.at(-1) || vault.busy || vault.covered || today!==seoulDate())
      throw Error('현재 날짜와 최신 확정본을 다시 확인하세요.');
    if(baseline.current!==null && localStorage.getItem(workKey)!==baseline.current)
      throw Error('다른 탭에서 저장본이 변경됐습니다. 현재 입력을 유지합니다. 최신 저장본을 확인하세요.');
  }
  function recordSession(sessionId:string,entry?:PerformanceEntry){
    if(!output)return;
    checkRecording();
    const remaining=performances.filter(e=>e.finalId!==output.snapshot.id || e.sessionId!==sessionId);
    if(entry)remaining.push(entry);
    const problem=performanceProblem(remaining,finals,today);
    if(problem)throw Error(problem);
    if(remaining.length)serializeWorkspace({...workspace,continuation:undefined,performances:remaining});
    if(continuation){
      if(bodyDraftDirty || choicePending)throw Error('먼저 편집 중인 측정 자료나 운동 조건을 확인하세요.');
      const original=reopenAfterCorrection(output.snapshot,member);
      if(!window.confirm('수행 기록을 바꾸면 이 기록으로 만든 다음 초안과 수정 내용이 삭제됩니다. 이전 확정본으로 돌아가 기록을 바꿀까요?'))
        throw Error('기록과 작성 중인 다음 초안을 유지했습니다.');
      checkRecording();
      setPlan(original);setContinuation(undefined);
      setup.update({startDate:original.startDate,weeks:original.weeks});setSelectedId('');
      setPendingSource(null);setPrevious(null);setFocusTarget(null);approval.reset();
      setWorkspaceEpoch(v=>v+1);
    }
    setPerformances(remaining);
    setReview(null);approval.confirmRepeat(false);approval.invalidate();closeComparison();
    setError('');setMessage('');
  }
  const followUpBlock=step!=='output' || !output?'':bodyDraftDirty || choicePending?
    '편집 중인 측정 자료나 운동 조건을 먼저 확인하세요.':
    canonical(plan)!==canonical(output.snapshot.plan) || canonical(member)!==canonical(output.snapshot.member) ||
    bodyRevision!==output.snapshot.bodyRevision || startDate!==output.snapshot.plan.startDate || weeks!==output.snapshot.plan.weeks ?
    '수정 중인 초안이나 회원 정보가 있습니다. 계획 상담에서 변경 내용을 검토하고 확정하세요.':'';
  function beginNextPeriod(next:Plan,count:number){
    checkRecording();
    if(followUpBlock)throw Error(followUpBlock);
    const nextMode=next.origin==='imported'?'import':'new';
    if(!output)return;
    serializeWorkspace({...workspace,plan:next,continuation:{draftId:next.id,finalId:output.snapshot.id},setup:{...workspace.setup,mode:nextMode,startDate:next.startDate,weeks:next.weeks}});
    setup.update({mode:nextMode,startDate:next.startDate,weeks:next.weeks});
    setError('');setShowRequirements(false);approval.reset();
    setFocusTarget(null);setWorkspaceEpoch(v=>v+1);
    openDraft(next,null,output.snapshot.id);
    setMessage('확정본 '+finals.length+' 기준 · '+next.startDate+' 시작 · '+(count?'수행량 '+count+'건 반영':'기존 분량 유지')+'. 일정과 운동별 조건을 검토하세요.');
  }
  function duplicateDraft() {
    if(!plan || dirty || !baseline.current)return;
    if(!window.confirm('같은 회원의 계획을 새 작업으로 복사할까요? 확인한 건강 제한·측정값과 기존 날짜를 유지합니다. 확정 이력은 원본에만 남습니다.'))return;
    const expected=baseline.current;
    void vault.run(async db=>{
      if((await db.read(workKey)).token!==expected)
        throw new Error('다른 탭에서 원본이 바뀌거나 삭제되었습니다. 현재 화면을 유지합니다. 백업 후 저장본을 확인하세요.');
      const copy=structuredClone(plan);
      copy.id=createEntryId();
      copy.revision=1;
      if(copy.origin==='imported'){copy.sourceConfirmed=false;copy.sourceComparedWithOrders=false;}
      setWorkKey(newKey());baseline.current=null;setSavedText('');
      const copiedMember=structuredClone(member);
      for (const row of copiedMember.trainingProfile?.resistanceRecords??[]) {
        if (row.response?.priorMatch) delete row.response.priorMatch;
      }
      setMember(copiedMember);
      setPlan(copy);setContinuation(undefined);setFinals([]);setPerformances([]);setShownFinal(null);approval.reset();
      setReview(null);setPrevious(null);closeComparison();setNotices([]);setFocusTarget(null);
      setStep('work');setWorkPanel('plan');setSelectedId('');setWorkspaceEpoch(v=>v+1);setError('');
      setMessage('새 작업으로 복사했습니다. 기존 날짜와 회원 조건·제한을 다시 대조하고 검토한 뒤 별도로 저장하세요.');
      window.scrollTo(0,0);
    },setError);
  }
  const {picker,setPicker,restoreLocal,openWork}=usePlanArchive({dirty,loadChoice,setMessage,setError});
  async function loadChoice(db:VaultAccess,choice:WorkChoice) {
      const {key,raw}=choice;
      const stored=await db.read(key);
      if(stored.token!==raw)throw new Error('저장 자료가 변경되었습니다. 목록을 다시 열어 확인하세요.');
      const saved = loadWorkspace({getItem:()=>stored.raw},key);
      if (!saved) throw new Error('이 브라우저에 저장된 작업이 없습니다.');
      const {restoredFinals,continuation:restoredLink,reopen,draft}=restoreDraft(saved,key===workKey ? finals : []);
      if(initial?.origin && !releaseVisit())return;
      setOrigin(saved.setup.visitOrigin);
      setPersonal(saved.setup.personal===true && !saved.setup.visitOrigin);
      setWorkKey(key);baseline.current=raw;
      setSwitching(null);approval.reset();setPendingSource(null);setFocusTarget(null);
      setup.restore(saved.setup);
      window.scrollTo(0,0);
      setContinuation(restoredLink);setPerformances(saved.performances??[]);
      setMember(saved.member); setPlan(draft); setBody(saved.body); setBodyRevision(saved.bodyRevision); setFinals(restoredFinals);
      setReview(null); comparison.close(); setPrevious(null); setSelectedId(''); setNotices([]);
      setShownFinal(restoredFinals.at(-1)?.snapshot.id ?? null); setWorkspaceEpoch(v => v + 1);
      setStep(saved.plan ? 'work' : 'setup'); setWorkPanel('plan'); setSetupPanel(saved.setup.mode==='import'?'prepare':'member');
      setSavedText(canonical(saved));
      setMessage(reopen?'이전 초안에 현재 재활 지시와의 대조 기록이 없습니다. 원문을 다시 대조하고 검토하세요.':
        !saved.plan?'저장한 계획 조건을 불러왔습니다.':
        restoredFinals.length?'저장한 초안을 불러왔습니다. 전달하려면 위의 ‘확정본 '+restoredFinals.length+'’을 선택하세요.':'저장한 초안을 불러왔습니다. 확정하기 전에 다시 검토하세요.');
  }
  useEffect(()=>{
    if(entry==='restore')restoreLocal();
    if(entry==='new'||entry==='import')window.scrollTo(0,0);
  },[entry]);

  // Panel visibility and reviewer input do not change the schedule or editor callbacks.
  const originalDraft=!!plan && ((plan===initial?.plan && member===initial.member) || draftInputs.get(plan)?.member===member);
  const conversation=useMemo(()=>plan && (
    <PlanConversation focused={focused} key={conversationKey} plan={plan} bodyRevision={bodyRevision}
      apply={({option})=>{
        let applied=false;
        attempt(()=>{if(!alternativeRequest)applied=!!chooseAlternative(option,false);});
        return applied;
      }}
      member={member} originalDraft={originalDraft} applied={applied} comparisonOpen={!!alternativeRequest} rehab={member.rehab !== null || member.goal === 'rehab' || plan.goal === 'rehab'} selectedId={selectedId} focusTarget={focusTarget} onFocusHandled={() => setFocusTarget(null)} onSelect={id=>{ if(!id || id!==alternativeRequest?.sessionId) closeComparison(); setSelectedId(id); }} onEdit={changePlan} onAlternative={startAlternative} />
  ),[plan,member,workspaceEpoch,selectedId,focusTarget,alternativeRequest,bodyRevision,originalDraft,applied,choicePending,today,focused,conversationKey,current]);
  const workMember=useMemo(()=>step==='work' && plan &&
    <MemberEditor key={workspaceEpoch} onPendingChange={setChoicePending} period={plan} member={member} onChange={modifyMember}/>,
    [step,plan,member,workspaceEpoch]);
  const inWorkspace = step==='work' || step==='output';
  const canSign = current && blockers.length===0;
  function reviewFromChat() {
    if(pendingChoice())return;
    // Navigating back to a current review must preserve the professional's checks.
    if(!current)runReview();
    movePanel('work','review');
  }
  function openLatest() {
    if (pendingChoice())return;
    setMessage('');
    setError('');
    setShownFinal(finals.at(-1)!.snapshot.id);
    setStep('output');
  }
  const openStage = (stage:typeof step) => {
    if (pendingChoice()) return;
    setMessage('');
    if(stage==='start' && step!=='start')setResumeStage(step);
    if(stage==='work' && !(step==='start' && resumeStage==='work' && workPanel==='review'))setWorkPanel('plan');
    if(step==='output' && stage!=='start') {
      setSetupPanel('prepare');
      setMessage('기존 확정본은 유지됩니다. 현재 초안을 수정하거나 새로 구성한 뒤 다시 검토·확정하세요.');
    }
    setStep(stage);
    setError('');
  };
  const planOrigin=(initial?.origin || (origin && step!=='start' && step!=='output')) && <div className="visit-plan-origin no-print">
    {origin && <span>{origin.date} 상담 · 안내문 {origin.edition}판 기준{unsavedVisit?' · 상담 미저장':''}</span>}
    {initial?.origin && <button type="button" disabled={vault.busy || !!picker || !!switching} onClick={()=>{
      if(pendingChoice())return;
      if(!dirty || window.confirm('저장하지 않은 계획 변경을 닫고 상담으로 돌아갈까요?'))back();
    }}>상담으로 돌아가기</button>}
  </div>;
  const steps=step!=='start' && <WorkflowSteps labels={['계획 조건',focused?(workPanel==='review'?'계획 검토':'계획 상담'):'상담·검토','확정본 전달']}
    active={step==='setup'?0:step==='work'?1:2}
    links={[
      step!=='setup'?{name:'계획 조건',open:()=>openStage('setup')}:undefined,
      plan && step!=='work'?{name:'계획 상담',open:()=>openStage('work')}:undefined,
      step==='work' && finals.length ? {name:'확정본 '+finals.length,open:openLatest} :
        output && step==='setup'?{name:'회원용 확정본',open:()=>openStage('output')}:undefined,
    ]}/>;
  return <main className="studio" data-consultation={focused} data-step={step} data-mode={mode}>
    {step==='setup' && preview && <DraftPreview member={member} before={plan} original={plan ? draftInputs.get(plan) : undefined} plan={preview}
      bodyRevision={bodyRevision} close={()=>setPreview(null)} accept={checked=>attempt(()=>{
        setPreview(null);
        if (pendingChoice()) return;
        if (today!==seoulDate() || !reviewIsCurrent(checked,member,preview,bodyRevision) || checked.findings.some(f=>f.blocking))
          throw new Error('회원 조건이나 검토 기준이 바뀌었습니다. 초안을 다시 확인하세요.');
        setNotices([]); openDraft(preview,checked);
      })}/>}
    <StudioHeader home={personal?()=>window.location.assign('./'):step==='start'?undefined:()=>openStage('start')}
      newMember={personal || step==='start'?undefined:()=>setPicker([])}
      save={step==='start'||staleOutput?undefined:saveLocal} dirty={dirty}
      title={step==='start'?undefined:<>
        <strong>{step==='output' ? '확정한 운동계획' : step==='work' ? '운동계획 상담' : mode==='new' ? '계획 만들기' : '계획 검토'}</strong>
        {baseline.current && <small>작업 {workNumber(workKey)}</small>}
        {inWorkspace && <small className="case-context">{step==='output'?output?.snapshot.plan.startDate:plan?.startDate} 시작</small>}
      </>}>
      {step==='setup' && finals.length>0 && output!==finals.at(-1) && <button onClick={openLatest}>확정본 {finals.length}</button>}
      {step==='work' && output && output!==finals.at(-1) &&
        <button onClick={()=>openStage('output')}>이전 선택본 {finals.indexOf(output)+1}</button>}
    </StudioHeader>
    <div className="studio-content">
    {step==='work'||step==='setup' ? <div className="plan-path no-print">{steps}{planOrigin}</div> : <>{planOrigin}{steps}</>}
    {vault.dialogs}
      {picker && <WorkspacePicker refresh={items=>setPicker(items.length?items:null)} choices={picker} current={workKey} dirty={dirty} close={()=>setPicker(null)}
        save={workspaceText!==savedText ? ()=>{setPicker(null);saveLocal();} : undefined} bodyPending={bodyDraftDirty}
        choose={item=>{setPicker(null);if(item)openWork(item);else {window.scrollTo(0,0);onNew();}}}/>}
      {typeof error === 'string' && error && <p id="setup-error" role="alert" className="studio-notice error">{error}</p>}
      {message && <p role="status" className="studio-notice">
        {typeof message==='string'?message:'현재 초안·확정 이력·확인값을 이 브라우저에 저장했습니다.'+
          (member.assessments?.length?' TUG 기록도 포함합니다.':'')+' 체성분 원본과 확인 전 입력은 제외합니다.'}
      </p>}
      {step === 'start' && <>
        <div hidden={!!switching}><StartChoices begin={begin} chooseVisit={chooseVisit}
          progress={hasWork ? {
            stage:resumeStage, mode, dirty, hasDraft:!!plan, reviewing:resumeStage==='work' && workPanel==='review',
            date:resumeStage==='output'?output?.snapshot.plan.startDate??'':resumeStage==='work'?plan?.startDate??'':startDate,
            edition:output?finals.indexOf(output)+1:0, savedId:baseline.current?workNumber(workKey):undefined,
            memberInfo:canonical(member)!==canonical(blankMember()) || !!body,
            open:openStage, newMember:()=>setPicker([]),
          } : undefined}/></div>
        {switching && <section {...transition.panelProps} className="switch-panel" aria-label="상담 전환 확인" aria-describedby="plan-transition">
          <h2>{switching==='archive'?'저장한 상담 목록을 열까요?':'같은 회원의 상담을 시작할까요?'}</h2>
          <div id="plan-transition">
            <p>{dirty?<strong>계획 화면을 닫으면 저장하지 않은 변경이 사라집니다.</strong>:'현재 계획은 이 기기에 저장되어 있습니다.'}</p>
            {switching==='archive'?<p>계획 화면을 닫고 상담 목록을 엽니다. 회원 정보는 가져가지 않습니다.</p>:
              <dl>
                <div><dt>가져올 정보</dt><dd>회원 정보와 건강 제한, 확인된 측정값, 작성 중인 TUG와 정정 이력</dd></div>
                <div><dt>저장 제외</dt><dd>체성분 원본과 확인 전 체성분 입력</dd></div>
              </dl>}
            {bodyDraftDirty && <p>확인 전 체성분 입력은 저장해도 사라집니다. 계획에서 먼저 확인하세요.</p>}
          </div>
          <div className="button-row">
            <button className={dirty && workspaceText===savedText?'primary':undefined} onClick={transition.cancel}>계획 화면 유지</button>
            {workspaceText!==savedText && <button className="primary" onClick={saveLocal}>현재 계획 먼저 저장</button>}
            <button className={dirty?'discard-action':'primary'} onClick={()=>switching==='archive'?onArchive():enterVisit(switching)}>
              {switching==='archive'?(dirty?'저장하지 않고 목록 열기':'상담 목록 열기'):(dirty?'저장하지 않고 상담 시작':'같은 방문자의 상담 시작')}
            </button>
          </div>
        </section>}
      </>}
      {step === 'setup' && <PanelNavigation kind="setup" active={setupPanel} onChange={next => movePanel('setup', next)} items={[["member", "회원 정보"], ["prepare", "계획 준비"], ["body", "선택 자료"]]} />}
      <PlanSetup active={step==='setup'} workspaceEpoch={workspaceEpoch} workspace={workspace}
        setupPanel={setupPanel} movePanel={(next,target)=>movePanel('setup',next,target)}
        setup={setup} compose={compose}
        inputError={inputError} clearError={()=>setError('')} clearMessages={()=>{setError('');setMessage('');}}
        modifyMember={modifyMember} modifyBody={modifyBody}
        onInvalidate={()=>{setBodyRevision(v=>v+1);approval.invalidate();}}/>
      {step === 'work' && !focused && <PanelNavigation kind="work" active={workPanel} onChange={next => movePanel('work', next)} items={[["member", "회원 정보"], ["plan", "계획·대안"], ["review", "검토·확정"]]} />}
      {plan && <div hidden={step !== 'work'} className="studio-workspace" data-focused={focused} data-panel={workPanel}>
        <WorkSummary member={member} open={workPanel==='member'}
          toggle={button=>workPanel==='member'?returnFromMember():movePanel('work','member',undefined,button)}>
          <details><summary>체성분 확인값 {body ? '있음' : '없음'}</summary>{body ? <p className="muted">{body.measuredOn} · {body.values.map(v => `${v.metric} ${v.value}${v.unit}`).join(', ')}. 기기: {body.device || '미확인'} · 측정 조건·다음 비교 참고: {body.conditions || '미확인 — 비교 전 확인 필요'}. 근력·통증·재활 단계 판단에는 사용하지 않습니다.</p> : <p className="muted">선택 입력 없이 계속 진행할 수 있습니다.</p>}<button onClick={() => { if(pendingChoice())return;setStep('setup'); setSetupPanel('body'); }}>자료 확인·수정</button></details>
        </WorkSummary>
        <div id="work-plan" role="region" aria-label="계획·대안" tabIndex={-1} data-active={workPanel === 'plan'} className="work-task">
          <button className="panel-skip no-print" onClick={()=>movePanel('work','review')}>검토 의견으로 건너뛰기</button>
          {workPanel!=='review' && undo}
          {plan.origin === 'imported' && <section className="source-review" tabIndex={-1}><h3>계획 원문 대조</h3><pre>{plan.sourceText}</pre>{!plan.sourceConfirmed && plan.revision>1 && <p className="notice">편집한 운동 목록과 실행량·강도·부하·장비를 원문과 다시 대조하세요.</p>}{notices.map((text, i) => <p key={i} className="muted">{text}</p>)}<label className="check-line"><input type="checkbox" checked={plan.sourceConfirmed} onChange={e=>compareSource(e.target.checked)} />원문과 일정·항목·수치·단위{member.rehab?' 및 현재 재활 지시':''}를 대조하고 누락을 수정했습니다{pendingSource===plan && ' · 확인하면 재검토 후 검토 화면으로 이동합니다'}</label></section>}
          <ComparisonPanel checkPurpose={(sessionId,exerciseId)=>{
            setSelectedId(sessionId);
            setWorkPanel('plan');
            setFocusTarget({sessionId,exerciseId,field:'purpose'});
          }} focused={focused} guided={guidedComparison} member={member} plan={plan} comparison={comparison}
            close={closeComparison} focus={target=>movePanel('work','plan',target)}
            attempt={attempt} chooseAlternative={chooseAlternative}/>
          {conversation}
          <div className="compact-only review-next">
            <button type="button" className="primary" onClick={()=>attempt(reviewFromChat)}>
              <ClipboardCheck size={18} aria-hidden="true"/>전체 계획 검토
              <ArrowRight size={18} aria-hidden="true"/>
            </button>
          </div>
        </div>
        <div className="work-tools">
        <WorkMember open={workPanel==='member'} back={returnFromMember}
          toReview={fromReview} pending={choicePending}
          changed={memberChanged}
          review={()=>attempt(reviewFromChat)}>
          {workMember}
        </WorkMember>
        <aside id="work-review" aria-label="검토·확정" tabIndex={-1} data-active={workPanel === 'review'} className="review-sidebar work-task">
          <div className="review-heading"><h2><ListChecks size={22} aria-hidden="true"/>검토 의견</h2>
            <span aria-live="polite" className={`review-status ${current && !blockers.length ? 'current' : ''}`}>
              {current ? blockers.length ? '확정 전 해결 '+blockers.length+'건' : '현재 버전 검토 완료'
                : review ? '평가 갱신 필요 · 이전 결과' : '초안 · 검토 전'}
            </span>
          </div>
          {alternativeRequest && <p className="comparison-note">대안을 적용하기 전 계획을 기준으로 검토합니다.</p>}
          {!current && <div className="review-intro">
            <strong>{plan.weeks}주 · 총 {plan.sessions.length}회</strong>
            <p>일정과 운동량을 대조합니다. 적합성과 안전성은 전문가가 확인하세요.</p>
          </div>}
          <div className="review-actions">
            {canSign && <button type="button" className="jump-to-sign primary" onClick={()=>{
              const target=document.getElementById('plan-approval');
              target?.focus({preventScroll:true});
              target?.scrollIntoView({block:'start'});
            }}>확정 항목으로 이동<ArrowRight size={17} aria-hidden="true"/></button>}
            <button className={current ? 'review-refresh' : 'review-refresh primary'} onClick={event=>{
              // Keyboard users should encounter the newly inserted approval link on Tab.
              if(!event.detail)event.currentTarget.closest('aside')?.focus({preventScroll:true});
              attempt(()=>runReview());
            }}>전체 계획 검토</button>
            {workPanel==='review' && undo}
          </div>
          {guided && plan.sessions.length>0 && (workPanel==='review' || (current && applied)) &&
            <div className="consultation-step no-print">
              {current && applied && <p className="review-changes">
                <strong>직전 변경 내용{applied.date && ' · '+applied.date}</strong>{applied.facts.difference}
              </p>}
              {workPanel==='review' && <>
                <p>{!current?'현재 초안을 다시 검토하세요.':blockers.length?'아래 내용을 확인하고 수정한 뒤 다시 검토하세요.':
                  '전문가가 실행량과 제한을 확인하고 확정하면 PDF를 받을 수 있어요.'}</p>
                <button type="button" onClick={()=>resumeChat(document.querySelector('#work-plan .plan-reasons')?undefined:plan.sessions[0].id)}>계획 상담으로 돌아가기</button>
              </>}
            </div>}
          <RehabChanges finals={finals} plan={plan} member={member}/>
          {review && <>
            <ReviewFindings key={plan.id+'-'+workspaceEpoch} findings={review.findings} plan={plan} onNavigate={navigateFinding}
              onShorten={session=>attempt(()=>{
                startAlternative('session',session,undefined,false,false,true);
                setSelectedId(session.id);
              })}
              member={member} current={current} bodyRevision={bodyRevision} onEdit={changePlan}
              onFocusSession={id=>{
                if(alternativeRequest && alternativeRequest.sessionId!==id) closeComparison();
                setSelectedId(id);
              }}
              onReview={()=>attempt(()=>{
                if (plan.origin==='imported' && !plan.sourceConfirmed) {
                  setPendingSource(plan);
                  movePanel('work','plan','.source-review');
                } else {
                  runReview();
                  movePanel('work','review');
                }
              })}/>
            {current && <ReviewEvidence member={member} plan={plan} review={review}/>}
            <details className="review-meta"><summary>검토 시점과 기준</summary><p className="muted">{review.policyVersion.split('/')[0]} · {new Date(review.reviewedAt).toLocaleString('ko-KR')}</p></details>
          </>}
          <PlanApproval state={approval} canSign={canSign} active={step==='work'} member={member} plan={plan}
            openMember={(target,button)=>movePanel('work','member',target,button)}
            openSession={sessionId=>{
              closeComparison();
              setSelectedId(sessionId);
              setWorkPanel('plan');
              setFocusTarget({sessionId});
            }} finish={finish}/>
        </aside>
        </div>
      </div>}
      {step === 'output' && output && <PlanDelivery
        finals={finals} output={output} select={setShownFinal} hasDraft={!!plan}
        back={()=>openStage(plan?'work':'setup')}
        performance={{entries:performances, today, pending:vault.busy || vault.covered, blocked:followUpBlock,
          record:recordSession, apply:beginNextPeriod}}
        storage={{stale:staleOutput, changed:workspaceText!==savedText, bodyPending:bodyDraftDirty, save:saveLocal}}/>}
      <StudioFooter hidden={!!switching} start={step==='start'} lock={vault.lock}
        status={step==='work' || (step==='setup' && (dirty || baseline.current || bodyDraftDirty))
          ? bodyDraftDirty ? '체성분 자료에 확인 전 입력이 있습니다. 체성분 원본·확인 전 입력은 작업 저장에 포함되지 않습니다.'
            : dirty ? '저장하지 않은 변경이 있습니다' : '현재 초안·확인값은 저장 이후 변경 없음'
          : undefined}
        save={step==='work' || step==='setup' || (step==='start' && (plan || dirty || baseline.current)) ||
          (step==='output' && !staleOutput && workspaceText===savedText) ? saveLocal : undefined}
        archive={chooseArchive} restore={()=>restoreLocal()}
        automatic={!staleOutput&&(step!=="start"||plan||dirty||baseline.current)&&automatic}
        backup={<>{(step!=='start' || vault.lock) && <button onClick={()=>restoreLocal(true)}>계획 저장본 관리</button>}
          {plan && baseline.current && !dirty && step==='work' && <button onClick={duplicateDraft}>같은 회원의 초안 복사</button>}
          {vault.manage}<BackupButton initialOpen={entry==='backup'} source={{kind:"plan",key:workKey,data:workspace}} canExport={!choicePending && (step!=="start" || !!plan || dirty || !!baseline.current)}/></>}/>
    </div>
  </main>;
}

function PanelNavigation({ kind, active, items, onChange }: { kind: string; active: string; items: [string, string][]; onChange: (value: string) => void }) {
  return <nav className="task-navigation compact-only no-print" aria-label={kind === 'setup' ? '정보 입력 이동' : '작업 패널 이동'}>{items.map(([id, label]) => <button key={id} aria-controls={`${kind}-${id}`} aria-current={active === id ? 'true' : undefined} onClick={() => onChange(id)}>{label}</button>)}</nav>;
}
