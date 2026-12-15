import { addDays, daysBetween, validDate } from '../dates';
import { type Inventory, placeAt } from '../inventory';
import { sharedPurpose } from '../recoveryPurpose';
import { sameMovementName } from '../resistanceDose';
import { restrictionIssue } from '../restrictionNotes';
import { sessionEnvironment } from '../sessionEquipment';
import { settingsFor } from '../tools';
import { validWeekdays, weekPatterns } from '../weekdays';
import { CARDS } from './catalog';
import { confirmedRecentSessions, confirmedResistanceDays, resistanceHistoryIssue } from './member';
import { exerciseIdentity, resistanceLimitKey } from './resistance';
import { currentPurpose, purposeKey, representsCard, samePurpose, usableResistance } from './selection';
import { sessionTimingReady, totals, wholePositive } from './timing';
import type { Exercise, Member, Plan, Session } from './types';

// Date differences describe the calendar, not elapsed hours or clearance.
export function adjacentSessions(plan: Plan) {
  const rows = plan.sessions.filter(s=>validDate(s.date)).sort((a,b)=>a.date.localeCompare(b.date));
  return rows.slice(1).map((right,i)=>{
    const left = rows[i];
    const work = (s:Session)=>s.exercises.filter(e=>!['warm-up','cool-down'].includes(e.cardId));
    const before = work(left);
    const common = new Set<string>();
    for (const ex of work(right)) {
      if (ex.name.trim() && before.some(prev=>exerciseIdentity(prev)===exerciseIdentity(ex)))
        common.add(ex.name.trim());
      else {
        const shared=before.map(prev=>sharedPurpose(ex,prev)).find(Boolean);
        if (shared) common.add('목적 '+shared);
      }
    }
    const labels = [...common].slice(0,4).map(s=>s.length>48?s.slice(0,47)+'…':s);
    if (common.size>4) labels.push('외 '+(common.size-4)+'건');
    return { left, right, gap:daysBetween(left.date,right.date), overlap:labels.join(', ') };
  });
}

export function changedIntervals(plan:Plan, moved:Map<string,string>) {
  return adjacentSessions(plan).flatMap(({left,right,gap,overlap})=>{
    const a=moved.get(left.id) ?? left.date, b=moved.get(right.id) ?? right.date;
    const next=daysBetween(a,b);
    if (gap===next) return [];
    return [a+' ~ '+b+' · 날짜 간격 '+gap+'일 → '+next+'일'+(overlap?' · 공통 '+overlap:'')];
  });
}

// Keep measures in their own units. Match movements by location and
// equipment so a redistribution isn't mistaken for a weekly volume increase.
export function weeklyResistance(rows:Session[]) {
  const lifts=rows.flatMap(s=>s.exercises.filter(e=>e.kind==='resistance'));
  const purposes=new Set(lifts.map(currentPurpose));
  const patterns=['상체 당기기','상체 밀기'].filter(p=>purposes.has(purposeKey(p)));
  // Include lower-body resistance movements available through manual editing.
  const lower=['하체 밀기','엉덩관절 펴기','하체 운동','무릎 펴기','발목 아래로 펴기',
    '한쪽 다리 지지와 옆 이동','옆으로 이동','양발 착지 제어'];
  if (lower.some(p=>purposes.has(purposeKey(p)))) patterns.push('하체 운동');
  return {any:lifts.length>0,patterns};
}

// Review the edited sessions and each preference window independently.
// A preference is never permission to override a restriction or an agreement.
export function unusedPreferences(member:Member,plan:Plan) {
  const end=addDays(plan.startDate,plan.weeks*7-1);
  const missing=new Set<string>();
  for (const rule of member.exerciseChoices??[]) {
    if (rule.kind!=='prefer' || (rule.from && (rule.from>end || rule.to<plan.startDate))) continue;
    const card=CARDS.find(c=>c.id===rule.cardId);
    if (!card) continue;
    const sessions=plan.sessions.filter(s=>s.date>=plan.startDate && s.date<=end &&
      (!rule.from || (s.date>=rule.from && s.date<=rule.to)));
    if (sessions.some(s=>s.exercises.some(e=>representsCard(e,card)))) continue;
    const profile=member.trainingProfile;
    const reason=!sessions.length ? '해당 기간에 회차 없음' :
      restrictionIssue(member,card) ? '운동 제한 확인 필요' :
      card.kind==='resistance' && profile?.familiarOnly && !profile.familiarResistanceIds.includes(card.id)
        ? '확인한 동작만 사용하도록 설정됨' :
      !sessions.some(s=>usableResistance(sessionEnvironment(member,s),card)) ? '장비 또는 설정 미충족' :
      sessions.some(s=>s.exercises.some(e=>samePurpose(e,card))) ? '같은 목적의 다른 동작 배정' :
      '해당 운동 목적이 배정되지 않음';
    missing.add(card.name+(rule.from?' ('+rule.from+' ~ '+rule.to+')':'')+' · '+reason);
  }
  return [...missing];
}

export function weekIncreases(before:Session[],after:Session[],inventory?:Inventory) {
  if (!before.length || !after.length || ![...before,...after].every(s=>sessionTimingReady(s))) return;
  const a=totals(before), b=totals(after), changes:string[]=[], sets:string[]=[];
  if (b.sets>a.sets) changes.push('저항운동 '+a.sets+' → '+b.sets+'세트');
  const minutes=(n:number)=>Number(n.toFixed(2));
  if (minutes(b.aerobicMinutes)>minutes(a.aerobicMinutes))
    changes.push('유산소 '+minutes(a.aerobicMinutes)+' → '+minutes(b.aerobicMinutes)+'분');
  function movements(rows:Session[]) {
    const result=new Map<string,{name:string;reps:number;sets:number;total:number;sessionId:string}>();
    const separate=new Set<string>();
    for (const s of rows) for (const ex of s.exercises) {
      if (ex.kind!=='resistance') continue;
      const place=inventory ? placeAt(inventory,s.placeId)?.id??s.placeId : s.placeId;
      const key=JSON.stringify([resistanceLimitKey(ex),place,ex.equipment,settingsFor(ex.equipment,ex.tools),
        ex.allocation?.primary,ex.allocation?.support,ex.allocation?.other]);
      if (ex.sideDose || !wholePositive(ex.reps) || !wholePositive(ex.sets)) {
        separate.add(key);
        continue;
      }
      const row=result.get(key)??{name:ex.name,reps:0,sets:0,total:0,sessionId:s.id};
      row.total+=ex.sets*ex.reps;
      row.sets+=ex.sets;
      if (ex.reps>row.reps) {
        row.reps=ex.reps;
        row.sessionId=s.id;
      }
      result.set(key,row);
    }
    for(const key of separate) result.delete(key);
    return result;
  }
  const prior=movements(before);
  let target:string|undefined;
  for (const [key,row] of movements(after)) {
    const old=prior.get(key);
    if (!old) continue;
    if (row.reps>old.reps) changes.push(row.name+' 세트당 최대 '+old.reps+' → '+row.reps+'회');
    if (row.sets>old.sets) sets.push(row.name+' '+old.sets+' → '+row.sets+'세트');
    // A higher weekly sum can be hidden by an unchanged peak and set count.
    const moreReps=row.sets<=old.sets && row.reps<=old.reps && row.total>old.total &&
      Number.isSafeInteger(row.total) && Number.isSafeInteger(old.total);
    if (moreReps) changes.push(row.name+' 총반복 '+old.total+' → '+row.total+'회');
    if (row.reps>old.reps || row.sets>old.sets || moreReps) target??=row.sessionId;
  }
  if (!changes.length && !sets.length) return;
  const title=changes.length?'주 운동량 증가 확인':'주 종목별 세트 분배 확인';
  if (sets.length && b.sets<=a.sets) changes.push('저항운동 전체 '+(a.sets===b.sets ?
    b.sets+'세트 유지' : a.sets+' → '+b.sets+'세트'));
  return {title,detail:[...changes,...sets].join('\n'),sessionId:target??after[0].id};
}

export function weekForMove(plan:Plan, week:number) {
  const start = addDays(plan.startDate, week * 7);
  const selected = plan.sessions.filter(item => daysBetween(start, item.date) >= 0 && daysBetween(start, item.date) < 7)
    .sort((a, b) => a.date.localeCompare(b.date));
  return {start,selected};
}

// This is a separate request: a translation never changes the gaps within the week.
export function adjustedWeekDates(plan:Plan, start:string, selected:Session[], days:Member['availableWeekdays'], first?:string) {
  if (!validWeekdays(days) || selected.length<2 || new Set(selected.map(s=>s.date)).size!==selected.length ||
      plan.sessions.some(s=>!validDate(s.date))) return [];
  const original=selected.map(s=>daysBetween(start,s.date));
  const outside=plan.sessions.map(s=>daysBetween(start,s.date));
  const previous=Math.max(...outside.filter(day=>day<0));
  const following=Math.min(...outside.filter(day=>day>=7));
  const gaps=(row:number[])=>[...row,following].map((day,i)=>day-(row[i-1]??previous));
  const before=gaps(original);
  const distance=(row:number[])=>row.reduce((sum,day,i)=>sum+Math.abs(day-original[i]),0);
  // Keep the weekday generator's spacing order for ties. Check real neighbors
  // on both sides, including when the next week follows a different pattern.
  return weekPatterns(start,days,selected.length).filter(row=>{
    if (first && addDays(start,row[0])!==first) return false;
    const after=gaps(row);
    return after.slice(1,-1).some((gap,i)=>gap!==before[i+1]) &&
      after.every((gap,i)=>gap>1 || before[i]===1);
  }).sort((a,b)=>distance(a)-distance(b)).map(row=>row.map(day=>addDays(start,day)));
}

export function observationScheduleIssue(member:Member,plan:Plan,session:Session,replacement:Exercise) {
  if (!validDate(session.date) || !validDate(plan.startDate)) return true;
  const week=weekForMove(plan,Math.floor(daysBetween(plan.startDate,session.date)/7)).selected;
  const days=new Set(week.filter(s=>s.exercises.some(e=>e.kind==='resistance')).map(s=>s.date));
  const resistance=confirmedResistanceDays(member), recent=confirmedRecentSessions(member);
  return resistanceHistoryIssue(member,plan.startDate) || (recent!=null && week.length>recent) ||
      (resistance!=null && days.size>resistance) || plan.sessions.some(s=>s.id!==session.id &&
        Math.abs(daysBetween(session.date,s.date))<=1 && s.exercises.some(e=>
          sharedPurpose(e,replacement) || exerciseIdentity(e)===replacement.cardId ||
          sameMovementName(e.name,replacement)));
}
