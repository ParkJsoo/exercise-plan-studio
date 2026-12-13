import { CARDS, daysBetween, confirmedRecentSessions, confirmedTraining, factReady, seoulDate, type Member, type Plan } from './model';
import { matchesRecord, recordProblem, sameAmount, type Dose, type ResistanceRecord } from './resistanceDose';
import { validWeekdays, weekPatterns } from './weekdays';
import { validDate } from './dates';
import { normalizedExerciseName } from './sessionEquipment';

export type TrainingResponse = {
  rpe:number|null; targetRpe:number|null;
  rir:number|null; targetRir:number|null;
  fatigue:'unknown'|'usual'|'high';
  pain:'unknown'|'none'|'stable'|'better'|'new'|'worse';
  recovery:'unknown'|'ready'|'partial'|'not_ready';
  sameLoad:boolean; completed:boolean;
  checkedOn:string; priorOn:string;
};
export const emptyResponse=():TrainingResponse=>({
  rpe:null,targetRpe:null,rir:null,targetRir:null,fatigue:'unknown',pain:'unknown',
  recovery:'unknown',sameLoad:false,completed:false,checkedOn:'',priorOn:'',
});
export type ResponseProposal={
  kind:'hold'|'check'|'reduce'|'maintain'|'increase';
  reason:string; dose?:Dose;
};
const check=(reason:string):ResponseProposal=>({kind:'check',reason});
const hold=(reason:string):ResponseProposal=>({kind:'hold',reason});
export function hasResponse(row:ResistanceRecord) {
  const r=row.response;
  return r && Object.entries(emptyResponse()).some(([k,v])=>r[k as keyof TrainingResponse]!==v);
}

function symptomHold(r:TrainingResponse) {
  if (r.pain==='new' || r.pain==='worse')
    return hold('통증이 새로 생겼거나 악화됐습니다. 해당 동작을 멈추고 증상과 허용 범위를 다시 확인하세요.');
  if (r.recovery==='partial') return hold('일부만 회복됐습니다. 다음 운동 전 회복을 다시 확인하세요.');
  if (r.recovery==='not_ready') return hold('아직 회복되지 않았습니다. 해당 동작을 다시 할 수 있는지 확인하세요.');
}

// Product choices for a professional to compare, not estimates of tolerance.
// Use the recorded set scale and personal target, never convert RIR into RPE.
export function responseProposal(member:Member,row:ResistanceRecord,period?:Pick<Plan,'startDate'|'weeks'>):ResponseProposal {
  const r=row.response;
  if (!r || !hasResponse(row)) return check('수행 후 반응을 입력하세요.');
  const stop=currentSymptoms(member,row);
  if (stop) return stop;
  if (row.agreementOnly || member.rehab || member.goal==='rehab' || !(member.age && member.age>=18))
    return check('일반 성인의 실제 저항운동 수행 기록에서만 비교합니다.');
  const problem=recordProblem(member,{...row,start:null});
  if (problem) return check(problem);
  if (!validDate(r.checkedOn) || r.checkedOn<=row.performedOn || r.checkedOn>seoulDate())
    return check('회복 확인일은 수행 다음 날부터 오늘 사이로 입력하세요.');
  if (r.priorOn && (!validDate(r.priorOn) || r.priorOn>=row.performedOn))
    return check('직전 비교일은 이번 수행일보다 앞선 다른 날짜여야 합니다.');
  if (r.checkedOn>member.information.confirmedAt)
    return check('기본 정보 확인일이 회복 확인일보다 이릅니다. 확인일을 대조하세요.');
  if (!r.sameLoad) return check('같은 부하·방법으로 비교할 수 있는지 확인하세요.');
  if (!r.completed) return check('목표 분량과 자세 유지 여부를 확인하세요. 미완료 기록은 그대로 적용하지 않습니다.');
  if (r.pain==='unknown' || r.fatigue==='unknown' || r.recovery==='unknown')
    return check('통증 변화·피로·회복 상태를 모두 확인하세요.');
  if ([r.rpe,r.targetRpe].some(n=>n!=null && (!Number.isFinite(n) || n<0 || n>10)) ||
      [r.rir,r.targetRir].some(n=>n!=null && (!Number.isSafeInteger(n) || n<0)))
    return check('세트 노력도는 0~10, 반복 여유는 0 이상 정수로 대조하세요.');
  if ((r.rpe==null)!==(r.targetRpe==null) || (r.rir==null)!==(r.targetRir==null) ||
      (r.rpe==null && r.rir==null))
    return check('노력도 또는 반복 여유를 같은 척도의 개인 목표와 함께 입력하세요.');
  if (r.rpe===0) return check('세트 노력도 0을 보고했습니다. 수행한 세트와 척도를 다시 확인하세요.');
  const effort=r.rpe==null?0:r.rpe-r.targetRpe!;
  const reserve=r.rir==null?0:r.targetRir!-r.rir;
  if (effort*reserve<0 || (r.rir===0 && effort<0) || (r.rpe===10 && reserve<0))
    return check('노력도와 반복 여유의 방향이 다릅니다. 마지막 세트와 목표 척도를 대조하세요.');
  const actual=row.observed;
  const cap=member.trainingProfile?.maxResistanceSets;
  if (cap!=null && (!Number.isSafeInteger(cap) || cap<1 || cap>20))
    return check('운동당 세트 상한을 1~20 사이 정수로 확인하세요.');
  const recent=confirmedRecentSessions(member);
  const days=Math.min(member.daysPerWeek??7,member.availableWeekdays?.length??7,
    member.preferredDaysPerWeek??recent??7);
  const singlePurpose=member.trainingProfile?.familiarOnly && new Set(CARDS.filter(c=>
    member.trainingProfile?.familiarResistanceIds.includes(c.id)).map(c=>c.purpose)).size===1;
  const available=member.availableWeekdays;
  const offsets=period && validDate(period.startDate) && Number.isInteger(days) && days>0 && days<=7 &&
    (available==null || validWeekdays(available)) ? weekPatterns(period.startDate,available,days)[0] : undefined;
  const adjacent=offsets ? offsets.some((d,i)=>offsets[i+1]===d+1 ||
      (period!.weeks>1 && d===offsets[0]+6)) :
    days>3 || (available && available.length===days && available.some(d=>available.includes(d%7+1)));
  const moreDays=recent!=null && days>recent;
  const repeated=singlePurpose && adjacent;
  const dose={sets:Math.min(actual.sets!,cap??Infinity,moreDays||repeated?1:Infinity),
    reps:actual.reps!,restSeconds:actual.restSeconds!};
  const reasons:string[]=[];
  if (dose.sets<actual.sets!) reasons.push(moreDays?'최근보다 잦은 운동일':repeated?'연속일에 같은 목적 반복':'운동당 세트 상한');
  if (effort>0 || reserve>0 || r.rir===0 || r.rpe===10) {
    if (dose.reps<=1) return hold('반복을 더 낮출 수 없습니다. 부하와 동작을 직접 재평가하세요.');
    dose.reps--;
    reasons.push(r.rir===0?(r.targetRir===0?'목표와 같은 여유 0회 · 실패 지점 반복을 피하는 안':'목표보다 적은 반복 여유 0회'):reserve>0?'목표보다 적은 반복 여유':effort>0?'목표보다 높은 노력도':'최대 노력 보고');
  }
  if (r.fatigue==='high') {
    if (!reasons.length) {
      if (dose.sets>1) dose.sets--;
      else if (dose.reps>1) dose.reps--;
      else return hold('피로가 높고 분량을 더 줄일 수 없습니다. 다음 수행 조건을 재확인하세요.');
    }
    reasons.push('평소보다 큰 피로');
  }
  if (reasons.length) return {kind:'reduce',dose,reason:reasons.join(' · ')};
  const margin=(r.rpe==null || effort<0) && (r.rir==null || reserve<0);
  const cleared=factReady(member.health,true) && member.restrictions.status==='not_applicable' &&
    !member.restrictions.value.trim() && factReady(member.restrictions,true);
  if (margin && dose.reps===1)
    return {kind:'maintain',dose,reason:'한 번 더 하면 반복량이 두 배가 됩니다. 직접 조건을 재평가하세요.'};
  if (margin && r.priorOn && r.pain==='none' && cleared && !moreDays && !repeated &&
      recent!=null && recent>0 && Number.isSafeInteger(dose.reps+1))
    return {kind:'increase',dose:{...dose,reps:dose.reps+1},reason:'다른 두 날짜에 목표보다 여유가 있었습니다. 부하·세트·휴식을 유지하고 세트당 1회만 늘리는 안입니다.'};
  return {kind:'maintain',dose,reason:r.pain!=='none'?'기존 통증이 있습니다. 증상과 허용 범위를 따로 검토하세요.':
    !margin?'목표와 대조해 분량을 유지합니다.':!r.priorOn?'한 번의 수행만 확인해 분량을 유지합니다.':
    '운동일·최근 빈도와 건강 제한을 확인하세요. 증량을 제안하지 않습니다.'};
}

// Text can trigger reconciliation, never clear symptoms or assign a dose.
function currentSymptoms(member:Member,row:ResistanceRecord) {
  const reported=symptomHold(row.response!);
  if (reported) return reported;
  if (member.health.confirmedAt<row.response!.checkedOn) return;
  const card=CARDS.find(c=>c.id===row.cardId);
  for (const sentence of member.health.value.normalize('NFC').split(/[.!?。;,，\n]/)) {
    const text=sentence.replace(/\s/g,'');
    // Reconcile each mention separately. A negative or a contingency in one
    // clause must not cancel a later report in the same sentence.
    for (const match of text.matchAll(/통증/g)) {
      const subject=text.slice(0,match.index);
      const names=CARDS.filter(c=>subject.includes(compactName(c.name)));
      if (card && names.length && !names.some(c=>c.id===card.id)) continue;
      const rest=text.slice(match.index!+2).split('통증')[0];
      const signal=rest.replace(/^(?:은|이|도|을)?(?:다시|새롭게|새로이?|이전보다|전보다|평소보다|더)*/,'');
      if (/^(?:없|전혀없)/.test(signal)) continue;
      const change=signal.match(/^(?:악화|심해|증가|생|발생|나타|시작|재발|심하|지속|있|느껴|느끼|느꼈)/);
      const fresh=/^(?:은|이|도|을)?새로/.test(rest) || /(?:새로운|새로생긴|새로|새|악화된)$/.test(subject);
      if (!change && !fresh) continue;
      if (!fresh && /^(?:있음|있다|지속|지속됨|지속된다)$/.test(signal) && (row.response?.pain==='stable' || row.response?.pain==='better')) continue;
      const tail=signal.slice(change?.[0].length??0);
      const negative=/^(?:은|는|이|가|소견|짐|기지|지지|되지|하지|되지도|된적|된일|되지는|나지|지진|지)?(?:없|않)/;
      const condition=/^(?:시(?!작)|지면|기면|되면|하면|나면|으면|을경우|날경우|질경우|길경우|할경우|될경우|여부확인)/;
      if (negative.test(tail) || condition.test(tail) || (change?.[0]==='느끼' && tail.startsWith('면'))) continue;
      return hold('건강 확인에 통증 변화가 기록돼 있습니다. 현재 증상과 수행 반응을 다시 대조하세요.');
    }
  }
}

const compactName=(name:string)=>normalizedExerciseName(name).replace(/ /g,'');
function sameMovementName(name:string,card:{name:string;equipment:string}) {
  const label=compactName(name).normalize('NFKC');
  const movement=compactName(card.name);
  return label===movement || label===movement+'('+compactName(card.equipment)+')';
}
export function responseHold(member:Member,cardId:string,name:string) {
  for (const row of member.trainingProfile?.resistanceRecords??[]) {
    if (!hasResponse(row)) continue;
    const card=CARDS.find(c=>c.id===row.cardId);
    if (card && (cardId===row.cardId || sameMovementName(name,card))) {
      const stop=currentSymptoms(member,row);
      if (stop) return stop.reason;
    }
  }
}

type ResponseIssue={status:'unknown'|'conflict';detail:string;cardId:string};
export function responseIssues(member:Member,plan:Plan):ResponseIssue[] {
  const problems:ResponseIssue[]=[];
  const rehab=member.rehab || member.goal==='rehab' || plan.goal==='rehab';
  for (const row of member.trainingProfile?.resistanceRecords??[]) {
    if (!hasResponse(row)) continue;
    const r=row.response!;
    const card=CARDS.find(c=>c.id===row.cardId);
    if (!card) continue;
    const issue=(status:ResponseIssue['status'],text:string)=>{
      problems.push({status,cardId:row.cardId,detail:card.name+' · '+text});
    };
    const stop=currentSymptoms(member,row);
    const sameName=(name:string)=>sameMovementName(name,card);
    const present=plan.sessions.some(s=>s.exercises.some(e=>e.cardId===row.cardId || sameName(e.name)));
    if (stop && present) {issue('conflict',stop.reason);continue;}
    if (rehab || !present) continue;
    const proposal=responseProposal(member,row,plan);
    for (const s of plan.sessions) {
      const matches=s.exercises.filter(ex=>matchesRecord(row,s,sameName(ex.name)?{...ex,name:card.name}:ex));
      if (!matches.length) continue;
      if (!confirmedTraining(member) || r.checkedOn>member.information.confirmedAt || r.checkedOn>plan.startDate || r.checkedOn>s.date) {
        issue('unknown','회복 확인일과 기본 정보 확인일, 계획 시작일 순서를 대조하고 기본 정보를 다시 확인하세요.');
      } else if (!proposal.dose) issue(proposal.kind==='hold'?'conflict':'unknown',proposal.reason);
      else if (!row.start) issue('unknown','수행 반응과 제안을 대조하고 이번 시작량을 선택하세요.');
      else {
        const fits=(d:Dose,limit:Dose)=>d.sets!<=limit.sets! && d.reps!<=limit.reps! && d.restSeconds!>=limit.restSeconds!;
        const start=row.start;
        const recent=confirmedRecentSessions(member);
        const index=Math.floor(daysBetween(plan.startDate,s.date)/7);
        const moreDays=recent!=null && plan.sessions.filter(other=>
          Math.floor(daysBetween(plan.startDate,other.date)/7)===index).length>recent;
        const adjacent=plan.sessions.some(other=>other!==s && Math.abs(daysBetween(s.date,other.date))<=1 &&
          other.exercises.some(e=>e.purpose===card.purpose || e.cardId===card.id || sameName(e.name)));
        if ((moreDays || adjacent) && (start.sets!>1 || start.reps!>row.observed.reps!))
          issue('conflict',s.date+' · 최근보다 많아진 회차나 인접일의 같은 운동 목적을 확인하세요. 간격을 조정하거나 한 세트 이내로 반복을 늘리지 않는 시작량을 정하세요.');
        else if (!fits(start,proposal.dose)) issue('conflict','선택한 시작량이 반응에 따른 제안보다 많거나 휴식이 짧습니다. 시작량과 합의를 다시 대조하세요.');
        else if (matches.length>1 || !sameAmount(matches[0],start)) issue('conflict',s.date+' · 해당 동작의 세트·반복·휴식 또는 중복을 선택한 시작량과 대조하세요.');
        else continue;
      }
      break;
    }
  }
  return problems;
}

export function totalRepetitions(items:Pick<Dose,'sets'|'reps'>[]) {
  let sum=0;
  for(const {sets,reps} of items){
    if (!sets || !reps || !Number.isSafeInteger(sets) || !Number.isSafeInteger(reps) || sets<1 || reps<1) return null;
    sum+=sets*reps;
    if (!Number.isSafeInteger(sum)) return null;
  }
  return sum || null;
}
