import {useState} from 'react';
import {changedInputs, sessionDecision} from './plan/decisions';
import {seoulDate, sessionMinutes, type Plan, type Member} from './model';
import {secondsLabel} from './sideDose';

type Props={member:Member;plan:Plan;before:Plan|null;original?:{member:Member;day:string}};

export function DraftDecisions({member,plan,before,original}:Props) {
  const [index,setIndex]=useState(0);
  const session=plan.sessions[index];
  const samePeriod=before?.startDate===plan.startDate && before.weeks===plan.weeks;
  const compare=samePeriod && original && !original.member.rehab && original.member.goal!=='rehab';
  const prior=compare?before.sessions.find(s=>s.date===session.date):undefined;
  const dropped=compare?before.sessions.filter(s=>!plan.sessions.some(x=>x.date===s.date)):[];
  const changes=compare?changedInputs(original.member,member):[];
  if(compare && original.day!==seoulDate())changes.push('생성 기준일 '+original.day+' → '+seoulDate());
  const {limit,rows,removed,notes}=sessionDecision(member,plan,session,prior);
  return <div className="draft-decisions">
    {before && !compare && <p className="period-hold">회차 비교 보류 · {samePeriod
      ? '기존 초안의 생성 당시 조건을 확인할 수 없습니다.' : '시작일 또는 기간이 다릅니다.'} 새 초안의 구성만 표시합니다.</p>}
    {compare && <p><strong>현재 초안 생성 때와 비교</strong><br/>
      {changes.join(' · ')||'비교한 입력 조건이 같습니다.'}</p>}
    <label>회차별 분량과 선택 이유
      <select value={index} onChange={e=>setIndex(Number(e.target.value))}>
        {plan.sessions.map((s,i)=><option key={s.id} value={i}>{s.date} · {s.title} · {secondsLabel(Math.ceil(sessionMinutes(s)*60-1e-6))}</option>)}
      </select>
    </label>
    {compare && !prior && <p>기존 초안에 같은 날짜의 회차가 없어 새 구성만 표시합니다.</p>}
    {dropped.length>0 &&
      <p>새 초안에 없는 날짜 · {dropped.map(s=>s.date).join(', ')}</p>}
    <p className="draft-rule"><strong>{member.preferredMinutes!=null?'희망':'가능'} 시간 {limit}분 이내</strong>
      {notes.map(note=><span key={note}>{note}</span>)}</p>
    {prior && <small>같은 날짜의 현재 초안 → 새 초안 · 분량이 늘면 수행 가능 여부를 확인하세요.</small>}
    <ul>{rows.map(({exercise:e,status,dose,reason,changes},i)=><li key={e.id}>
      <strong>{i+1}. {e.name} ({e.equipment})</strong>{status && <b className={status==='분량 유지'?'':'changed'}>{status}</b>}
      <span>{dose}</span>
      {changes.length>0 && <span>{changes.join(' · ')}</span>}
      {reason && <small>{reason}</small>}
    </li>)}
    {removed.map(line=><li key={line}><strong>새 회차에서 빠짐</strong><span>{line}</span></li>)}</ul>
  </div>;
}
