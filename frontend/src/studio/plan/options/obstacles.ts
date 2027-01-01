import { aerobicNoteIssue, aerobicNotes } from '../../aerobicNotes';
import { addDays, daysBetween, validDate } from '../../dates';
import { choiceProblem } from '../../exerciseChoicesModel';
import { memoChecks } from '../../memoDose';
import { orderFor } from '../../rehabOrders';
import { sessionEnvironment } from '../../sessionEquipment';
import { secondsLabel } from '../../sideDose';
import { sideOf } from '../../sideMovement';
import { isoWeekday } from '../../weekdays';
import { aerobicExtension } from '../aerobic';
import { equipmentAvailable } from '../catalog';
import {
  draftRequestIssues, exerciseRestriction, planDirectionIssue, rehabIssues, rehabLimitProblem,
  selectionProblem,
} from '../constraints';
import { weekdayProblem } from '../member';
import { replacementLimit, startChange } from '../replace';
import { shorteningLimit, shortenSession } from '../shorten';
import { finitePositive, kindConflict, sessionMinutes, sessionTimingReady, totals } from '../timing';
import type { AlternativeRequest, Member, Plan } from '../types';
import { adjustedWeekDates, weekForMove } from '../weekly';
import { buildAlternatives } from './search';

// Explain only a demonstrable constraint. No assumption about an exercise's suitability.
export function alternativeObstacle(member: Member, plan: Plan, request: AlternativeRequest): string {
  const pending=choiceProblem(member);
  if(pending)return pending;
  if (memoChecks(member).some(c=>c.status!=='linked')) return '회원 정보의 메모에서 읽지 못한 합의나 시작량을 먼저 대조하세요.';
  const recordIssue=draftRequestIssues(member,plan.startDate).find(i=>i.memberField==='resistanceRecords');
  if(recordIssue)return recordIssue.detail;
  const limitIssue=rehabLimitProblem(member);
  if(limitIssue)return limitIssue;
  const notes=aerobicNotes(member);
  const progressionIssue=planDirectionIssue(member,'진행 조건',plan.progression);
  if(progressionIssue)return progressionIssue.detail;
  for (const session of plan.sessions) {
    const titleIssue=planDirectionIssue(member,'회차 제목',session.title);
    if(titleIssue)return titleIssue.detail;
    const issue=aerobicNoteIssue(notes,session);
    if (issue) return issue.detail;
    for (const ex of session.exercises) {
      if (kindConflict(ex)) return ex.name+' · 운동 이름과 종류를 대조하고 실행량을 다시 확인하세요.';
      const block=exerciseRestriction(member,ex,session.exercises);
      if(block) return block.detail;
    }
  }
  if (request.scope==='exercise' && (request.objective==='replace_exercise' || !request.objective)) {
    const reasons:string[]=[];
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    const ex=session?.exercises.find(e=>e.id===request.exerciseId);
    if (session && ex && member.rehab) {
      const missing=rehabIssues(member.rehab);
      if(missing.length) return '재활 허용표 확인 · '+missing.join(' · ');
      const order=orderFor(member.rehab,ex);
      if(!order) return ex.name+' · 허용표의 동작과 수행량을 먼저 대조하세요.';
      if(order.role!=='choice') return ex.name+' · 재활 운동 자동 교체는 같은 택일 묶음 안에서만 가능합니다.';
    }
    if (session && ex && !member.rehab && member.goal!=='rehab') {
      if (!ex.purpose.trim()) return '교체할 운동의 운동 목적을 먼저 입력하세요.';
      const limit=selectionProblem(member) || replacementLimit(member,plan,session,ex);
      if (limit) return limit;
    }
    if (session && request.targetEquipment && !equipmentAvailable(member.inventory ? sessionEnvironment(member,session) : member,request.targetEquipment))
      return '이 회차에서 사용할 수 있는 장비에 '+request.targetEquipment+'이(가) 없습니다. 회원의 장비와 장소를 확인하세요.';
    const choices=buildAlternatives(member,plan,request,0,reasons);
    if(!choices.length && !reasons.length && member.rehab && ex) {
      const group=orderFor(member.rehab,ex)?.group;
      return '택일 묶음 ‘'+group+'’에서 현재 조건을 충족하는 교체 후보를 찾지 못했습니다. 수행 방향·장비·제한과 회차 시간을 대조하세요.';
    }
    return [...new Set(reasons)].join(' ');
  }
  if (request.objective==='extend_aerobic') {
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    if (!session) return '늘릴 회차를 다시 선택하세요.';
    const result=aerobicExtension(member,plan,session,request);
    return typeof result==='string'?result:'회차의 장비·운동 목록과 검토 의견의 충돌을 먼저 확인하세요.';
  }
  if (request.objective==='use_start') {
    const result=startChange(member,plan,request);
    return typeof result==='string' ? result : '확인한 수행 정보와 계획의 제한을 다시 대조하세요.';
  }
  if (request.objective==='shorten_session' || (!request.objective && request.scope==='session')) {
    if (!plan.sourceConfirmed) return '원문과 일정·실행량을 먼저 대조하세요.';
    const session=plan.sessions.find(s=>s.id===request.sessionId);
    if (!session || !sessionTimingReady(session,member.rehab)) return '세션 시간과 휴식을 확인하세요.';
    const before=totals([session]);
    const limit=shorteningLimit(member,before.minutes,request.targetMinutes);
    const floor=request.minAerobicMinutes ?? 0;
    if (floor>before.aerobicMinutes+1e-9) return '유지할 최소 '+floor+'분이 현재 유산소 '+before.aerobicMinutes+'분을 넘습니다. 최소 시간을 다시 정하세요.';
    const keep=request.keepVolume==='aerobic'?before.aerobicMinutes:floor;
    if (keep>0 && keep>=limit) return '유산소만 '+keep+'분을 유지하면 목표 상한 '+limit+'분 안에 나머지 시간을 담을 수 없습니다. 목표 시간이나 유지할 분량을 조정하세요.';
    if (limit>=before.minutes) return '단축 목표를 현재 회차 시간보다 짧게 정하세요.';
    if (plan.sourceConfirmed && finitePositive(limit) && Number.isFinite(floor) && floor>=0) {
      const trial=structuredClone(session);
      shortenSession(plan,trial,member,limit,floor,request.keepVolume);
      const remaining=sessionMinutes(trial);
      if (remaining>limit+1e-9) {
        const show=(n:number)=>n<1/60?'1초 미만':secondsLabel(Math.round(n*60));
        const lifts=session.exercises.filter(ex=>ex.kind==='resistance');
        if (lifts.length && lifts.every(ex=>ex.sets===1 && !sideOf(ex)) && !session.exercises.some(ex=>ex.kind==='aerobic'))
          return '저항운동이 모두 1세트이고 유산소 운동이 없어 자동으로 줄일 분량이 없습니다. 현재 '+show(remaining)+
            '로 목표 '+show(limit)+'보다 '+show(remaining-limit)+' 깁니다. 회차 구성과 목표 시간을 직접 검토하세요.';
        return '현재 조건으로 줄여도 '+show(remaining)+'입니다. 목표 '+show(limit)+'보다 '+show(remaining-limit)+' 깁니다. 목표 시간을 늘리거나 유지할 분량을 다시 확인하세요.';
      }
    }
    return '목표 시간을 늘리거나 유지할 분량과 최소 유산소 시간을 다시 확인하세요.';
  }
  if (request.objective==='redistribute_week' || request.objective==='reschedule_week' || (!request.objective && request.scope==='week')) {
    if (!validDate(plan.startDate) || request.week==null || !Number.isInteger(request.week) || request.week<0 || request.week>=plan.weeks)
      return '세션 날짜를 계획 기간 안으로 정한 뒤 다시 비교하세요.';
    const {start,selected}=weekForMove(plan,request.week);
    if (!selected.length) return '이 주에 옮길 회차가 없습니다.';
    const flexible=!member.rehab && member.goal!=='rehab' && plan.goal!=='rehab';
    const days=member.availableWeekdays;
    const first=request.targetFirstDate;
    const issue=weekdayProblem(member);
    if (issue) return issue;
    const fullWeek=days && new Set(selected.map(s=>s.date)).size===days.length &&
      selected.every(s=>days.includes(isoWeekday(s.date)));
    if (request.objective==='redistribute_week') {
      if (!flexible) return '재활 계획은 담당자가 확인한 일정과 간격을 대조하세요.';
      if (!plan.sourceConfirmed) return '원문과 일정·실행량을 먼저 대조하세요.';
      if (!days) return '회원 정보에서 운동 가능 요일을 먼저 선택하세요.';
      if (selected.length<2) return '회차가 한 번뿐입니다. 간격을 유지하는 날짜 이동을 선택하세요.';
      if (plan.sessions.some(s=>!validDate(s.date)) || new Set(selected.map(s=>s.date)).size!==selected.length)
        return '회차 날짜를 확인하세요. 간격 조정은 하루에 한 회차씩 있는 주에서 비교합니다.';
      if (first && (!validDate(first) || first<start || first>addDays(start,6) || !days.includes(isoWeekday(first))))
        return '첫 운동일을 이번 주의 운동 가능 요일로 정하세요.';
      if (!adjustedWeekDates(plan,start,selected,days,first).length) {
        if (fullWeek)
          return '가능한 요일을 모두 사용하고 있어 회차 순서를 유지하면 다른 배치가 없습니다.';
        return '새 연속 운동일 없이 간격을 바꿀 수 없습니다. 첫 운동일과 앞뒤 주 일정을 확인하세요.';
      }
      return '회차별 장비 사용일, 날짜별 운동 제한과 검토 의견을 확인하세요.';
    }
    const last=addDays(start,6-daysBetween(selected[0].date,selected[selected.length-1].date));
    const possible=Array.from({length:daysBetween(start,last)+1},(_,i)=>addDays(start,i))
      .filter(date=>date!==selected[0].date && (!days || selected.every(s=>days.includes(isoWeekday(addDays(date,daysBetween(selected[0].date,s.date)))))));
    if (!possible.length) {
      if (fullWeek) return '가능한 요일을 모두 사용하고 있어 함께 옮길 수 없습니다. 일정을 다시 확인하고 회차별 날짜를 직접 조정하세요.';
      return '이번 주에는 간격과 가능 요일을 유지해 옮길 수 없습니다. 제한을 확인하고 회차별 날짜를 직접 조정하세요.';
    }
    if (first && validDate(first)) {
      const shift=daysBetween(selected[0].date,first);
      const dates=' 날짜·요일 기준 첫 운동일 후보는 '+possible.map(date=>date.replaceAll('-','‑')).join(', ')+'입니다.';
      if (!shift) return '기존 첫 운동일과 같습니다.'+dates;
      if (first<start || first>last) return '함께 옮기면 같은 주를 벗어납니다.'+dates;
      const blocked=selected.map(s=>addDays(s.date,shift)).find(date=>member.availableWeekdays && !member.availableWeekdays.includes(isoWeekday(date)));
      if (blocked) return '함께 이동하는 '+blocked+'은 운동 가능 요일이 아닙니다.'+dates;
    }
  }
  return '';
}
