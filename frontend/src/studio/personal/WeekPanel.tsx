import { SessionResult, WeekChange } from './SessionResult';
import { changedResult, followingWeek, recordResult } from './weekReview';
import { useModalDialog } from '../ui/useModalDialog';
import { useUnsavedChanges } from '../ui/useUnsavedChanges';
import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, Bookmark, Undo2} from 'lucide-react';
import { firstWalk, type Session } from '../bodyChat/session';
import {seoulDate} from '../dates';
import {briefMinutes,comparisonChanges} from '../impactTotals';
import {applyAlternative, proposeAlternatives} from '../plan/alternatives';
import { confirmDose, cues, dose, doseChanges, doseLimit } from './exerciseText';
import { DownloadPlan } from './DownloadPlan';
import {firstWeekReasons} from './firstWeekReasons';
import {startingApproach, startingWeek} from './startingWeek';
import {reviewPlan} from '../plan/review';
import {sessionMinutes} from '../plan/timing';
import {GOAL_LABELS, type Alternative, type Member, type Plan} from '../plan/types';
import {conversationChange, type Proposal} from '../conversationChange';
import type {ChatChange} from '../planChange';
import {PlanReasonChat} from '../PlanReasonChat';
import {isoWeekday,weekdayNames} from '../weekdays';
import {weekMember} from './planBridge';
import {hasRecords,saveRecord,type PersonalWeek} from './records';
import {PasswordForm} from './SaveSummary';
import './week.css';

const savedNotice='저장했어요. 홈의 ‘내 운동’에서 계획을 다시 열 수 있어요.';

type Props={session:Session;saved?:PersonalWeek;onSave:(week:PersonalWeek)=>void;initial?:PersonalWeek;ai:boolean;setAI:(enabled:boolean)=>void;back:()=>void;onHold:(question:string)=>void};

function checkPlan(plan:Plan,member:Member){
  if(plan.goal!==member.goal || plan.sessions.length!==member.daysPerWeek ||
      plan.sessions.some(s=>sessionMinutes(s)>member.minutes! || member.availableWeekdays && !member.availableWeekdays.includes(isoWeekday(s.date))))
    throw Error('가능한 요일과 횟수, 운동 시간을 다시 확인해 주세요.');
  const issue=reviewPlan(member,plan).findings.find(f=>f.blocking);
  if(issue)throw Error(issue.detail);
  return plan;
}

function changeSummary(plan:Plan,option:Alternative){
  if(option.objective!=='shorten_session')return option.changed;
  const [change]=comparisonChanges(plan,option);
  if(!change)return option.changed;
  const {before,after,exercises}=change;
  const total='회차 예상 '+briefMinutes(sessionMinutes(before))+' → '+briefMinutes(sessionMinutes(after));
  const details=exercises.map(({before:a,after:b})=>a.name+' '+(a.minutes!=null && b.minutes!=null
    ? briefMinutes(a.minutes)+' → '+briefMinutes(b.minutes) : a.sets+'세트 → '+b.sets+'세트'));
  return [total,...details].join(' · ');
}

export function WeekPanel({session,initial,saved,ai,setAI,back,onHold,onSave}:Props){
  const ref=useRef<HTMLDialogElement>(null);
  const saveRef=useRef<HTMLDialogElement>(null);
  const [age,setAge]=useState(initial?String(initial.age):'');
  const [today,setToday]=useState(seoulDate);
  const [health,setHealth]=useState('');
  const [week,setWeek]=useState(initial);
  const [undo,setUndo]=useState<PersonalWeek>();
  const [choices,setChoices]=useState<Alternative[]>();
  const [index,setIndex]=useState(0);
  const [first,setFirst]=useState<Proposal>();
  const [hold,setHold]=useState('');
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [saving,setSaving]=useState(false);
  const [saveOpen,setSaveOpen]=useState(false);
  const {answers}=session;
  const intro=startingApproach(answers);
  const locked=!!week && (health!==today || week.checkedOn!==today);
  const member=useMemo(()=>{
    if(!week || locked)return;
    try{return weekMember(session,week.age,week.checkedOn);}catch{return;}
  },[session,week,locked]);
  useModalDialog(ref);
  useEffect(()=>{
    const check=()=>setToday(seoulDate());
    const timer=setInterval(check,15000);
    window.addEventListener('focus',check);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',check);};
  },[]);
  useModalDialog(saveRef, saveOpen && !!week);
  useEffect(()=>{
    setSaveOpen(false);setHealth('');setChoices(undefined);setUndo(undefined);setFirst(undefined);
  },[today]);
  useUnsavedChanges(!!week && week!==saved);

  function leave(){
    if(saving)return;
    if(week && week!==saved && !window.confirm('저장하지 않은 개인 계획은 사라져요. 상담으로 돌아갈까요?'))return;
    if(hold)onHold(hold);
    else back();
  }
  function current(){
    if(seoulDate()!==today){setToday(seoulDate());throw Error('날짜가 바뀌었어요. 오늘 상태를 다시 확인해 주세요.');}
  }
  function fail(e:unknown){setError(e instanceof Error?e.message:'조건을 확인하고 다시 시도해 주세요.');}
  function create(){
    if(health!==today)return;
    try{
      current();
      const m=weekMember(session,Number(age),today);
      const plan=checkPlan(week?.plan??startingWeek(m,answers,today),m);
      const minutes=!week && firstWalk(session.turns.at(-1)?.question??'');
      const proposal=minutes && conversationChange({member:m,plan,session:plan.sessions[0],original:true},'걷기를 '+minutes+'분으로 바꿔 줘');
      const problem=proposal && typeof proposal!=='string' && doseLimit(proposal.option.plan);
      if(proposal && typeof proposal!=='string' && !problem)setFirst(proposal);
      setWeek({age:Number(age),checkedOn:today,plan});
      setError('');setMessage(problem || (minutes && (!proposal || typeof proposal==='string')?'첫날 걷기 '+minutes+'분 요청은 적용하지 않았어요. 현재 회차의 걷기 시간을 확인해 주세요.':''));
      ref.current?.scrollTo(0,0);
    }catch(e){fail(e);}
  }
  function updateResult(value:string,adjustment?:string){
    if(!week || !row || locked || saving || hold)return;
    if(value==='hold'){setHold('운동 중 불편하거나 상태를 잘 모르겠어요.');return;}
    try{
      current();
      setWeek(recordResult(week,row,value,today,adjustment));
      setChoices(undefined);setUndo(undefined);setMessage('');setError('');
    }catch(e){fail(e);}
  }
  function nextWeek(){
    if(!member || !week || !resultsSaved || saving || hold)return;
    try{
      current();
      const {plan,reduced}=followingWeek(week,today);
      checkPlan(plan,member);
      const problem=doseLimit(plan);
      if(problem)throw Error(problem);
      setUndo(week);setWeek({age:week.age,checkedOn:today,plan});
      setIndex(0);setChoices(undefined);setError('');
      setMessage('다음 주 초안이에요. '+(reduced.length?reduced.join(' · ')+' 회차의 분량을 줄였어요.':'지난주 분량을 유지했어요.')+' 저장하면 이전 계획과 따로 남아요.');
      ref.current?.scrollTo(0,0);
    }catch(e){fail(e);}
  }
  function apply(option:Alternative){
    if(!member || !week || saving || hold)return false;
    try{
      current();
      const plan=checkPlan(applyAlternative(member,week.plan,option),member);
      const problem=doseLimit(plan);
      if(problem)throw Error(problem);
      const recorded=changedResult(week,plan);
      if(recorded)throw Error(recorded.date+' 회차에 운동 기록이 있어요. 수정하려면 먼저 그 회차에서 ‘기록 안 함’을 선택하세요.');
      if(!confirmDose(plan))return false;
      current();
      setFirst(undefined);setUndo(week);setWeek({...week,plan});setChoices(undefined);
      setMessage(changeSummary(week.plan,option));setError('');
      return true;
    }catch(e){fail(e);return false;}
  }
  function compare(change:ChatChange){
    if(!member || !week)return false;
    current();
    const options=proposeAlternatives(member,week.plan,{
      ...change,sessionId:week.plan.sessions[index].id,week:0,goal:'내 계획 조정',reason:'개인 상담 요청',
    });
    const valid=options.filter(option=>{
      try{return !doseLimit(checkPlan(applyAlternative(member,week.plan,option),member));}
      catch{return false;}
    });
    setChoices(valid);setError('');
    if(!valid.length && options.length)
      setError(options.map(option=>doseLimit(option.plan)).find(Boolean) || '교체할 운동의 실행량이나 강도를 전문가와 먼저 확인해야 해요. 기존 운동의 분량은 대화로 조정할 수 있어요.');
    return true;
  }
  const plan=week?.plan;
  const row=plan?.sessions[index];
  const resultsSaved=!!saved && saved.plan===week?.plan && saved.checkIns===week.checkIns;
  const limit=plan && doseLimit(plan);
  const changedDose=week && doseChanges(week.plan).length>0;
  const canEdit=member && week && plan && row && !hold && !first;
  const reasons=canEdit && !limit ? firstWeekReasons({plan,session:row,member,original:plan.revision===1,intro}):undefined;
  const feedback=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(hold)ref.current?.scrollTo(0,0);
    else if(choices || error)feedback.current?.scrollIntoView({block:'nearest'});
  },[hold,choices,error]);
  return <dialog ref={ref} className="ph-plan personal-week" aria-label="내 운동계획" onCancel={e=>{
    e.preventDefault();if(e.target===e.currentTarget)leave();
  }}>
    <div className="pw-top">
      <button onClick={leave}><ArrowLeft size={18}/>상담으로</button>
      <h2>내 운동계획</h2>
      {canEdit && !limit && <button className="ph-primary" disabled={saving || saved===week} onClick={()=>setSaveOpen(true)}>
        <Bookmark size={17}/>{week===saved?'저장됨':'계획 저장'}
      </button>}
    </div>
    <div className="pw-content">
    {hold?<div role="alert">
      <h3>운동계획을 보류했어요</h3>
      <p>불편이나 운동 제한은 전문가와 먼저 확인하세요. 이전에 저장한 계획은 그대로 남아 있어요.</p>
      <button onClick={leave}>상담으로 돌아가기</button>
    </div>:!week ? <form className="pw-setup" onSubmit={e=>{e.preventDefault();create();}}>
      <h3>일주일 계획을 만들어 볼까요?</h3>
      <p>{answers.goal} · {answers.place} · {answers.frequency} {answers.weekdays} · {answers.minutes} · {answers.equipment}</p>
      {intro.notice && <p className="pw-status">{intro.notice}</p>}
      <p>본인이 확인한 조건으로 만드는 성인용 초안이에요. 이 계획은 운동 허가를 대신하지 않아요.</p>
      <label>만 나이<input type="number" inputMode="numeric" min="18" max="120" required value={age}
        onChange={e=>{setAge(e.target.value);setError('');}} placeholder="나이를 적어 주세요"/></label>
      <fieldset>
        <legend>현재 불편한 증상이나 운동 제한이 있나요?</legend>
        <label><input type="radio" name="health" checked={health===today} onChange={()=>setHealth(today)}/>둘 다 없어요</label>
        <label><input type="radio" name="health" checked={health==='hold'} onChange={()=>setHealth('hold')}/>있거나 잘 모르겠어요</label>
      </fieldset>
      {health==='hold'?<p role="alert">계획을 보류할게요. 운동 가능한 범위를 전문가와 먼저 확인하세요.</p>:
        <button type="submit" className="ph-primary" disabled={health!==today || !age}>일주일 계획 받기</button>}
    </form> : plan && row ? <>
      <div className="pw-heading">
        <h3>{GOAL_LABELS[plan.goal]} · 1주 {plan.sessions.length}회</h3>
        <p>개인 초안 · 회당 최대 {answers.minutes}</p>
      </div>
      {limit && <p role="alert">{limit} 저장한 원본은 유지돼요. 상담에서 새 계획을 만들 수도 있어요.</p>}
      {!limit && changedDose && <p className="pw-dose-note">기본 휴식보다 짧아요. 적용한 분량과 단위를 확인하세요.</p>}
      {canEdit && !limit && <DownloadPlan key={plan.revision} plan={plan} today={today}/>}
      <div className="pw-days" role="group" aria-label="회차 선택">
        {plan.sessions.map((s,i)=><button key={s.id} type="button" disabled={!!first} aria-pressed={index===i} onClick={()=>{
          if(index===i)return;
          setIndex(i);setChoices(undefined);setMessage('');setError('');
        }}>{i+1}회차 · {s.date.slice(5).replace('-','/')} ({weekdayNames[isoWeekday(s.date)-1]}){week.checkIns?.some(r=>r.sessionId===s.id)?' · 기록함':''}</button>)}
      </div>
      <section className="pw-day" aria-label="선택한 회차">
        <h3>{row.date} · 예상 {briefMinutes(sessionMinutes(row))}</h3>
        {undo && undo.plan.id!==plan.id && <WeekChange previous={undo} index={index} row={row}/>}
        {row.exercises.map(ex=><details key={ex.id}>
          <summary><span>{ex.name}</span><strong>{ex.minutes!=null?briefMinutes(ex.minutes):dose(ex)}</strong></summary>
          {cues(ex).map(line=><p key={line}>{line}</p>)}
        </details>)}
        {reasons && <details key={row.id} className="pw-reasons">
          <summary>이렇게 구성한 이유</summary>
          <p><b>목표</b> {reasons.goal}</p>
          <p><b>시작 분량</b> {reasons.volume}</p>
          <p><b>시간</b> {reasons.time}</p>
          <p><b>동작과 장비</b> {reasons.order} {reasons.equipment}</p>
        </details>}
        <SessionResult week={week} row={row} today={today} editable={!!canEdit && !limit} saved={resultsSaved}
          onResult={updateResult} onNext={nextWeek}/>
      </section>
      {initial && !saved && <p role="alert">다른 창에서 기록이 바뀌었어요. 이 계획을 보관하려면 다시 저장해 주세요.</p>}
      {message && (message!==savedNotice || (!locked && week===saved)) &&
        <p role="status" className="pw-status">{message}</p>}
      {undo && !locked && <button onClick={()=>{setWeek(undo);setUndo(undefined);setChoices(undefined);setMessage('직전 변경을 되돌렸어요.');setError('');}}><Undo2 size={16}/>변경 되돌리기</button>}
      {locked ? <div className="pw-day">
        <h3>{week===saved?'저장한 계획이에요':'저장하지 않은 변경이 있어요'}</h3>
        <p>수정하거나 PDF를 받으려면 오늘도 불편한 증상과 운동 제한이 모두 없는지 확인해 주세요.</p>
        <button onClick={()=>{
          try{
            current();
            const m=weekMember(session,week.age,today);
            checkPlan(week.plan,m);
            if(week.checkedOn!==today)setWeek({...week,checkedOn:today});
            setHealth(today);setError('');
          }catch(e){fail(e);}
        }}>둘 다 없어요 · 계획 수정하기</button>
        <button onClick={()=>setHold('현재 불편이나 운동 제한이 있거나 잘 모르겠어요.')}>있거나 잘 모르겠어요</button>
      </div>:first ? <section className="pw-day" aria-label="첫날 변경 미리보기">
        <h3>첫날 요청도 적용할까요?</h3><p>{first.option.changed} · 예상 {first.total}</p>
        <button className="ph-primary" onClick={()=>apply(first.option)}>이대로 적용</button>
        <button onClick={()=>setFirst(undefined)}>원래대로 두기</button>
      </section>:member && <PlanReasonChat key={row.id} intro={intro} plan={plan} member={member} session={row} original={plan.revision===1} today={today}
        personal={{ai,setAI,hold:question=>{setHold(question);setChoices(undefined);setError('');}}} bodyRevision={0} comparisonOpen={!!choices} compare={compare} apply={p=>apply(p.option)}/> }
      {choices && <section className="pw-day pw-options" aria-label="대안 비교">
        <h3>{choices.length===1?'이렇게 바꿀 수 있어요':choices.length?'어느 쪽이 더 잘 맞나요?':'현재 조건에 맞는 대안이 없어요.'}</h3>
        {!choices.length && <p>시간이나 다른 운동을 요청하거나, 상담으로 돌아가 가능한 요일을 바꿔 보세요.</p>}
        {choices.map((option,i)=><div key={option.id}>
          <strong>{option.title}</strong><p>{changeSummary(plan,option)}</p><p>{option.tradeoff}</p>
          <button onClick={()=>apply(option)}>대안 {i+1} 적용</button>
        </div>)}
        <button onClick={()=>setChoices(undefined)}>비교 닫기</button>
      </section>}
      <p className="pw-hint">불편이 생기거나 심해지면 운동을 멈추고 전문가와 상의하세요.</p>
    </>:<p role="alert">이 계획의 상담 조건을 다시 확인해 주세요.</p>}
    <div ref={feedback}>{error && <p role="alert">{error}</p>}</div>
    </div>
    {saveOpen && week && <dialog className="ph-summary" ref={saveRef} aria-label="개인 계획 저장"
      onCancel={e=>{e.preventDefault();e.stopPropagation();if(!saving)setSaveOpen(false);}}>
      <div className="ph-row"><h2>개인 계획 저장</h2><button disabled={saving} onClick={()=>setSaveOpen(false)}>닫기</button></div>
      <p>적용한 계획과 나이, 상태 확인일, 회차별 운동 기록, 처음 상담한 대화와 측정 정보가 이 브라우저에 암호화돼요. 계획 편집 중 질문과 적용 전 제안은 제외해요. 이전 기록은 유지돼요.</p>
      <PasswordForm action="이 브라우저에 저장" create={!hasRecords()} busy={saving} submit={async password=>{
        current();
        if(locked || hold || limit)throw Error('오늘 상태와 계획의 분량을 다시 확인해 주세요.');
        setSaving(true);
        try{await saveRecord(password,session,week);onSave(week);setMessage(savedNotice);setSaveOpen(false);}
        finally{setSaving(false);}
      }}/>
    </dialog>}
  </dialog>;
}
