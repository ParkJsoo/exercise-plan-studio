import { addDays, daysBetween, validDate } from './dates';
import { createEntryId } from './entryId';
import { makeExercise } from './plan/catalog';
import { standardProgression } from './plan/edit';
import type { FinalizedPlan, Plan, Session } from './plan/types';
import { editableDose, performanceProblem, type ActualDose, type PerformanceEntry } from './performance';

export function doseLabel(dose:ActualDose) {
  return 'minutes' in dose ? dose.minutes+'분' :
    dose.sets+'세트 × '+dose.reps+'회 · 휴식 '+dose.restSeconds+'초';
}

export function earliestStart(plan:Plan,today:string) {
  const end=addDays(plan.startDate,7*plan.weeks);
  return end<today?today:end;
}

export function defaultStart(plan:Plan,today:string) {
  // Keep the original weekdays if the last period has already ended.
  return addDays(plan.startDate,7*Math.max(plan.weeks,Math.ceil(daysBetween(plan.startDate,today)/7)));
}

export type DoseChange={
  sessionId:string;exerciseId:string;name:string;date:string;performedOn:string;
  planned:ActualDose;actual:ActualDose;selectable:boolean;reason:string;
};

function canUse(before:ActualDose,after:ActualDose) {
  if('minutes' in before)return 'minutes' in after && after.minutes<before.minutes;
  return 'sets' in after && after.sets<=before.sets && after.reps<=before.reps &&
    after.restSeconds>=before.restSeconds;
}

// Do not change just the numeric fields when separate instructions may specify a dose.
function independentDose(plan:Plan,session:Session){
  if(!standardProgression(plan) || !/^(?:\d+주 · \d+회|\d+회차|첫 회차|둘째 회차|)$/.test(session.title))return false;
  return session.exercises.every(ex=>{
    if(ex.sourceQuote.trim() || ex.cardId==='custom')return false;
    const base=makeExercise(ex.cardId,ex.tools);
    return ex.name===base.name && ex.purpose===base.purpose && ex.instructions===base.instructions &&
      ex.adjustment===base.adjustment && ex.load===base.load && ex.intensity===base.intensity;
  });
}

// A record belongs to one occurrence. Never extrapolate one set, load or
// recovery response to another date, even if the exercise name matches.
export function comparePerformance(snapshot:FinalizedPlan,records:PerformanceEntry[],today:string) {
  const {plan,member}=snapshot;
  const invalid=performanceProblem(records,[{snapshot}],today);
  if(invalid)throw Error(invalid);
  const changes:DoseChange[]=[];
  let last='';
  const skipped:string[]=[],stopped:string[]=[];
  for(const entry of records){
    const session=plan.sessions.find(s=>s.id===entry.sessionId)!;
    for(const row of entry.rows){
      const ex=session.exercises.find(e=>e.id===row.exerciseId)!;
      if(row.state==='stopped'){stopped.push(ex.name);continue;}
      if(row.state==='skipped'){skipped.push(ex.name);continue;}
      if(ex.kind!=='mobility' && entry.performedOn>last)last=entry.performedOn;
      if(row.state!=='changed' || !row.dose)continue;
      const planned=editableDose(ex)!;
      const reason=daysBetween(entry.performedOn,today)>28?'28일이 지난 기록 · 기존 분량 유지':
        !independentDose(plan,session)?'별도 지시와 분량을 함께 검토하세요. 기존 분량 유지':
        !canUse(planned,row.dose)?'증량·휴식 단축은 직접 검토하세요. 기존 분량 유지':'';
      changes.push({sessionId:session.id,exerciseId:ex.id,name:ex.name,date:session.date,
        performedOn:entry.performedOn,planned,actual:row.dose,selectable:!reason,reason});
    }
  }
  const reason=member.rehab || member.goal==='rehab' || plan.goal==='rehab' ?
    '재활 계획은 현재 허용 범위와 단계를 전문가가 확인한 후 직접 작성하세요.' :
    stopped.length ? '중단한 운동이 있습니다. 중단 이유와 현재 상태를 확인하고 직접 계획을 검토하세요.' :
    !last ? '실제로 수행한 주 운동을 한 가지 이상 기록하세요.' :
    daysBetween(last,today)>28 ? '마지막 수행이 28일보다 오래됐습니다. 최근 운동 여건을 확인하고 새 계획을 작성하세요.' :
    plan.sessions.some(s=>s.circuit) ? '순환 운동의 장소와 사용 시간을 직접 확인하고 계획을 작성하세요.' :
    plan.sessions.some(s=>s.exercises.some(e=>e.startBinding?.observed)) ?
      '이전 수행일에 연결된 시작량이 있습니다. 회원 정보에서 현재 기록을 대조하고 직접 계획을 작성하세요.' : '';
  return {changes,skipped,stopped,reason};
}

export function nextPeriod(snapshot:FinalizedPlan,records:PerformanceEntry[],today:string,start:string,chosen:DoseChange[]) {
  const {reason,changes}=comparePerformance(snapshot,records,today);
  if(reason)throw Error(reason);
  const {plan}=snapshot;
  if(!validDate(start) || start<earliestStart(plan,today))throw Error('현재 기간이 끝난 뒤의 시작일을 선택하세요.');
  const shift=daysBetween(plan.startDate,start);
  const next=structuredClone(plan);
  next.startDate=start;
  next.checkpoint=addDays(plan.checkpoint,shift);
  next.id=createEntryId();
  next.revision=1;
  if(next.origin==='imported'){
    next.sourceConfirmed=false;
    next.sourceComparedWithOrders=false;
  }
  const stale=()=>new Error('수행 기록이 달라졌습니다. 조정할 분량을 다시 선택하세요.');
  for(const change of chosen){
    const index=changes.findIndex(c=>c.selectable && c.sessionId===change.sessionId &&
      c.exerciseId===change.exerciseId && c.performedOn===change.performedOn &&
      doseLabel(c.planned)===doseLabel(change.planned) && doseLabel(c.actual)===doseLabel(change.actual));
    if(index<0)throw stale();
    const [current]=changes.splice(index,1);
    const ex=next.sessions.find(s=>s.id===current.sessionId)?.exercises.find(e=>e.id===current.exerciseId);
    if(!ex)throw stale();
    Object.assign(ex,current.actual);
  }
  for(const s of next.sessions){
    s.date=addDays(s.date,shift);
    s.id=createEntryId();
    for(const ex of s.exercises)ex.id=createEntryId();
  }
  if(!validDate(next.checkpoint) || next.sessions.some(s=>!validDate(s.date)))throw Error('계획 기간이 날짜 범위를 넘었습니다.');
  return next;
}
