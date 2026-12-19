import {useLayoutEffect, useRef, useState} from 'react';
import {addDays, GOAL_LABELS, reviewIsCurrent, reviewPlan, sessionMinutes, sessionTimingReady,
  type FinalizedPlan, type Member, type Plan, type Review} from './model';
import {holdReasons, planEvidence, weekMeasures} from './plan/evidence';
import {edition} from './plan/references';
import {citationHistory} from './plan/review';
import {secondsLabel} from './sideDose';
import { DraftDecisions } from './DraftDecisions';
import './periodEvidence.css';

type Context = {member:Member; plan:Plan};
type Week = ReturnType<typeof weekMeasures>[number];

function minutes(value:number) {
  if (value===0) return '0분';
  const seconds=value*60;
  return Math.abs(seconds-Math.round(seconds))<1e-5 ? secondsLabel(Math.round(seconds)) : '약 '+secondsLabel(Math.ceil(seconds));
}

function Amount({row}:{row:Week}) {
  if (!row.count) return <>회차 없음</>;
  return <>{row.count}회 · 저항 {row.resistanceDays}일
    {row.amount ? <> {row.amount.sets}세트 · 유산소 {minutes(row.amount.aerobicMinutes)}</> : ' · 분량 확인 필요'}</>;
}

function Weeks({member,plan,before}:{before?:Plan|null} & Context) {
  const rows=weekMeasures(member,plan);
  const original=before && weekMeasures(member,before);
  const same=original && before?.startDate===plan.startDate && original.length===rows.length;
  if (!rows.length) return null;
  return <div className="period-weeks">
    {original && !same && <p>기존 초안은 {before!.startDate} 시작 · {before!.weeks}주 · {before!.sessions.length}회입니다.
      기간 또는 집계 조건이 달라 새 초안만 표시합니다.</p>}
    {rows.map((row,index)=><div key={row.start}>
      <strong>{index+1}주</strong> <small>{row.start.slice(5)} ~ {addDays(row.start,6).slice(5)}</small>
      {same && <span>현재　<Amount row={original[index]}/></span>}
      <b>{before && '후보　'}<Amount row={row}/></b>
    </div>)}
  </div>;
}

function Literature({member,plan,review}:Context & {review:Review}) {
  const {status,rows}=planEvidence(member,plan,review.findings.some(f=>f.blocking));
  if (status!=='ready') return <p className="period-hold">문헌 대조 보류 · {holdReasons[status]}</p>;
  const has=(id:string)=>rows.some(r=>r.id===id);
  const dates=[...new Set(plan.sessions.filter(s=>s.exercises.some(e=>e.kind==='resistance')).map(s=>s.date))].sort();
  const consecutive=dates.filter((d,i)=>i>0 && addDays(dates[i-1],1)===d);
  return <>
    <p className="period-caption">일반 성인 지침 · 회원의 운동 허가나 첫 회차 목표로 사용하지 마세요.</p>
    {has('who-moderate') && <p>유산소는 모든 강도의 계획 시간입니다. 실제 강도와 계획 밖 활동을 확인하세요. 중강도와 고강도 기준은 각각의 대안입니다.</p>}
    {has('who-strength-days') && <p>저항운동은 같은 날 여러 회차를 하루로 셉니다. 주요 근육군과 실제 강도를 따로 확인하세요.</p>}
    {has('kr-rest-days') && consecutive.length>0 && <p className="period-hold">전날에도 저항운동이 있는 날 · {consecutive.join(', ')}.
      같은 부위를 쓰는지 확인하고 필요하면 주간 대안을 비교하세요.</p>}
    <ul>{rows.map(row=><li key={row.id}>{row.sentence}
      <a href={row.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
        {row.author} · {row.version} · {row.location} ↗</a>
    </li>)}</ul>
    <small>로컬 판본 {edition.registry} · 재확인 기한 {edition.through} · 출처는 외부에서 열립니다.</small>
  </>;
}

export function ReviewEvidence({member,plan,review}:Context & {review:Review}) {
  return <details className="period-evidence no-print">
    <summary>주차별 분량과 문헌</summary>
    <Weeks member={member} plan={plan}/>
    <Literature member={member} plan={plan} review={review}/>
  </details>;
}

export function CandidateEvidence({member,plan,before}:Context & {before:Plan}) {
  const [open,setOpen]=useState(false);
  return <details className="period-evidence no-print" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>적용 전 주차별 분량과 문헌 비교</summary>
    {open && <>
      <Weeks member={member} plan={plan} before={before}/>
      <Literature member={member} plan={plan} review={reviewPlan(member,plan)}/>
    </>}
  </details>;
}

export function HistoricalEvidence({snapshot}:{snapshot:FinalizedPlan}) {
  const record=snapshot.review.evidence;
  return <details className="period-evidence period-history no-print">
    <summary>전문가용 · 확정 당시 문헌 기록</summary>
    {citationHistory(snapshot)!=='matched' || !record
      ? <p>당시 문헌을 현재 판본으로 대조할 수 없습니다. 이전 확정 내용은 유지됩니다.</p>
      : <><p>자료 {record.registry} · 확정 당시 기록입니다. 현재 적용 여부는 다시 확인하세요.</p>
        {record.citations.length ? <ul>{record.citations.map(text=><li key={text}>{text}</li>)}</ul>
          : <p>당시 대조한 일반 지침이 없습니다.</p>}</>}
  </details>;
}

export function DraftPreview({member,plan,before,original,bodyRevision,close,accept}:Context & {
  before:Plan|null; original?:{member:Member;day:string}; bodyRevision:number; close:()=>void; accept:(review:Review)=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const general=!member.rehab && plan.goal!=='rehab';
  const [showReasons,setShowReasons]=useState(false);
  const [review,setReview]=useState<Review|null>(null);
  const [replaceChecked,setReplaceChecked]=useState<Review|null>(null);
  const current=reviewIsCurrent(review,member,plan,bodyRevision);
  const blockers=review?.findings.filter(f=>f.blocking)??[];
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useLayoutEffect(()=>{
    if(review)dialog.current?.querySelector('[role=status]')?.scrollIntoView({block:'nearest'});
  },[review]);
  return <dialog ref={dialog} className="period-preview no-print" aria-labelledby="preview-title"
    onCancel={e=>{e.preventDefault();close();}}>
    <header><div><small>적용 전 · {plan.startDate} 시작</small>
      <h2 id="preview-title">{GOAL_LABELS[plan.goal]} · {plan.weeks}주 초안</h2></div>
      <button type="button" onClick={close}>닫기</button></header>
    <div className="period-evidence">
      <p>주 {member.daysPerWeek}회 이내 · 회당 {member.minutes}분 이내 · 총 {plan.sessions.length}회</p>
      {before && <p className="period-hold">적용하면 현재 초안 전체가 교체됩니다. 이전 확정본은 유지됩니다.</p>}
      <Weeks member={member} plan={plan} before={before}/>
      <details className="period-sessions" onToggle={e=>setShowReasons(e.currentTarget.open)}>
        <summary>날짜별 운동과 장비{general && ' · 분량과 선택 이유'}</summary>
        {general && showReasons && <DraftDecisions member={member} plan={plan} before={before} original={original}/>}
        {general && <strong>전체 일정 · 운동 순서와 장비</strong>}
        {plan.sessions.map(s=><div key={s.id}>
          <strong>{s.date} · {sessionTimingReady(s,member.rehab) ? minutes(sessionMinutes(s)) : '시간 확인 필요'}</strong>
          <p>{s.exercises.map(e=>e.name+' ('+e.equipment+')').join(' → ')}</p>
        </div>)}
      </details>
      <p>시간·단위·장비·제한을 검사한 뒤 문헌과 대조합니다. 적용 전까지 현재 작업은 바뀌지 않습니다.</p>
      {review && (current ? <>
        <div role="status">{blockers.length ? '확인할 필수 항목 '+blockers.length+'건' : '필수 항목 충돌 없음 · 전문가 검토 필요'}</div>
        {blockers.map(f=><p key={f.id}>{f.title} · {f.detail}</p>)}
        <Literature member={member} plan={plan} review={review}/>
      </> : <p role="alert">검토 기준이 바뀌었습니다. 다시 검사하세요.</p>)}
    </div>
    <footer>
      {before && current && review && !blockers.length && <label className="confirm-replace">
        <input type="checkbox" checked={replaceChecked===review}
          onChange={e=>setReplaceChecked(e.currentTarget.checked ? review : null)}/>
        현재 초안의 수정 내용을 교체합니다
      </label>}
      <button type="button" onClick={close}>조건으로 돌아가기</button>
      {current && review ? <button className="primary" disabled={!!blockers.length || (!!before && replaceChecked!==review)}
        onClick={()=>accept(review)}>{before?'현재 초안 교체':'이 초안으로 편집'}</button>
        : <button className="primary" onClick={()=>setReview(reviewPlan(member,plan,bodyRevision))}>초안 검사와 문헌 대조</button>}
    </footer>
  </dialog>;
}
