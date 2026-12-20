import { CandidateEvidence } from './PeriodEvidence';
import { useState } from 'react';
import { daysBetween, executionSets, sessionTimingReady, totals, validDate, type Alternative, type Exercise, type ExerciseField, type Finding, type Member, type Plan, type Session } from './model';
import { sideInfo } from './sideMovement';
import { secondsLabel, sides } from './sideDose';
import { allocationLabel } from './inventory';
import { setupLabel, unresolved } from './tools';
import './alternativeImpact.css';

export function briefMinutes(value: number) {
  if (!value) return "0분";
  // Use seconds for recurring decimals. Ignore only floating point timing noise.
  const exact = value * 60;
  const nearest = Math.round(exact);
  if (nearest > 0 && Math.abs(exact - nearest) < 1e-5) return secondsLabel(nearest);
  return '약 ' + secondsLabel(Math.ceil(exact));
}

function execution(ex: Exercise) {
  const side = sideInfo(ex);
  const dose = side ? side.summary || '수행 방식 확인' : ex.kind === 'resistance'
    ? ex.sets === null && ex.reps === null ? '세트·반복 미확인'
      : (ex.sets === null ? '세트 미확인' : ex.sets + '세트') + ' × ' + (ex.reps === null ? '반복 미확인' : ex.reps + '회')
    : ex.minutes === null ? '시간 미확인' : briefMinutes(ex.minutes);
  let rest = ex.restSeconds === null ? '미확인' : ex.restSeconds + '초';
  if (side) {
    const gaps = sides(ex.sideDose).reduce((sum,k) => sum + Math.max(0, (ex.sideDose?.[k]?.sets ?? 0) - 1), 0);
    rest = side.seconds == null ? '확인 필요' : gaps ? ex.sideDose!.rest + '초 × ' + gaps + '회' : '0회';
  } else if (ex.kind === 'resistance' && ex.sets !== null) {
    rest += ' × ' + Math.max(0,ex.sets - 1) + '회';
  }
  return {
    실행량: dose, 휴식: rest, 강도: ex.intensity, 목적: ex.purpose,
    장비: [ex.equipment, allocationLabel(ex.allocation) || setupLabel(ex.equipment,ex.tools), side?.setup].filter(Boolean).join(' · '),
    부하: ex.load, 수행: ex.instructions, '조절·중단': ex.adjustment,
    '수행 시간': side?.timing || (ex.blockMinutes == null ? '' : '준비·전환·휴식 포함 ' + ex.blockMinutes + '분'),
  };
}

function ColumnLabels() {
  return <div className="impact-heading"><span>항목</span><span>현재</span><span>적용 후</span></div>;
}

function Difference({title,before,after,unit=''}: {title:string; before:string; after:string; unit?:string}) {
  const unchanged=before===after;
  const display=(text:string)=>unresolved(text) ? (text && text!=='미확인' ? text+' (미확인)' : '미확인') : text;
  const long=!unchanged && Math.max(before.length,after.length)>24;
  return <div className={long?'impact-line impact-description':'impact-line'}>
    <dt>{title}</dt>
    <dd>{unchanged ? <span className="impact-same">{display(after)}{unit}{!unresolved(after) && !/미확인|확인 필요|계산 대기|수행 방식 확인/.test(after) && ' 유지'}</span>
      : <span className="impact-pair">
        <span>{display(before)}</span>{' '}<span>→</span>{' '}<strong>{display(after)}{unit}</strong>
      </span>}</dd>
  </div>;
}

function Metric({title,before,after,unit}: {title:string; before?:number; after?:number; unit:'분'|'세트'}) {
  const asClock=unit==='분' && [before,after].some(n=>n!==undefined && !Number.isInteger(n));
  const fallback=before===undefined || after===undefined;
  const format=(v?:number)=>v===undefined?'계산 대기':asClock?briefMinutes(v):String(v)+(fallback?unit:'');
  const a=format(before), b=format(after);
  if (a===b && before!==after && before!=null && after!=null)
    return <div className="impact-line"><dt>{title}</dt><dd>{b} (1초 미만 {after>before?'증가':'감소'})</dd></div>;
  return <Difference title={title} before={a} after={b} unit={asClock || fallback?'':unit}/>;
}

function ImpactScope({title,before,after,member}: {
  title:string; before:Session[]; after:Session[]; member:Member;
}) {
  const sum=(rows:Session[])=>{
    if (!rows.length || rows.some(s=>!s.exercises.length)) return undefined;
    if (rows.every(s=>sessionTimingReady(s,member.rehab))) return totals(rows);
    if (member.rehab || rows.some(s=>s.circuit)) return undefined;
    // An incomplete dose affects time, but independent amounts can still be compared.
    const exercises=rows.flatMap(s=>s.exercises);
    const values=totals(rows);
    return {
      minutes:undefined,
      sets:exercises.every(e=>e.kind!=='resistance' || (Number.isSafeInteger(executionSets(e)) &&
        (executionSets(e)??0)>0)) ? values.sets : undefined,
      aerobicMinutes:exercises.every(e=>e.kind!=='aerobic' || (Number.isFinite(e.minutes) &&
        (e.minutes??0)>0)) ? values.aerobicMinutes : undefined,
    };
  };
  const a=sum(before), b=sum(after);
  return <section className="impact-scope" aria-label={title}>
    <strong>{title}</strong>
    <ColumnLabels/>
    <dl>
      <Metric title="예상 시간" before={a?.minutes} after={b?.minutes} unit="분"/>
      <Metric title="저항운동" before={a?.sets} after={b?.sets} unit="세트"/>
      <Metric title="유산소" before={a?.aerobicMinutes} after={b?.aerobicMinutes} unit="분"/>
    </dl>
  </section>;
}

function ExerciseChange({before,after,heading,swap}: {before:Exercise; after:Exercise; heading:boolean; swap:boolean}) {
  const a=execution(before), b=execution(after);
  const keys=(Object.keys(a) as (keyof typeof a)[]).filter(k=>k!=='수행 시간' || a[k] || b[k]);
  const conditions=keys.filter(k=>swap && (k==='강도' || k==='부하' || k==='조절·중단') && a[k]!==b[k]);
  const immediate=keys.filter(k=> k==='실행량' || k==='휴식' || (k!=='수행' && a[k]!==b[k] && !conditions.includes(k)));
  const remaining=keys.filter(k=>!immediate.includes(k));
  const row=(key:keyof typeof a)=><Difference key={key} title={key} before={a[key]} after={b[key]}/>;
  return <div className="impact-exercise">
    {heading && <strong>{before.name}</strong>}
    <ColumnLabels/>
    <dl>
      {!swap && before.name!==after.name && <Difference title="운동" before={before.name} after={after.name}/>}
      {immediate.map(row)}
    </dl>
    {conditions.length>0 && <dl className="replacement-conditions" aria-label="교체 후 조건">
      {conditions.map(key=><div key={key}><dt>{key}</dt><dd>{b[key] || '미확인'}</dd></div>)}
    </dl>}
    {!!remaining.length && <details>
      <summary>{conditions.length?'기존 조건과 비교':'수행 조건 비교'}{a.수행!==b.수행 && ' · 수행 방법 변경'}</summary>
      {conditions.length>0 && <ColumnLabels/>}
      <dl>{remaining.map(row)}</dl>
    </details>}
  </div>;
}

type Comparison = {plan:Plan; member:Member; option:Alternative};
function comparisonChanges(plan:Plan,option:Alternative) {
  // Every current alternative retains exercise IDs, session IDs and week boundaries.
  const originals=new Map(plan.sessions.map(s=>[s.id,s]));
  return option.plan.sessions.flatMap(after=>{
    const before=originals.get(after.id);
    if (!before) return [];
    const nextById=new Map(after.exercises.map(ex=>[ex.id,ex]));
    const exercises=before.exercises.flatMap(ex=>{
      const next=nextById.get(ex.id);
      return next && JSON.stringify(ex)!==JSON.stringify(next)?[{before:ex,after:next}]:[];
    });
    return exercises.length || before.date!==after.date?[{before,after,exercises}]:[];
  }).sort((a,b)=>a.before.date.localeCompare(b.before.date));
}

function AlternativeImpact({plan,member,option,changes}: Comparison & {changes:ReturnType<typeof comparisonChanges>}) {
  if (!changes.length) return null;
  const index=(s:Session)=>Math.floor(daysBetween(plan.startDate,s.date)/7);
  const week=index(changes[0].before);
  const knownWeek=validDate(plan.startDate) && plan.sessions.every(s=>validDate(s.date)) && week>=0 && week<plan.weeks;
  const inWeek=(s:Session)=>index(s)===week;
  const weekly=option.scope==='week';
  const single=knownWeek && !weekly && changes.length===1 &&
    plan.sessions.filter(inWeek).length===1 && option.plan.sessions.filter(inWeek).length===1;
  const sessions=changes.map(({before,after})=>
    <ImpactScope key={before.id} title={before.date+' 회차'+(single?' · 계획 '+(week+1)+'주차 합계':'')} before={[before]} after={[after]} member={member}/>);
  const subtotal=knownWeek ? <ImpactScope title={'계획 '+(week+1)+'주차 합계'}
    before={plan.sessions.filter(inWeek)} after={option.plan.sessions.filter(inWeek)} member={member}/>
    : <p>운동일을 확인한 뒤 주간 합계를 비교하세요.</p>;
  const edited=changes.flatMap(c=>c.exercises);
  const swap=option.objective==='replace_exercise' && !member.rehab && member.goal!=='rehab' && plan.goal!=='rehab' &&
    edited.length===1 && !sideInfo(edited[0].before) && !sideInfo(edited[0].after) &&
    option.title===edited[0].before.name+' → '+edited[0].after.name;
  const exercises=edited.map(pair=><ExerciseChange key={pair.before.id} {...pair} heading={option.scope!=='exercise'} swap={swap}/>);
  const quote=option.objective==='use_start' && edited[0]?.before.sourceQuote;
  // Discard only a byte-identical date list already shown as aligned pairs.
  const schedule=option.objective==='redistribute_week'
    ? plan.sessions.filter(inWeek).sort((a,b)=>a.date.localeCompare(b.date))
      .map(before=>({before,after:option.plan.sessions.find(s=>s.id===before.id)!}))
    : changes;
  const dates=schedule.map(({before,after})=>before.date+' → '+after.date).join(' · ');
  const edges=weekly && option.changed.split('\n')[0]===dates ? option.changed.slice(dates.length).trim() : option.changed;
  return <div className="alternative-impact">
    {weekly && <>
      <ColumnLabels/>
      <dl className="impact-dates">{schedule.map(({before,after},i)=>
        <Difference key={before.id} title={i+1+'회차'} before={before.date} after={after.date}/>)}</dl>
      {edges && <p className="impact-gap"><strong>앞뒤 회차의 날짜 간격</strong><br/>{edges}</p>}
      {subtotal}
      <details>
        <summary>{option.objective==='redistribute_week'?'옮기는 회차의 실행량':`이동할 ${changes.length}회차 실행량`}</summary>
        {sessions}
      </details>
    </>}
    {!weekly && <>
      {option.scope==='exercise' && exercises}
      {swap ? <details>
        <summary>{single?'회차·주간 합계':'회차 합계'}{!sessionTimingReady(changes[0].after,member.rehab) && ' · 시간 계산 대기'}</summary>
        {sessions}
      </details> : sessions}
      {option.scope==='session' && <details>
        <summary>{edited.length===1 ? edited[0].after.name+' · 실행량과 휴식'
          : '변경 운동 '+edited.length+'개 · '+edited.slice(0,2).map(pair=>pair.after.name).join(', ')+(edited.length>2?' 외 '+(edited.length-2)+'개':'')}</summary>
        {exercises}
      </details>}
      {!single && <details>
        <summary>주간 합계 비교</summary>
        {subtotal}
      </details>}
      {quote && <details><summary>원문 대조</summary><blockquote>{quote}</blockquote></details>}
    </>}
  </div>;
}

export function AlternativeCard({index,member,plan,option:base,editedGoal,onChoose}:Comparison & {
  editedGoal?:boolean;
  index:number; onChoose:(goToReview:boolean,option:Alternative)=>void;
}) {
  const id='choice-'+index;
  const [checked,setChecked]=useState(false);
  const record=base.observation;
  const option=checked && record?.plan ? {...base,plan:record.plan,
    changed:'교체 운동의 실제 기록 · '+record.description+' · 이번 회차만 반영',
    tradeoff:'기존 중량은 옮기지 않습니다. 이번 회차의 강도와 부하를 검토하세요.'} : base;
  const reconfirm=plan.origin==='imported' && !option.plan.sourceConfirmed;
  const changes=comparisonChanges(plan,option);
  const needsDose=option.objective==='replace_exercise' && changes.some(c=>c.exercises.some(({after})=>
    !sideInfo(after) && (after.restSeconds==null || (after.kind==='resistance' ? after.sets==null || after.reps==null : after.minutes==null))));
  const goals=<dl className="impact-goals">
    <div><dt>바꾸려는 이유</dt><dd>{option.reason}</dd></div>
    <div><dt>요청 목표 · 이행 확인 필요</dt><dd>{option.requestedGoal}</dd></div>
    <div><dt>실제로 유지한 항목</dt><dd>{option.preserved}</dd></div>
  </dl>;
  const showGoals=editedGoal || member.rehab || member.goal==='rehab' || plan.goal==='rehab' || option.scope==='week';
  const supporting=<>
    {option.scope!=='week' && <details className="impact-note" open={!!member.rehab && option.scope==='exercise'}>
      <summary>{showGoals?'바뀌는 점 상세':'요청 목표와 변경 내용'}</summary>
      {!showGoals && goals}
      <p>{option.changed}</p>
    </details>}
    <CandidateEvidence member={member} before={plan} plan={option.plan}/>
  </>;
  const review=<button type="button" className={needsDose?undefined:'primary'} onClick={()=>onChoose(true,option)}>적용하고 검토로 이동</button>;
  const keepEditing=<button type="button" className={needsDose?'primary':undefined} onClick={()=>onChoose(false,option)}>적용하고 계속 편집</button>;
  return <article id={id} tabIndex={-1} className="alternative-card" aria-labelledby={id+'-title'}>
    <h3 id={id+'-title'}>{option.title}</h3>
    {record && <div className="observed-option">
      <strong>교체 운동의 실제 수행</strong><p>{record.description}</p>
      {record.plan ? <label className="check-line"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>
        장비 설정·부하·동작 범위와 현재 반응을 확인했습니다. 이번 회차에만 이 분량 사용</label>
        : <p>{record.unavailable}</p>}
    </div>}
    <AlternativeImpact member={member} plan={plan} option={option} changes={changes}/>
    {showGoals && goals}
    <p className="impact-caution"><strong>확인할 점</strong> · {option.tradeoff}</p>
    {showGoals && supporting}
    <p className="impact-action-note">적용 후 전체 계획 재검토{reconfirm && ' · 원문 재대조 필요'}</p>
    <div className="impact-buttons">
      {needsDose ? keepEditing : review}
      {needsDose ? review : keepEditing}
    </div>
    {!showGoals && supporting}
  </article>;
}

// Use the current review, not a presumed dose for the replacement. Other
// exercises can already have missing fields unrelated to this change.
function replacementDose(plan:Plan,previous:Plan,findings:Finding[]) {
  const fields=['sets','reps','minutes','restSeconds'] as const;
  for(const finding of findings) {
    const {sessionId,exerciseId,exerciseFields}=finding;
    if(!exerciseId || !exerciseFields || !fields.some(field=>exerciseFields.includes(field))) continue;
    const lookup=(p:Plan)=>p.sessions.find(s=>s.id===sessionId)?.exercises.find(ex=>ex.id===exerciseId);
    const before=lookup(previous), after=lookup(plan);
    if(!before || !after || before.cardId===after.cardId) continue;
    const missing=fields.filter(field=>after[field]==null && findings.some(f=>
      f.sessionId===sessionId && f.exerciseId===exerciseId && f.exerciseFields?.includes(field)));
    if(missing.length) return {finding,missing,name:after.name};
  }
}

export function AlternativeUndo({plan,previous,findings,onNavigate,onUndo}: {
  plan:Plan; previous:Plan; findings:Finding[];
  onNavigate:(finding:Finding,field:ExerciseField)=>void;
  onUndo:()=>void;
}) {
  const dose=replacementDose(plan,previous,findings);
  const labels={sets:'세트',reps:'반복',minutes:'시간',restSeconds:'휴식'};
  return <div className="alternative-undo" tabIndex={-1}>
    <div>
      <strong>대안 적용됨{dose && ' · '+dose.name}</strong>
      {dose && <p>교체한 운동의 분량을 입력하고 {plan.origin==='imported'?'원문과 다시 대조하세요.':'다시 검토하세요.'}</p>}
    </div>
    {dose && <button type="button" className="replacement-dose" onClick={()=>onNavigate(dose.finding,dose.missing[0])}>
      {dose.missing.map(key=>labels[key]).join('·')} 입력
    </button>}
    <button type="button" onClick={onUndo}>대안 적용 전으로 되돌리고 재검토</button>
  </div>;
}
