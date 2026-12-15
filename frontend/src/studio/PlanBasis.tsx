import { comparePriority, draftPriority } from './plan/priority';
import { hasResponse, totalRepetitions } from './trainingResponse';
import { movementReasons, CARDS, GOAL_LABELS, confirmedResistanceDays, confirmedRecentSessions, confirmedTraining, daysBetween, needsResistanceDays, resistanceFrequency, sessionMinutes, sessionTimingReady, totals, validDate, type Exercise, type Member, type Plan, type Session } from './model';
import { selectedRecords, matchesRecord, doseText, sameAmount, sameMovementName, priorRecords, recordProblem } from './resistanceDose';
import { unresolved } from './tools';
import { validWeekdays } from './weekdays';
import { sharedPurpose } from './recoveryPurpose';

const lifts=(s:Session)=>s.exercises.filter(e=>e.kind==='resistance');
const compact=(value:string)=>value.normalize('NFKC').replace(/\s/g,'');
const matchingCard=(ex:Exercise)=>CARDS.find(c=>c.kind===ex.kind && (ex.cardId==='custom'||ex.cardId===c.id)
  && c.equipment===ex.equipment && sameMovementName(ex.name,c));

function adjacentWork(session:Session,other:Session) {
  const current=lifts(session), nearby=lifts(other);
  if (!current.length) return '현재 회차에 저항운동 없음';
  if (!nearby.length) return '해당 회차에 저항운동 없음';
  const common=new Set<string>();
  for (const ex of current) {
    const purpose=nearby.map(e=>sharedPurpose(ex,e)).find(Boolean);
    const card=matchingCard(ex);
    if (purpose) common.add(purpose);
    else if (!unresolved(ex.name) && nearby.some(e=>compact(e.name)===compact(ex.name) || (card && matchingCard(e)===card)))
      common.add(card?.name ?? ex.name.trim());
  }
  if (common.size) return '겹치는 저항운동·목적 · '+[...common].join(', ');
  return [...current,...nearby].some(e=>unresolved(e.purpose) || unresolved(e.name))
    ? '저항운동 이름·목적 확인 필요' : '저항운동 목적이 겹치지 않습니다.';
}

// A revised request changes the next draft, not the dates in the open plan.
function draftSchedule(member:Member,recent:number,strengthDays?:number) {
  const {daysPerWeek:cap,preferredDaysPerWeek:wanted,availableWeekdays:days}=member;
  if (member.recentResistanceDays!=null && strengthDays==null)
    return '최근 근력운동 일수와 전체 운동 횟수를 대조하세요.';
  const resistance=resistanceFrequency(member);
  if (wanted==null && (recent===0 || resistance===0)) return '새 초안의 희망 횟수를 직접 정하세요.';
  const allowed=Math.min(cap??0,days?.length??7);
  if (!cap || !Number.isInteger(cap) || cap<1 || cap>7 || (days!=null && !validWeekdays(days)) ||
      (wanted!=null && (!Number.isInteger(wanted) || wanted<1 || wanted>allowed)))
    return '새 초안의 가능한 요일과 횟수를 확인하세요.';
  const count=Math.min(wanted??resistance??recent,allowed);
  const source=wanted!=null?'희망 횟수 우선':resistance!=null?'최근 근력운동 일수 기준':'최근 전체 횟수 기준';
  const moreSessions=count>recent;
  const moreDays=strengthDays!=null && count>strengthDays;
  const change=[moreSessions && '전체 횟수',moreDays && '근력운동 일수'].filter(Boolean).join('·');
  const cardio=member.goal==='fitness'||member.goal==='body_composition';
  return <>새 초안 기준 · 주 {count}회 ({source})
    {change ? <><br/>{change} 증가 · 합의한 시작량이 없으면 확인한 저항운동도 1세트부터 제안합니다.</>
      : needsResistanceDays(member) && <><br/>근력운동 일수 미확인 · 수행 확인과 유효한 기록이 모두 없는 동작을 1세트부터 제안합니다. 합의한 시작량이 우선입니다.</>}
    {moreSessions && cardio && member.trainingProfile?.startAerobicMinutes==null && ' 유산소 기본 시간도 줄어듭니다.'}</>;
}

// Recompute from the open plan so comparisons stay meaningful after an edit or restore.
export function PlanBasis({member,plan,session}:{member:Member;plan:Plan;session:Session}) {
  if (member.rehab || member.goal==='rehab' || plan.goal==='rehab' || plan.origin!=='generated') return null;
  const recent=confirmedRecentSessions(member);
  const strengthDays=confirmedResistanceDays(member);
  const profile=member.trainingProfile;
  const verified=confirmedTraining(member);
  const week=Math.floor(daysBetween(plan.startDate,session.date)/7);
  const inPeriod=validDate(plan.startDate) && validDate(session.date) && week>=0 && week<plan.weeks;
  const weekly=plan.sessions.filter(s=>validDate(s.date) && Math.floor(daysBetween(plan.startDate,s.date)/7)===week);
  const count=weekly.length;
  const plannedDays=new Set(weekly.filter(s=>lifts(s).length).map(s=>s.date)).size;
  const adjacent=validDate(session.date) ? plan.sessions.filter(s=>validDate(s.date) &&
    Math.abs(daysBetween(s.date,session.date))===1).sort((a,b)=>a.date.localeCompare(b.date)) : [];
  const ready=sessionTimingReady(session);
  const duration=ready ? sessionMinutes(session) : null;
  const usePreference=member.preferredMinutes!=null && member.minutes!=null && member.preferredMinutes<=member.minutes;
  const budget=usePreference ? member.preferredMinutes : member.minutes;
  const difference=duration!=null && budget!=null ? +(budget-duration).toFixed(2) : null;
  const observed=lifts(session).filter(e=>profile?.familiarResistanceIds.includes(matchingCard(e)?.id??''));
  const cardio=session.exercises.filter(e=>e.kind==='aerobic');
  const confirmedCardio=verified ? CARDS.find(c=>c.id===profile?.aerobicCardId) : undefined;
  const differentCardio=confirmedCardio && cardio.some(e=>matchingCard(e)!==confirmedCardio);
  const order=session.exercises.map(e=>e.kind==='resistance'?'저항':e.kind==='aerobic'?'유산소':e.name.replace(/^(준비|정리) 움직임$/,'$1')||'이름 미입력')
    .filter((label,i,all)=>i===0 || label!==all[i-1]);
  const amount=totals([session]);
  const agreed=verified && profile?.startAerobicMinutes!=null;
  const {priority}=draftPriority(member);
  const strategy=priority ? (priority==='aerobic'?'유산소 먼저 · 시간 우선':'저항운동 먼저 · 세트 우선')+
    '을 선택했습니다. 합의한 분량과 상한을 먼저 지킵니다.' : {
    strength:'같은 목적에서 확인한 기준 동작이 있으면 우선 반복합니다. 조건이 같으면 최근 수행 기록과 장비가 일치하는 동작을 먼저 고릅니다.',
    hypertrophy:'같은 목적의 확인 동작을 번갈아 구성하고, 조건이 같으면 최근 수행 기록과 장비가 일치하는 동작을 먼저 배치합니다.',
    body_composition:confirmedCardio ? '준비 후 유산소를 먼저 배치하고 시간이 짧으면 유산소 시간을 우선합니다.' : '확인된 유산소 동작이 없어 체력 증진과 같은 순서와 배분을 사용합니다.',
    fitness:'준비 후 저항운동을 먼저 배치합니다.'+(agreed?'':' 시간이 짧으면 저항운동 세트를 우선합니다.'),
  }[plan.goal];
  return <details className="order-note plan-basis" aria-label="회차 구성과 입력 대조">
    <summary>{GOAL_LABELS[plan.goal]} · 회차 구성과 입력 대조</summary>
    {comparePriority(member,plan,session).map(note=><p key={note}>{note}</p>)}
    {verified && movementReasons(member,session).map(reason=><p key={reason}>{reason}</p>)}
    {adjacent.length>0 && <p><strong>연속 운동일</strong> · 실제 운동 시각과 회복 상태를 확인하세요.
      {adjacent.map(s=><span key={s.id}><br/>{s.date<session.date?'전날':'다음 날'} {s.date} · {s.title} · {adjacentWork(session,s)}</span>)}</p>}
    <p><strong>현재 순서</strong> · {order.join(' → ')||'운동 없음'}</p>
    <p>{member.goal===plan.goal ? '새 초안 기준 · '+strategy : '회원 목표가 바뀌었습니다. 현재 구성을 다시 확인하세요.'}</p>
    <dl>
      {ready && <><dt>저항 {amount.sets}세트</dt><dd>유산소 {Number(amount.aerobicMinutes.toFixed(2))}분</dd></>}
      {inPeriod && <><dt>{week+1}주차 {count}회</dt><dd>{recent==null && '근력운동 '+plannedDays+'일 · '}{member.preferredDaysPerWeek!=null?'희망 주 '+member.preferredDaysPerWeek+'회':'희망 횟수 미지정'} · 가능 주 {member.daysPerWeek??'?'}회</dd></>}
      <dt>{duration!=null?'예상 '+Number(duration.toFixed(2))+'분':'계산 대기'}</dt>
      <dd>{member.preferredMinutes!=null?'희망 '+member.preferredMinutes+'분 이내 · ':''}가능 {member.minutes??'?'}분</dd>
      {difference!=null && difference!==0 && <><dt>{difference>0?'여유':'초과'} 약 {Math.abs(difference)}분</dt><dd>{usePreference?'희망 시간 기준':'가능 시간 기준'}</dd></>}
    </dl>
    {recent!=null && inPeriod && <p>최근 7일({member.recentWeekEnd}까지) → {week+1}주차<br/>
      전체 운동 {recent}회 → {count}회 · 근력운동 {strengthDays!=null?strengthDays+'일':member.recentResistanceDays==null?'일수 미확인':'일수 상충'} → {plannedDays}일<br/>
      {member.goal===plan.goal && draftSchedule(member,recent,strengthDays)}</p>}
    {difference!=null && difference>0 && <p>여유 시간은 추가 운동량으로 계산하지 않습니다. {agreed || selectedRecords(member).some(r=>session.exercises.some(e=>matchesRecord(r,session,e)))?'선택한 시작량과 대조하세요.':'실제 수행 시간과 전환 시간을 확인하세요.'}</p>}
    {!verified && <p>기본 정보·환경을 확인하세요. 입력한 동작과 분량의 확인이 필요합니다.</p>}
    {verified && plan.goal==='strength' && !observed.length && <p>이 회차에 수행 확인 목록과 일치하는 저항운동이 없습니다. 실제 수행을 확인하세요.</p>}
    {verified && observed.length>0 && <p>수행 확인 목록과 일치 · {observed.map(e=>e.name).join(', ')}</p>}
    {verified && priorRecords(member,plan.startDate).filter(row=>!row.start).map(row=>{
      const ex=session.exercises.find(e=>matchesRecord(row,session,e));
      return ex && <p key={row.cardId}><strong>{ex.name} · 시작량 미선택</strong><br/>
        실제 수행 {row.performedOn} · {doseText(row.observed)}<br/>현재 · {doseText(ex)}</p>;
    })}
    {verified && selectedRecords(member).map(row=>{
      const match=session.exercises.find(ex=>matchesRecord(row,session,ex));
      if (!match) return null;
      const problem=recordProblem(member,row,plan.startDate);
      if (!row.start || problem) return <p key={row.cardId}>{match.name} · 시작량 확인 필요 · {problem}</p>;
      const matches=sameAmount(row.start,match);
      const matchesThisWeek=weekly.flatMap(s=>s.exercises.filter(e=>matchesRecord(row,s,e)));
      const reps=inPeriod ? totalRepetitions(matchesThisWeek) : null;
      return <p key={row.cardId}><strong>{match.name} · {matches?'시작량 일치':'시작량과 다름'}</strong><br/>
        {row.agreementOnly ? <>직접 합의 · 기본 정보 확인일 {member.information.confirmedAt}</> :
          <>실제 수행 {row.performedOn} · {doseText(row.observed)}</>}
        <br/>선택한 시작량 · {doseText(row.start)}
        {hasResponse(row) && <><br/>{reps==null?'주간 합계 계산 대기':
          '이번 주 같은 조건 · '+matchesThisWeek.length+'건 · 총 '+reps+'회'}</>}
        {!matches && <><br/>현재 · {doseText(match)}</>}</p>;
    })}
    {agreed ? <p>유산소 시작 합의 · {confirmedCardio?.name ?? '동작 확인 필요'} {profile.startAerobicMinutes}분</p>
      : confirmedCardio && <p>수행을 확인한 유산소 · {confirmedCardio.name}</p>}
    {(cardio.length>0 || confirmedCardio) && <p>현재 유산소 · {cardio.length
      ? cardio.map(e=>e.name).join(', ')+' '+(ready?Number(amount.aerobicMinutes.toFixed(2))+'분':'시간 확인 필요') : '없음'}
      {differentCardio && <><br/>확인한 종목과 다릅니다. 현재 종목의 수행 여부를 확인하세요.</>}</p>}
    <p>수행 반응을 확인한 뒤 분량을 조정하세요.</p>
  </details>;
}
