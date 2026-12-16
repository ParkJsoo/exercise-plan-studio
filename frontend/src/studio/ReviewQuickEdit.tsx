import { allocationLabel } from './inventory';
import { repeatCandidates } from './repeatEdits';
import { unresolved } from './tools';
import { useState } from 'react';
import { everyday } from './everyday';
import { directed } from './rehabOrders';
import { sideOf } from './sideMovement';
import { toolKeys } from './tools';
import { applyExercisePatch } from './exerciseEdit';
import { CARDS, makeExercise, EXERCISE_FIELD_LABELS, type Exercise, type ExerciseField, type Finding, type Member, type Plan, type Session } from './model';
import './reviewQuickEdit.css';

const numbers = ['sets','reps','minutes','restSeconds'] as const;
const texts = ['purpose','intensity','load','instructions','adjustment'] as const;
type QuickField = typeof numbers[number] | typeof texts[number];
const allowed: readonly string[] = [...numbers, ...texts];
const simpleFindings = new Set(['운동 실행 정보 부족','실행량 확인 필요','휴식 시간 확인 필요']);

export type QuickReviewProps = {
  member:Member; current:boolean; bodyRevision:number;
  onEdit:(update:(draft:Plan)=>void)=>void;
  onReview:()=>void;
  onFocusSession:(id:string)=>void;
};

type Target = {session:Session; exercise:Exercise; field:QuickField};

function quickTargets(plan:Plan,member:Member,findings:Finding[]) {
  const targets=new Map<Finding,Map<ExerciseField,Target>>();
  if (member.rehab || member.goal==='rehab' || plan.goal==='rehab') return targets;
  for (const finding of findings) {
    if (!finding.blocking || finding.status!=='unknown' || !simpleFindings.has(finding.title)) continue;
    const session=plan.sessions.find(s=>s.id===finding.sessionId);
    const exercise=session?.exercises.find(e=>e.id===finding.exerciseId);
    if (!exercise || !session || session.circuit || exercise.orderId || exercise.sideDose ||
        sideOf(exercise) || directed(exercise.cardId) || everyday(exercise.cardId,exercise.name) ||
        exercise.blockMinutes!=null || toolKeys(exercise.equipment).length) continue;
    const fields=new Map<ExerciseField,Target>();
    for(const key of finding.exerciseFields??[]) {
      if(!allowed.includes(key)) continue;
      if((key==='sets'||key==='reps') && exercise.kind!=='resistance') continue;
      if(key==='minutes' && exercise.kind==='resistance') continue;
      fields.set(key,{session,exercise,field:key as QuickField});
    }
    if(fields.size) targets.set(finding,fields);
  }
  return targets;
}

function entered({exercise,field}:Target) {
  const value=exercise[field];
  if(typeof value==='string')return !unresolved(value);
  if(value==null || !Number.isFinite(value)) return false;
  if(field==='restSeconds') return value>=0;
  return value>0 && (field==='minutes' || Number.isInteger(value));
}

// A single review may cover many missing fields. Keep them available while
// editing this batch only, even though the first edit invalidates the review.
export function useReviewEdits(plan:Plan,findings:Finding[],props:QuickReviewProps) {
  const {current,member,bodyRevision,onEdit}=props;
  const [batch,setBatch]=useState<{
    revision:number; findings:Finding[]; member:Member; bodyRevision:number;
  }>();
  const [last,setLast]=useState<{source:string; rows:Exercise[];revision:number}>();
  const editing=batch?.findings===findings && batch.member===member &&
    batch.bodyRevision===bodyRevision && batch.revision===plan.revision;
  const targets=quickTargets(plan,member,findings);
  const all=Array.from(targets.values()).flatMap(row=>Array.from(row.values()));
  const missing=all.filter(t=>!entered(t));
  const next=missing[0];
  // One exercise may have separate findings for amount, rest and instructions.
  const nextFields=missing.filter(t=>t.session===next.session && t.exercise===next.exercise)
    .map(t=>EXERCISE_FIELD_LABELS[t.field]);
  const active=current || editing;
  function update({session,exercise,field}:Target,raw:string) {
    if(!active) return;
    const value=typeof exercise[field]==='string'?raw:raw===''?null:Number(raw);
    setBatch({revision:plan.revision+1,findings,member,bodyRevision});
    onEdit(draft=>{
      applyExercisePatch(draft,session.id,exercise.id,{[field]:value});
      if(draft.origin==='imported')draft.sourceConfirmed=false;
    });
  }
  const editable=new Set(all.filter(t=>t.field==='instructions').map(t=>t.exercise));
  function repeat(finding:Finding) {
    const target=targets.get(finding)?.get('instructions');
    if (!active || !target || plan.origin!=='imported') return null;
    const {exercise,session}=target;
    const undo=editing && last?.revision===plan.revision && last.source===exercise.id ? last : undefined;
    if (undo) return <div className="repeat-edit">
      <strong role="status">{undo.rows.length}회차에 적용했어요</strong>
      <button type="button" onClick={()=>{
        setLast(undefined);
        setBatch({revision:plan.revision+1,findings,member,bodyRevision});
        onEdit(draft=>{
          for (const item of draft.sessions) for (const row of item.exercises) {
            const original=undo.rows.find(e=>e.id===row.id);
            if(original) applyExercisePatch(draft,item.id,row.id,copyText(original));
          }
          draft.sourceConfirmed=false;
        });
      }}>적용 취소</button>
    </div>;
    if (!texts.every(field=>entered({exercise,session,field}))) return null;
    const options=repeatCandidates(plan,session,exercise,member).filter(row=>
      editable.has(row.exercise) || (row.reason && texts.some(field=>unresolved(row.exercise[field]))));
    if (!options.length) return null;
    return <RepeatEdit key={plan.revision+'-'+member.revision} options={options} source={exercise} apply={ids=>{
      const selected=options.filter(row=>!row.reason && ids.includes(row.exercise.id));
      if (!selected.length) return;
      setLast({source:exercise.id,revision:plan.revision+1,rows:selected.map(row=>row.exercise)});
      setBatch({revision:plan.revision+1,findings,member,bodyRevision});
      onEdit(draft=>{
        for (const row of selected) applyExercisePatch(draft,row.session.id,row.exercise.id,copyText(exercise));
        draft.sourceConfirmed=false;
      });
    }}/>;
  }
  function wording() {
    if (!active || !next || plan.origin!=='imported') return null;
    const {exercise,session}=next;
    const card=CARDS.find(c=>c.id===exercise.cardId);
    if(!card || card.name!==exercise.name || card.equipment!==exercise.equipment ||
        card.kind!==exercise.kind || card.id.startsWith('machine-')) return null;
    // An unresolved note may still carry meaning. Offer edits only for genuinely empty fields.
    const fields=missing.filter(t=>t.exercise===exercise && t.session===session &&
      (exercise[t.field]==='' || (t.field==='restSeconds' && exercise.restSeconds===null && exercise.kind==='aerobic')));
    if (!fields.length) return null;
    return <ReviewWording key={exercise.id+'-'+plan.revision} exercise={exercise}
      fields={fields.map(t=>t.field)} apply={patch=>{
        props.onFocusSession(session.id);
        setBatch({revision:plan.revision+1,findings,member,bodyRevision});
        onEdit(draft=>{
          applyExercisePatch(draft,session.id,exercise.id,patch);
          draft.sourceConfirmed=false;
        });
      }}/>;
  }
  return {
    wording, repeat, fields:(finding:Finding)=>active ? targets.get(finding) : undefined,
    update, editing, active, count:all.length, remaining:missing.length, next, nextFields,
  };
}

export function focusMissing(root:HTMLElement|null, after?:HTMLInputElement) {
  if (!root) return;
  const items=Array.from(root.querySelectorAll<HTMLInputElement>('.quick-review-value input'));
  const start=after ? items.indexOf(after)+1 : 0;
  const next=[...items.slice(start),...items.slice(0,start)].find(input=>input.dataset.missing==='true');
  const target=next ?? root.querySelector<HTMLButtonElement>('.quick-review-action');
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'center'});
}

export function ReviewQuickEdit({target,context,update}:{
  target:Target; context:string; update:(target:Target,value:string)=>void;
}) {
  const {exercise,field}=target;
  const numeric=typeof exercise[field]!=='string';
  const integral=field==='sets' || field==='reps';
  const label=EXERCISE_FIELD_LABELS[field];
  return <label className="quick-review-value">
    <span>{label}</span>
    <input data-missing={!entered(target)} enterKeyHint="next"
      onKeyDown={e=>{
        if(e.key==='Enter' && !e.nativeEvent.isComposing){
          e.preventDefault();
          focusMissing(e.currentTarget.closest('.review-sidebar'),e.currentTarget);
        }
      }} aria-label={'검토 입력 · '+context+' · '+label}
      type={numeric?'number':'text'}
      inputMode={numeric?integral?'numeric':'decimal':undefined}
      min={numeric?integral?1:0:undefined} step={numeric?integral?1:'any':undefined}
      value={exercise[field]??''}
      onChange={e=>update(target,e.target.value)}/>
  </label>;
}


function copyText(exercise:Exercise) {
  return Object.fromEntries(texts.map(field=>[field,exercise[field]]));
}

function RepeatEdit({source,options,apply}:{
  source:Exercise;options:ReturnType<typeof repeatCandidates>;apply:(ids:string[])=>void
}) {
  const [open,setOpen]=useState(false);
  const [ids,select]=useState<string[]>([]);
  const available=options.filter(row=>!row.reason);
  const machine=source.cardId.startsWith('machine-');
  const [verified,verify]=useState(false);
  function choose(next:string[]) {
    verify(false);
    select(next);
  }
  const ready=ids.length>0 && (!machine || verified);
  if(!available.length) {
    if (options.every(row=>texts.every(field=>!unresolved(row.exercise[field])))) return null;
    return <details className="quick-review-quote repeat-reasons">
      <summary>다른 회차에 적용할 수 없는 이유</summary>
      {options.map(({session,round,exercise,reason})=>
        <p key={exercise.id}>{session.date} · {round}회차 · {session.exercises.indexOf(exercise)+1}번 운동 — {reason}</p>)}
    </details>;
  }
  return <div className="repeat-edit">
    <button type="button" aria-expanded={open} onClick={()=>{setOpen(!open);verify(false);}}>{machine && open ? source.name+' · 회차 선택 접기' : '다른 회차에 적용'}</button>
    {open && <>
      {!machine && <strong>{source.name} · 빈칸 5개씩 채우기</strong>}
      <dl>{texts.map(field=><div key={field}><dt>{EXERCISE_FIELD_LABELS[field]}</dt><dd>{source[field]}</dd></div>)}</dl>
      {machine && <>
        <p className="machine-origin">{source.allocation && <>{allocationLabel(source.allocation)}<br/></>}
          원문 · {source.sourceQuote}<br/>
          개별 중량은 회차별로 입력하세요.</p>
        {available.length>1 && <button type="button" onClick={()=>choose(ids.length===available.length?[]:available.map(row=>row.exercise.id))}>
          {ids.length===available.length?'전체 선택 해제':'가능한 '+available.length+'회차 모두 선택'}
        </button>}
      </>}
      <div className="repeat-dates">{options.map(({round,session,exercise,reason})=>reason?
        <p key={exercise.id}>{session.date} · {round}회차 제외 · {reason}</p>:
        <label key={exercise.id}><input type="checkbox" checked={ids.includes(exercise.id)}
          onChange={e=>choose(e.target.checked?[...ids,exercise.id]:ids.filter(id=>id!==exercise.id))}/>
          <span>{session.date}<br/>{round}회차 · {session.exercises.indexOf(exercise)+1}번 운동</span>
        </label>)}</div>
      {machine && <label className="machine-check">
        <input type="checkbox" disabled={!ids.length} checked={verified} onChange={e=>verify(e.target.checked)}/>
        선택한 회차 모두 같은 기종·설정이며 부하 결정 방법 등 다섯 항목이 같습니다.
      </label>}
      <button className="primary" type="button" disabled={!ready} onClick={()=>{if (ready) apply(ids);}}>
        선택한 {ids.length}회차에 적용
      </button>
    </>}
  </div>;
}

// Keep the card separate from the imported exercise until the trainer chooses each line.
function ReviewWording({exercise,fields,apply}:{
  exercise:Exercise; fields:QuickField[]; apply:(patch:Partial<Exercise>)=>void;
}) {
  const [choices,setChoices]=useState<Exercise>();
  const [selected,select]=useState<QuickField[]>([]);
  const count=fields.filter(key=>key!=='restSeconds').length;
  const all=selected.length===fields.length;
  const bundle='문구 '+count+'개'+(fields.includes('restSeconds')?'와 휴식 0초':'');
  return <div className="review-wording" data-open={!!choices}>
    <button type="button" aria-expanded={!!choices} onClick={()=>{
      if(choices){setChoices(undefined);select([]);return;}
      const card=makeExercise(exercise.cardId);
      if (exercise.cardId==='walk') card.load='추가 중량 없이 걷기';
      if (fields.includes('restSeconds')) card.restSeconds=0;
      setChoices(card);
    }}>{choices?'문구 접기':'운동 카드에서 골라 쓰기'}</button>
    {choices && <>
      <p>원문 · {exercise.sourceQuote}</p>
      <p>이번 운동에 맞는 항목만 선택하세요. 원문에는 추가되지 않습니다.</p>
      {fields.length>1 && <button type="button" className="choose-wording"
        onClick={()=>select(all?[]:[...fields])}>
        {all?'선택 모두 해제':bundle+' 선택'}
      </button>}
      {fields.map(key=><label key={key}>
        <input type="checkbox" checked={selected.includes(key)}
          onChange={e=>select(e.target.checked?[...selected,key]:selected.filter(k=>k!==key))}/>
        <span><b>{key==='restSeconds'?'휴식':EXERCISE_FIELD_LABELS[key]}</b>
          {key==='restSeconds'?'별도 휴식 없음 · 0초':choices[key]}
        </span>
      </label>)}
      <button type="button" className="primary" disabled={!selected.length} onClick={e=>{
        const lead=e.currentTarget.closest<HTMLElement>('.review-quick-lead');
        apply(Object.fromEntries(selected.map(key=>[key,choices[key]])));
        lead?.focus({preventScroll:true});
        lead?.scrollIntoView({block:'start'});
        // Only jump when there is one unambiguous remaining input in this review.
        const panel=lead?.closest<HTMLElement>('.review-sidebar');
        requestAnimationFrame(()=>{
          if (panel && document.activeElement===lead &&
              panel.querySelectorAll('.quick-review-value input[data-missing=true]').length===1) {
            focusMissing(panel);
          }
        });
      }}>선택한 {selected.length}개 입력</button>
    </>}
  </div>;
}
