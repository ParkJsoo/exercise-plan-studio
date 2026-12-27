import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ClipboardList, X } from 'lucide-react';
import { addDays, confirmationTime, daysBetween, seoulDate, validDate } from './dates';
import { performanceProblem, editableDose, type ActualDose, type ActualRow, type PerformanceEntry } from './performance';
import { comparePerformance, defaultStart, doseLabel, earliestStart, nextPeriod } from './nextPeriod';
import type { Exercise, FinalizedPlan, Plan, Session } from './plan/types';
import { sideInfo } from './sideMovement';
import './performance.css';

type Props={
  snapshot:FinalizedPlan;edition:number;selected:number;today:string;entries:PerformanceEntry[];
  latest:boolean;pending:boolean;blocked:string;
  record:(sessionId:string,entry?:PerformanceEntry)=>void;
  apply:(plan:Plan,count:number)=>void;
};

export function PerformancePanel(props:Props){
  const [open,setOpen]=useState(false);
  return <>
    <button className="performance-open" aria-haspopup="dialog" onClick={()=>setOpen(true)} type="button">
      <ClipboardList size={18} aria-hidden="true"/>{props.latest?'수행 기록 · 다음 계획':'수행 기록 보기'}
    </button>
    {open && <RecordDialog {...props} close={()=>setOpen(false)}/>}
  </>;
}

function plannedText(ex:Exercise){
  const dose=editableDose(ex);
  if(dose)return doseLabel(dose);
  return sideInfo(ex)?.summary || (ex.blockMinutes!=null?'총 '+ex.blockMinutes+'분':
    ex.kind==='resistance'?ex.sets+'세트 × '+ex.reps+'회':ex.minutes+'분');
}

function DoseFields({name,value,change}:{name:string;value:ActualDose;change:(dose:ActualDose)=>void}){
  const field=(key:keyof typeof labels,n:number)=><label>{labels[key]}
    <input type="number" inputMode={key==='minutes'?'decimal':'numeric'} min={key==='restSeconds'?0:0.01}
      step="any" aria-label={name+' '+labels[key]} value={Number.isFinite(n)?n:''}
      onChange={e=>change({...value,[key]:e.target.valueAsNumber})}/>
  </label>;
  const labels={minutes:'실제 시간 (분)',sets:'실제 세트',reps:'실제 반복 (회)',restSeconds:'실제 휴식 (초)'};
  return <div className="performance-values">{'minutes' in value?field('minutes',value.minutes):<>
    {field('sets',value.sets)}{field('reps',value.reps)}{field('restSeconds',value.restSeconds)}
  </>}</div>;
}

const states={asPlanned:'계획대로',changed:'분량 변경',skipped:'하지 않음',stopped:'중단'};
function RecordDialog({snapshot,selected,edition,today,entries,latest,pending,blocked,record,apply,close}:Props & {close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const {plan}=snapshot;
  const sessions=[...plan.sessions].sort((a,b)=>a.date.localeCompare(b.date));
  const [index,pick]=useState(selected);
  const session=sessions[index];
  const [allowed,allow]=useState(false);
  const [adjust,setAdjust]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [editing,setEditing]=useState(false);
  const [note,setNote]=useState('');
  const [error,setError]=useState('');
  const records=allowed?entries.filter(e=>e.finalId===snapshot.id):[];
  const prior=records.find(e=>e.sessionId===session?.id);
  const discard=()=>!dirty || window.confirm('반영하지 않은 수행 기록을 버릴까요?');
  const dismiss=()=>{if(discard())close();};
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useLayoutEffect(()=>{
    const leave=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
    if(dirty)window.addEventListener('beforeunload',leave);
    return ()=>window.removeEventListener('beforeunload',leave);
  },[dirty]);
  useLayoutEffect(()=>{
    if(allowed)dialog.current?.querySelector<HTMLElement>('h2')?.focus();
    dialog.current?.scrollTo(0,0);
  },[adjust,allowed]);
  useLayoutEffect(()=>{
    if(note || editing)dialog.current?.scrollTo(0,0);
  },[note,editing]);
  useLayoutEffect(()=>{if(error)dialog.current?.querySelector<HTMLElement>('[role=alert]')?.focus();},[error]);
  function attempt(task:()=>void){
    setError('');
    try{task();}catch(e){setError(e instanceof Error?e.message:'현재 작업을 확인하세요.');}
  }
  function changePhase(next:boolean){
    setAdjust(next);setError('');setNote('');
  }
  return <dialog ref={dialog} className="performance-dialog no-print" aria-label="수행 기록과 다음 계획"
    onCancel={e=>{e.preventDefault();dismiss();}}>
    <header>
      <div><small>확정본 {edition} · {plan.startDate}부터 {plan.weeks}주</small>
        <h2 tabIndex={-1}>{adjust?'다음 계획 조정':'수행 기록'}</h2></div>
      <button aria-label="수행 기록 닫기" type="button" onClick={dismiss}><X size={21}/></button>
    </header>
    <div className="performance-grant" hidden={allowed}>
      <p>이 확정본의 계획과 실제 수행을 비교합니다. 기록은 회원용 계획서에 표시되지 않습니다.</p>
      <label><input type="checkbox" checked={allowed} onChange={e=>allow(e.target.checked)}/>같은 회원이며 수행 기록을 비교할 권한이 있습니다</label>
    </div>
    {!allowed ? null : !session || !validDate(plan.startDate) || !Number.isInteger(plan.weeks) || plan.weeks<1 || plan.weeks>8 ?
      <p role="alert">확정본의 회차와 기간을 확인하세요.</p> : adjust ? <Adjustment key={today} {...{snapshot,today,records,pending,attempt}} back={()=>changePhase(false)} apply={apply}/> : <>
      <div className="performance-pick"><label>회차 선택
        <select aria-label="기록할 회차" value={index} onChange={e=>{
          if(!discard())return;
          setDirty(false);setEditing(false);pick(Number(e.target.value));setNote('');setError('');
        }}>
          {sessions.map((s,i)=><option key={s.id} value={i}>{i+1}회차 · {s.date}{records.some(r=>r.sessionId===s.id)?' · 기록함':''}</option>)}
        </select></label>
        <span>{records.length} / {sessions.length}회 기록</span>
      </div>
      {prior && !editing ? <div className="performance-summary">
        <p><b>{prior.performedOn}</b> · {prior.source==='reported'?'회원에게 들음':'직접 관찰'}</p>
        <p>계획대로 {prior.rows.filter(r=>r.state==='asPlanned').length}개 · 변경 {prior.rows.filter(r=>r.state==='changed').length}개</p>
        {prior.rows.filter(row=>row.state!=='asPlanned').map(row=>{
          const ex=session.exercises.find(e=>e.id===row.exerciseId)!;
          return <div key={ex.id}><b>{ex.name}</b> · {row.dose?plannedText(ex)+' → '+doseLabel(row.dose):states[row.state]}</div>;
        })}
        {latest && <button type="button" onClick={()=>{setEditing(true);setNote('');}}>기록 수정</button>}
      </div> : <RecordForm key={session.id+'-'+Number(!!prior)} {...{snapshot,session,prior,today,latest,pending,dirty}}
        changed={()=>{setDirty(true);setNote('');setError('');}}
        commit={entry=>attempt(()=>{
          record(session.id,entry);
          setEditing(false);setDirty(false);setNote(entry?'작업에 반영했습니다. 기기에 보관하려면 작업을 저장하세요.':'수행 기록을 지웠습니다.');
        })}/>}
      {note && <p role="status">{note}</p>}
      {latest && records.length>0 && !dirty && (blocked?<p>{blocked}</p>:
        <footer><button type="button" className="primary" disabled={pending} onClick={()=>changePhase(true)}>다음 계획 조정 <ArrowRight size={17}/></button></footer>)}
    </>}
    {error && <p tabIndex={-1} role="alert">{error}</p>}
  </dialog>;
}

function RecordForm({snapshot,session,prior,today,latest,pending,dirty,changed,commit}:{
  snapshot:FinalizedPlan;session:Session;prior?:PerformanceEntry;today:string;latest:boolean;
  pending:boolean;dirty:boolean;changed:()=>void;commit:(entry?:PerformanceEntry)=>void;
}){
  const [rows,setRows]=useState<ActualRow[]>(prior?.rows??[]);
  const [source,setSource]=useState<PerformanceEntry['source']|''>(prior?.source??'');
  const approved=confirmationTime(snapshot.confirmedAt);
  const first=approved && seoulDate(approved)>snapshot.plan.startDate?seoulDate(approved):snapshot.plan.startDate;
  const end=addDays(snapshot.plan.startDate,snapshot.plan.weeks*7-1);
  const [day,setDay]=useState(prior?.performedOn??(session.date>=first && session.date<=today?session.date:''));
  function update(row:ActualRow){
    changed();
    setRows(old=>[...old.filter(r=>r.exerciseId!==row.exerciseId),row]);
  }
  if(!latest && !prior)return <p>이 회차에 기록한 내용이 없습니다. 새 기록은 최신 확정본에서 입력하세요.</p>;
  const missing=session.exercises.length-rows.length;
  return <>
    <div className="performance-meta">
      <label>실제 수행일<input type="date" disabled={!latest} value={day} min={first} max={end<today?end:today}
        onChange={e=>{changed();setDay(e.target.value);}}/></label>
      <label>기록 출처<select aria-label="기록 출처" disabled={!latest} value={source} onChange={e=>{changed();setSource(e.target.value as typeof source);}}>
        <option value="" disabled>출처 선택</option><option value="reported">회원에게 들음</option><option value="observed">직접 관찰</option>
      </select></label>
    </div>
    {latest && missing>0 && <div className="performance-tools">
      <span>미확인 {missing}개</span>
      <button type="button" onClick={()=>{
        changed();setRows(session.exercises.map(ex=>rows.find(r=>r.exerciseId===ex.id)??{exerciseId:ex.id,state:'asPlanned'}));
      }}>{rows.length?'나머지는 계획대로':'모두 계획대로'}</button>
    </div>}
    {session.exercises.map(ex=>{
      const row=rows.find(r=>r.exerciseId===ex.id);
      const dose=editableDose(ex);
      return <div className="performance-row" key={ex.id}>
        <div><b>{ex.name}</b><small>{plannedText(ex)}</small></div>
        {latest?<select aria-label={ex.name+' 수행 상태'} value={row?.state??''} onChange={e=>{
          const state=e.target.value as ActualRow['state'];
          update(state==='changed'?{exerciseId:ex.id,state,dose}:{exerciseId:ex.id,state});
        }}>
          <option disabled value="">상태 선택</option>
          {Object.entries(states).map(([id,name])=>id==='changed' && !dose?null:<option key={id} value={id}>{name}</option>)}
        </select>:row && <span>{row.dose?doseLabel(row.dose):states[row.state]}</span>}
        {latest && row?.dose && <DoseFields name={ex.name} value={row.dose} change={dose=>update({...row,dose})}/>}
      </div>;
    })}
    {latest && (dirty || !prior) && <footer>
      <button type="button" disabled={pending || !source} className="primary" onClick={()=>{
        if(!source)return;
        commit({finalId:snapshot.id,sessionId:session.id,source,performedOn:day,rows});
      }}>기록 반영</button>
    </footer>}
    {latest && prior && <button type="button" className="performance-delete" disabled={pending}
      onClick={()=>{if(window.confirm('이 회차의 수행 기록을 지울까요?'))commit();}}>이 회차 기록 삭제</button>}
  </>;
}

function Adjustment({snapshot,records,today,pending,back,apply,attempt}:{
  snapshot:FinalizedPlan;records:PerformanceEntry[];today:string;pending:boolean;back:()=>void;
  apply:Props['apply'];attempt:(task:()=>void)=>void;
}){
  const {plan}=snapshot;
  const [start,setStart]=useState(()=>defaultStart(plan,today));
  const [selected,select]=useState<number[]>([]);
  const [checked,setChecked]=useState(false);
  const problem=performanceProblem(records,[{snapshot}],today);
  if(problem)return <><p role="alert">{problem}</p><button type="button" onClick={back}>기록으로</button></>;
  const {changes,reason,skipped,stopped}=comparePerformance(snapshot,records,today);
  const chosen=changes.filter((c,i)=>c.selectable && selected.includes(i));
  return <>
    <p>{records.length}회 기록 · 미기록 {plan.sessions.length-records.length}회</p>
    {skipped.length>0 && <p>하지 않음 · {skipped.join(', ')}</p>}
    {stopped.length>0 && <p>중단 · {stopped.join(', ')}</p>}
    {reason?<p role="alert">{reason}</p>:<>
      <label>다음 계획 시작일<input type="date" min={earliestStart(plan,today)} value={start}
        onChange={e=>{setStart(e.target.value);setChecked(false);}}/></label>
      <p>{changes.some(c=>c.selectable)?'실제 분량을 반영할 운동을 고르세요. 선택하지 않은 운동은 기존 분량을 유지합니다.':'기존 운동과 분량을 유지합니다.'}</p>
      {changes.map((c,i)=><label className="performance-change" key={i}>
        {c.selectable && <input type="checkbox" aria-label={c.name+' 조정 반영'} checked={selected.includes(i)}
          onChange={e=>{select(e.target.checked?[...selected,i]:selected.filter(n=>n!==i));setChecked(false);}}/>}
        <span><b>{c.name}</b><small>{c.performedOn} 수행{validDate(start) && ' → '+addDays(start,daysBetween(plan.startDate,c.date))+' 계획'}</small>
          계획 {doseLabel(c.planned)} → 실제 {doseLabel(c.actual)}
          <small>{!c.selectable?c.reason:selected.includes(i)?'실제 분량 반영':'기존 분량 유지'}</small>
        </span>
      </label>)}
      {plan.origin==='imported' && <p>가져온 계획은 새 일정과 원문을 다시 대조해야 합니다.</p>}
      <p>{snapshot.member.health.value} · {snapshot.member.restrictions.value || '기록된 제한 없음'}</p>
      <label className="performance-ack"><input type="checkbox" checked={checked}
        onChange={e=>setChecked(e.target.checked)}/>현재 건강 상태와 운동 제한을 다시 확인했습니다</label>
    </>}
    <footer>
      <button type="button" onClick={back}>기록으로</button>
      {!reason && <button className="primary" type="button" disabled={!checked || pending}
        onClick={()=>attempt(()=>apply(nextPeriod(snapshot,records,today,start,chosen),chosen.length))}>다음 계획 초안 만들기</button>}
    </footer>
  </>;
}
