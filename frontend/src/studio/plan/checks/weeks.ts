import { daysBetween, validDate } from '../../dates';
import { confirmedRecentSessions, confirmedResistanceDays, confirmedTraining } from '../member';
import { wholePositive } from '../timing';
import type { Session } from '../types';
import { adjacentSessions, unusedPreferences, weekIncreases, weeklyResistance } from '../weekly';
import type { ReviewContext } from './inputs';

export function checkWeeks(context: ReviewContext) {
  const {member, plan, add, pendingChoice, rehab, days, compareRequest} = context;
  for (const {left,right,gap,overlap} of adjacentSessions(plan)) {
    if (gap<=1 && overlap) add('option',false,'인접 회차의 반복 구성 확인',
      left.date+' ~ '+right.date+' · 날짜 간격 '+gap+'일 · 공통 '+overlap+
      '. 실제 수행 시각과 회복 상태를 확인하세요.',{sessionId:right.id});
  }
  let priorWeek:Session[]=[];
  if (validDate(plan.startDate)) for (let week = 0; week < plan.weeks; week++) {
    const sessions = plan.sessions.filter((session) => { const day = daysBetween(plan.startDate, session.date); return day >= week * 7 && day < (week + 1) * 7; });
    if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.sourceConfirmed) {
      const changes=weekIncreases(priorWeek,sessions,member.inventory);
      if (changes) add('option',false,(week+1)+changes.title,
        changes.detail+'\n전주 수행 여부·노력도·회복·불편을 확인한 뒤 유지하거나 조정하세요.',
        {sessionId:changes.sessionId});
      if (sessions.length && (plan.goal==='strength' || plan.goal==='hypertrophy')) {
        const current=weeklyResistance(sessions);
        const missing=weeklyResistance(priorWeek).patterns.filter(p=>!current.patterns.includes(p));
        if (!current.any || missing.length) add('option',false,(week+1)+'주 저항운동 구성 확인',
          (current.any?'전주에 있던 목적이 이번 주에 없습니다 · '+missing.join(', ')+'.':'이번 주 회차에 저항운동이 없습니다.')+
          ' 목표와 회복 계획에 따른 구성인지 확인하세요.',{sessionId:sessions[0].id});
      }
      priorWeek=sessions;
    }
    if (wholePositive(member.daysPerWeek) && sessions.length > member.daysPerWeek) add("conflict", true, `${week + 1}주 횟수 제한 초과`, `${sessions.length}회 / 확인한 상한 ${member.daysPerWeek}회. 같은 날 여러 세션도 각각 계산합니다.`, {sessionId:sessions[0]?.id});
    if (rehab && wholePositive(rehab.maxSessionsPerWeek) && sessions.length > rehab.maxSessionsPerWeek) add("conflict", true, `${week + 1}주 재활 허용 횟수 초과`, `${sessions.length}회 / 담당자가 확인한 상한 ${rehab.maxSessionsPerWeek}회.`, {sessionId:sessions[0]?.id});
    if (rehab?.sessionsPerWeek!=null && sessions.length!==rehab.sessionsPerWeek)
      add('conflict',true,(week+1)+'주 재활 지시 횟수 불일치',sessions.length+'회 / 지시 '+rehab.sessionsPerWeek+'회. 누락·중복된 회차를 확인하세요.',{sessionId:sessions[0]?.id,planField:sessions.length?undefined:'schedule'});
    if (rehab?.sessionsPerWeek!=null) {
      const seen=new Set<string>();
      for (const session of sessions) {
        if (seen.has(session.date)) add('unsupported',true,'같은 날 여러 재활 회차',
          session.date+' · 주당 횟수를 지정한 지시는 서로 다른 날에 한 회차씩 구성하세요.',
          {sessionId:session.id,planField:'schedule'});
        seen.add(session.date);
      }
    }
    if (rehab && !sessions.length && rehab.sessionsPerWeek==null) add('unknown',true,(week+1)+'주 재활 일정 확인','빈 주는 자동으로 휴식 주로 처리할 수 없습니다.',{planField:'schedule'});
    if (sessions.length === 0 && !rehab) add("option", false, `${week + 1}주는 휴식 주`, "전체 기간 중 세션이 없는 구간입니다. 의도한 휴식 주인지 확인하세요.");
    const recent=confirmedRecentSessions(member);
    const resistanceDays=confirmedResistanceDays(member);
    const plannedDays=new Set(sessions.filter(s=>s.exercises.some(e=>e.kind==='resistance')).map(s=>s.date)).size;
    if (resistanceDays!=null && plannedDays>resistanceDays) {
      add('option',false,(week+1)+'주 근력운동 일수 증가',
        '최근 근력운동 '+resistanceDays+'일 → 계획 '+plannedDays+'일. 빈도와 회복 반응을 함께 대조하세요.',
        {memberField:'recentSessions'});
    }
    if (recent!=null && sessions.length>recent) {
      add('option',false,(week+1)+'주 최근 운동 횟수보다 많음',
        '최근 7일 '+recent+'회 → 계획 '+sessions.length+'회. 희망 횟수와 회차 사이 수행 반응을 확인하세요.',
        {sessionId:sessions[0].id,planField:'schedule'});
    }
    if (compareRequest && member.preferredDaysPerWeek != null) {
      if (sessions.length !== member.preferredDaysPerWeek) add("option", false, (week + 1) + "주 희망 횟수와 다름",
        sessions.length + "회 / 희망 " + member.preferredDaysPerWeek + "회. 의도한 변경인지 확인하세요.", {planField:"schedule"});
    } else if (recent==null && !rehab && member.goal!=='rehab' && sessions.length && sessions.length < Math.min(member.daysPerWeek ?? 0, days?.length ?? 7)) add("option", false, `${week + 1}주 활동 횟수 확인`, "가능한 횟수보다 적게 구성했습니다. 목표와 지속 가능성을 검토하세요.");
  }
  if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.origin==='generated' && plan.sessions.length) {
    if (!pendingChoice && confirmedTraining(member) && validDate(plan.startDate) && Number.isInteger(plan.weeks) &&
        plan.weeks>=1 && plan.weeks<=8 && member.exerciseChoices?.length) {
      const unused=unusedPreferences(member,plan);
      if (unused.length) add('option',false,'선호 운동 미배정',unused.join('\n')+
        '\n선호는 필수 조건이 아닙니다. 합의한 분량과 가능한 시간, 장비를 대조하세요.',{memberField:'exerciseChoices'});
    }
    const {patterns}=weeklyResistance(plan.sessions);
    const gaps=['상체 당기기','상체 밀기','하체 운동'].filter(p=>!patterns.includes(p));
    if(gaps.length) add('option',false,gaps.join('·')+(gaps.at(-1)==='하체 운동'?'은':'는')+' 현재 초안에 없음',
      '기간 전체에서 확인하지 못한 운동 목적입니다. 의도한 구성인지 확인하고, 추가할 때는 가능한 동작과 장비, 시간, 회복 상태를 먼저 대조하세요.');
  }
  if (member.goal === "body_composition") add("option", false, "체성분 재확인", "확인된 측정일·조건이 있는 수치만 비교합니다. 체성분만으로 부하·통증 원인·기능·재활 단계를 정하지 않습니다.");
}
