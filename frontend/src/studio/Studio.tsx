import { useTransitionFocus } from './useTransitionFocus';
import { createEntryId } from './entryId';
import { useAutosave } from './useAutosave';
import { VaultProvider, useVault } from './VaultProvider';
import type { VaultAccess } from './vault';
import { BackupButton } from './BackupDialog';
import {doseText as observedDoseText} from './resistanceDose';
import { WorkspacePicker, savedChoices, newKey, workNumber, type WorkChoice } from './WorkspacePicker';
import { ReviewQuickEdit, focusMissing, useReviewEdits, type QuickReviewProps } from './ReviewQuickEdit';
import { choiceProblem } from './exerciseChoicesModel';
import { memoChecks } from './memoDose';
import { AlternativeCard, AlternativeUndo, briefMinutes } from './AlternativeImpact';
import { facility } from './facility';
import { sideOf } from './sideMovement';
import { suspension } from './suspension';
import { impact, pauseLabel, ranges, timeLabel } from './sideDose';
import { sessionEnvironment } from './sessionEquipment';
import { TOOL_LABELS, toolKeys } from './tools';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { repeatedObservations, CARDS, needsResistanceDays, resistanceDayQuestion, aerobicConfirmation, differentStart, EXERCISE_FIELD_LABELS, blankMember, emptyPlan, generatePlan, editPlan, reviewPlan, reviewIsCurrent, alternativeObstacle, proposeAlternatives, applyAlternative, restorePlan, finalizePlan, seoulDate, daysBetween, totals, sessionMinutes, sessionTimingReady, type Finding, type Member, type Plan, type Review, type Alternative, type AlternativeRequest, type FinalizedPlan, type Session, type Exercise, type ExerciseField } from './model';
import { MemberEditor, Field, goals } from './MemberEditor';
import { RehabChanges } from './RehabChanges';
import { PlanEditor, type PlanFocusTarget } from './PlanEditor';
import { BodyInput, type BodyMeasurement } from './BodyInput';
import { PlanInputError } from './plan/edit';
import { readPlanText } from './importer';
import { serializeWorkspace, loadWorkspace } from './storage';
import { VisitStudio } from './VisitStudio';
import { HandoutActions, HandoutContent } from './Handout';
import { projectPlan } from './handoutDocument';
import { StudioHeader, StudioFooter, type Entry } from './StudioFrame';
import { StartChoices } from './StartChoices';
import { SetupSummary, StrengthHistory } from './Intake';

type SavedPlan = { snapshot: FinalizedPlan; body: BodyMeasurement | null };
const findingLabels = { conflict: '명시 조건과 충돌', unknown: '추가 확인 필요', unsupported: '지원 밖', option: '검토 선택지', clear: '검사 범위 내 확인' };
const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);

type VisitContext = { member: Member; body: BodyMeasurement | null; bodyRevision: number };
export function Studio({entry}:{entry?:Entry}) {
  return <VaultProvider>{initial=><StudioSession entry={initial?entry:undefined}/>}</VaultProvider>;
}
function StudioSession({entry}:{entry?:Entry}) {
  const [generation,reset]=useState(0);
  const seed = useRef<VisitContext | null>(null);
  const [visiting, setVisiting] = useState(entry==='visit');
  useEffect(() => { if (visiting) seed.current = null; }, [visiting]);
  return visiting ? <VisitStudio initialContext={seed.current ?? {}} onExit={()=>{reset(v=>v+1);setVisiting(false);}} /> : <PlanStudio entry={generation===0?entry:undefined} key={generation} onNew={()=>reset(v=>v+1)} onVisit={context => { seed.current = context; setVisiting(true); }} />;
}
function PlanStudio({ entry,onVisit,onNew }: { entry?:Entry; onNew:()=>void; onVisit: (context: VisitContext) => void }) {
  const vault=useVault();
  const [workKey,setWorkKey]=useState(newKey);
  const baseline=useRef<string|null>(null);
  const [picker,setPicker]=useState<WorkChoice[]|null>(null);
  const [switching, setSwitching] = useState(false);
  const transition = useTransitionFocus(switching, () => setSwitching(false));
  const [step, setStep] = useState<'start' | 'setup' | 'work' | 'output'>(entry==='new'||entry==='import'?'setup':'start');
  const [mode, setMode] = useState<'new' | 'import'>(entry==='import'?'import':'new');
  const [member, setMember] = useState<Member>(blankMember);
  const [startDate, setStartDate] = useState(() => seoulDate());
  const [weeks, setWeeks] = useState(4);
  const [source, setSource] = useState('');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [body, setBody] = useState<BodyMeasurement | null>(null);
  const [bodyDraftDirty, setBodyDraftDirty] = useState(false);
  const [bodyRevision, setBodyRevision] = useState(0);
  const [selectedId, setSelectedId] = useState('');
  const [focusTarget, setFocusTarget] = useState<PlanFocusTarget | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState<string | PlanInputError>('');
  const inputError = error instanceof PlanInputError ? error : null;
  const sourceError = inputError?.field === 'source' ? inputError : null;
  const periodError = inputError && !sourceError ? inputError : null;
  useLayoutEffect(() => {
    if (!inputError) return;
    const input = document.getElementById('setup-' + inputError.field);
    input?.focus({preventScroll:true});
    input?.scrollIntoView({block:'center'});
  }, [inputError]);
  const [message, setMessage] = useState('');
  const editedGoal=useRef(false);
  const [alternativeRequest, setAlternativeRequest] = useState<AlternativeRequest | null>(null);
  const [alternatives, setAlternatives] = useState<Alternative[] | null>(null);
  const [pendingSource,setPendingSource]=useState<Plan|null>(null);
  const [previous, setPrevious] = useState<Plan | null>(null);
  const [confirmedBy, setConfirmedBy] = useState('');
  const [professionalChecked, setProfessionalChecked] = useState(false);
  const [finals, setFinals] = useState<SavedPlan[]>([]);
  const [shownFinal, setShownFinal] = useState<string | null>(null);
  const [workspaceEpoch, setWorkspaceEpoch] = useState(0);
  const [setupPanel, setSetupPanel] = useState('member');
  const [workPanel, setWorkPanel] = useState('plan');
  const workspace = { version: 1 as const, setup: { mode, source, startDate, weeks }, member, plan, body, bodyRevision, finals };
  const workspaceText = useMemo(()=>canonical(workspace),[mode,source,startDate,weeks,member,plan,body,bodyRevision,finals]);
  const [savedText, setSavedText] = useState(workspaceText);
  const [choicePending,setChoicePending]=useState(false);
  function pendingChoice() {
    if(!choicePending)return false;
    movePanel(step==='work'?'work':'setup','member','#'+(step==='work'?'work':'setup')+'-member .exercise-choices');
    setError('입력한 운동 조건을 적용하거나 취소하세요.');
    return true;
  }
  const dirty = choicePending || workspaceText !== savedText || bodyDraftDirty;
  const returning = useRef(false);
  useEffect(() => {
    const leaving = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    const visibility = () => {
      if (document.hidden) returning.current = true;
      else if (returning.current) { returning.current = false; if (dirty) setMessage('작업 화면으로 돌아왔습니다. 저장하지 않은 변경은 현재 화면에만 있습니다. 기기에 저장한 뒤 종료하세요.'); }
    };
    window.addEventListener('beforeunload', leaving);
    document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('beforeunload', leaving); document.removeEventListener('visibilitychange', visibility); };
  }, [dirty]);
  function movePanel(kind: 'setup' | 'work', next: string, target?: string) {
    const trigger=document.activeElement;
    if (kind === 'setup') setSetupPanel(next); else setWorkPanel(next);
    requestAnimationFrame(() => {
      if (kind === 'work' && next === 'member') { const details = document.querySelector<HTMLDetailsElement>('#work-member details'); if (details) details.open = true; }
      const panel = document.getElementById(`${kind}-${next}`);
      const element = target ? document.querySelector<HTMLElement>(target) : panel;
      // A user may have focused a sibling of the intended field before this frame.
      const active = document.activeElement;
      if (active !== trigger && active?.matches('input,textarea,select') && panel?.contains(active)) return;
      const settings=element?.closest<HTMLDetailsElement>('details.resistance-settings,details.recent-sessions');
      if (settings) settings.open=true;
      if (element instanceof HTMLDetailsElement) element.open = true;
      element?.scrollIntoView({ block: element?.matches('select,input,textarea') ? 'center':'start' });
      element?.focus({ preventScroll: true });
    });
  }
  const current = useMemo(()=>!choicePending && plan ? reviewIsCurrent(review,member,plan,bodyRevision) : false,
    [choicePending,review,member,plan,bodyRevision]);
  const [repeatedReview,acceptRepeated]=useState<Review|null>(null);
  const repeated=useMemo(()=>current && plan ? repeatedObservations(member,plan) : [],[current,member,plan]);
  const needsRepeat=repeated.length>0 && repeatedReview!==review;
  const blockers = review?.findings.filter(f => f.blocking) ?? [];
  const alternativeSession = plan?.sessions.find(session => session.id === alternativeRequest?.sessionId);
  const canCompareStart=plan?.sourceConfirmed && alternativeSession?.exercises.some(ex=>
    ex.id===alternativeRequest?.exerciseId && differentStart(member,alternativeSession,ex));
  const needsSessionTiming = (alternativeRequest?.objective === 'shorten_session' || alternativeRequest?.objective === 'extend_aerobic') &&
    (!alternativeSession || !sessionTimingReady(alternativeSession,member.rehab));
  const needsNewEquipment=alternativeRequest?.objective==='replace_exercise' && alternativeRequest.reason.trim()==='장비 변경' &&
    (!alternativeRequest.targetEquipment || alternativeRequest.targetEquipment===alternativeSession?.exercises.find(ex=>ex.id===alternativeRequest.exerciseId)?.equipment);
  const ready=!needsNewEquipment && !!alternativeRequest && !needsSessionTiming && !!alternativeRequest.reason.trim() && !!alternativeRequest.goal.trim() &&
    (alternativeRequest.objective!=='extend_aerobic' || !!alternativeRequest.maxAddedAerobicMinutes);
  const confirmation=ready && plan && alternativeRequest?.objective==='extend_aerobic'
    ? aerobicConfirmation(member,plan,alternativeRequest) : undefined;
  useEffect(()=>{
    if (!ready || !alternativeRequest || !plan || alternatives!==null) return;
    const timer=window.setTimeout(()=>{
      try { setAlternatives(proposeAlternatives(member,plan,alternativeRequest,bodyRevision)); }
      catch { setError('비교 결과를 불러오지 못했습니다. 조건을 확인한 뒤 대안 찾기를 다시 눌러 주세요.'); }
    },300);
    return ()=>window.clearTimeout(timer);
  },[ready,alternativeRequest,plan,alternatives,member,bodyRevision]);
  const output = finals.find(f => f.snapshot.id === shownFinal);
  // Follow changes of screen, leaving in-panel edits and field jumps alone.
  useLayoutEffect(() => {
    if (step !== 'start') setSwitching(false);
    if (step === 'output' || document.querySelector('dialog[open]')) return;
    const target = step === 'start' ? '#task-heading' : step === 'work' ? '#work-' + workPanel : '#setup-' + setupPanel;
    const panel = document.querySelector<HTMLElement>(target);
    panel?.focus({preventScroll:true});
    window.scrollTo(0,0);
    // Expanded client details can push the plan below the fold.
    if (panel && panel.getBoundingClientRect().top > window.innerHeight - 64) {
      panel.scrollIntoView({block:'start'});
    }
  }, [step, workspaceEpoch]);
  const selectedVersion=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    if(step!=='output' || !selectedVersion.current)return;
    selectedVersion.current.focus({preventScroll:true});
    window.scrollTo(0,0);
    selectedVersion.current.scrollIntoView({block:'nearest'});
  },[step]);
  function closeComparison() { setPendingSource(null); setAlternativeRequest(null); setAlternatives(null); }
  const modifyMember = (next: Member) => {
    if (canonical(member.rehab)!==canonical(next.rehab)) {
      setPrevious(null);
      if (plan?.origin==='imported' && plan.sourceConfirmed) {
        setPlan(editPlan(plan,draft=>{draft.sourceConfirmed=false;draft.sourceComparedWithOrders=false;}));
        setMessage('재활 지시가 바뀌었습니다. 지시를 확인한 뒤 가져온 원문과 현재 회차를 다시 대조하세요.');
      }
    }
    setMember(next); closeComparison(); setProfessionalChecked(false);
  };
  const modifyBody = (next: BodyMeasurement | null) => { setBody(next); closeComparison(); setBodyRevision(v => v + 1); setProfessionalChecked(false); };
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
  })); closeComparison(); setPrevious(null); setProfessionalChecked(false); } }
  function enterVisit() { onVisit(structuredClone({ member, body, bodyRevision })); }
  function chooseVisit(button: HTMLButtonElement) {
    if (canonical(member) !== canonical(blankMember()) || body || bodyDraftDirty || plan || finals.length || dirty) {
      transition.remember(button);
      setSwitching(true);
    }
    else enterVisit();
  }
  function begin(kind: 'new' | 'import') {
    if (mode !== kind) setSetupPanel('member');
    setMode(kind); setStep('setup'); setError('');
    window.scrollTo(0,0);
  }
  function responseTarget(detail:string) {
    const card=CARDS.find(c=>detail.startsWith(c.name+' · '));
    return card ? '[data-response="'+card.id+'"]' : '.resistance-settings';
  }
  function compose(kind: 'generate' | 'manual' | 'read') {
    if(pendingChoice())return;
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
        setNotices([]);
      }
      setPlan(next); setReview(null); setPrevious(null); setAlternativeRequest(null); setAlternatives(null); setSelectedId(next.sessions[0]?.id ?? ''); setProfessionalChecked(false); setWorkPanel('plan'); setStep('work'); window.scrollTo(0,0);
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
    else movePanel('work', 'plan', finding.planField === 'source' ? '.source-review' : finding.planField === 'period' ? '.period-notes' : '.plan-editor');
  }
  function comparisonGoal(objective:AlternativeRequest['objective'],keep?:AlternativeRequest['keepVolume']) {
    const goal=goals[member.goal];
    if(objective==='redistribute_week') return goal+' · 회차 순서와 운동 분량 유지';
    if(objective==='reschedule_week') return goal+' · 주 안에서 회차 간격과 운동 분량 유지';
    if(objective!=='shorten_session') return goal;
    const amount=keep==='sets'?'저항운동 세트·반복·휴식':keep==='aerobic'?'유산소 시간':'운동 순서와 휴식 간격';
    return goal+' · '+amount+' 및 준비·정리 유지';
  }
  function startAlternative(scope: AlternativeRequest['scope'], session: Session, exercise?: Exercise, useStart=false, extend=false, fitLimit=false) {
    setPendingSource(null);
    if (!plan) return;
    editedGoal.current=false;
    if (useStart) {
      const request:AlternativeRequest={scope,sessionId:session.id,exerciseId:exercise?.id,
        reason:'선택한 시작량 반영',goal:goals[member.goal],objective:'use_start'};
      setAlternativeRequest(request);
      setAlternatives(proposeAlternatives(member,plan,request,bodyRevision));
      movePanel('work','plan','.alternative-results');
      return;
    }
    const equipment=new Set(['맨몸',...sessionEnvironment(member,session).equipment]);
    const objective=scope==='exercise'?'replace_exercise':scope==='week'?'reschedule_week':extend?'extend_aerobic':'shorten_session';
    const strength=session.exercises.filter(ex=>ex.kind==='resistance');
    const fixed=objective==='shorten_session' && strength.length>0 && strength.every(ex=>ex.startBinding)
      && session.exercises.some(ex=>ex.kind==='aerobic');
    const keepVolume=fixed?'sets':undefined;
    const request:AlternativeRequest={
      scope, sessionId:session.id, exerciseId:exercise?.id, week:Math.floor(daysBetween(plan.startDate,session.date)/7),
      reason:fitLimit?'운동 시간 부족':'',goal:comparisonGoal(objective,keepVolume),objective,keepVolume,
      ...(scope==='exercise' && equipment.size===1 && !member.rehab && member.goal!=='rehab' ? {targetEquipment:'맨몸'} : {}),
      ...(scope==='session' && sessionTimingReady(session,member.rehab)
        ? {targetMinutes:extend || fitLimit ? member.minutes??undefined : Math.max(1, Math.floor(sessionMinutes(session)*0.75))} : {}),
    };
    const results=fitLimit?proposeAlternatives(member,plan,request,bodyRevision):null;
    setAlternativeRequest(request);
    setAlternatives(results);
    movePanel('work','plan',results?'.alternative-results':'.alternative-panel');
  }
  function updateAlternative(patch: Partial<AlternativeRequest>) {
    if (!alternativeRequest) return;
    if (patch.goal!==undefined) editedGoal.current=true;
    const next={ ...alternativeRequest, aerobicConfirmationKey:undefined, ...patch };
    if (!editedGoal.current) next.goal=comparisonGoal(next.objective,next.keepVolume);
    setAlternativeRequest(next);
    setAlternatives(null);
  }
  function selectAlternativeObjective(objective: AlternativeRequest['objective']) {
    const targetMinutes = objective === 'extend_aerobic' ? member.minutes ?? undefined
      : objective === 'shorten_session' && alternativeSession && sessionTimingReady(alternativeSession,member.rehab)
        ? Math.max(1, Math.floor(sessionMinutes(alternativeSession) * 0.75)) : undefined;
    updateAlternative({ objective, targetMinutes, targetEquipment:undefined,
      ...(objective==='use_start'?{reason:'선택한 시작량 반영'}:
        alternativeRequest?.objective==='use_start'?{reason:''}:{}), keepVolume:undefined, minAerobicMinutes: undefined, maxAddedAerobicMinutes: undefined });
  }
  function runReview(next = plan) { if(pendingChoice())return; if (next) { setReview(reviewPlan(member, next, bodyRevision)); setProfessionalChecked(false); setMessage('현재 회원 정보·선택 자료·계획으로 검토를 갱신했습니다.'); } }
  function chooseAlternative(option:Alternative,goToReview:boolean) {
    if(pendingChoice())return;
    if (!plan) return;
    const next=applyAlternative(member,plan,option,bodyRevision);
    setPrevious(plan); setPlan(next); closeComparison(); runReview(next);
    if (!goToReview) { movePanel('work','plan','.alternative-undo'); return; }
    if (next.origin==='imported' && !next.sourceConfirmed) {
      setPendingSource(next);
      movePanel('work','plan','.source-review');
    } else movePanel('work','review');
  }
  const undo=plan && previous && <AlternativeUndo onUndo={()=>attempt(()=>{
    const next=restorePlan(plan,previous);
    closeComparison(); setPrevious(null); setPlan(next); runReview(next);
    movePanel('work','plan');
  })}/>;
  function compareSource(checked:boolean) {
    if (!plan) return;
    const update=(p:Plan)=>{p.sourceConfirmed=checked; p.sourceComparedWithOrders=!!member.rehab && checked;};
    if (!checked) { changePlan(update); return; }
    const next=editPlan(plan,update);
    setPlan(next); closeComparison(); setProfessionalChecked(false);
    if (pendingSource===plan) { runReview(next); movePanel('work','review'); }
  }
  const invalidMeasurement=body && (body.measuredOn>seoulDate() || body.measuredOn>seoulDate(new Date(body.confirmedAt)));
  const measurementWarning='체성분 측정일이 오늘 또는 자료 확인일보다 늦습니다. 선택 자료에서 정정하거나 제외하세요.';
  function finish() {
    if(pendingChoice())return;
    attempt(() => {
      if (!plan || !professionalChecked) throw new Error('실행량·부하 결정·제한과 다음 확인 시점을 검토하세요.');
      if(invalidMeasurement) throw new Error(measurementWarning);
      const snapshot = finalizePlan(member, plan, review, confirmedBy, bodyRevision,repeatedReview);
      setFinals(old => [...old, { snapshot, body: structuredClone(body) }]); setShownFinal(snapshot.id); setStep('output');
    });
  }
  async function persist(db:VaultAccess) {
    baseline.current=await db.write(workKey,serializeWorkspace(workspace),baseline.current);
    setSavedText(workspaceText);
  }
  const automatic=useAutosave(workKey,workspaceText,workspaceText!==savedText,choicePending,persist);
  function saveLocal() {
    if(pendingChoice())return;
    setError('');setMessage('');
    void vault.run(async db=>{
      await persist(db);
      setMessage('현재 초안·확정 이력·확인값을 이 브라우저에 저장했습니다. 작성 중인 TUG와 정정 이력도 포함합니다. 체성분 원본과 확인 전 체성분 입력은 제외합니다.');
    },setError);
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
      setPlan(copy);setFinals([]);setShownFinal(null);setConfirmedBy('');setProfessionalChecked(false);
      setReview(null);acceptRepeated(null);setPrevious(null);closeComparison();setNotices([]);setFocusTarget(null);
      setStep('work');setWorkPanel('plan');setSelectedId('');setWorkspaceEpoch(v=>v+1);setError('');
      setMessage('새 작업으로 복사했습니다. 기존 날짜와 회원 조건·제한을 다시 대조하고 검토한 뒤 별도로 저장하세요.');
      window.scrollTo(0,0);
    },setError);
  }
  function restoreLocal(manage=false) {
    setError('');setMessage('');
    void vault.run(async db=>{
      const choices=await savedChoices(db);
      if(!choices.length)throw new Error('이 브라우저에 저장된 작업이 없습니다.');
      const [only]=choices;
      if(!manage && choices.length===1 && !dirty && !only.invalid)await loadChoice(db,only);
      else setPicker(choices);
    },setError);
  }
  function openWork(choice:WorkChoice) {
    setError('');setMessage('');
    void vault.run(db=>loadChoice(db,choice),setError);
  }
  async function loadChoice(db:VaultAccess,choice:WorkChoice) {
      const {key,raw}=choice;
      const stored=await db.read(key);
      if(stored.token!==raw)throw new Error('저장 자료가 변경되었습니다. 목록을 다시 열어 확인하세요.');
      const saved = loadWorkspace({getItem:()=>stored.raw},key);
      if (!saved) throw new Error('이 브라우저에 저장된 작업이 없습니다.');
      const retained = new Map(saved.finals.map(item => [item.snapshot.id, item]));
      for (const [index,item] of (key===workKey ? finals : []).entries()) {
        if (saved.finals[index] && saved.finals[index].snapshot.id!==item.snapshot.id)
          throw new Error(`확정본 ${index+1}의 판번호가 다른 창의 확정본과 겹칩니다. 현재 판을 유지합니다. 다른 창에서 저장본을 확인하세요.`);
        const duplicate = retained.get(item.snapshot.id);
        if (duplicate && canonical(duplicate) !== canonical(item)) throw new Error('같은 확정본의 내용이 저장 자료와 다릅니다. 현재 작업을 유지하며 불러오기를 중단했습니다.');
        retained.set(item.snapshot.id, item);
      }
      const restoredFinals = [...retained.values()];
      // Earlier drafts have no evidence of a comparison after the last order change.
      // Reopen only the working copy. Never rewrite a historical approval.
      const draft=saved.plan;
      const reopen=draft?.origin==='imported' && saved.member.rehab && draft.sourceConfirmed && !draft.sourceComparedWithOrders;
      setWorkKey(key);baseline.current=raw;
      setSwitching(false);setConfirmedBy('');setPendingSource(null);setFocusTarget(null);
      setBodyDraftDirty(false);editedGoal.current=false;
      window.scrollTo(0,0);
      setMember(saved.member); setPlan(reopen ? editPlan(draft,p=>{p.sourceConfirmed=false;}) : draft); setBody(saved.body); setBodyRevision(saved.bodyRevision); setFinals(restoredFinals);
      setReview(null); setProfessionalChecked(false); setAlternativeRequest(null); setAlternatives(null); setPrevious(null); setSelectedId(''); setNotices([]);
      setShownFinal(restoredFinals.at(-1)?.snapshot.id ?? null); setWorkspaceEpoch(v => v + 1);
      setMode(saved.setup.mode); setSource(saved.setup.source); setStartDate(saved.setup.startDate); setWeeks(saved.setup.weeks);
      setStep(saved.plan ? 'work' : 'setup'); setWorkPanel('plan'); setSetupPanel('member');
      setSavedText(canonical(saved));
      setMessage(reopen?'이전 초안에 현재 재활 지시와의 대조 기록이 없습니다. 원문을 다시 대조하고 검토하세요.':'저장한 초안과 이전 확정본을 불러왔습니다. 현재 초안은 다시 검토한 뒤 확정하세요.');
  }
  useEffect(()=>{
    if(entry==='restore')restoreLocal();
    if(entry==='new'||entry==='import')window.scrollTo(0,0);
  },[entry]);

  // Panel visibility and reviewer input do not change the schedule or editor callbacks.
  const editor=useMemo(()=>plan && (
    <PlanEditor key={`${plan.id}-${workspaceEpoch}`} plan={plan} member={member} rehab={member.rehab !== null || member.goal === 'rehab' || plan.goal === 'rehab'} selectedId={selectedId} focusTarget={focusTarget} onFocusHandled={() => setFocusTarget(null)} onSelect={id=>{ if(!id || id!==alternativeRequest?.sessionId) closeComparison(); setSelectedId(id); }} onEdit={changePlan} onAlternative={startAlternative} />
  ),[plan,member,workspaceEpoch,selectedId,focusTarget,alternativeRequest,bodyRevision]);
  const workMember=useMemo(()=>step==='work' && plan &&
    <MemberEditor key={workspaceEpoch} onPendingChange={setChoicePending} period={plan} member={member} onChange={modifyMember}/>,
    [step,plan,member,workspaceEpoch]);
  return <main className="studio" data-step={step} data-initial={step==="setup" && !plan && !finals.length}>
    <StudioHeader count={finals.length} home={()=>{if(pendingChoice())return;setStep('start');setError('');}}
      show={()=>{if(pendingChoice())return;setShownFinal(finals.at(-1)!.snapshot.id);setStep('output');}}/>
    <div className="studio-content">
    {vault.dialogs}
      {picker && <WorkspacePicker refresh={items=>setPicker(items.length?items:null)} choices={picker} current={workKey} dirty={dirty} close={()=>setPicker(null)}
        choose={item=>{setPicker(null);if(item)openWork(item);else {window.scrollTo(0,0);onNew();}}}/>}
      {(step!=='start'||plan||dirty||baseline.current) && <div className="case-context no-print">
        <strong>작업 {workNumber(workKey)}</strong>
        <span>{step==='start'?'같은 회원으로 계속합니다.':(step==='output' ? output?.snapshot.plan.startDate : step==='work' ? plan?.startDate : startDate)+' 시작'}</span>
        <button onClick={()=>setPicker([])}>새 회원 시작</button>
      </div>}
      {(step !== 'start' || dirty || plan || finals.length>0) &&
      <nav className="flow-steps" aria-label="계획 작성 단계">{([['start', '시작'], ['setup', '케이스·정보 확인'], ['work', '계획·대안·검토'], ['output', '회원용 확정본']] as const).map(([key, label], index) => <button key={key} aria-label={`${index+1} ${label}`} aria-current={step === key ? 'step' : undefined} disabled={(key === 'work' && !plan) || (key === 'output' && !finals.length)} onClick={() => { if(pendingChoice())return;setStep(key); setError(''); }}><span className="step-number">{index + 1}</span><span className="step-long">{label}</span><span className="step-short">{['시작','정보','계획','확정본'][index]}</span></button>)}</nav>}
      {typeof error === 'string' && error && <p role="alert" className="studio-notice error">{error}</p>}{message && <p role="status" className="studio-notice">{message}</p>}
      {step === 'start' && <><StartChoices begin={begin} chooseVisit={chooseVisit}/>{switching && <section {...transition.panelProps} className="studio-panel" aria-label="상담 전환 확인" aria-describedby="plan-transition"><h2>현재 방문자의 상담으로 전환</h2><p id="plan-transition">현재 회원 정보·건강 제한과 확인된 측정값을 상담에 가져옵니다. 현재 계획 화면을 닫으므로 보관하려는 계획과 확정본은 먼저 저장하세요. 작성 중인 TUG와 정정 이력도 가져옵니다. 체성분 원본과 확인 전 체성분 입력은 제외합니다. 저장한 기간 계획은 유지됩니다.</p><div className="button-row"><button onClick={transition.cancel}>계획 화면 유지</button><button onClick={saveLocal}>현재 계획 먼저 저장</button><button onClick={enterVisit}>같은 방문자의 상담 시작</button></div></section>}</>}
      {step === 'setup' && <PanelNavigation kind="setup" active={setupPanel} onChange={next => movePanel('setup', next)} items={[["member", "회원 정보"], ["prepare", "계획 준비"], ["body", "선택 자료"]]} />}
      <div hidden={step !== 'setup'} className="setup-grid"><section id="setup-member" aria-labelledby="member-heading" tabIndex={-1} data-active={setupPanel === 'member'} className="studio-panel setup-task"><h1 id="member-heading" className={mode}>{mode==='new'?'회원 정보':'기존 계획 검토 · 회원 정보'}</h1>
        <button className="panel-skip no-print" onClick={()=>movePanel('setup','prepare')}>계획 준비로 건너뛰기</button>
        {step === 'setup' && <MemberEditor key={workspaceEpoch} onPendingChange={setChoicePending} period={{startDate,weeks}} member={member} onChange={modifyMember} />}<button className="compact-only primary" onClick={() => movePanel('setup', 'prepare')}>계획 준비로 이동</button></section><div className="setup-secondary"><section id="setup-prepare" aria-label="계획 준비" tabIndex={-1} data-active={setupPanel === 'prepare'} className="studio-panel setup-task"><h2>계획 준비</h2>
        <SetupSummary member={member} goal={goals[member.goal]} move={target=>movePanel('setup','member','#setup-member '+target)}/>
        {mode==='new' ? <StrengthHistory member={member} startDate={startDate}
          change={patch=>{
            setError('');setMessage('');
            modifyMember({...member,...patch,revision:member.revision+1});
          }}
          openHistory={()=>movePanel('setup','member','#setup-member .recent-sessions .quick-number input')}/>
        : needsResistanceDays(member) && <div className="studio-notice strength-question">
          <strong>{resistanceDayQuestion(member)}</strong>
          <p>걷기만 했다면 0일입니다. 모르면 미확인으로 두고 초안을 검토하세요.</p>
          <button type="button" onClick={()=>movePanel('setup','member','#setup-member .recent-sessions .quick-number input')}>근력운동 일수 입력</button>
        </div>}
        <div className="field-pair">
          <Field label="계획 시작일" type="date" value={startDate} inputId="setup-startDate"
            errorId={periodError?.field==='startDate' ? 'period-error' : undefined}
            onChange={v=>{ setStartDate(v); if(periodError?.field==='startDate') setError(''); }} />
          <Field label="계획 기간 (주)" type="number" min={1} max={8} value={weeks} inputId="setup-weeks"
            errorId={periodError?.field==='weeks' ? 'period-error' : undefined}
            onChange={v=>{ setWeeks(Number(v)); if(periodError?.field==='weeks') setError(''); }} />
        </div>
        {periodError && <p id="period-error" role="alert" className="studio-notice error">{periodError.message}</p>}
        <p className="muted">1~8주까지 작성할 수 있습니다. 수행 반응에 따라 다음 회차를 조절하세요.</p>
        {mode === 'import' && <><label className="studio-field"><span>기존 계획 원문</span><textarea
          id="setup-source" aria-label="기존 계획 원문" value={source} maxLength={12000}
          aria-invalid={sourceError ? true : undefined} aria-describedby={sourceError ? 'source-error' : undefined}
          onChange={e => { setSource(e.target.value); if(sourceError) setError(''); }} placeholder={'2026-12-14\n맨몸 스쿼트 2세트 8회; 휴식 60초\n걷기 15분; 휴식 0초'} /></label>
          {sourceError && <p id="source-error" role="alert" className="studio-notice error">{sourceError.message}</p>}
          <p className="muted">날짜는 YYYY-MM-DD, 운동은 한 줄씩 읽습니다. 세트·회·분·휴식 초 등 명시 표기를 읽는 로컬 도구이며 AI 추출이 아닙니다. 주당 반복이나 모호한 강도는 추정하지 않습니다. 다른 형식은 직접 편집으로 복구할 수 있습니다.</p></>}
        <div className="setup-footer"><button onClick={() => compose('manual')}>직접 계획 작성</button><button className="primary" onClick={() => compose(mode === 'new' ? 'generate' : 'read')}>{mode === 'new' ? '초안 구성하기' : '원문 읽고 확인하기'}</button></div>{plan && <p className="muted">새로 구성하면 현재 초안을 교체합니다. 이전 확정본은 유지됩니다.</p>}
        <div className="scope-note">미확인 항목은 초안에서 검토할 수 있습니다. 필수 확인을 마쳐야 회원용으로 확정할 수 있습니다.</div></section>
        <section id="setup-body" aria-label="체성분 자료" tabIndex={-1} data-active={setupPanel === 'body'} className="studio-panel setup-task body-panel"><div className="body-heading">
          <h2>체성분 자료 <small>{bodyDraftDirty?'확인 전 입력':body?'확인값 있음':'선택'}</small></h2>
          <button aria-expanded={setupPanel==='body'} aria-label="선택 자료"
            onClick={()=>movePanel('setup',setupPanel==='body'?'prepare':'body')}>{setupPanel==='body'?'접기':'열기'}</button>
        </div><BodyInput key={workspaceEpoch} value={body} onChange={modifyBody} onDraftChange={setBodyDraftDirty} onInvalidate={() => { setBodyRevision(v => v + 1); setProfessionalChecked(false); }} /></section></div></div>
      {step === 'work' && <PanelNavigation kind="work" active={workPanel} onChange={next => movePanel('work', next)} items={[["member", "회원 정보"], ["plan", "계획·대안"], ["review", "검토·확정"]]} />}
      {plan && <div hidden={step !== 'work'} className="studio-workspace"><aside id="work-member" aria-label="회원 정보" tabIndex={-1} data-active={workPanel === 'member'} className="member-sidebar work-task"><h3>{goals[member.goal]}</h3><dl className="member-summary"><div><dt>가능 횟수</dt><dd>주 {member.daysPerWeek ?? '?'}회</dd></div><div><dt>회당 시간</dt><dd>{member.minutes ?? '?'}분</dd></div></dl><p className="muted">{member.inventory ? member.inventory.places.map(p=>p.name+' '+p.items.length+'종').join(' · ') : member.equipment.join(' · ') || '장비 확인 필요'}</p><details><summary>회원 정보 확인·수정</summary>{workMember}</details><details><summary>체성분 확인값 {body ? '있음' : '없음'}</summary>{body ? <p className="muted">{body.measuredOn} · {body.values.map(v => `${v.metric} ${v.value}${v.unit}`).join(', ')}. 기기: {body.device || '미확인'} · 측정 조건·다음 비교 참고: {body.conditions || '미확인 — 비교 전 확인 필요'}. 근력·통증·재활 단계 판단에는 사용하지 않습니다.</p> : <p className="muted">선택 입력 없이 계속 진행할 수 있습니다.</p>}<button onClick={() => { if(pendingChoice())return;setStep('setup'); setSetupPanel('body'); }}>자료 확인·수정</button></details></aside>
        <div id="work-plan" role="region" aria-label="계획·대안" tabIndex={-1} data-active={workPanel === 'plan'} className="work-task">
          <button className="panel-skip no-print" onClick={()=>movePanel('work','review')}>검토 의견으로 건너뛰기</button>
          {workPanel!=='review' && undo}
          {plan.origin === 'imported' && <section className="source-review" tabIndex={-1}><h3>이렇게 읽었어요</h3><pre>{plan.sourceText}</pre>{!plan.sourceConfirmed && plan.revision>1 && <p className="notice">편집한 운동 목록과 실행량·강도·부하·장비를 원문과 다시 대조하세요.</p>}{notices.map((text, i) => <p key={i} className="muted">{text}</p>)}<label className="check-line"><input type="checkbox" checked={plan.sourceConfirmed} onChange={e=>compareSource(e.target.checked)} />원문과 일정·항목·수치·단위{member.rehab?' 및 현재 재활 지시':''}를 대조하고 누락을 수정했습니다{pendingSource===plan && ' · 확인하면 재검토 후 검토 화면으로 이동합니다'}</label></section>}
          {editor}
          {alternativeRequest && <section className="alternative-panel" tabIndex={-1} aria-label="대안 비교">
            <div className="section-top">
              <div>
                <span className="muted">{alternativeSession?.date} · {alternativeSession?.title}</span>
                <h3>{alternativeSession?.exercises.find(ex=>ex.id===alternativeRequest.exerciseId)?.name ||
                  (alternativeRequest.scope==='week'?'주간 구성':'세션')} 대안 비교</h3>
              </div>
              <button onClick={() => {
                closeComparison();
                movePanel('work','plan',alternativeRequest.exerciseId
                  ? '[data-exercise-id="'+CSS.escape(alternativeRequest.exerciseId)+'"]'
                  : '.session-editor');
              }}>닫기</button>
            </div>
            <label className="studio-field">
              <span>자동 대안 기준</span>
              <select aria-label="자동 대안 기준" value={alternativeRequest.objective}
                onChange={e => selectAlternativeObjective(e.target.value as AlternativeRequest['objective'])}>
                {canCompareStart && <option value="use_start">선택한 시작량으로 이번 회차만 변경</option>}
                {alternativeRequest.scope === 'exercise' && <option value="replace_exercise">같은 움직임 목적의 운동으로 교체</option>}
                {alternativeRequest.scope === 'session' && <option value="shorten_session">운동 종류와 휴식 간격을 지키며 단축</option>}
                {alternativeRequest.scope === 'session' && !member.rehab && member.goal !== 'rehab' && <option value="extend_aerobic">기존 유산소로 상한에 가까운 대안</option>}
                {alternativeRequest.scope === 'week' && <option value="reschedule_week">주 안의 간격과 실행량을 유지하며 날짜 이동</option>}
                {alternativeRequest.scope==='week' && !member.rehab && member.goal!=='rehab' && plan.goal!=='rehab' &&
                  <option value="redistribute_week">회차 간격 조정 · 순서와 실행량 유지</option>}
                <option value="manual">다른 요청 — 직접 편집</option>
              </select>
            </label>
            {alternativeRequest.objective === 'replace_exercise' && <label className="studio-field">
              <span>바꿀 장비 (선택)</span>
              <select id="comparison-equipment" aria-label="바꿀 장비 (선택)" value={alternativeRequest.targetEquipment ?? ''}
                onChange={e => updateAlternative({ targetEquipment: e.target.value || undefined })}>
                <option value="">확인된 장비 모두</option>
                {[...new Set(['맨몸', ...sessionEnvironment(member,plan.sessions.find(s=>s.id===alternativeRequest.sessionId) ?? {date:''}).equipment])].map(item => <option key={item}>{item}</option>)}
              </select>
              {needsNewEquipment && <strong role="status">현재와 다른 장비를 선택하세요.</strong>}
            </label>}
            {alternativeRequest.objective === 'shorten_session' && <>
              <label className="studio-field"><span>단축할 때 유지할 분량</span>
                <select aria-label="단축할 때 유지할 분량" value={alternativeRequest.keepVolume ?? ''} onChange={e=>updateAlternative({
                  keepVolume:e.target.value==='sets'?'sets':e.target.value==='aerobic'?'aerobic':undefined
                })}>
                  <option value="">가능한 방식 비교</option>
                  <option value="sets">저항운동 세트 유지</option>
                  <option value="aerobic">유산소 시간 유지</option>
                </select>
              </label>
              <div className="field-pair">
              <Field label="단축 후 목표 시간 (분 이하)" type="number" min={1} max={240} value={alternativeRequest.targetMinutes ?? null}
                onChange={value => updateAlternative({ targetMinutes: value === '' ? 0 : Number(value) })} />
              <Field label="유지할 유산소 시간 (분 이상, 선택)" type="number" min={1} max={240} value={alternativeRequest.minAerobicMinutes ?? null}
                onChange={value => updateAlternative({ minAerobicMinutes: value === '' ? undefined : Number(value) })} />
              </div>
              <p className="muted">최소 유산소 시간을 입력하면 그 범위에서 세트를 더 남기는 절충안도 찾습니다. 한쪽 유지를 선택하면 그 분량을 줄이지 않습니다. 설명에 분·세트 수가 적힌 운동은 직접 편집하세요.</p>
              {plan.origin==='imported' && <p className="muted">원문 대조 후 단축할 수 있습니다. 적용 후 변경된 분량을 다시 확인하세요.</p>}
            </>}
            {alternativeRequest.objective === 'extend_aerobic' && <>
              <p className="muted">걷기나 고정식 자전거 한 가지를 30초 단위로 늘립니다. 기본 회차는 상한 이내로 비교합니다. 별도 수행·진행 조건이 있으면 초기 분량을 조정해 목표에 정확히 도달할 수 있는지 대조하세요.</p>
              <div className="field-pair">
                <Field label="대안 목표 시간 (분 이하)" type="number" min={1} max={member.minutes ?? 240} step="any" value={alternativeRequest.targetMinutes ?? null}
                  onChange={value => updateAlternative({ targetMinutes: value === '' ? undefined : Number(value) })} />
                <Field label="최대 추가 유산소 시간 (분)" type="number" min={0.5} step={0.5} max={240} value={alternativeRequest.maxAddedAerobicMinutes ?? null}
                  onChange={value => updateAlternative({ maxAddedAerobicMinutes: value === '' ? undefined : Number(value) })} />
              </div>
            </>}
            {(alternativeRequest.objective === 'reschedule_week' || alternativeRequest.objective === 'redistribute_week') && <>
              <Field label="옮길 첫 운동일" type="date" value={alternativeRequest.targetFirstDate ?? null}
                onChange={value => updateAlternative({ targetFirstDate: value || undefined })} />
              {alternativeRequest.objective==='redistribute_week'
                ? <p className="muted">선택한 가능 요일 안에서 일부 회차만 옮길 수 있습니다. 첫 운동일을 비우면 같은 7일 안에서 찾습니다. 앞뒤 주를 포함해 새로 이틀 연속 운동하는 배치는 제외합니다.</p>
                : <p className="muted">같은 7일 구간에서 모든 날짜를 함께 옮깁니다. 날짜를 비우면 {member.availableWeekdays?'가능한 요일에 맞는 이동안을':'하루 앞이나 뒤를'} 비교합니다.</p>}
            </>}
            <p className="muted">자동 비교는 선택한 기준에 적용됩니다. 자유롭게 적은 추가 조건과 목표 달성은 전문가가 확인하세요.</p>
            <Field label="바꾸려는 이유" value={alternativeRequest.reason} onChange={reason => updateAlternative({ reason })} />
            {!alternativeRequest.reason && <div className="reason-shortcuts" role="group" aria-label="이유 빠른 입력">
              {({replace_exercise:['장비 변경','동작 선호 변경'],shorten_session:['운동 시간 부족'],extend_aerobic:['남는 시간 활용'],
                reschedule_week:['가능한 날짜 변경'],redistribute_week:['가능한 날짜 변경'],use_start:['합의한 시작량 반영'],manual:[]}[alternativeRequest.objective ?? 'manual'] ?? [])
                .map(reason=><button key={reason} onClick={()=>{
                  updateAlternative({reason});
                  if(reason==='장비 변경') document.getElementById('comparison-equipment')?.focus();
                }}>{reason}</button>)}
            </div>}
            <label className="studio-field"><span>유지할 목표</span>
              <textarea aria-label="유지할 목표" rows={2} value={alternativeRequest.goal} onChange={e=>updateAlternative({goal:e.target.value})}/>
            </label>
            {confirmation && <section className="initial-comparison" aria-label="초기 분량 변경 확인">
              <strong>{alternativeSession?.date} · {confirmation.exercise.name} {briefMinutes(confirmation.exercise.minutes!)} → {briefMinutes(confirmation.minutes)}</strong>
              <p>회차 목표 {briefMinutes(alternativeRequest.targetMinutes!)} · 유산소 상한 {briefMinutes(member.trainingProfile!.maxAerobicMinutes!)}</p>
              <h4>진행 조건 · {plan.checkpoint} 재확인</h4>
              <p>{plan.progression}</p>
              <dl>
                <dt>방법</dt><dd>{confirmation.exercise.instructions}</dd>
                <dt>강도</dt><dd>{confirmation.exercise.intensity}</dd>
                {confirmation.exercise.load!==confirmation.exercise.intensity && <>
                  <dt>부하</dt><dd>{confirmation.exercise.load}</dd>
                </>}
                <dt>조절</dt><dd>{confirmation.exercise.adjustment}</dd>
              </dl>
              <p>기존 분량을 유지해야 하거나 변경 허용 여부가 불분명하면 선택하지 마세요.</p>
              <label className="check-line"><input type="checkbox" checked={alternativeRequest.aerobicConfirmationKey===confirmation.key}
                onChange={e=>updateAlternative({aerobicConfirmationKey:e.target.checked ? confirmation.key : undefined})}/>진행 조건을 대조했고 이 회차의 초기 분량 변경이 허용됨을 확인했습니다</label>
            </section>}
            {needsSessionTiming && <p className="studio-notice">이 세션의 운동량과 휴식을 먼저 확인해야 시간을 비교할 수 있습니다.</p>}
            <p className="muted">적용 전까지 현재 계획은 유지됩니다.</p>
            <button onClick={() => attempt(() => {
              if (!alternatives) setAlternatives(proposeAlternatives(member, plan, alternativeRequest, bodyRevision));
              movePanel('work','plan','.alternative-results');
            })} disabled={!ready}>대안 찾기</button>
            {alternatives && <div className="alternative-results" tabIndex={-1}>
              <h4 aria-live="polite">비교 가능한 대안 {alternatives.length}개 · {alternativeRequest.reason}</h4>
              {alternativeRequest.objective==='shorten_session' && alternatives.length>1 && <nav className="compare-jump" aria-label="단축 방식별 결과로 이동">
                {alternatives.map((option,i)=>{
                  const target=option.plan.sessions.find(s=>s.id===alternativeRequest.sessionId)!;
                  const amount=totals([target]);
                  return <button key={option.id} onClick={()=>movePanel('work','plan','#choice-'+i)}>
                    <strong>{option.title}</strong>
                    <span>예상 {briefMinutes(amount.minutes)} · 저항 {amount.sets}세트 · 유산소 {briefMinutes(amount.aerobicMinutes)}</span>
                  </button>;
                })}
              </nav>}
            {alternatives.length === 0 && <p className="studio-notice">현재 조건에서 후보가 없습니다. {alternativeObstacle(member,plan,alternativeRequest) ||
              ((!member.rehab && member.goal!=='rehab' && member.trainingProfile?.familiarOnly && alternativeRequest.scope==='exercise' ? '저항운동은 확인 목록에서 같은 목적의 다른 동작을 찾습니다. ' : '')+'장비·허용 범위·시간 충돌을 확인하거나 해당 세션을 직접 편집하세요.')}</p>}
            {alternatives.map((option,i) => <AlternativeCard key={option.id} index={i} member={member} plan={plan} option={option}
              onChoose={(goToReview,choice)=>attempt(()=>chooseAlternative(choice,goToReview))}/>)}
            </div>}
          </section>}
        </div><aside id="work-review" aria-label="검토·확정" tabIndex={-1} data-active={workPanel === 'review'} className="review-sidebar work-task">
          <div className="review-heading"><h2>검토 의견</h2>
            <span aria-live="polite" className={`review-status ${current && !blockers.length ? 'current' : ''}`}>
              {current ? blockers.length ? '확정 전 해결 '+blockers.length+'건' : '현재 버전 검토 완료'
                : review ? '평가 갱신 필요 · 이전 결과' : '초안 · 검토 전'}
            </span>
          </div>
          {workPanel==='review' && undo}
          <button className={current ? 'review-refresh' : 'review-refresh primary'} onClick={() => attempt(() => runReview())}>현재 계획 재검토</button>
          <p className="muted">명시 조건과 실행 정보 검사입니다. 추천 품질·임상 안전성의 합격 판정이 아닙니다.</p>
          <RehabChanges finals={finals} plan={plan} member={member}/>
          {review && <><details className="review-meta"><summary>검토 시점과 기준</summary><p className="muted">{review.policyVersion} · {new Date(review.reviewedAt).toLocaleString('ko-KR')}</p></details>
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
              })}/></>}
          <div className="confirmation-form"><h3>전문가 확정</h3>
            {current && !blockers.length && <details className="review-meta">
              <summary>회원 요청과 제외 기간 대조</summary>
              <p>자유 메모는 일부 표현만 감지합니다. 빠진 요청은 회원 정보의 운동 선호와 제외에서 지정하세요.</p>
              {[member.information.value,member.experience,member.activity].map((v,i)=><p key={i}>{v}</p>)}
              {member.exerciseChoices?.map((c,i)=><p key={i}>{CARDS.find(card=>card.id===c.cardId)?.name} · {{prefer:'선호',avoid:'덜 선호',exclude:'제외',unable:'수행 불가'}[c.kind]} · {c.from?c.from+' ~ '+c.to:'기간 전체'}</p>)}
            </details>}
            {!blockers.length && repeated.length>0 && <section className="repeat-review" aria-label="여러 주의 수행량 대조">
              <strong>{repeated.some(r=>r.selected)?'여러 주의 분량 · 변경한 시작량 대조':'여러 주의 분량 · 시작량 합의 없음'}</strong>
              {repeated.map(r=><div key={JSON.stringify(r.ref)}>
                <p><b>{r.name}</b><br/>{r.row?r.row.performedOn+' 수행 · '+observedDoseText(r.row.observed):'처음 참고한 기록이 현재 기준에서 빠졌습니다. 기존 계획의 분량을 유지할지 검토하거나 새로 구성하세요.'}</p>
                {r.selected && <p className="resistance-warning">선택한 시작량 {observedDoseText(r.selected)}과 다른 회차가 남아 있습니다. 회차별 분량을 대조하세요.</p>}
                <p>계획 · {r.amounts.join(' / ')}<br/>{r.first}주차 운동 {r.initialCount}번 · 총 {r.initialTotal}회 반복<br/>전체 운동 {r.count}번 · 총 {r.total}회 반복</p>
              </div>)}
              <p>1세트는 세트 간 휴식이 없습니다. 첫 수행 후 노력도·반복 여유·통증·피로·회복을 확인하고 다음 분량을 정하세요.</p>
              <button type="button" onClick={()=>movePanel('work','member','#work-member .resistance-settings')}>기록 사용과 시작량 수정</button>
              <label className="check-line"><input type="checkbox" checked={!needsRepeat} onChange={e=>acceptRepeated(e.target.checked?review:null)}/>여러 주의 분량과 첫 수행 후 확인 계획을 검토했습니다</label>
            </section>}
            {invalidMeasurement && <p role="alert">{measurementWarning}</p>}<Field label="계획 확인자" value={confirmedBy} onChange={setConfirmedBy} /><label className="check-line"><input type="checkbox" checked={professionalChecked} onChange={e => setProfessionalChecked(e.target.checked)} />실행량·제한·부하 결정 방법과 다음 확인 시점을 검토했습니다</label><button className="primary" style={{ marginTop: 15 }} disabled={needsRepeat || !!invalidMeasurement || !current || blockers.length > 0 || !professionalChecked || !confirmedBy.trim()} onClick={finish}>회원용 계획 확정</button><p className="muted">{!current ? '현재 버전의 검토가 필요합니다.' : blockers.length ? `해결할 필수 항목 ${blockers.length}개가 남았습니다.` : '전문가 확인 후 당시 계획을 별도 확정본으로 보존합니다.'}</p></div>
        </aside></div>}
      {step === 'output' && output && <><div className="saved-versions no-print">{finals.map((item, i) => <button key={item.snapshot.id} ref={item.snapshot.id===shownFinal?selectedVersion:null} aria-pressed={item.snapshot.id === shownFinal} onClick={() => setShownFinal(item.snapshot.id)}>확정본 {i + 1} · v{item.snapshot.plan.revision}</button>)}<button onClick={() => { setStep(plan ? 'work' : 'setup'); setWorkPanel('plan'); setSetupPanel('prepare'); setMessage('기존 확정본은 유지됩니다. 현재 초안을 수정하거나 새로 구성한 뒤 다시 검토·확정하세요.'); }}>{plan ? '초안 이어서 편집' : '새 초안 준비하기'}</button><HandoutActions key={output.snapshot.id} prepare={async signal=>(await import('./handoutPdf')).preparePlanPdf(output.snapshot,output.body,finals.indexOf(output)+1,signal)}/></div><article className="member-output"><HandoutContent document={projectPlan(output.snapshot,output.body,finals.indexOf(output)+1)} caption="회원용 운동계획서"/></article></>}
      {step !== 'start' && <div className="save-state no-print"><span>{bodyDraftDirty ? '체성분 자료에 확인 전 입력이 있습니다. 체성분 원본·확인 전 입력은 작업 저장에 포함되지 않습니다.' : dirty ? '저장하지 않은 변경이 있습니다' : '현재 초안·확인값은 저장 이후 변경 없음'}</span><button onClick={saveLocal}>작업 저장</button></div>}
      <StudioFooter save={step==="start"&&!plan&&!dirty&&!baseline.current ? undefined : saveLocal} restore={()=>restoreLocal()}
        backup={<><button onClick={()=>restoreLocal(true)}>계획 저장본 관리</button>
          {plan && baseline.current && !dirty && step==='work' && <button onClick={duplicateDraft}>같은 회원의 초안 복사</button>}
          {(step!=="start"||plan||dirty||baseline.current)&&automatic}{vault.control}<BackupButton initialOpen={entry==='backup'} source={{kind:"plan",key:workKey,data:workspace}} canExport={!choicePending && (step!=="start" || !!plan || dirty || !!baseline.current)}/></>}/>
    </div>
  </main>;
}

function PanelNavigation({ kind, active, items, onChange }: { kind: string; active: string; items: [string, string][]; onChange: (value: string) => void }) {
  return <nav className="task-navigation compact-only no-print" aria-label={kind === 'setup' ? '정보 입력 이동' : '작업 패널 이동'}>{items.map(([id, label]) => <button key={id} aria-controls={`${kind}-${id}`} aria-current={active === id ? 'true' : undefined} onClick={() => onChange(id)}>{label}</button>)}</nav>;
}

function ReviewFindings({ findings, plan, onNavigate, onShorten, ...props }: QuickReviewProps & {
  onShorten: (session: Session) => void;
  findings: Finding[]; plan: Plan; onNavigate: (finding: Finding, field?: ExerciseField) => void;
}) {
  const sessions = new Map([...plan.sessions].sort((a, b) => a.date.localeCompare(b.date))
    .map((session, index) => [session.id, { session, round: index + 1 }]));
  const quick=useReviewEdits(plan,findings,props);
  const sourcePending=plan.origin==='imported' && !plan.sourceConfirmed;
  return <>
    {quick.count>0 && quick.active && <div className="review-quick-lead">
      <div aria-live="polite" aria-atomic="true">
        <span>{quick.remaining ? '바로 입력할 값 '+quick.remaining+'개' : '입력 완료 · 재검토 필요'}</span>
        {quick.next && <>
          <strong>{sessions.get(quick.next.session.id)?.round}회차 · {quick.next.exercise.name.trim() || '이름 미확인 운동'}</strong>
          <p>{quick.nextFields.join(' / ')}</p>
        </>}
      </div>
      {quick.remaining>0 && <p>Enter로 다음 빈칸, ‘이동’으로 운동 상세를 엽니다.</p>}
      {plan.origin==='imported' && <p>수정 후 원문과 다시 대조하세요.</p>}
      {quick.remaining>0 && <button className="primary" type="button" onClick={e=>focusMissing(e.currentTarget.closest('.review-sidebar'))}>남은 입력으로 이동</button>}
    </div>}
    <ul className="review-findings">{findings.map(finding => {
    const entry = finding.sessionId ? sessions.get(finding.sessionId) : undefined;
    const session = entry?.session;
    const index = session?.exercises.findIndex(exercise => exercise.id === finding.exerciseId) ?? -1;
    const exercise = session?.exercises[index];
    const name = exercise?.name.trim() || '이름 미확인 운동';
    const date = session?.date || '날짜 미확인';
    const fieldLabel=(field:ExerciseField)=>{
      const type=exercise && sideOf(exercise);
      if(type && facility(type)){
        if(field==='position') return ranges[type];
        if(field==='motion'||field==='rest'||field==='transition') return timeLabel(type,field);
      }
      if (type && suspension(type)) {
        if (field==='position') return ranges[type];
        if (field==='support') return '서스펜션 전용 고정점';
        if (field==='both') return '세트·반복·유지 시간';
        if (field==='rest'||field==='transition') return timeLabel(type,field);
      }
      if (type && impact(type)) {
        if (field==='position') return ranges[type];
        if (field==='motion' || field==='rest' || field==='transition') return timeLabel(type,field);
        if (field==='both') return '세트·반복·'+pauseLabel(type);
      }
      return EXERCISE_FIELD_LABELS[field];
    };
    const fields = exercise ? (finding.exerciseFields ?? []).filter(field => {
      if (Object.hasOwn(TOOL_LABELS, field)) return toolKeys(exercise.equipment).some(k => k === field);
      if (field === 'sets' || field === 'reps') return exercise.kind === 'resistance';
      return field !== 'minutes' || exercise.kind !== 'resistance';
    }) : [];
    const quickFields=quick.fields(finding);
    const context=date+' '+entry?.round+'회차 '+(index+1)+'번 운동 '+name;
    return <li key={finding.id}>
      <span className="finding-type">{!props.current && '이전 검토 · '}{findingLabels[finding.status]}{props.current && finding.blocking ? ' · 확정 전 해결' : ''}</span>
      {exercise && <div className="finding-exercise"><strong>{name}</strong><span>{date} · {entry?.round}회차 · {index + 1}번 운동</span></div>}
      <p><strong>{finding.title}</strong></p>
      {finding.detail && <p>{finding.detail}</p>}
      {quickFields && exercise?.sourceQuote && <details className="quick-review-quote">
        <summary>해당 줄 원문</summary><p>{exercise.sourceQuote}</p>
      </details>}
      {fields.length > 0 ? <div className={'finding-fields'+(quickFields?' quick-review-fields':'')}>{fields.map(field => {
        const target=quickFields?.get(field);
        const jump=<button key={field} type="button" onClick={() => onNavigate(finding, field)}
          aria-label={(target?'이동 · ':'')+context+' '+fieldLabel(field)+' 수정'}>
          {target?'이동':fieldLabel(field)}
        </button>;
        return target?<div key={field} className="quick-review-pair" onFocus={()=>props.onFocusSession(target.session.id)}>
          <ReviewQuickEdit target={target} context={context} update={quick.update}/>
          {jump}
        </div>:jump;
      })}</div> : (session || (!finding.sessionId && (finding.blocking || finding.memberField==='recentResistanceDays'))) && <button onClick={() => onNavigate(finding)}>
        {finding.planField==='schedule' && session ? date+' 날짜 수정' : finding.planField==='circuit' ? '그룹 순환표 수정' : exercise ? '해당 운동 보기' : session ? '해당 세션 보기' : finding.memberField==='recentResistanceDays'?'근력운동 일수 입력':finding.memberField==='restrictions'?'운동 제한 확인하기':finding.memberField==='activity'?'최근 활동 확인하기':finding.memberField==='experience'?'운동 경험 확인하기': finding.memberField ? <>회원 조건 확인하기<span className="visually-hidden"> · {finding.title}</span></> : '계획 항목 확인하기'}
      </button>}
      {props.current && finding.blocking && finding.title==='회당 시간 제한 초과' &&
        entry && plan.origin==='generated' && plan.goal!=='rehab' && !props.member.rehab &&
        props.member.goal!=='rehab' && !!props.member.minutes && sessionTimingReady(entry.session,props.member.rehab) &&
        <button type="button" onClick={()=>onShorten(entry.session)}>{entry.round}회차 · {props.member.minutes}분 이내 대안 보기</button>}
      {quick.repeat(finding)}
    </li>;
  })}</ul>
    {quick.editing && <button className="primary quick-review-action" type="button" onClick={props.onReview}>
      {sourcePending?'원문 대조 후 재검토':'입력한 계획 재검토'}
    </button>}
  </>;
}
