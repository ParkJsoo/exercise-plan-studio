import { CalendarDays, ChevronLeft, ChevronRight, GitCompareArrows } from 'lucide-react';
import {DoseComparison} from './DoseComparison';
import './worksheet.css';
import { PeriodComparison } from './PeriodComparison';
import { isoWeekday, weekdayNames } from './weekdays';
import type { ChatChange } from './planChange';
import type { AppliedChange } from './appliedAnswers';
import type { Proposal } from './conversationChange';
import { PlanReasonChat } from './PlanReasonChat';
import { PlanBasis } from './PlanBasis';
import { CircuitEditor } from './CircuitEditor';
import { facility, facilityLimit } from './facility';
import { OrderComparison, orderName } from './OrderComparison';
import { directed, keyOf, omissions, pendingComparison } from './rehabOrders';
import { differentStart, allowedExercise, resistanceSelection } from './model';
import { SideFields } from './SideFields';
import { detachHandTool, handChange, replaceHandTool, ambiguousVariant, kneeVariantQuestion, sideInfo, sideOf, updateSetup } from './sideMovement';
import { impactLimit } from './impact';
import { suspension, suspensionLimit } from './suspension';
import { checkExecution, siteRule, secondsLabel } from './sideDose';
import { everyday, manualCards, inventoryHint, timingHint, sideTimingHint } from './everyday';
import { AllocationFields, PlaceSelect } from './InventoryEditor';
import { applyExercisePatch } from './exerciseEdit';
import { allocationLabel, placeAt } from './inventory';
import { assignStock, sessionEnvironment } from './sessionEquipment';
import { setupLabel, unresolved } from './tools';
import { createEntryId } from './entryId';
import type { Member, Exercise, ExerciseField, Plan, Session } from './model';
import { CARDS, EXERCISE_FIELD_LABELS, defaultExerciseLoad, makeExercise, sessionMinutes, sessionTimeText, seoulDate, filterSessions, totals, validDate, sessionTimingReady } from './model';
import { Field, ToolFields } from './MemberEditor';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';


const exerciseInputId = (exerciseId: string, field: ExerciseField) => `plan-exercise-${exerciseId}-${field}`;
const exerciseInput = (exerciseId: string, field: ExerciseField) => ({
  inputId: exerciseInputId(exerciseId, field), label: EXERCISE_FIELD_LABELS[field],
});
function doseCaption({kind,sets,reps,minutes,restSeconds}:Exercise) {
  const strength=kind==='resistance';
  const amount=strength
    ? [sets!=null && sets+'세트',reps!=null && reps+'회'].filter(Boolean).join(' × ')
    : minutes!=null && minutes+'분';
  const missing=[
    strength && sets==null && '세트', strength && reps==null && '반복',
    !strength && minutes==null && '시간', restSeconds==null && '휴식',
  ].filter(Boolean);
  const rest=restSeconds==null ? '' : strength && sets===1
    ? '세트 간 휴식 없음 (설정 휴식 '+restSeconds+'초)' : '휴식 '+restSeconds+'초';
  return [amount,rest,missing.length>0 && missing.join('·')+' 입력 필요'].filter(Boolean).join(' · ');
}
function CueField({label,inputId,value,onChange}:{
  label:string;inputId:string;value:string;onChange:(value:string)=>void;
}) {
  return <label className="studio-field"><span>{label}</span>
    <textarea aria-label={label} className="exercise-cue" rows={4} id={inputId} value={value}
      onChange={e=>onChange(e.currentTarget.value)} />
  </label>;
}

// Shorten only untouched default cues in the generated worksheet. A custom
// condition, imported wording or rehabilitation order always stays verbatim.
const startingCues=new Map([
  ['시작 옵션: 자각적 노력 0~10 중 4~6, 첫 수행에서 전문가 확인','자각적 노력 0~10 중 4~6'],
  ['대화가 가능한 노력으로 시작, 첫 수행에서 전문가 확인','대화 가능한 강도로 시작'],
]);

export type PlanFocusTarget = { date?: boolean; circuit?: boolean; sessionId: string; exerciseId?: string; field?: ExerciseField };

const recordSections = [
  ['sets','운동량'], ['intensity','수행 기준'], ['name','운동 정보'], ['equipment','장비'],
] as const;
function sectionFor(field?:ExerciseField) {
  if(!field || ['sets','reps','minutes','restSeconds','blockMinutes'].includes(field))return 'sets';
  if(['intensity','instructions','adjustment','load'].includes(field))return 'intensity';
  if(field==='name' || field==='purpose')return 'name';
  return 'equipment';
}

export function PlanConversation({ focused, plan, apply, bodyRevision, originalDraft, applied, comparisonOpen, rehab, member, selectedId, onSelect, onEdit, onAlternative, focusTarget, onFocusHandled }: {
  focused:boolean; apply:(proposal:Proposal)=>boolean; bodyRevision:number;
  originalDraft:boolean; applied?:AppliedChange; comparisonOpen:boolean;
  focusTarget?: PlanFocusTarget | null; onFocusHandled?: () => void;
  plan: Plan; rehab: boolean; member: Member; selectedId: string; onSelect: (id: string) => void; onEdit: (fn: (p: Plan) => void) => void;
  onAlternative: (scope: 'exercise' | 'session' | 'week' | ChatChange, session: Session, exercise?: Exercise, useStart?: boolean, extend?: boolean) => boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<'day' | 'week' | 'month' | 'period'>('week');
  const [anchor, setAnchor] = useState(plan.startDate);
  const selectedDate = plan.sessions.find(s => s.id === selectedId)?.date;
  useLayoutEffect(() => {
    if (selectedDate && validDate(selectedDate)) setAnchor(selectedDate);
  }, [selectedId, selectedDate]);
  const sessions = filterSessions(plan, view, anchor);
  const undatedSelection = plan.sessions.find(s => s.id === selectedId && !validDate(s.date));
  const selected = undatedSelection ?? sessions.find(s => s.id === selectedId) ?? sessions[0];
  // A review can open a single correction, even when the schedule selects the first session implicitly.
  const generated=plan.origin==='generated' && !rehab;
  const [lastCorrection,setCorrection]=useState<PlanFocusTarget & {cardId?:string}>();
  const correctionId=focusTarget?.exerciseId ?? lastCorrection?.exerciseId;
  const cardId=selected?.exercises.find(row=>row.id===correctionId)?.cardId;
  // Replacing and undoing a movement keep its row id, but invalidate the missing dose.
  const active=lastCorrection?.sessionId===selected?.id && (!focused || lastCorrection?.cardId===cardId);
  const correction=focusTarget ?? (active ? lastCorrection : undefined);
  useLayoutEffect(()=>{
    if(focusTarget && selected?.id===focusTarget.sessionId)setCorrection({...focusTarget,cardId});
    else if(!active)setCorrection(undefined);
  },[focusTarget,selected?.id,active,cardId]);
  const section=sectionFor(correction?.field);
  const showStartNote=plan.origin==='generated' && !rehab && selected?.exercises.some(e=>startingCues.has(e.intensity));
  useEffect(()=>{
    const list=root.current?.querySelector<HTMLElement>('.schedule-list');
    if(!list) return;
    const reveal=()=>{
      const button=list.querySelector('button[aria-pressed=true]');
      if(!button || !list.clientWidth) return;
      const area=list.getBoundingClientRect(), row=button.getBoundingClientRect();
      if(row.left<area.left || row.right>area.right) list.scrollLeft+=row.left-area.left;
      if(row.top<area.top || row.bottom>area.bottom) list.scrollTop+=row.top-area.top;
    };
    const observer=new ResizeObserver(reveal);
    observer.observe(list);
    reveal();
    return ()=>observer.disconnect();
  },[view,selected?.id,selected?.date,anchor,plan.sessions.length]);
  const timeline = view==='period' ? sessions : filterSessions(plan,'period',anchor);
  const position = timeline.findIndex(s=>s.id===selected?.id);
  const today = seoulDate();
  const hasPicker=timeline.length>1 || (timeline.length===1 && !selected);
  const [showSchedule,setShowSchedule]=useState(false);
  const scheduleOpen=showSchedule || !timeline.length;
  function jumpTo(index:number) {
    const target=timeline[index];
    if(!target)return;
    if(validDate(target.date)) setAnchor(target.date);
    else setView('period');
    onSelect(target.id);
  }
  const protocol=member.rehab;
  const selection = selected && resistanceSelection(member,selected);
  const selectable = (card: typeof CARDS[number]) => !selection || card.kind!=='resistance' ||
    (!selection.problem && selection.available.includes(card));
  const ready=(s:Session)=>sessionTimingReady(s,protocol);
  const timeLabel=(s:Session)=>ready(s)?'약 '+sessionTimeText(s):'시간 계산 대기';
  const duration=selected && selected.exercises.length && ready(selected) ? sessionMinutes(selected) : null;
  const cap=member.minutes;
  const excess=duration!==null && cap!==null && cap>0 && duration>cap
    ? secondsLabel(Math.max(1,Math.ceil((duration-cap)*60-1e-7)))+' 초과' : null;
  const book = member.inventory;
  const place = book && placeAt(book,selected?.placeId);
  function newExercise(id:string) {
    if (rehab || !selected) return makeExercise(id);
    return assignStock(member,selected,makeExercise(id,sessionEnvironment(member,selected).tools));
  }
  const changeSession = (patch: Partial<Session>) => {
    if (selected) onSelect(selected.id);
    onEdit(p => { const s = p.sessions.find(s => s.id === selected?.id); if (s) Object.assign(s, patch); });
  };
  const addExercise = (id:string) => {
    if (!selected || !id) return;
    const exercises = [...selected.exercises];
    const order=protocol?.allowed.find(row=>keyOf(row)===id);
    if(protocol && !order) return;
    const item = order ? assignStock(member,selected,allowedExercise(order),true) : newExercise(id);
    const cool = exercises.findIndex(e=>e.cardId==='cool-down');
    if (everyday(id) && cool >= 0) exercises.splice(cool,0,item);
    else exercises.push(item);
    changeSession({exercises});
    if (order || everyday(id) || id==='custom') requestAnimationFrame(()=>{
      const details = root.current?.querySelector<HTMLDetailsElement>(`[data-exercise-id="${CSS.escape(item.id)}"]`);
      if (details) {
        if(generated)setCorrection({sessionId:selected.id,exerciseId:item.id,field:'name'});
        details.open=true;
        details.focus({preventScroll:true});
        details.scrollIntoView({block:'start'});
      }
    });
  };
  const changeExercise = (id: string, patch: Partial<Exercise>) => {
    const current=selected?.exercises.find(e=>e.id===id);
    const change=current && handChange(sideOf(current),current,patch);
    if (change) {
      if (change==='detach') {
        if (!window.confirm(detachHandTool)) return;
        patch.allocation=undefined;
      }
      if (change==='equipment' && !window.confirm(replaceHandTool)) return;
      const mode=change==='side' ? patch.sideDose?.mode : current.sideDose?.mode;
      Object.assign(patch,{intensity:'',load:'',instructions:'',adjustment:'',
        tools:patch.allocation?.primary?.tools,sideDose:change==='detach' ? undefined : {mode}});
    }
    if (selected) onEdit(p=>applyExercisePatch(p,selected.id,id,patch));
  };
  const amountFields=(exercise:Exercise)=><div className="field-triple">{exercise.kind === 'resistance' ? <><Field {...exerciseInput(exercise.id, 'sets')} type="number" min={1} value={exercise.sets} onChange={v => changeExercise(exercise.id, { sets: v === '' ? null : Number(v) })} /><Field {...exerciseInput(exercise.id, 'reps')} type="number" min={1} value={exercise.reps} onChange={v => changeExercise(exercise.id, { reps: v === '' ? null : Number(v) })} /></> : <Field {...exerciseInput(exercise.id, 'minutes')} type="number" min={0} value={exercise.minutes} onChange={v => changeExercise(exercise.id, { minutes: v === '' ? null : Number(v) })} />}<Field {...exerciseInput(exercise.id, 'restSeconds')} type="number" min={0} value={exercise.restSeconds} onChange={v => changeExercise(exercise.id, { restSeconds: v === '' ? null : Number(v) })} /></div>;
  const executionFields=(exercise:Exercise)=><>
    <CueField {...exerciseInput(exercise.id, 'intensity')} value={exercise.intensity} onChange={intensity => changeExercise(exercise.id, { intensity })} />
    <CueField {...exerciseInput(exercise.id, 'load')} value={exercise.load} onChange={load => changeExercise(exercise.id, { load })} />
    <CueField {...exerciseInput(exercise.id, 'instructions')} value={exercise.instructions} onChange={instructions => changeExercise(exercise.id, { instructions })} />
  </>;
  function changeKind(exercise: Exercise, kind: Exercise['kind']) {
    const usesDefault = !rehab && !exercise.sourceQuote.trim() && exercise.load === defaultExerciseLoad(exercise.kind);
    changeExercise(exercise.id, usesDefault ? { kind, load: defaultExerciseLoad(kind) } : { kind });
  }
  const summary = totals(sessions);
  useEffect(() => {
    if (!focusTarget || selected?.id !== focusTarget.sessionId) return;
    const { exerciseId, field } = focusTarget;
    const exercise = exerciseId && root.current?.querySelector<HTMLDetailsElement>(`[data-exercise-id="${CSS.escape(exerciseId)}"]`);
    if (exercise) exercise.open = true;
    if(focusTarget.date){
      const schedule=root.current?.querySelector<HTMLDetailsElement>('details.session-settings');
      if(schedule)schedule.open=true;
    }
    const control = focusTarget.date ? root.current?.querySelector<HTMLInputElement>('.session-plan input[type="date"]') :
      exercise && field && exercise.querySelector<HTMLInputElement>(`#${CSS.escape(exerciseInputId(exerciseId, field))}`);
    const target = (focusTarget.circuit && root.current?.querySelector<HTMLElement>('.circuit-editor')) || control || exercise || root.current?.querySelector<HTMLElement>('.session-plan');
    if (!target) return;
    target.focus({ preventScroll: true });
    // Include the date and round selector when the finding refers to the whole session.
    const start=target.matches('.session-plan') ? root.current?.querySelector('.session-nav') : target;
    (start ?? target).scrollIntoView({ block: control ? 'center' : 'start' });
    onFocusHandled?.();
  }, [focusTarget, selected?.id, anchor]);
  return <div ref={root} className="plan-conversation" tabIndex={-1}>
    <section className="session-nav" aria-label="회차 선택">
    <nav className="round-jump" aria-label="전체 일정에서 회차 이동">
      {hasPicker && <>
      <select aria-label="상담할 회차" value={position} onChange={e=>jumpTo(Number(e.target.value))}>
        {position<0 && <option value={-1} disabled>전체 일정에서 회차 선택</option>}
        {timeline.map((s,i)=><option key={s.id} value={i}>
          {s.date===today?'오늘 · ':''}{i+1} / {timeline.length} · {validDate(s.date)?s.date:'날짜 확인'} · {s.title || '새 회차'}
        </option>)}
      </select>
      <button type="button" aria-label="이전 회차" disabled={position<=0} onClick={()=>jumpTo(position-1)}><ChevronLeft size={18} aria-hidden="true"/>이전</button>
      <button type="button" aria-label="다음 회차" disabled={position<0 || position===timeline.length-1} onClick={()=>jumpTo(position+1)}>다음<ChevronRight size={18} aria-hidden="true"/></button>
      </>}
      {timeline.length ? <button type="button" className="schedule-toggle" aria-expanded={scheduleOpen}
        aria-controls="session-agenda" onClick={()=>setShowSchedule(open=>!open)}><CalendarDays size={17} aria-hidden="true"/>운동 일정</button> : <h2>운동 일정</h2>}
    </nav>
    <div className="agenda" id="session-agenda" hidden={!scheduleOpen}>
    <div className="agenda-toolbar">{!focused && <button onClick={() => onEdit(p => { const s = { id: createEntryId(), date: anchor, title: '새 세션', exercises: [] }; p.sessions.push(s); onSelect(s.id); })}>+ 세션 추가</button>}
    <div className="view-controls"><div className="segmented" aria-label="계획 기간 보기">{([['day', '일'], ['week', '주'], ['month', '월'], ['period', '기간']] as const).map(([key, text]) => <button key={key} aria-pressed={view === key} onClick={()=>{
      const keep=selected && filterSessions(plan,key,anchor).some(session=>session.id===selected.id);
      onSelect(keep ? selected.id : '');
      setView(key);
    }}>{text}</button>)}</div><Field label="보기 기준일" type="date" value={anchor} onChange={value => { onSelect(''); setAnchor(value); }} /></div></div>
    <ul className="schedule-list">{sessions.map(s => <li key={s.id}><button aria-pressed={selected?.id === s.id} onClick={() => onSelect(s.id)}><span>{validDate(s.date) ? <><span className="schedule-year">{s.date.slice(0,5)}</span>{s.date.slice(5)} ({weekdayNames[isoWeekday(s.date)-1]})</> : s.date}</span><strong>{s.title}{book && ' · '+(placeAt(book,s.placeId)?.name || '장소 확인')}</strong><span><span className="schedule-count">{s.exercises.length}개 운동 · </span>{timeLabel(s)}</span></button></li>)}</ul>
    {!sessions.length && <div className="empty-state">선택한 기간에 세션이 없습니다.</div>}
    <div className="agenda-summary">
    <div className="plan-metrics"><span><strong>{sessions.length}</strong> 세션</span>{sessions.every(ready) ? <><span>예상 <strong>{sessions.some(s=>s.exercises.some(sideOf))?secondsLabel(Math.round(summary.minutes*60)):Math.ceil(summary.minutes)+"분"}</strong></span><span>저항 <strong>{summary.sets}</strong>세트</span><span>유산소 <strong>{summary.aerobicMinutes}</strong>분</span></> : <span>실행량·휴식 미확인 · 합계 계산 대기</span>}</div>
    <details className="agenda-basis"><summary>{plan.startDate} 시작 · {plan.weeks}주 · 일정 기준</summary>
      <p>{plan.timezone} 기준입니다. 주 보기는 월~일, 월 보기는 달력 기준입니다. 횟수 제한과 주간 대안은 시작일부터 7일 구간을 사용합니다.</p>
    </details>
    </div>
    </div>
    </section>
    {selected && <section className="session-plan" tabIndex={-1} aria-label="선택한 회차"><div className="section-top"><div className="round-heading">
        <h3>{hasPicker ? '운동 구성' : selected.title || '새 회차'}</h3>
        {!hasPicker && <span className="round-date">{selected.date || '날짜 미확인'}</span>}
        <span className="round-time" data-over={!!excess} aria-live="polite">
          {duration===null ? '시간 계산 대기' : '예상 '+secondsLabel(Math.ceil(duration*60-1e-7))}
          {cap!==null && cap>0 && ' / '+cap+'분'}
          {excess && <strong>{excess}</strong>}
        </span>
      </div>
      <details className="round-options" key={selected.id}>
        <summary><GitCompareArrows size={17} aria-hidden="true"/>대안 비교</summary>
        <div className="button-row"><button onClick={() => onAlternative('session', selected)}>세션 대안</button>
      {!rehab && selected.exercises.filter(e=>e.kind==='aerobic').length===1 &&
        <button onClick={()=>onAlternative('session',selected,undefined,false,true)}>유산소 늘리기</button>}
      <button onClick={() => onAlternative('week', selected)}>주간 대안</button></div>
      </details></div>
      {member.availableWeekdays && <p className="muted">가능 요일 · {member.availableWeekdays.map(d=>weekdayNames[d-1]).join('·') || '선택 필요'}
        {validDate(selected.date) && !member.availableWeekdays.includes(isoWeekday(selected.date)) && <strong> · 선택한 날짜는 가능 요일 밖입니다.</strong>}</p>}
      {!rehab && plan.origin==='generated' &&
        <PlanReasonChat bodyRevision={bodyRevision} apply={apply} key={selected.id} today={today} member={member} plan={plan} session={selected} original={originalDraft}
          applied={applied?.sessionId===selected.id?applied:undefined} comparisonOpen={comparisonOpen} compare={change=>onAlternative(change,selected)}/>}
      {!focused && book && <PlaceSelect book={book} label="회차 운동 장소" value={selected.placeId} onChange={placeId=>changeSession({placeId})} />}
      {protocol && pendingComparison(protocol,selected) && <p className="studio-notice">가져온 운동과 지시를 먼저 대조하세요.</p>}
      {selection && <section className="order-note" aria-label="저항운동 선택 기준">
        <strong>확인한 저항운동만 사용</strong>
        {selection.problem ? <p>{selection.problem}</p> : <>
          <p>이 회차의 후보 · {selection.available.map(card=>card.name).join(', ')}</p>
          {selection.missing.length>0 && <p>장비·설정 확인 필요 · {selection.missing.join(', ')}</p>}
          {selection.available.length===1 && <p>후보가 한 가지입니다. 이 구성으로 목표를 충족하는지 확인하세요.</p>}
        </>}
      </section>}
      {protocol && <div className="order-note"><strong>이 회차의 허용 지시</strong>
        {pendingComparison(protocol,selected)?<p>먼저 가져온 각 운동을 허용 지시와 대조하세요. 대조가 끝나면 누락된 지시를 표시합니다.</p>:omissions(protocol,selected,row=>allowedExercise(row).name).map((msg,i)=><p key={i}>{msg}</p>)}
        <p>필수 운동은 각각 한 번, 택일은 묶음마다 하나입니다. 아래에서 선택 운동도 추가할 수 있습니다.</p>
        <label className="studio-field"><span>허용 지시 추가</span><select aria-label="허용 지시 추가" value="" disabled={protocol.status!=='confirmed'}
          onChange={e=>addExercise(e.target.value)}>
          <option value="">이 회차에 추가할 운동…</option>
          {protocol.allowed.map((row,i)=><option key={i} value={keyOf(row)}>{orderName(row)}</option>)}
        </select></label>
        {protocol.status!=='confirmed' && <p>먼저 회원 정보에서 프로토콜을 확인하세요.</p>}
      </div>}
      {showStartNote && <p className="plan-start-note">시작 강도는 첫 수행 때 전문가가 확인하세요.</p>}
      <div className="exercise-sheet">
      {selected.exercises.map((exercise, index) => {
        const grouped=generated && !everyday(exercise.cardId) && !sideOf(exercise);
        const checking=correction?.exerciseId===exercise.id;
        return <div key={exercise.id} className="sheet-line" data-kind={exercise.kind}>
        <details className="exercise-card" name="selected-movement" tabIndex={-1} data-exercise-id={exercise.id} open={index===0 && (rehab || plan.origin!=='generated')}>
        <summary><span className="exercise-index">{index + 1}</span><span><strong>{exercise.name || '운동 이름 확인 필요'}</strong>
          {excess && <span className="dose-overrun" aria-hidden="true">회차 {excess}</span>}
          <small>{sideOf(exercise)
            ? (sideInfo(exercise)?.summary.replaceAll('\n',' · ') || '수행 방식 확인')+' · '
            : <span className="dose-caption">{doseCaption(exercise)} · </span>}
            {(showStartNote && startingCues.get(exercise.intensity)) || exercise.intensity || '강도 확인 필요'}</small>
          {(allocationLabel(exercise.allocation) || setupLabel(exercise.equipment, exercise.tools)) && <small>{allocationLabel(exercise.allocation) || setupLabel(exercise.equipment, exercise.tools)}</small>}</span><span className="sheet-toggle" aria-hidden="true">상세</span></summary>
        <div className="exercise-fields">
          <button type="button" onClick={() => onAlternative('exercise', selected, exercise)}>운동 대안 비교</button>
          {generated && <div className="movement-guide">
            <p>{exercise.instructions}</p>
            {exercise.load && <p><strong>부하 결정 방법</strong> {exercise.load}</p>}
            <p><strong>조절과 중단</strong> {exercise.adjustment}</p>
            <button type="button" onClick={()=>{
              const input=root.current?.querySelector<HTMLInputElement>('.plan-reasons form input');
              if(input){input.focus();input.scrollIntoView({block:'center'});}
            }}>대화에서 변경 요청</button>
            {focused && correction?.exerciseId===exercise.id && <>
              <strong>전문가와 확인한 운동량</strong>
              {amountFields(exercise)}
            </>}
          </div>}
          {!focused && <>
          <DoseComparison member={member} plan={plan} session={selected} ex={exercise}/>
          {exercise.startBinding?.observed && <div className="notice">실제 수행 {exercise.startBinding.observed.performedOn} · 이 회차만 반영
            <button type="button" onClick={()=>changeExercise(exercise.id,{startBinding:undefined})}>기록 연결 해제 · 현재 분량 직접 검토</button>
          </div>}
          {plan.sourceConfirmed && differentStart(member,selected,exercise) &&
            <div className="button-row"><button type="button" onClick={()=>onAlternative('exercise',selected,exercise,true)}>선택한 시작량과 비교</button></div>}
          {protocol && <OrderComparison rehab={protocol} exercise={exercise} onApply={row=>{
            if (!window.confirm('이 운동의 수행 조건과 장비 배정을 선택한 지시로 바꿀까요? 원문은 유지됩니다.')) return;
            const corrected=assignStock(member,selected,allowedExercise(row),true);
            changeSession({exercises:selected.exercises.map(e=>e.id===exercise.id?
              {...corrected,id:e.id,sourceQuote:e.sourceQuote}:e)});
          }}/>}
          {generated && <button type="button" className="record-check" aria-expanded={checking}
            onClick={()=>setCorrection(checking ? undefined : {sessionId:selected.id,exerciseId:exercise.id})}>
            {checking?'기록 대조 닫기':'수행 기록 대조'}
          </button>}
          <div className="record-fields" hidden={generated && !checking}>
          {grouped && checking && <div className="button-row record-sections" role="group" aria-label="대조할 항목">
            {recordSections.map(([field,label])=><button type="button" key={field} aria-pressed={section===field}
              onClick={()=>setCorrection({sessionId:selected.id,exerciseId:exercise.id,field})}>{label}</button>)}
          </div>}
          {(!grouped || (checking && section==='name')) && <>
          <div className="field-pair"><Field {...exerciseInput(exercise.id, 'name')} value={exercise.name} onChange={name => changeExercise(exercise.id, { name, cardId: 'custom' })} /><label className="studio-field"><span>운동 종류</span><select aria-label="운동 종류" value={exercise.kind} onChange={e => changeKind(exercise, e.target.value as Exercise['kind'])}><option value="resistance">저항운동</option><option value="aerobic">유산소</option><option value="mobility">가동성·준비·정리</option></select></label></div>
          {!rehab && member.goal!=='rehab' && ambiguousVariant(exercise.name) &&
            <div className="scope-note">
              {facilityLimit(ambiguousVariant(exercise.name)) ? <p>{facilityLimit(ambiguousVariant(exercise.name))}</p> : ambiguousVariant(exercise.name)==='unsupported-suspension' ? <p>{suspensionLimit}</p> : ambiguousVariant(exercise.name)==='unsupported-impact' ? <p>{impactLimit}</p> : <p>{exercise.sourceQuote && '원문과 대조해 '}동작을 확인하세요. 다른 동작이면 자세와 지지물이 드러나도록 이름을 수정하세요.</p>}
              {exercise.sourceQuote && <blockquote>{exercise.sourceQuote}</blockquote>}
              {manualCards.filter(c=>c.id===ambiguousVariant(exercise.name) || (exercise.name===kneeVariantQuestion && c.id==='seated-knee')).map(card=>
                <button type="button" key={card.id} onClick={()=>{
                  const limit=siteRule(card.sideType);
                  if (limit && !window.confirm(limit+' 원문과 같은 동작인지 확인했나요? 이 동작의 기본 설명을 넣고 실행량과 조건은 다시 확인합니다.')) return;
                  changeExercise(exercise.id,{cardId:card.id,name:card.name,kind:card.kind,equipment:card.equipment,tools:undefined,
                    ...(limit ? {purpose:card.purpose,instructions:card.instructions,load:'',intensity:'',adjustment:''} : {}),
                    ...(exercise.name===kneeVariantQuestion ? {load:'',instructions:''} : {})});
                }}>{card.id==='seated-knee' ? '추가 중량 없는 앉은 무릎 펴기' : card.name}로 확인</button>)}
            </div>}
          <Field {...exerciseInput(exercise.id, 'purpose')} value={exercise.purpose} onChange={purpose => changeExercise(exercise.id, { purpose })} />
          </>}
          <div className="record-fields" hidden={grouped && section!=='sets'}>
          {sideOf(exercise) ? <SideFields setup={directed(exercise.cardId)?.setup} type={sideOf(exercise)!} dose={exercise.sideDose}
            inputId={key=>exerciseInputId(exercise.id,key)} onChange={sideDose=>changeExercise(exercise.id,{
              sideDose,sets:null,reps:null,restSeconds:null,minutes:null,blockMinutes:null,
              ...(sideOf(exercise)==='ankle' && exercise.sideDose?.mode && exercise.sideDose.mode!==sideDose.mode
                ? {load:'',instructions:''} : {}),
              allocation:updateSetup(sideOf(exercise)!,exercise.sideDose,sideDose,exercise.allocation),
            })}/> : amountFields(exercise)}
          </div>
          {(!grouped || (checking && section==='equipment')) && <>
          {everyday(exercise.cardId,exercise.name) && !book && <p className="scope-note">{inventoryHint}</p>}
          <Field {...exerciseInput(exercise.id, 'equipment')} value={exercise.equipment} onChange={equipment => changeExercise(exercise.id, { equipment, tools: undefined, allocation: undefined })} />
          {checkExecution(sideOf(exercise)) && executionFields(exercise)}
          {place && <AllocationFields place={place} date={selected.date} sideDose={exercise.sideDose} equipment={exercise.equipment} value={exercise.allocation}
            cardId={everyday(exercise.cardId,exercise.name)?.id ?? exercise.cardId} inputId={key=>exerciseInputId(exercise.id,key)}
            onChange={(allocation,changed)=>changeExercise(exercise.id,{allocation,
              ...(changed && allocation.primary && !rehab && (!exercise.sourceQuote.trim() || facility(sideOf(exercise)) || suspension(sideOf(exercise))) ? {tools:allocation.primary.tools} : {})})} />}
          {!facility(sideOf(exercise)) && !suspension(sideOf(exercise)) && <ToolFields equipment={exercise.equipment} tools={exercise.tools} idFor={key => exerciseInputId(exercise.id, key)}
            onChange={tools => changeExercise(exercise.id, { tools })} />}
          {everyday(exercise.cardId,exercise.name) && !sideOf(exercise) && <Field {...exerciseInput(exercise.id,'blockMinutes')} type="number" step="any" min={0}
            value={exercise.blockMinutes ?? null} onChange={v=>changeExercise(exercise.id,{blockMinutes:v===''?null:Number(v)})} />}
          </>}
          {(!grouped || (checking && section==='intensity')) && <>
          {!checkExecution(sideOf(exercise)) && executionFields(exercise)}
          <CueField {...exerciseInput(exercise.id, 'adjustment')} value={exercise.adjustment} onChange={adjustment => changeExercise(exercise.id, { adjustment })} />
          </>}
          {!protocol && exercise.sourceQuote && <blockquote><span>원문</span>{exercise.sourceQuote}</blockquote>}
          {!grouped && <div className="button-row"><button className="danger-quiet" onClick={() => changeSession({ exercises: selected.exercises.filter(e => e.id !== exercise.id) })}>이 운동 삭제</button></div>}
          </div>
          </>}
        </div>
        </details>
      </div>;})}
      </div>
      {(!focused || correction?.date) && <details className="session-settings" key={'settings-'+selected.id} open={plan.origin!=='generated'||rehab||!!correction?.date}>
      <summary>회차 정보 확인</summary>
      {!focused && !protocol && <label className="studio-field"><span>추가할 운동</span><select aria-label="추가할 운동" defaultValue="" onChange={e => { addExercise(e.target.value); e.target.value = ''; }}><option value="">운동 선택…</option>{CARDS.filter(c=>!everyday(c.id) && selectable(c)).map(c => <option value={c.id} key={c.id}>{c.name}</option>)}{!rehab && member.goal!=='rehab' && <optgroup label="일반·생활 운동 · 장소별 장비 필요">{manualCards.filter(selectable).map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</optgroup>}<option value="custom">직접 작성</option></select></label>}
      <div className="field-pair"><Field label="세션 날짜" type="date" value={selected.date} onChange={date => changeSession({ date })} /><Field label="세션 이름" value={selected.title} onChange={title => changeSession({ title })} /></div>
      {!focused && <button className="danger-quiet" onClick={() => {
        if (!window.confirm('이 회차를 초안에서 빼고 휴식일로 바꿀까요?'))return;
        onEdit(p => { p.sessions = p.sessions.filter(s => s.id !== selected.id); }); onSelect('');
      }}>이 세션 삭제 / 휴식으로 변경</button>}
      </details>}
      {!(protocol && pendingComparison(protocol,selected)) && selected.exercises.length>0 && <p className="muted timing-note">{selected.exercises.some(sideOf) ? sideTimingHint : selected.exercises.some(e=>everyday(e.cardId,e.name)) ? timingHint : '예상 시간은 저항운동 1회당 3초, 세트 사이 휴식과 운동 간 전환 30초를 포함합니다.'}</p>}
      <PlanBasis member={member} plan={plan} session={selected}/>
      {(!focused || correction?.circuit || selected.circuit) && (!rehab || selected.circuit) && <CircuitEditor member={member} session={selected} onChange={circuit=>changeSession({circuit})}/>}

    </section>}
    <PeriodComparison member={member} plan={plan} onSelect={session=>{
      setAnchor(session.date);onSelect(session.id);
      requestAnimationFrame(()=>{
        const section=root.current?.querySelector<HTMLElement>('.session-plan');
        section?.focus({preventScroll:true});section?.scrollIntoView({block:'start'});
      });
    }}/>
    {(!focused || unresolved(plan.progression) || !validDate(plan.checkpoint)) && <details className="period-settings">
      <summary>기간 목표와 재검토 · {validDate(plan.checkpoint) ? '다음 확인 '+plan.checkpoint : '다음 확인 시점 미정'}
        {unresolved(plan.progression) ? ' · 진행 조건 확인 필요' :
          protocol && protocol.progression!==plan.progression && ' · 담당자 지시 대조 필요'}
      </summary>
      <section className="period-notes" tabIndex={-1} aria-label="기간 목표와 재검토">
        {protocol && protocol.progression!==plan.progression && <div className="order-note">
          <p>담당자 지시 · {protocol.progression}</p>
          <button onClick={()=>onEdit(p=>{p.progression=protocol.progression;})}>담당자 진행 조건 반영</button>
        </div>}
        <Field label="다음 확인 시점" type="date" value={plan.checkpoint}
          onChange={checkpoint => onEdit(p => { p.checkpoint = checkpoint; })} />
        <label className="studio-field"><span>진도 변경 조건</span>
          <textarea rows={3} value={plan.progression} onChange={event=>{
            const progression=event.currentTarget.value;
            onEdit(p=>{p.progression=progression;});
          }}/>
        </label>
        <p className="muted">증량과 재활 단계 변경은 직접 결정합니다.</p>
      </section>
    </details>}
  </div>;
}
