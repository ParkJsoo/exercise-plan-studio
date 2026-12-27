import { confirmationTime, daysBetween, seoulDate, validDate } from './dates';
import { everyday, movementName } from './everyday';
import { compactChoice, exerciseAliases } from './exerciseNames';
import { CARDS } from './plan/catalog';
import { kindConflict } from './plan/timing';
import type { Exercise, FinalizedPlan } from './plan/types';
import { sideOf } from './sideMovement';

export type ActualDose={sets:number;reps:number;restSeconds:number}|{minutes:number};
export type ActualRow={
  exerciseId:string; state:'asPlanned'|'changed'|'skipped'|'stopped'; dose?:ActualDose;
};
export type PerformanceEntry={
  finalId:string; sessionId:string; performedOn:string; source:'reported'|'observed'; rows:ActualRow[];
};

function validDose(dose:ActualDose){
  if(!dose || typeof dose!=='object' || Array.isArray(dose))return false;
  if('minutes' in dose)return Object.keys(dose).length===1 && Number.isFinite(dose.minutes) &&
    dose.minutes>0 && dose.minutes*60<=Number.MAX_SAFE_INTEGER;
  const {sets,reps,restSeconds}=dose;
  return Object.keys(dose).length===3 && Number.isSafeInteger(sets) && sets>0 &&
    Number.isSafeInteger(reps) && reps>0 && Number.isSafeInteger(restSeconds) && restSeconds>=0 &&
    Number.isSafeInteger(sets*reps) && Number.isSafeInteger((sets-1)*restSeconds);
}

// Only a complete, single-unit prescription can be compared to an edited
// amount. The returned values do not constitute a performance report.
export function editableDose(ex:Exercise):ActualDose|undefined{
  if(ex.sideDose || ex.blockMinutes!=null || ex.orderId!=null || ex.startBinding ||
      sideOf(ex) || everyday(ex.cardId,ex.name) || kindConflict(ex))return;
  const {sets,reps,restSeconds,minutes}=ex;
  if(ex.kind==='resistance' && minutes==null && sets!=null && reps!=null && restSeconds!=null){
    const dose={sets,reps,restSeconds};
    if(validDose(dose))return dose;
  }
  if(ex.kind==='aerobic' && sets==null && reps==null && restSeconds===0 && minutes!=null && validDose({minutes}))
    return {minutes};
}

function doseProblem(row:ActualRow,ex:Exercise){
  if(row.state!=='changed'){
    if(!['asPlanned','skipped','stopped'].includes(row.state) || row.dose!==undefined)
      return '운동별 수행 상태를 선택하고 분량은 변경한 운동에만 입력하세요.';
    return;
  }
  const original=editableDose(ex), actual=row.dose;
  if(!original)return '이 운동은 분량 변경을 기록할 수 없습니다. 확정한 운동 조건을 확인하세요.';
  if(!actual || !validDose(actual) || ('minutes' in original)!==('minutes' in actual))
    return 'minutes' in original?'실제 유산소 시간을 분 단위의 양수로 입력하세요.':
      '실제 세트·반복은 양의 정수, 휴식은 0초 이상의 정수로 입력하세요.';
  if('minutes' in original ? 'minutes' in actual && actual.minutes===original.minutes :
      'sets' in actual && actual.sets===original.sets && actual.reps===original.reps && actual.restSeconds===original.restSeconds)
    return '확정 분량과 같습니다. 실제 분량을 확인하거나 계획대로 수행한 상태를 선택하세요.';
}

function movementKeys(ex:Exercise){
  const name=compactChoice(movementName(ex.name));
  const keys=['name:'+name];
  if(ex.cardId && ex.cardId!=='custom')keys.push('card:'+ex.cardId);
  for(const card of CARDS){
    if(card.kind!=='mobility' && exerciseAliases(card).includes(name))keys.push('card:'+card.id);
  }
  return keys;
}

export function performanceProblem(entries:PerformanceEntry[],finals:{snapshot:FinalizedPlan}[],today=seoulDate()):string|undefined{
  if(!Array.isArray(entries))return '수행 기록의 형식을 확인하세요.';
  const recorded=new Set<string>();
  const byDate=new Map<string,Set<string>>();
  for(const entry of entries){
    if(!entry || !['reported','observed'].includes(entry.source))return '실제 수행을 확인한 출처를 선택하세요.';
    const matched=finals.filter(f=>f.snapshot.id===entry.finalId);
    if(matched.length!==1 || !entry.finalId.trim())return '수행 기록에 해당하는 확정본을 확인하세요.';
    const {confirmedAt,confirmedBy,plan,review}=matched[0].snapshot;
    if(!confirmedBy.trim() || review.findings.some(f=>f.blocking))
      return '수행 기록의 기준이 되는 확정본의 확인자와 검토 결과를 확인하세요.';
    const sessions=plan.sessions.filter(s=>s.id===entry.sessionId);
    if(sessions.length!==1 || !entry.sessionId.trim())return '확정본에서 수행한 회차를 확인하세요.';
    const session=sessions[0], key=JSON.stringify([entry.finalId,entry.sessionId]);
    if(recorded.has(key))return '이 확정본의 같은 회차에 수행 기록이 이미 있습니다.';
    recorded.add(key);
    const {performedOn,rows}=entry;
    const approved=confirmationTime(confirmedAt);
    if(!approved || !validDate(today) || !validDate(performedOn) || performedOn<seoulDate(approved) || performedOn>today)
      return '수행일은 확정일부터 오늘까지의 실제 날짜로 입력하세요.';
    if(!validDate(plan.startDate) || !Number.isInteger(plan.weeks) || plan.weeks<1 || plan.weeks>8 ||
        [session.date,performedOn].some(date=>!validDate(date) || date<plan.startDate || daysBetween(plan.startDate,date)>=plan.weeks*7))
      return '수행일과 회차 날짜는 해당 확정본의 계획 기간 안에 있어야 합니다.';
    const exercises=new Map(session.exercises.map(ex=>[ex.id,ex]));
    if(!Array.isArray(rows) || !rows.length || rows.length!==session.exercises.length || rows.length!==exercises.size)
      return '회차에 있는 모든 운동의 수행 상태를 한 번씩 기록하세요.';
    const prior=byDate.get(performedOn)??new Set<string>();
    const current=new Set<string>();
    for(const row of rows){
      const ex=row && exercises.get(row.exerciseId);
      if(!ex || !ex.id.trim())return '회차의 운동과 기록이 다르거나 같은 운동 행이 중복되었습니다.';
      exercises.delete(row.exerciseId);
      const problem=doseProblem(row,ex);
      if(problem)return problem;
      if(ex.kind==='mobility' || row.state==='skipped')continue;
      for(const movement of movementKeys(ex)){
        if(prior.has(movement))return '같은 날 다른 회차 또는 확정본에 같은 운동 기록이 있습니다.';
        current.add(movement);
      }
    }
    for(const movement of current)prior.add(movement);
    byDate.set(performedOn,prior);
  }
}
