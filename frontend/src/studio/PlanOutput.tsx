import { useEffect, useRef, useState } from 'react';
import { seoulDate } from './dates';
import { HandoutContent } from './Handout';
import type { Handout } from './handoutDocument';
import './planOutput.css';

// The navigation and printable content share one date-sorted, finalized document.
export function PlanOutput({document}:{document:Handout}) {
  const article=useRef<HTMLElement>(null);
  const viewer=useRef<HTMLDialogElement>(null);
  const [presenting,setPresenting]=useState(false);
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
      <button className="present-plan" type="button" aria-haspopup="dialog" onClick={()=>{
        setPicked(selected);
        setPresenting(true);
        viewer.current?.showModal();
      }}>회원에게 보여주기</button>
    </nav>}
    <dialog ref={viewer} className="plan-viewer no-print" aria-label="회원용 회차 안내"
      onClose={()=>setPresenting(false)}>
      {presenting && document.plan && sessions[selected] && <>
        <nav aria-label="회원용 회차 전환">
          <button type="button" disabled={selected===0} onClick={()=>setPicked(selected-1)}>이전 회차</button>
          <strong aria-live="polite">{selected+1} / {sessions.length}</strong>
          <button type="button" disabled={selected===sessions.length-1} onClick={()=>setPicked(selected+1)}>다음 회차</button>
          <button type="button" onClick={()=>viewer.current?.close()}>닫기</button>
        </nav>
        <MemberSession key={selected} document={document} index={selected}/>
      </>}
    </dialog>
    <article ref={article} className="member-output"><HandoutContent document={document} caption="회원용 운동계획서"/></article>
  </>;
}

// Read only the projected edition. Changing sessions replaces the scroll container.
function MemberSession({document,index}:{document:Handout;index:number}) {
  const plan=document.plan;
  const session=plan?.sessions[index];
  if(!plan || !session)return null;
  const timing=document.sections.filter(section=>section.role==='session')[index];
  const period=document.sections.find(section=>section.title==='기간과 목표');
  return <section className="member-session" tabIndex={0} aria-label={index+1+'회차 운동 안내'}>
    <div className="member-session-body">
      <p className="member-session-period">{document.title} · {document.edition}<br/>{period?.lines[0]?.replace(/ · Asia\/Seoul$/, ' · 한국 시간')}</p>
      <h1>{session.title || (index+1)+'회차'}</h1>
      <p className="member-session-date">{session.date} · 약 {session.duration??session.minutes+'분'}</p>
      {plan.limits.map((item,i)=><section className="member-limit" key={i}>
        <h2>{item.title}</h2>{item.lines.map((line,j)=><p key={j}>{line}</p>)}
      </section>)}
      <div className="member-order" role="group" aria-label="운동으로 이동">
        {session.rows.map((row,i)=><button key={i} type="button" onClick={event=>{
          const target=event.currentTarget.closest('.member-session-body')?.querySelectorAll<HTMLElement>('ol > li')[i];
          target?.focus({preventScroll:true});
          target?.scrollIntoView({block:'start'});
        }}><span>{i+1}. {row.name}{row.hand && ' · '+row.hand}</span><strong>{row.dose}</strong></button>)}
      </div>
      <section className="member-guidance">
        <h2>조절 기준과 다음 확인</h2>
        <p>{plan.progression}</p><p>다음 확인일 {plan.checkpoint}</p>
      </section>
      <ol>{session.rows.map((row,i)=><li key={i} tabIndex={-1}>
        <header>
          <h2>{i+1}. {row.name}{row.hand && ' · '+row.hand}</h2>
          <strong>{row.dose}</strong>
        </header>
        <p className="member-exercise-rest">{row.singleSet ? '세트 간 휴식 없음 (설정 휴식 '+row.rest+')' : '휴식 '+row.rest}</p>
        <dl>
          {[
            ['현장 조건',row.site],['자세',row.posture],['장비',row.equipment],['설정',row.setup],
            ['시간',row.timing],['강도',row.intensity],['방법',row.instructions],
            ['부하 결정',row.load],['조절·중단',row.adjustment],['목적',row.purpose],
          ].map(([label,value])=>value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </li>)}</ol>
      {timing?.lines.map((line,i)=><p className="member-session-period" key={i}>{line}</p>)}
    </div>
  </section>;
}
