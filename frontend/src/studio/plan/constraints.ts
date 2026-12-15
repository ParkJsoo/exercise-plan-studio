import { domeMentions } from '../facility';
import { daysBetween, seoulDate, validDate } from '../dates';
import { everyday } from '../everyday';
import { invalidRpeIntensity } from '../importIntensity';
import { noAnchor } from '../inventory';
import { memoChecks } from '../memoDose';
import { directed, missingOrderGrade, orderIssues } from '../rehabOrders';
import { recordProblem, sameMovementName } from '../resistanceDose';
import { resistanceCeiling } from '../resistanceCeiling';
import { restrictionIssue, walkingCue } from '../restrictionNotes';
import { normalizedExerciseName } from '../sessionEquipment';
import { sideInfo } from '../sideMovement';
import { missingSettings, toolKeys, unresolved } from '../tools';
import { allowedExercise, CARDS } from './catalog';
import {
  confirmedRecentSessions, confirmedResistanceDays, confirmedTraining, resistanceHistoryIssue,
} from './member';
import { finitePositive, wholePositive } from './timing';
import { type Exercise, EXERCISE_FIELD_LABELS, type Member, type Rehab, type TrainingProfile } from './types';

export function trainingProfileIssues(profile: TrainingProfile): string[] {
  const issues: string[] = [];
  if (new Set(profile.familiarResistanceIds).size !== profile.familiarResistanceIds.length ||
      profile.familiarResistanceIds.some(id => !CARDS.some(card => card.id === id && !everyday(id) && card.kind === "resistance"))) {
    issues.push("확인한 저항운동");
  }
  if (profile.leadResistanceId!==undefined && !profile.familiarResistanceIds.includes(profile.leadResistanceId))
    issues.push('먼저 할 저항운동을 수행 확인 목록에서 선택하세요.');
  if (profile.mixedPriority!==undefined && (!profile.aerobicCardId || !['aerobic','resistance'].includes(profile.mixedPriority)))
    issues.push('혼합 회차 우선순위와 수행을 확인한 유산소 운동을 대조하세요.');
  if (profile.aerobicCardId !== null && !["walk", "cycle"].includes(profile.aerobicCardId)) issues.push("현재 유산소 운동");
  return [...issues, ...limitIssues(profile)];
}

function limitIssues(profile: TrainingProfile): string[] {
  const issues: string[] = [];
  if (profile.maxAerobicMinutes !== null && (!finitePositive(profile.maxAerobicMinutes) || profile.maxAerobicMinutes > 240)) {
    issues.push("회당 유산소 시간 상한");
  }
  if (profile.maxResistanceSets !== null && (!wholePositive(profile.maxResistanceSets) || profile.maxResistanceSets > 20)) {
    issues.push("운동당 세트 상한");
  }
  return issues;
}

export function rehabLimitProblem(member: Member) {
  const profile = member.trainingProfile;
  if (!member.rehab || !profile || (profile.maxAerobicMinutes == null && profile.maxResistanceSets == null)) return;
  if (!confirmedTraining(member)) return "입력된 운동량 상한의 출처와 확인일을 기본 정보·환경에서 먼저 확인하세요.";
  const invalid = limitIssues(profile);
  if (invalid.length) return invalid.join(" · ") + " 값을 확인하세요.";
}

export function resistanceMismatch(ex: Exercise, ids: string[]) {
  const name = normalizedExerciseName(ex.name);
  const named = CARDS.find(card=>normalizedExerciseName(card.name)===name || (card.kind==="resistance" && sameMovementName(name,card)));
  if (ex.kind!=='resistance' && named?.kind!=='resistance' && !CARDS.some(c=>c.id===ex.cardId && c.kind==='resistance')) return;
  if (!named) return 'unknown';
  if (named.kind!=='resistance' || ex.kind!==named.kind || named.equipment!==ex.equipment ||
      (ex.cardId!=='custom' && ex.cardId!==named.id) || !ids.includes(named.id)) return 'conflict';
}

export function draftRequestIssues(member: Member,startDate?:string) {
  const issues: {status: "conflict" | "unknown"; detail: string; memberField: string}[] = [];
  if (member.rehab || member.goal === "rehab") return issues;
  for (const check of memoChecks(member)) {
    if (check.status!=='linked') issues.push({status:check.status,
      detail:check.agreement ? check.detail : '“'+check.source+'” · '+check.detail,memberField:'memoDose'});
  }
  const { preferredDaysPerWeek: days, preferredMinutes: minutes, trainingProfile: profile } = member;
  if ((member.recentSessions!=null || member.recentWeekEnd || member.recentResistanceDays!=null) && confirmedRecentSessions(member)==null) {
    const problem=!confirmedTraining(member)?'최근 횟수의 출처와 확인일을 기본 정보·환경에서 확인하세요.':
      member.recentSessions==null || !Number.isSafeInteger(member.recentSessions) || member.recentSessions<0?
        '최근 7일 운동 횟수를 0 이상의 정수로 입력하세요.':
      member.recentWeekEnd && daysBetween(member.recentWeekEnd,member.information.confirmedAt)>7 ?
        '기본 정보 확인일과 최근 7일의 마지막 날이 7일 넘게 떨어져 있습니다. 최근 횟수를 다시 확인하거나 비워 두세요.':
        '최근 7일의 마지막 날을 기본 정보 확인일 이전 또는 당일로 정하세요.';
    issues.push({status:'unknown',detail:problem,memberField:confirmedTraining(member)?'recentSessions':'information'});
  }
  if (member.recentResistanceDays!=null && confirmedRecentSessions(member)!=null && confirmedResistanceDays(member)==null)
    issues.push({status:'conflict',detail:'근력운동 일수는 전체 운동 횟수를 넘지 않는 0~7일 정수로 입력하세요.',memberField:'recentSessions'});
  const mismatch=resistanceHistoryIssue(member,startDate);
  if(mismatch)issues.push({status:'conflict',detail:mismatch,memberField:'recentSessions'});
  if (days != null && (!wholePositive(days) || days > 7 || days > (member.daysPerWeek ?? 7))) {
    issues.push({status:"conflict", detail:"희망 횟수는 주당 가능 횟수 이내의 1~7회 정수로 입력하세요.", memberField:"daysPerWeek"});
  }
  if (minutes != null && (!finitePositive(minutes) || minutes < 1 || minutes > (member.minutes ?? 240))) {
    issues.push({status:"conflict", detail:"희망 시간은 1분 이상, 회당 가능 시간 이내로 입력하세요.", memberField:"minutes"});
  }
  for (const row of profile?.resistanceRecords??[]) {
    if (!row.start && !row.agreementOnly && !(row.historyOnly && row.response)) continue;
    const name=CARDS.find(c=>c.id===row.cardId)?.name ?? '운동 확인 필요';
    const problem=recordProblem(member,row,startDate);
    if (problem) issues.push({status:row.start?.sets && row.start.sets>(profile?.maxResistanceSets??Infinity)?'conflict':'unknown',
      detail:name+' · '+problem,memberField:'resistanceRecords'});
    else if (profile!.resistanceRecords!.filter(r=>r.cardId===row.cardId).length>1)
      issues.push({status:'conflict',detail:name+' · 같은 운동의 수행 기록을 하나만 남기세요.',memberField:'resistanceRecords'});
    else if (!confirmedTraining(member)) issues.push({status:'unknown',detail:'저항운동 시작량을 쓰려면 기본 정보·환경의 내용과 출처, 확인일을 확인하세요.',memberField:'information'});
  }
  const start = profile?.startAerobicMinutes;
  if (start != null) {
    if (!profile?.aerobicCardId || !confirmedTraining(member))
      issues.push({status:"unknown", detail:"유산소 시작 시간을 쓰려면 걷기나 자전거를 선택하고 기본 정보·환경의 내용과 출처, 확인일을 확인하세요.", memberField:"information"});
    if (!finitePositive(start) || start < 0.1 || start > 240 || start > (profile?.maxAerobicMinutes ?? 240))
      issues.push({status:"conflict", detail:"유산소 시작 시간은 0.1~240분 사이에서 회당 유산소 상한 이내로 입력하세요.", memberField:"information"});
    else if (start > (member.minutes ?? 240) || start > (minutes ?? 240))
      issues.push({status:"conflict", detail:"유산소 시작 시간이 회당 가능 시간 또는 희망 시간을 넘습니다. 합의한 분량과 일정을 다시 확인하세요.", memberField:"information"});
  }
  return issues;
}

export function selectionProblem(member: Member) {
  const profile = member.trainingProfile;
  if (!profile?.familiarOnly || member.rehab || member.goal === 'rehab') return;
  if (!profile.familiarResistanceIds.length) return '회원 정보에서 수행을 확인한 저항운동을 하나 이상 선택하세요.';
  if (!confirmedTraining(member))
    return '회원 정보에서 기본 정보·환경의 내용과 출처, 실제 확인일을 기록하고 다시 확인하세요.';
  if (trainingProfileIssues(profile).length) return '회원 정보에서 확인한 동작과 시작 분량을 다시 확인하세요.';
}

export function ambiguousIntensity(value: string): boolean {
  if (invalidRpeIntensity(value)) return true;
  if (/%/.test(value) && !/HRmax|HRR|최대\s*심박|심박\s*예비|1\s*RM|최대\s*반복/i.test(value)) return true;
  return /^\s*\d+(?:\.\d+)?\s*$/.test(value);
}

export function rehabIssues(rehab: Rehab): string[] {
  const issues: string[] = [];
  if (rehab.status !== "confirmed") issues.push("프로토콜 확인 상태");
  for (const field of ["protocol", "version", "source", "stage", "functionalStatus", "restrictions", "progression", "confirmedBy"] as const) if (unresolved(rehab[field])) issues.push(({protocol:"프로토콜",version:"버전",source:"출처",stage:"현재 단계",functionalStatus:"기능·동반 처치",restrictions:"제한",progression:"진행 조건",confirmedBy:"확인자"})[field]);
  if (!validDate(rehab.confirmedAt) || rehab.confirmedAt>seoulDate()) issues.push("확인일 · 오늘까지");
  if (!wholePositive(rehab.maxSessionsPerWeek) || rehab.maxSessionsPerWeek > 7) issues.push("허용 주당 횟수");
  if (!rehab.allowed.length) issues.push("허용 운동");
  issues.push(...orderIssues(rehab,row=>row.exerciseId==='step-up'?'계단 오르기':allowedExercise(row).purpose));
  for (const allowed of rehab.allowed) {
    const ex = allowedExercise(allowed);
    const task=directed(allowed.exerciseId);
    if (task) {
      if(!allowed.variantConfirmed) issues.push(task.name+" · 동작과 수행 조건 대조");
      const info=sideInfo(ex)!;
      for(const problem of info.issues) issues.push(task.name+' · '+problem.message);
      if (!allowed.orderId || [ex.intensity,ex.instructions,ex.load,ex.adjustment].some(unresolved) ||
          ambiguousIntensity(ex.intensity) || missingOrderGrade(allowed) || missingSettings(task.equipment,ex.tools).length ||
          (task.equipment==='밴드' && noAnchor(ex.tools?.bandAnchor)))
        issues.push(task.name+' · 설정·고정·강도·범위·부하·중단 조건 확인');
      if ([allowed.sets,allowed.reps,allowed.minutes,allowed.restSeconds,allowed.unitKg,allowed.units,
           allowed.maxMinutes,allowed.maxReps,allowed.maxSets,allowed.minMinutes,allowed.minSets,allowed.minReps].some(x=>x!=null))
        issues.push(task.name+' · 좌우 지시와 일반 실행량을 함께 사용할 수 없습니다.');
      continue;
    }
    const card = CARDS.find(c => c.id === allowed.exerciseId);
    if (!card || everyday(allowed.exerciseId,ex.name)) issues.push("일반·생활 운동은 재활 허용표 지원 범위 밖입니다.");
    if (allowed.unitKg != null || allowed.units != null) {
      if (ex.equipment!=="덤벨" || !finitePositive(allowed.unitKg) || !wholePositive(allowed.units)) issues.push("허용 덤벨 무게와 개수");
    }
    if (card && toolKeys(card.equipment).length) {
      if (card.equipment !== ex.equipment || card.kind !== ex.kind || card.name !== ex.name ||
          missingSettings(card.equipment, allowed.tools).length ||
          [allowed.load, allowed.adjustment, allowed.instructions, allowed.intensity].some(v => unresolved(v ?? "")))
        issues.push(`${card.name}의 장비 설정·부하·중단 조건`);
    }
    if (unresolved(ex.load)) issues.push(ex.name+' · 확인 부하·결정 방법');
    if (unresolved(ex.adjustment)) issues.push(ex.name+' · 확인 조절·중단 조건');
    if ([ex.name,ex.purpose,ex.intensity,ex.instructions].some(unresolved) || ambiguousIntensity(ex.intensity)) issues.push(`${ex.name}의 강도·척도·수행 범위`);
    if (ex.kind === "resistance" ? !wholePositive(ex.sets) || !wholePositive(ex.reps) : !finitePositive(ex.minutes)) issues.push(`${ex.name}의 실행량`);
    if (ex.restSeconds === null || !Number.isFinite(ex.restSeconds) || ex.restSeconds < 0) issues.push(`${ex.name}의 휴식`);
    if ((allowed.minSets != null && (!wholePositive(allowed.minSets) || (ex.sets ?? 0) < allowed.minSets)) ||
      (allowed.minReps != null && (!wholePositive(allowed.minReps) || (ex.reps ?? 0) < allowed.minReps)) ||
      (allowed.minMinutes != null && (!finitePositive(allowed.minMinutes) || (ex.minutes ?? 0) < allowed.minMinutes))) issues.push(`${ex.name}의 용량 하한`);
    if ((allowed.maxSets != null && (!wholePositive(allowed.maxSets) || (ex.sets ?? 0) > allowed.maxSets)) ||
      (allowed.maxReps != null && (!wholePositive(allowed.maxReps) || (ex.reps ?? 0) > allowed.maxReps)) ||
      (allowed.maxMinutes != null && (!finitePositive(allowed.maxMinutes) || (ex.minutes ?? 0) > allowed.maxMinutes))) issues.push(`${ex.name}의 용량 상한`);
  }
  return issues;
}
export const executionTextFields = ["name", "purpose", "instructions", "intensity", "load", "adjustment"] as const;

// A second exercise can be prescribed in a handout field even when the row
// itself is allowed. Check explicit directions, not questions or past records.
const directionCards=CARDS.map(card=>({kind:card.kind,name:card.name.replace(/\s/g,'').replace(/^(머신|맨몸|고정식)/,'')}));

export function planDirectionIssue(member:Member,label:string,value:string) {
  const clauses=value.split(/[\r\n;。!，,]|\.(?!\d)|(?<=말고|대신|(?:제외|보류|금지|중단|중지)(?:하고|하되))/);
  for(const quote of clauses) {
    const text=domeMentions(quote.normalize('NFKC').replace(/\s/g,''));
    const command=/(?:을|를|은|는|회|분|초|세트|씩|기|로|시행|수행|실시|시작|반복|진행|추가|연습|교체)(?:하세요|하십시오|해보세요|해주세요|할것|합니다)|걸으세요|걸어보세요|타세요|합시다|권장합니다/.test(text)
      || /\s(?:하세요|하십시오|해\s*보세요|해\s*주세요|할\s*것)/.test(quote);
    // A stop or symptom check after a prescribed dose does not cancel it.
    const prescription=text.replace(/((?:세트|회|분|초)(?:후|뒤))(?:통증|이상|증상|불편|어지럼)(?:이|을)?(?:시|발생시|여부|유무|있으면|생기면)?(?:즉시)?(?:중단|중지|확인)(?:하세요|하십시오|합니다)?$/,'$1');
    const dose=/\d+(?:\.\d+)?(?:세트|회(?!차)|분|초)/.test(prescription) &&
      !/지난|과거|어제|했음|했습니다|기록|가능한지|여부|확인|문의|금지|중단|중지|보류|제외|하지않|하지마|하지말|대신|[?]/.test(prescription);
    const quotedCeiling=resistanceCeiling(quote);
    if(!command && !dose && !quotedCeiling)continue;
    // A verbatim prerequisite in the protocol is not a second prescription.
    // Actual session exercises still have to satisfy that prerequisite.
    const copied=!command && label==='진행 조건' && member.rehab?.progression===value &&
        (quotedCeiling || /^(?:(?:걷기|보행|산책|(?:고정식|실내)?자전거)(?:는|은)?)?(?:의사|담당자)?(?:승인|허가)(?:을|를)?(?:받은)?후에?(?:만)?(?:걷기|보행|산책|(?:고정식|실내)?자전거)?\d+분(?:가능|시행|실시)$/.test(text));
    const kind=quotedCeiling?'resistance':walkingCue(text)||/자전거|사이클|유산소/.test(text)?'aerobic':
      /근력운동|저항운동|웨이트/.test(text)?'resistance':directionCards.find(card=>text.includes(card.name))?.kind;
    if(!kind)continue; // A title such as “1주 · 1회” identifies a session.
    const source=copied && member.rehab
      ? {...member,rehab:{...member.rehab,progression:value.replace(quote,'')}} : member;
    const issue=restrictionIssue(source,{name:'“'+quote.trim()+'”',kind,quotedCeiling});
    if(issue)return {...issue,detail:label+' · '+issue.detail};
  }
}

export function exerciseRestriction(member:Member,ex:Exercise,sessionRows:Exercise[]=[ex]) {
  const direct=restrictionIssue(member,{...ex,sessionRows});
  if(direct)return direct;
  for(const field of ['instructions','adjustment','load','intensity','purpose'] as const) {
    if(field==='instructions' && !ex.instructions.includes('세트'))continue;
    const issue=planDirectionIssue(member,EXERCISE_FIELD_LABELS[field],ex[field]);
    if(issue)return issue;
  }
}
