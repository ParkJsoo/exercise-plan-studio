import { useEffect, useRef, useState } from 'react';
import { seoulDate } from './dates';
import { HandoutContent } from './Handout';
import type { Handout } from './handoutDocument';
import './planOutput.css';

// The navigation and printable content share one date-sorted, finalized document.
export function PlanOutput({document}:{document:Handout}) {
  const article=useRef<HTMLElement>(null);
  const [today,setToday]=useState(()=>seoulDate());
  const [picked,setPicked]=useState<number|null>(null);
  useEffect(()=>{
    const update=()=>setToday(seoulDate());
    const timer=window.setInterval(update,60_000);
    window.addEventListener('focus',update);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',update);};
  },[]);
  const sessions=document.plan?.sessions??[];
  const next=sessions.findIndex(s=>s.date>=today);
  const selected=picked??Math.max(0,next);
  function open(){
    const heading=article.current?.querySelectorAll<HTMLHeadingElement>('[data-plan-session]')[selected];
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start'});
  }
  return <>
    {sessions.length>0 && <nav aria-label="확정본 회차 이동" className="plan-jump no-print">
      <label>회차 찾기 <small>전체 {sessions.length}회 · 한국 시간 기준</small>
        <select aria-label="확정본 회차 선택" value={selected} onChange={e=>setPicked(Number(e.target.value))}>
          {sessions.map((s,i)=><option key={i} value={i}>
            {s.date===today?'오늘 · ':i===next?'다음 · ':''}{i+1}회차 · {s.date} · 약 {s.duration??s.minutes+'분'}
          </option>)}
        </select>
      </label>
      <button type="button" onClick={open}>회차 보기</button>
    </nav>}
    <article ref={article} className="member-output"><HandoutContent document={document} caption="회원용 운동계획서"/></article>
  </>;
}
