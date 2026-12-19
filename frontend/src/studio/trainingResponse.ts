import { currentPriorMatch, priorDateIssue, verifiedPriorOn, type priorMatch } from './priorPerformance';
import { daysBetween, seoulDate } from './dates';
import { CARDS } from './plan/catalog';
import { domeMentions } from './facility';
import {
  confirmedRecentSessions, confirmedResistanceDays, confirmedTraining, factReady, resistanceFrequency,
  resistanceHistoryIssue,
} from './plan/member';
import type { Member, Plan } from './plan/types';
import { matchesMovementRestriction, sameMovementName, matchesRecord, recordProblem, sameAmount, type Dose, type ResistanceRecord } from './resistanceDose';
import { validWeekdays, weekPatterns } from './weekdays';
import { validDate } from './dates';
import { normalizedExerciseName } from './sessionEquipment';
import { responseEligibility } from './responseEligibility';
import { sharedPurpose } from './recoveryPurpose';

export type TrainingResponse = {
  rpe:number|null; targetRpe:number|null;
  rir:number|null; targetRir:number|null;
  fatigue:'unknown'|'usual'|'high';
  pain:'unknown'|'none'|'stable'|'better'|'new'|'worse';
  recovery:'unknown'|'ready'|'partial'|'not_ready';
  sameLoad:boolean; completed:boolean;
  checkedOn:string; priorOn:string; priorCheckedOn?:string; priorMatch?:ReturnType<typeof priorMatch>;
};
export const emptyResponse=():TrainingResponse=>({
  rpe:null,targetRpe:null,rir:null,targetRir:null,fatigue:'unknown',pain:'unknown',
  recovery:'unknown',sameLoad:false,completed:false,checkedOn:'',priorOn:'',
});
export type ResponseProposal={
  kind:'hold'|'check'|'reduce'|'maintain'|'increase';
  reason:string; dose?:Dose; reductionLimits?:Dose[];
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
  return compareResponse(member,row,period,true);
}

function compareResponse(member:Member,row:ResistanceRecord,period:Pick<Plan,'startDate'|'weeks'>|undefined,preview:boolean):ResponseProposal {
  const r=row.response;
  if (!r || !hasResponse(row)) return check('수행 후 반응을 입력하세요.');
  const stop=currentSymptoms(member,row);
  if (stop) return stop;
  if ((member.trainingProfile?.resistanceRecords??[]).filter(item=>item.cardId===row.cardId).length>1)
    return check('같은 운동의 수행 기록이 겹칩니다. 각 기록과 보류 사유를 대조한 뒤 하나만 남기세요.');
  if (row.agreementOnly || member.rehab || member.goal==='rehab' || !(member.age && member.age>=18))
    return check('일반 성인의 실제 저항운동 수행 기록에서만 비교합니다.');
  const problem=recordProblem(member,{...row,start:null});
  if (problem) return check(problem);
  if (!validDate(r.checkedOn) || r.checkedOn<=row.performedOn || r.checkedOn>seoulDate())
    return check('회복 확인일은 수행 다음 날부터 오늘 사이로 입력하세요.');
  const priorIssue=r.priorMatch?.finalId && r.priorOn && priorDateIssue(row.performedOn,r.priorOn);
  if (priorIssue) return check(priorIssue);
  const priorOn=verifiedPriorOn(row);
  if (r.checkedOn>member.information.confirmedAt)
    return check('기본 정보 확인일이 회복 확인일보다 이릅니다. 확인일을 대조하세요.');
  // Editorial review windows for this comparison, not recovery or detraining estimates.
  if (daysBetween(row.performedOn,r.checkedOn)>14)
    return check('수행일과 회복 확인일이 14일 넘게 떨어져 있습니다. 최근 수행과 그 뒤의 회복을 다시 확인하세요.');
  if (daysBetween(row.performedOn,member.information.confirmedAt)>28 ||
      (period && validDate(period.startDate) &&
       (period.startDate<r.checkedOn || daysBetween(r.checkedOn,period.startDate)>28)))
    return check('기본 정보 확인일·계획 시작일과 수행 반응 시점이 맞지 않습니다. 수행 기록과 회복을 다시 확인하세요.');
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
  const recent=confirmedRecentSessions(member), resistanceDays=confirmedResistanceDays(member);
  if ((member.recentSessions!=null || member.recentWeekEnd || member.recentResistanceDays!=null) && recent==null)
    return check('최근 7일 기준일과 운동 횟수를 기본 정보 확인일에 맞춰 대조하세요.');
  if (member.recentResistanceDays!=null && resistanceDays==null)
    return check('전체 운동 횟수와 근력운동 일수를 대조하세요.');
  const inWeek=(date:string)=>!!member.recentWeekEnd && daysBetween(date,member.recentWeekEnd)>=0 &&
    daysBetween(date,member.recentWeekEnd)<7;
  if ((resistanceDays===0 || recent===0) && [priorOn,row.performedOn].some(date=>date && inWeek(date)))
    return check('근력운동 0일과 같은 기간의 수행일이 겹칩니다. 단발 확인인지 운동일인지 대조하세요.');
  if ((recent===1 || resistanceDays===1) && priorOn && [priorOn,row.performedOn].every(date=>{
    const gap=daysBetween(date,member.recentWeekEnd!);
    return gap>=0 && gap<7;
  })) return check('최근 7일에 두 근력운동 수행일이 포함됩니다. 근력운동 일수와 직전 비교일을 대조하세요.');
  const timeline=resistanceHistoryIssue(member,period?.startDate);
  if (timeline) return check(timeline);
  const days=Math.min(member.daysPerWeek??7,member.availableWeekdays?.length??7,
    member.preferredDaysPerWeek??resistanceFrequency(member)??recent??7);
  const eligibility=preview ? responseEligibility(member,row,days,period) : undefined;
  if (typeof eligibility==='string') return check(eligibility);
  const singlePurpose=member.trainingProfile?.familiarOnly && new Set(CARDS.filter(c=>
    member.trainingProfile?.familiarResistanceIds.includes(c.id)).map(c=>c.purpose)).size===1;
  const available=member.availableWeekdays;
  const offsets=period && validDate(period.startDate) && Number.isInteger(days) && days>0 && days<=7 &&
    (available==null || validWeekdays(available)) ? weekPatterns(period.startDate,available,days)[0] : undefined;
  const adjacent=offsets ? offsets.some((d,i)=>offsets[i+1]===d+1 ||
      (period!.weeks>1 && d===offsets[0]+6)) :
    days>3 || (available && available.length===days && available.some(d=>available.includes(d%7+1)));
  const moreDays=(recent!=null && days>recent) || (resistanceDays!=null && days>resistanceDays);
  const repeated=((singlePurpose || eligibility?.singlePurpose) && adjacent) || !!eligibility?.adjacent;
  const dose={sets:Math.min(actual.sets!,cap??Infinity,moreDays||repeated?1:Infinity),
    reps:actual.reps!,restSeconds:actual.restSeconds!};
  const reasons:string[]=[];
  if (dose.sets<actual.sets!) reasons.push(moreDays?'최근보다 잦은 운동일':repeated?'연속일에 같은 목적 반복':'운동당 세트 상한');
  const excess=effort>0 || reserve>0 || r.rir===0 || r.rpe===10;
  const tired=r.fatigue==='high';
  if (excess) reasons.push(r.rir===0?'반복 여유 0회':reserve>0?'목표보다 적은 반복 여유':effort>0?'목표보다 높은 노력도':'최대 노력 보고');
  if (tired) reasons.push('평소보다 큰 피로');
  // A comparison step, not a prescribed percentage. Skip changes over a
  // fifth of observed repetitions when every set has the same rep count.
  const capped=dose.sets<actual.sets!;
  const reduceStep=excess || (tired && !capped);
  // Preview only guaranteed matches. An edited plan may have different slots.
  const slots=eligibility?.requiredSlots ?? 0;
  if (preview && (recent===1 || resistanceDays===1) && inWeek(row.performedOn) &&
      Number.isInteger(slots) && slots>1 && slots<=7) {
    const observed=totalRepetitions([actual]);
    if (!observed) return check('기록한 세트와 반복의 합계를 확인하세요.');
    const limit=Math.floor(observed/slots);
    const proposed=dose.reps-(reduceStep?1:0);
    if (proposed>limit) {
      const summary='최근 7일 한 회차의 총 '+observed+'회를 같은 조건의 주 '+slots+'회로 나누면 ';
      if (!limit) return check(summary+'매회 1회도 배정할 수 없습니다. 희망 횟수를 줄이고 다시 확인하세요.');
      return {
        kind:'check',reductionLimits:[{...dose,reps:limit}],
        reason:summary+'회차당 1세트, 최대 '+limit+'회입니다. 희망 횟수를 줄이거나 휴식을 유지하고 감량을 직접 합의하세요.',
      };
    }
  }
  if (reduceStep) {
    const limits:Dose[]=[];
    if (dose.reps>1) limits.push({...dose,reps:dose.reps-1});
    if (!excess && dose.sets>1) limits.push({...dose,sets:dose.sets-1});
    if (!limits.length) return hold('더 줄일 수 없습니다. 다음 운동 전 부하와 수행 조건을 다시 확인하세요.');
    // Preserve sets on ties. Only fatigue alone can be addressed by dropping a set.
    const bySet=!excess && dose.sets>dose.reps;
    const units=bySet?dose.sets:dose.reps;
    if (units<5) return {
      kind:'check', reductionLimits:limits,
      reason:reasons.join(' · ')+' · 한 단계만 바꿔도 회당 총반복이 20% 넘게 줄어듭니다. 부하와 목표를 재검토한 뒤 '+
        (excess?'세트당 반복을 줄여':'세트 또는 세트당 반복을 줄여')+' 직접 합의하세요.',
    };
    reasons.push(bySet?'반복을 유지하고 한 세트 줄입니다.':'세트당 1회 줄입니다.');
    return {kind:'reduce',dose:bySet?limits[limits.length-1]:limits[0],reductionLimits:limits,reason:reasons.join(' · ')};
  }
  if (capped) return {kind:'reduce',dose,reason:reasons.join(' · ')};
  const margin=(r.rpe==null || effort<0) && (r.rir==null || reserve<0);
  const cleared=member.health.confirmedAt>=r.checkedOn && member.restrictions.confirmedAt>=r.checkedOn &&
    factReady(member.health,true) && member.restrictions.status==='not_applicable' &&
    !member.restrictions.value.trim() && factReady(member.restrictions,true);
  if (margin && dose.reps<5)
    return {kind:'maintain',dose,reason:'세트당 1회를 더하면 회당 총반복이 20% 넘게 늘어납니다. 분량을 유지하고 부하를 다시 검토하세요.'};
  if (margin && ((r.rir!=null && r.rir<=1) || (r.rpe!=null && effort > -1 + 1e-12)))
    return {kind:'maintain',dose,reason:'반복 여유가 1회뿐이거나 목표와 노력도 차이가 1점 미만입니다. 여유를 다시 확인하세요.'};
  const compared=currentPriorMatch(member,row);
  if (margin && compared && r.pain==='none' && cleared && !moreDays && !repeated &&
      resistanceDays!=null && resistanceDays>0 && inWeek(row.performedOn) && Number.isSafeInteger(dose.reps+1))
    return {kind:'increase',dose:{...dose,reps:dose.reps+1},reason:'다른 두 날짜에 목표보다 여유가 있었습니다. 부하·세트·휴식을 유지하고 세트당 1회만 늘리는 안입니다.'};
  return {kind:'maintain',dose,reason:r.pain!=='none'?'기존 통증이 있습니다. 증상과 허용 범위를 따로 검토하세요.':
    !margin?'목표와 대조해 분량을 유지합니다.':!r.priorOn?'한 번의 수행만 확인해 분량을 유지합니다.':
    !priorOn?'외부 기록의 날짜만으로 반복을 늘리지 않습니다. 같은 작업의 이전 확정본에서 실제 수행을 대조하세요.':
    !compared?'목표나 최근 운동 기록이 바뀌었습니다. 반복을 늘리려면 이전 확정본과 다시 대조하세요.':
    resistanceDays==null ? '최근 7일 근력운동 일수가 미확인이라 반복을 늘리지 않습니다.':
    !inWeek(row.performedOn) ? '최근 7일에 포함된 수행과 회복을 확인해야 반복을 늘릴 수 있습니다.':
    '운동일·최근 빈도와 건강 제한을 확인하세요. 증량을 제안하지 않습니다.'};
}

// Text can trigger reconciliation, never clear symptoms or assign a dose.
function currentSymptoms(member:Member,row:ResistanceRecord) {
  const reported=row.response && symptomHold(row.response);
  if (reported) return reported;
  if (row.response && member.health.confirmedAt<row.response.checkedOn) return;
  const card=CARDS.find(c=>c.id===row.cardId);
  for (const sentence of member.health.value.normalize('NFC').split(/[.!?。;,，\n]/)) {
    const text=sentence.replace(/\s/g,'');
    // Reconcile each mention separately. A negative or a contingency in one
    // clause must not cancel a later report in the same sentence.
    for (const match of text.matchAll(/통증/g)) {
      const subject=domeMentions(text.slice(0,match.index));
      const names=CARDS.filter(c=>subject.includes(compactName(c.name)));
      if (card && names.length && !names.some(c=>c.id===card.id)) continue;
      const rest=text.slice(match.index!+2).split('통증')[0];
      const report=rest.replace(/^(?:은|이|도|을)?(?:다시|새롭게|새로이?|이전보다|전보다|평소보다|더)*/,'');
      // A comparison or degree alone is not a symptom change. Require a
      // worsening verb, or an explicit report of new pain at a named site.
      const signal=report.replace(/^(?:(?:어제|전날|지난번|지난주|직전|이전|평소)보다|점점|많이|더|훨씬|조금씩|부쩍|한층|계속|다시)+(?=심해|악화|증가)/,'');
      const newReport=signal.startsWith('호소') && /(?:새로(?:운|생긴)?(?:(?!기존|운동|수행)[가-힣]){0,6}|새)$/.test(subject);
      // “지난주부터” marks an onset, not a past-only observation.
      if ((signal!==report || newReport) &&
          /(?:지난달|지난주|과거|예전|당시)(?!보다)(?:(?!오늘|현재|지금|부터|이후|이래).)*$/.test(subject)) continue;
      if (/^(?:없|전혀없)/.test(signal)) continue;
      const change=newReport ? '호소' : signal.match(/^(?:악화|심해|증가|생|발생|나타|시작|재발|심하|지속|있|느껴|느끼|느꼈)/)?.[0];
      const fresh=/^(?:은|이|도|을)?새로/.test(rest) || /(?:새로운|새로생긴|새로|새|악화된)$/.test(subject);
      if (!change && !fresh) continue;
      if (!fresh && /^(?:있음|있다|지속|지속됨|지속된다)$/.test(signal) && (row.response?.pain==='stable' || row.response?.pain==='better')) continue;
      const tail=signal.slice(change?.length??0);
      const negative=/^(?:은|는|이|가|소견|짐|(?:기지|지지|되지|하지|나지)(?:는|도)?|(?:된|진|한)적(?:이|은|도)?|된일|지진|지)?(?:없|않)/;
      const condition=/^(?:시(?!작)|지면|기면|되면|하면|나면|으면|을경우|날경우|질경우|길경우|할경우|될경우|여부확인|(?:진|된|한)다면|(?:지|되|하)는(?:지|경우|다면)|(?:졌|됐|했)(?:는지|다면|을경우))/;
      if (negative.test(tail) || condition.test(tail) || (change==='느끼' && tail.startsWith('면'))) continue;
      return hold('건강 확인에 통증 변화가 기록돼 있습니다. 현재 증상과 수행 반응을 다시 대조하세요.');
    }
  }
}

const compactName=(name:string)=>normalizedExerciseName(name).replace(/ /g,'');
export function responseHold(member:Member,cardId:string,name:string,equipment='') {
  for (const row of member.trainingProfile?.resistanceRecords??[]) {
    if (!hasResponse(row) && row.agreementOnly) continue;
    const card=CARDS.find(c=>c.id===row.cardId);
    if (card && (cardId===row.cardId || matchesMovementRestriction(name,card,equipment))) {
      const stop=currentSymptoms(member,row);
      if (stop) return stop.reason;
    }
  }
}

// A deliberate earlier agreement can remove a set instead of a rep for
// fatigue alone. Never trade more reps per set for fewer sets after excess effort.
export function compatibleStart(row:ResistanceRecord,proposal:ResponseProposal) {
  const start=row.start;
  if (!start || totalRepetitions([start])==null || !Number.isSafeInteger(start.restSeconds)) return false;
  const limits=proposal.reductionLimits ?? (proposal.dose?[proposal.dose]:[]);
  return limits.some(limit=>start.sets!<=limit.sets! && start.reps!<=limit.reps! &&
    start.restSeconds!>=limit.restSeconds!);
}

type ResponseIssue={status:'unknown'|'conflict';detail:string;cardId:string; mismatch?:{sessionId:string;exerciseId:string}};

// A held movement can still be prescribed in another row after its own
// row is removed. Inspect only text delivered to the member, not source notes.
function heldDirection(plan:Plan,card:(typeof CARDS)[number]) {
  const name=compactName(card.name);
  const aliases=[name];
  if (card.id==='squat') aliases.push('스쿼트');
  if (card.id==='push-up') aliases.push('푸시업','팔굽혀펴기');
  if (card.id==='chair-squat') aliases.push('의자스쿼트');
  if (card.id.startsWith('machine-')) {
    const bare=name.replace(/^머신/,'');
    aliases.push(bare,compactName(card.equipment),bare+'(머신)',bare+'('+compactName(card.equipment)+')');
  }
  const longer=CARDS.filter(c=>c.id!==card.id).map(c=>compactName(c.name))
    .filter(n=>aliases.some(alias=>n.includes(alias)));
  if (card.id==='squat') longer.push('의자스쿼트','고블릿스쿼트');
  function check(value:string) {
    // Resolve an explicitly withdrawn quotation before splitting sentences.
    // Its own punctuation must not turn it into an independent imperative.
    const prose=value.normalize('NFKC').replace(/[“"‘'][^“”"‘’'\r\n]+[”"’'](?=\s*(?:라는|라고|는)?\s*(?:지시|안내|문구|말)?[는은을를]?\s*(?:보류|금지|취소|제외|철회|무시|따르지|실행하지))/g,'');
    for(const quote of prose.split(/[\r\n;。!,]|\.(?!\d)|(?<=\?|말고|대신|(?:제외|보류|금지|중단|중지)(?:하고|하되))/)) {
      let text=compactName(quote);
      if (text.endsWith('?') || !aliases.some(a=>text.includes(a))) continue;
      for (const n of longer) text=text.replaceAll(n,'#');
      for (const alias of aliases) {
        const index=text.indexOf(alias);
        if (index<0) continue;
        const tail=text.slice(index+alias.length);
        if (/(?:세요|합니다|십시오)[”"’']?(?:라는|라고|는)(?:문구|지시|말|안내)?(?:했|들었|기록)/.test(tail)) continue;
        const order=/^(?:[은는을를]|으로|로)?(?:가볍게|천천히|다시|매일)?(?:시행|수행|진행|실시|시작|반복|추가|연습|교체|변경)?(?:하세요|하십시오|하시오|해보세요|해주세요|할것|합니다|합시다)/;
        // A later conditional stop does not negate an earlier imperative.
        const prescribed=tail.replace(/^[은는을를]?(?:매일|매주|매회|오늘|내일|다음주|[월화수목금토일]요일)?(?:\d+(?:\.\d+)?(?:세트|회|분|초)씩?[×xX*]?)+/,'');
        if (order.test(prescribed)) return quote.trim();
        const dose=/\d+(?:\.\d+)?(?:세트|회(?!차)|분|초)/.test(tail);
        const scheduled=/내일|부터|매일|매주|요일|다음주/.test(text) && /(?:실시|수행|시행|진행|시작)(?:예정)?$/.test(tail);
        if (!dose && !scheduled) continue;
        if (/지난|과거|어제|기존|이전/.test(text.slice(0,index)) && !/하세요|하십시오|합니다|해주세요/.test(tail)) continue;
        if (/하지마|하지말|하지않|제외|금지|보류|말고|대신|가능|문의|미실시|피(?:하세요|하십시오|해주|하기)|삼가|건너뛰|(?:했|하였)(?:음|습니다|어요|으며|으나|지만|고|다)/.test(tail)) continue;
        // Read the connector after the complete dose, including any particle.
        // A request to record symptoms after performing differs from a log.
        if (/(?:실시|수행|시행|진행|반복)함$|(?:있|없|생겼|발생했|악화됐)(?:었다|습니다|어요|다)$/.test(tail)) continue;
        const followup=/^(?:[은는을를]|으로|로)?(?:실시|수행|시행|진행|반복)?(?:한?(?:후|뒤)에?|하고|하시고|한다음)(?:통증|불편|이상|증상|상태|반응)/.test(prescribed);
        if (followup && /확인|점검|기록(?:하세요|하십시오|해주|합니다|할것)|(?:시|있으면|생기면|발생하면|심해지면)(?:즉시)?(?:운동)?(?:중단|중지)/.test(tail)) return quote.trim();
        if (!/중단|중지|확인|검토|멈추|기록|관찰/.test(tail))
          return quote.trim();
      }
    }
  }
  const progression=check(plan.progression);
  if (progression) return '진행 조건 · '+progression;
  for (const s of plan.sessions) {
    const title=check(s.title);
    if (title) return s.date+' 회차명 · '+title;
    for (const e of s.exercises) for (const value of [e.name,e.purpose,e.instructions,e.load,e.intensity,e.adjustment]) {
      const direction=check(value);
      if (direction) return s.date+' '+e.name+' · '+direction;
    }
  }
}

export function responseIssues(member:Member,plan:Plan):ResponseIssue[] {
  const problems:ResponseIssue[]=[];
  const rehab=member.rehab || member.goal==='rehab' || plan.goal==='rehab';
  for (const row of member.trainingProfile?.resistanceRecords??[]) {
    if (!hasResponse(row) && row.agreementOnly) continue;
    const r=row.response!;
    const card=CARDS.find(c=>c.id===row.cardId);
    if (!card) continue;
    const issue=(status:ResponseIssue['status'],text:string)=>{
      problems.push({status,cardId:row.cardId,detail:card.name+' · '+text});
    };
    const stop=currentSymptoms(member,row);
    const sameName=(ex:{name:string;equipment:string})=>matchesMovementRestriction(ex.name,card,ex.equipment);
    const present=plan.sessions.some(s=>s.exercises.some(e=>e.cardId===row.cardId || sameName(e)));
    if (stop) {
      if (present) issue('conflict',stop.reason);
      else {
        const direction=heldDirection(plan,card);
        if (direction) issue('conflict',stop.reason+' 보류한 동작의 실행 지시를 확인하세요. '+direction);
      }
      continue;
    }
    if (!hasResponse(row) || rehab || !present) continue;
    const proposal=compareResponse(member,row,plan,false);
    for (const s of plan.sessions) {
      // A renamed row on the same machine must not silently lose the response
      // check or inherit an agreed start. Ask for a precise name first.
      if (s.exercises.some(ex=>sameName(ex) && !sameMovementName(ex.name,card) &&
          matchesRecord(row,s,{...ex,name:card.name}))) {
        issue('unknown',s.date+' · 수행 반응을 대조하려면 운동명과 사용한 머신을 확인하고 목록의 정확한 이름을 입력하세요.');
        break;
      }
      const matches=s.exercises.filter(ex=>matchesRecord(row,s,ex));
      if (!matches.length) continue;
      if (!confirmedTraining(member) || r.checkedOn>member.information.confirmedAt || r.checkedOn>plan.startDate || r.checkedOn>s.date) {
        issue('unknown','회복 확인일과 기본 정보 확인일, 계획 시작일 순서를 대조하고 기본 정보를 다시 확인하세요.');
      } else if (!proposal.dose && (!proposal.reductionLimits || !row.start)) issue(proposal.kind==='hold'?'conflict':'unknown',proposal.reason);
      else if (!row.start) issue('unknown','수행 반응과 제안을 대조하고 이번 시작량을 선택하세요.');
      else {
        const start=row.start;
        const recent=confirmedRecentSessions(member);
        const index=Math.floor(daysBetween(plan.startDate,s.date)/7);
        const week=plan.sessions.filter(other=>Math.floor(daysBetween(plan.startDate,other.date)/7)===index);
        const resistanceDays=confirmedResistanceDays(member);
        const plannedDays=new Set(week.filter(day=>day.exercises.some(e=>e.kind==='resistance')).map(day=>day.date)).size;
        const moreDays=(recent!=null && week.length>recent) || (resistanceDays!=null && plannedDays>resistanceDays);
        const gap=daysBetween(row.performedOn,member.recentWeekEnd??'');
        // Only one recent session with this dated observation is comparable.
        // Count actual matching slots, never assume all training days use it.
        const slots=week.filter(other=>other.exercises.some(e=>matchesRecord(row,other,e))).length;
        const planned=slots*start.sets!*start.reps!;
        const observed=row.observed.sets!*row.observed.reps!;
        const adjacent=plan.sessions.some(other=>other!==s && Math.abs(daysBetween(s.date,other.date))<=1 &&
          other.exercises.some(e=>e.cardId===card.id || sameName(e) || sharedPurpose(matches[0],e)));
        if ((moreDays || adjacent) && (start.sets!>1 || start.reps!>row.observed.reps!))
          issue('conflict',s.date+' · 최근보다 많아진 회차나 인접일의 같은 운동 목적을 확인하세요. 간격을 조정하거나 한 세트 이내로 반복을 늘리지 않는 시작량을 정하세요.');
        else if (!compatibleStart(row,proposal)) issue('conflict','선택한 시작량과 반응이 맞지 않거나 휴식이 짧습니다. 시작량과 합의를 다시 대조하세요.');
        else if ((recent===1 || resistanceDays===1) && gap>=0 && gap<7 && slots>1 && planned>observed)
          issue('conflict',(index+1)+'주차에 같은 조건으로 '+slots+'회차, 총 '+planned+'회입니다. 최근 7일 한 회차의 기록 '+observed+'회를 넘습니다. 반복 수나 회차를 줄이고 주간 분량을 재확인하세요.');
        else if (matches.length>1) issue('conflict',s.date+' · 같은 동작이 중복됩니다. 선택한 시작량과 대조하세요.');
        else {
          if (!sameAmount(matches[0],start)) problems.push({
            cardId:row.cardId,status:'conflict',mismatch:{sessionId:s.id,exerciseId:matches[0].id},
            detail:card.name+' · '+s.date+' · 세트·반복·휴식을 선택한 시작량과 대조하세요.',
          });
          continue;
        }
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
