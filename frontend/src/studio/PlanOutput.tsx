import { ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Monitor, X } from 'lucide-react';
import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import { daysBetween, seoulDate } from './dates';
import { HandoutContent } from './Handout';
import type { ExerciseRow, Handout } from './handoutDocument';
import './planOutput.css';

// The chooser, member view and printable document all use the same finalized edition.
export function PlanOutput({document,onSession}:{document:Handout;onSession?:(index:number)=>void}) {
  const article=useRef<HTMLElement>(null);
  const viewer=useRef<HTMLDialogElement>(null);
  const picker=useRef<HTMLSelectElement>(null);
  const [presenting,setPresenting]=useState(false);
  const [full,setFull]=useState(false);
  const [today,setToday]=useState(()=>seoulDate());
  const [picked,setPicked]=useState<number|null>(null);
  useEffect(()=>{
    const update=()=>setToday(seoulDate());
    const timer=window.setInterval(update,60_000);
    window.addEventListener('focus',update);
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',update);};
  },[]);

  const plan=document.plan;
  const sessions=plan?.sessions??[];
  const next=sessions.findIndex(s=>s.date>=today);
  const selected=picked??Math.max(0,next);
  useLayoutEffect(()=>onSession?.(selected),[onSession,selected]);
  const sessionWeeks=plan ? sessions.map(s=>Math.floor(daysBetween(plan.start,s.date)/7)) : [];
  const weeks=Array.from({length:plan?.weeks??0},(_,week)=>sessionWeeks.indexOf(week));

  // Follow the Seoul date only until someone starts reading this edition.
  function keepSession(){setPicked(selected);}
  function showSession() {
    keepSession();
    const heading=full ? article.current?.querySelectorAll<HTMLHeadingElement>('[data-plan-session]')[selected]
      : article.current?.querySelector<HTMLHeadingElement>('.session-title');
    heading?.focus({preventScroll:true});
    heading?.scrollIntoView({block:'start'});
  }
  function returnToPicker(){
    picker.current?.focus({preventScroll:true});
    picker.current?.scrollIntoView({block:'center'});
  }
  return <>
    {plan && sessions.length>0 && <nav aria-label="확정본 회차 이동" className="plan-jump no-print">
      {weeks.length>1 && <label>주차
        <select aria-label="확정본 주차 선택" value={sessionWeeks[selected]} onChange={e=>setPicked(weeks[Number(e.target.value)])}>
          {weeks.map((first,week)=><option key={week} value={week} disabled={first<0}>
            {week+1}주차{first<0?' · 일정 없음':''}
          </option>)}
        </select>
      </label>}
      <label className="session-picker">회차 <small>전체 {sessions.length}회 · 한국 시간</small>
        <select ref={picker} aria-label="확정본 회차 선택" value={selected} onChange={e=>setPicked(Number(e.target.value))}>
          {sessions.map((s,i)=><option key={i} value={i}>
            {s.date===today?'오늘 · ':i===next?'다음 · ':''}{i+1}회차 · {s.date.slice(5).replace('-','/')}
          </option>)}
        </select>
      </label>
      <button type="button" onClick={showSession}>회차 보기</button>
      <button className="present-plan" type="button" aria-haspopup="dialog" onClick={()=>{
        keepSession();
        setPresenting(true);
        viewer.current?.showModal();
      }}><Monitor size={18} aria-hidden="true"/>회원에게 보여주기</button>
    </nav>}
    <article ref={article} className="member-output" data-view={full || !sessions.length?'full':'session'}>
      {sessions.length>0 && <>
        <div className="plan-view-tools no-print">
          {full ? <button type="button" onClick={returnToPicker}><ArrowUp size={16} aria-hidden="true"/>회차 선택으로</button> : <strong>{document.title}</strong>}
          <button type="button" onClick={()=>{keepSession();setFull(!full); if(full)returnToPicker();}}>
            {full?'선택 회차 보기':'전체 계획 보기'}
          </button>
        </div>
        {!full && <MemberSession key={selected} document={document} index={selected} onRead={keepSession}/>}
      </>}
      <div className="full-handout">
        <HandoutContent document={document} caption="회원용 운동계획서"/>
      </div>
      {!full && sessions.length>0 && <button type="button" className="return-picker no-print" onClick={returnToPicker}>
        <ArrowUp size={16} aria-hidden="true"/>회차 선택으로
      </button>}
    </article>
    <dialog ref={viewer} className="plan-viewer no-print" aria-label="회원용 회차 안내"
      onClose={()=>setPresenting(false)}>
      {presenting && plan && sessions[selected] && <>
        <nav aria-label="회원용 회차 전환">
          <button type="button" aria-label="이전 회차" disabled={selected===0} onClick={()=>setPicked(selected-1)}>
            <ChevronLeft size={20} aria-hidden="true"/><span>이전 회차</span>
          </button>
          <strong aria-live="polite">{selected+1} / {sessions.length}</strong>
          <button type="button" aria-label="다음 회차" disabled={selected===sessions.length-1} onClick={()=>setPicked(selected+1)}>
            <span>다음 회차</span><ChevronRight size={20} aria-hidden="true"/>
          </button>
          <button type="button" onClick={()=>{
            const body=viewer.current?.querySelector<HTMLElement>('.member-session');
            body?.focus({preventScroll:true});
            body?.scrollTo(0,0);
          }}><ArrowUp size={16} aria-hidden="true"/>운동 순서</button>
          <button type="button" onClick={()=>viewer.current?.close()}><X size={17} aria-hidden="true"/>닫기</button>
        </nav>
        <MemberSession key={selected} document={document} index={selected} presenting/>
      </>}
    </dialog>
  </>;
}

// Only the projected session and its plan-wide limits belong in the member view.
function MemberSession({document,index,presenting=false,onRead}:{document:Handout;index:number;presenting?:boolean;onRead?:()=>void}) {
  const plan=document.plan;
  const session=plan?.sessions[index];
  // A single exercise needs no overview. Its instructions belong with the dose.
  const [opened,setOpened]=useState<number[]>(()=>session?.rows.length===1?[0]:[]);
  if(!plan || !session)return null;
  const Heading=presenting?'h1':'h2';
  const period=document.sections.find(section=>section.title==='기간과 목표');
  const allOpen=opened.length===session.rows.length;
  return <section className="member-session no-print" tabIndex={presenting?0:undefined} aria-label={index+1+'회차 운동 안내'}>
    <div className="member-session-body">
      {presenting && <p className="member-session-period">{document.title} · {document.edition}<br/>{period?.lines[0]?.replace(/ · Asia\/Seoul$/, ' · 한국 시간')}</p>}
      <Heading tabIndex={-1} className="session-title">{index+1}회차{session.title && ' · '+session.title}</Heading>
      <p className={presenting?'member-session-date':'session-date'}>{session.date} · 예상 약 {session.duration??session.minutes+'분'}
        {plan.timeLimit && ' · '+plan.timeLimit}
      </p>
      {plan.limits.map((item,i)=><section className="member-limit" key={i}>
        <h3>{item.title}</h3>{item.lines.map((line,j)=><p key={j}>{line}</p>)}
      </section>)}
      {session.rows.length>1 && <div className="movement-tools">
        <span>강도·방법·중단 기준</span>
        <button type="button" onClick={()=>{
          onRead?.();
          setOpened(allOpen?[]:session.rows.map((_,i)=>i));
        }}>{allOpen?'모두 접기':'모두 펼치기'}</button>
      </div>}
      <ol aria-label="운동 순서" className="member-order">
        {session.rows.map((row,i)=><Movement key={i} row={row} index={i} expanded={opened.includes(i)}
          toggle={()=>{
            onRead?.();
            setOpened(prev=>prev.includes(i)?prev.filter(n=>n!==i):[...prev,i]);
          }}/>)}
      </ol>
      <section className="member-guidance">
        <h3>조절 기준과 다음 확인</h3>
        <p>{plan.progression}</p><p>다음 확인일 {plan.checkpoint}</p>
      </section>
      {session.timingHint && <p className="member-session-period">{session.timingHint}</p>}
    </div>
  </section>;
}

function Movement({row,index,expanded,toggle}:{row:ExerciseRow;index:number;expanded:boolean;toggle:()=>void}) {
  const item=useRef<HTMLLIElement>(null);
  return <li ref={item} tabIndex={-1}>
    <button className="movement-summary" type="button" aria-expanded={expanded} onClick={event=>{
      if(!expanded && event.detail>0)item.current?.focus({preventScroll:true});
      toggle();
    }}>
      <span>{index+1}. {row.name}{row.hand && ' · '+row.hand}</span>
      <span className="movement-dose">
        <strong>{row.dose}</strong>
        <span className="movement-rest">{row.singleSet?'세트 간 휴식 없음 (설정 휴식 '+row.rest+')':'휴식 '+row.rest}</span>
      </span>
      <ChevronDown size={18} aria-hidden="true"/>
    </button>
    {expanded && <dl>
      {[
        ['강도',row.intensity],['조절·중단',row.adjustment],['현장 조건',row.site],['자세',row.posture],
        ['장비',row.equipment],['설정',row.setup],['시간',row.timing],['방법',row.instructions],
        ['부하 결정',row.load],['목적',row.purpose],
      ].map(([label,value])=>value && <div key={label} className={label==='조절·중단'?'movement-stop':undefined}>
        <dt>{label}</dt><dd>{value}</dd>
      </div>)}
    </dl>}
  </li>;
}
