import {useState} from 'react';
import {CARDS,confirmedTraining,daysBetween,draftResistanceDose,movementReasons,type Member,type Exercise,type Session,type Plan} from './model';
import {doseText,matchesRecord,sameAmount} from './resistanceDose';
import {preference} from './exerciseChoicesModel';
import {sharedPurpose} from './recoveryPurpose';

export function DoseComparison({member,plan,session,ex}:{member:Member;plan:Plan;session:Session;ex:Exercise}) {
  const [open,setOpen]=useState(false);
  if(member.rehab || plan.goal==='rehab' || member.goal!==plan.goal || !confirmedTraining(member) ||
    ex.kind!=='resistance' || ex.sideDose || ex.blockMinutes!=null ||
    !CARDS.some(c=>c.id===ex.cardId && c.name===ex.name && c.equipment===ex.equipment && c.purpose===ex.purpose))return null;
  const index=(s:Session)=>Math.floor(daysBetween(plan.startDate,s.date)/7);
  const week=plan.sessions.filter(s=>index(s)===index(session));
  const repeated=plan.sessions.some(s=>daysBetween(s.date,session.date)===1 &&
    s.exercises.some(e=>e.kind==='resistance' && sharedPurpose(ex,e)));
  const {dose,base,record,practiced,reason,start,guidance}=draftResistanceDose(member,session,ex,plan.startDate,week.length,repeated);
  const actual=member.trainingProfile?.resistanceRecords?.find(r=>r.cardId===ex.cardId);
  const liked=preference(member,session.date,ex.cardId);
  const description=start?'합의한 시작량':record?'과거 기록 참고 · 합의 없음':actual?.historyOnly?'기록만 보관':'초안 기준';
  return <div className="dose-compare">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{description} · 선정과 분량 근거 {open?'닫기':'보기'}</button>
    {open && <>
      <p><strong>{ex.purpose}</strong> · {ex.equipment} · {practiced?'수행 확인 목록':'첫 수행 확인 필요'}{liked>0?' · 선호':liked<0?' · 덜 선호':''}</p>
      {movementReasons(member,session).filter(t=>t.endsWith('같은 목적 · '+ex.name)).map(t=><p key={t}>{t}</p>)}
      {start?<p>같은 동작과 장비에 합의한 시작량 · {doseText(start)}</p>:<>
        <p>{{strength:'근력',hypertrophy:'근비대',fitness:'체력 증진',body_composition:'체성분 관리',rehab:'재활'}[member.goal]} · 시간 조정 전 초안 기준<br/>{reason} · {base.sets}세트 × {base.reps}회 · {guidance?'목표별':'기본'} 휴식 {base.restSeconds}초</p>
        {record?<p>같은 장비 · {record.performedOn} 수행<br/>{doseText(record.observed)}<br/>
          {base.sets!==dose.sets && '세트 감소 · '}{base.reps!==dose.reps && '반복 감소 · '}{base.restSeconds!==dose.restSeconds && '휴식 연장 · '}
          {sameAmount(base,dose)?'기본 분량 유지':'기록 참고 후 '+doseText(dose)}</p>:
          actual && <p>기록 미반영 · {actual.historyOnly?'보관만 선택':!matchesRecord(actual,session,ex)?'수행 장비·설정이 다름':'수행일과 확인일·시작일 간격(28일 이내), 출처와 수치 확인 필요'}</p>}
      </>}
      <p><strong>현재 회차 · {doseText(ex)}</strong>{ex.sets===1?' · 세트 간 휴식 없음':''}
        {!sameAmount(dose,ex) && <><br/>비교값과 다릅니다. 원문·시간·수정한 분량을 대조하세요.</>}</p>
    </>}
  </div>;
}
