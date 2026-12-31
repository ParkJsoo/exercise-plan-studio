import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { CARDS, factReady, generatePlan, seoulDate, validDate, type Member, type Plan } from './model';
import { type BodyMeasurement, metricName } from './bodyMeasurement';
import { FactEditor } from './MemberEditor';
import { exerciseGate } from './visit/restrictions';
import { unresolved } from './tools';
import { planSeed, pendingPlanFacts } from './visit/planSeed';
import { PlanFields } from './PlanFields';
import { interviewAnswers } from './visit/memo';
import { type VisitDraft, type VisitFinal } from './visit/types';
import type { VisitOrigin } from './storage';
import './visitPlanSetup.css';

export type VisitPlan = {
  member:Member; body:BodyMeasurement|null; plan:Plan; origin:VisitOrigin;
};

const facts=['information','health','restrictions'] as const;
const names={information:'활동·실천 여건',health:'불편·건강 상태',restrictions:'담당자 운동 제한'};
const choiceNames={prefer:'선호',avoid:'가급적 제외',exclude:'제외',unable:'수행 불가'};

export function VisitPlanSetup({final,edition,draft,stale,back,open}:{
  stale:boolean;final:VisitFinal;edition:number;draft:VisitDraft;back:()=>void;open:(value:VisitPlan)=>void;
}){
  const [seed]=useState(()=>planSeed(final,draft));
  const [member,setMember]=useState(seed.member);
  const [goal,setGoal]=useState<Member['goal']|''>('');
  const [equipment,setEquipment]=useState(member.equipment.length?'existing':'');
  const [start,setStart]=useState(()=>seoulDate());
  const [weeks,setWeeks]=useState(4);
  const [includeBody,setIncludeBody]=useState(false);
  const [checked,setChecked]=useState(false);
  const [error,setError]=useState('');
  const heading=useRef<HTMLHeadingElement>(null);
  const errorBox=useRef<HTMLParagraphElement>(null);
  useLayoutEffect(()=>{heading.current?.focus({preventScroll:true});window.scrollTo(0,0);},[]);
  useLayoutEffect(()=>{if(error)errorBox.current?.focus();},[error]);
  const original=final.draft.member;
  const confirmedOn=seoulDate(new Date(seed.confirmedAt));
  const confirmed=(key:typeof facts[number])=>factReady(original[key],key!=='information',confirmedOn) &&
    (key!=='information' || !!seed.member.information.value);
  const change=(patch:Partial<Member>)=>{
    setChecked(false);setError('');
    setMember(m=>({...m,...patch}));
  };
  const choices=member.exerciseChoices?.map(c=>{
    const name=CARDS.find(card=>card.id===c.cardId)?.name;
    return name+' '+choiceNames[c.kind]+(c.from?' · '+(c.from===c.to?c.from+' 하루':c.from+' ~ '+c.to):'');
  })??[];
  const repeats=!unresolved(seed.member.activity) && !unresolved(seed.member.experience) && original.information.value===interviewAnswers(final.draft).join('. ') &&
    !original.experienceFromMovements;
  const sources=facts.filter(confirmed).map(k=>names[k]+' · '+original[k].source+' · '+original[k].confirmedAt);
  const available=[member.age!=null && member.age+'세',seed.place,member.minutes!=null && '회당 가능 '+member.minutes+'분',
    seed.member.activity,seed.member.experience,!choices.includes(seed.preference) && seed.preference].filter(Boolean);
  function create(){
    if(!checked || !goal || !equipment || !member.daysPerWeek || seed.holds.length)return;
    try{
      if(!Number.isInteger(member.age) || member.age!<18 || member.age!>120)throw Error('자동 초안에는 만 18~120세의 실제 나이가 필요합니다.');
      if(!validDate(start) || start<seed.date)throw Error('상담일 이후의 시작일을 선택하세요.');
      if(!member.minutes || member.minutes<1 || member.minutes>240 || !Number.isInteger(member.minutes))
        throw Error('회당 가능 시간을 1~240분 사이의 정수로 입력하세요.');
      if(equipment==='custom' && !member.equipment.length && !member.inventory)
        throw Error('사용할 장비를 고르거나 장비 없음을 선택하세요.');
      const next:Member=structuredClone({...member,goal});
      // The professional has compared the actual fields. Preserve when and
      // where each fact was established. Never upgrade an unknown status.
      for(const key of facts)if(confirmed(key))next[key].status=original[key].status;
      const issue=pendingPlanFacts(next);
      if(issue)throw Error(issue);
      const gate=exerciseGate({...final.draft,member:next});
      if(gate)throw Error(gate.detail);
      const plan=generatePlan(next,start,weeks);
      const {visitId,finalId,date,confirmedAt}=seed;
      open({member:next,plan,body:includeBody?seed.body:null,origin:{visitId,finalId,date,confirmedAt,edition}});
    }catch(e){setError(e instanceof Error?e.message:'운동 조건을 다시 확인하세요.');}
  }
  return <main className="studio visit-plan-start no-print">
    <div className="visit-plan-page">
      <button type="button" onClick={back}><ArrowLeft size={17}/>상담으로 돌아가기</button>
      {stale && <p className="studio-notice error" role="alert">다른 화면에서 상담이 변경됐습니다. 입력한 조건을 확인한 뒤 최신 저장본을 다시 여세요.</p>}
      <fieldset disabled={stale} className="visit-plan-setup" onChangeCapture={e=>{
        if((e.target as HTMLElement).id!=='visit-identity')setChecked(false);
        setError('');
      }}>
        <h1 tabIndex={-1} ref={heading}>기간 운동계획</h1>
        <section className="visit-plan-context">
          <strong>{seed.date} 상담 · 안내문 {edition}판</strong>
          {seed.question && <p>{seed.question}</p>}
          {!!available.length && <p>{available.join(' · ')}</p>}
          {choices.map((line,i)=><p key={i}>{line}</p>)}
          {seed.changes.length>0 && <p className="visit-plan-alert">현재 초안과 다른 항목은 {seed.changes.join(', ')}입니다. 선택한 {edition}판을 기준으로 합니다.</p>}
        </section>
        {seed.holds.length>0 ? <div role="alert" className="visit-plan-alert">
          <strong>상담에서 먼저 확인해 주세요</strong>
          {seed.holds.map(line=><p key={line}>{line}</p>)}
        </div> : <>
          <PlanFields original={seed.member} member={member} change={change} goal={goal} setGoal={setGoal}
            equipment={equipment} setEquipment={setEquipment} start={start} setStart={setStart}
            weeks={weeks} setWeeks={setWeeks} minDate={seed.date}/>
          <div className="visit-plan-check">
            {facts.map(key=>confirmed(key)? key==='information' && repeats?null:
              <p key={key}><b>{names[key]}</b> {original[key].status==='not_applicable'?'해당 없음':original[key].value}</p>:
              <FactEditor key={key} label={names[key]} fact={member[key]}
                onChange={value=>change({[key]:value})}/>)}
            {sources.length>0 && <details><summary>출처와 확인일</summary>
              {sources.map(line=><p key={line}>{line}</p>)}
            </details>}
            {member.trainingProfile?.maxAerobicMinutes!=null && <p>유산소 상한 {member.trainingProfile.maxAerobicMinutes}분</p>}
            {member.trainingProfile?.maxResistanceSets!=null && <p>근력 상한 {member.trainingProfile.maxResistanceSets}세트</p>}
            {seed.bodyNotice && <p>{seed.bodyNotice}</p>}
            {seed.body && <label><input type="checkbox" checked={includeBody} onChange={e=>setIncludeBody(e.target.checked)}/>
              {seed.body.measuredOn} 측정값 포함 · {seed.body.conditions||'조건 미확인'} · {seed.body.values.map(v=>metricName(v.metric)+' '+v.value+v.unit).join(' · ')}
            </label>}
          </div>
          <label className="visit-plan-authorize"><input id="visit-identity" type="checkbox" checked={checked}
            onChange={e=>setChecked(e.target.checked)}/>같은 내담자이며 위 내용이 지금도 유효함</label>
          {error && <p className="visit-plan-alert" tabIndex={-1} ref={errorBox} role="alert">{error}</p>}
          <button type="button" className="primary" disabled={!checked || !goal || !equipment || !member.daysPerWeek}
            onClick={create}>계획 초안 만들기 <ArrowRight size={18}/></button>
        </>}
      </fieldset>
    </div>
  </main>;
}
