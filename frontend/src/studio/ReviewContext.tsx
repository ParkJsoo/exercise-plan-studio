import { sideInfo } from './sideMovement';
import type { VisitAction } from './visitModel';
import { useMemo } from 'react';
import { CARDS, confirmedRecentSessions, daysBetween, GOAL_LABELS, sessionMinutes, sessionTimingReady, type Fact, type Member, type Plan, type Session } from './model';
import { briefMinutes } from './AlternativeImpact';
import './reviewContext.css';

const status = {confirmed:'확인됨', not_applicable:'해당 없음', conflict:'자료 간 상충', unknown:'미확인'};

function RecordLine({label, fact}: {label:string; fact:Fact}) {
  const state = label==='운동 제한' && fact.status==='not_applicable' ? '없음으로 기록' : status[fact.status];
  return <div>
    <dt>{label} · {state}</dt>
    {fact.value.trim() && <dd>{fact.value}</dd>}
    <dd className="record-source">{fact.source || '출처 미확인'} · {fact.confirmedAt || '날짜 미확인'}</dd>
  </div>;
}

// These notes are for the professional only. Never add them to the handout.
function HealthContext({member}:{member:Member}) {
  const rehab=member.rehab;
  return <dl className="review-records">
    <RecordLine label="건강 메모" fact={member.health}/>
    <RecordLine label="운동 제한" fact={member.restrictions}/>
    {rehab && <div>
      <dt>재활 지시 · {status[rehab.status]}</dt>
      <dd>{[rehab.protocol,rehab.version,rehab.stage].filter(Boolean).join(' · ')}</dd>
      <dd>{rehab.restrictions}</dd>
      <dd>기능·동반 처치 · {rehab.functionalStatus || '미확인'}</dd>
      <dd>진행 조건 · {rehab.progression || '미확인'}</dd>
      <dd className="record-source">{rehab.source} · {rehab.confirmedAt}</dd>
    </div>}
  </dl>;
}

export function VisitReviewContext({member,actions}:{member:Member; actions:VisitAction[]}) {
  const selected=actions.filter(a=>a.kind==='exercise' && a.status==='selected');
  if (!selected.length) return null;
  return <details className="review-context no-print">
    <summary>상담자 전용 · 건강 기록과 선택 운동 대조</summary>
    <HealthContext member={member}/>
    <strong>선택 운동</strong>
    {selected.map(a=>{
      const measured=sideInfo({...a,name:a.title});
      const amount=measured ? measured.summary : a.amount.trim();
      return <p key={a.id}>{a.title || '운동명 미확인'} · {amount || '실행량 확인 필요'}</p>;
    })}
  </details>;
}

export function PlanReviewContext({member,plan,onSession,onMember}:{
  member: Member; plan: Plan; onSession:(session:Session)=>void; onMember:(field:'health'|'rehab',trigger:HTMLButtonElement)=>void;
}) {
  const sessions=useMemo(()=>[...plan.sessions].sort((a,b)=>a.date.localeCompare(b.date)),[plan]);
  const longest=useMemo(()=>sessions.length && sessions.every(s=>sessionTimingReady(s,member.rehab))
    ? sessions.reduce((a,b)=>sessionMinutes(b)>sessionMinutes(a)?b:a) : null,[sessions,member.rehab]);
  const counts=Array<number>(plan.weeks).fill(0);
  for (const session of sessions) counts[Math.floor(daysBetween(plan.startDate,session.date)/7)]++;
  const recent=confirmedRecentSessions(member);
  const names=[...new Set(sessions.flatMap(s=>s.exercises.map(ex=>ex.name)))];
  return <section className="review-context no-print" aria-label="확정 전 회원 기록 대조">
    <strong className="review-scope">{GOAL_LABELS[plan.goal]} · {plan.weeks}주 {sessions.length}회</strong>
    {longest && <p className="review-longest">가장 긴 회차 · {longest.date}<br/>
      <b>예상 {briefMinutes(sessionMinutes(longest))}</b>{member.minutes!=null && ' / 상한 '+member.minutes+'분'}
    </p>}
    <HealthContext member={member}/>
    <div className="context-actions">
      <button type="button" onClick={event=>onMember('health',event.currentTarget)}>건강 기록 수정</button>
      {member.rehab && <button type="button" onClick={event=>onMember('rehab',event.currentTarget)}>허용표 대조</button>}
    </div>
    <h4>계획에 포함된 운동</h4>
    <p>{names.join(' · ')}</p>
    <details>
      <summary>회차별 운동 확인·수정</summary>
      {sessions.map((s,i)=><button type="button" key={s.id} onClick={()=>onSession(s)}>
        <b>{i+1}회차 · {s.date}</b>
        {sessionTimingReady(s,member.rehab) && <span>예상 {briefMinutes(sessionMinutes(s))}</span>}
        <span>{s.exercises.map(e=>e.name).join(' · ')}</span>
      </button>)}
    </details>
    <details>
      <summary>회원 요청과 제외 기간 대조</summary>
      <p>현재 계획 · {counts.map((n,i)=>(i+1)+'주 '+n+'회').join(' / ')}</p>
      {recent!=null && <p>최근 7일 · {member.recentWeekEnd}까지 {recent}회</p>}
      {!member.rehab && member.goal!=='rehab' && <p>
        {member.preferredDaysPerWeek!=null && '희망 주 '+member.preferredDaysPerWeek+'회 · '}
        {member.preferredMinutes!=null && '희망 회당 '+member.preferredMinutes+'분 · '}
        가능 주 {member.daysPerWeek}회
      </p>}
      <p>경험 · {member.experience}</p><p>현재 활동 · {member.activity}</p><p>환경 · {member.information.value}</p>
      {member.exerciseChoices?.map((c,i)=><p key={i}>{CARDS.find(card=>card.id===c.cardId)?.name ?? c.cardId} · {{prefer:'선호',avoid:'덜 선호',exclude:'제외',unable:'수행 불가'}[c.kind]} · {c.from?c.from+' ~ '+c.to:'기간 전체'}</p>)}
      <p>경험·활동 메모만으로 운동량을 늘리지 않습니다. 최근 횟수와 수행한 동작별 분량은 회원 정보에서 따로 확인하세요.</p>
      <p>누락된 요청은 회원 정보의 운동 선호와 제외에서 지정하세요.</p>
    </details>
    <p className="context-reminder">다음 확인 · {plan.checkpoint}<br/>자동 검사가 놓친 제한이 있는지 원문과 대조하세요.</p>
  </section>;
}
