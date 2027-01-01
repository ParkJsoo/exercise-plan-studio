import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { PlanFields } from '../PlanFields';
import type { PersonalDraft } from '../Studio';
import { fields,labels } from '../bodyChat/fields';
import { metricName } from '../bodyMeasurement';
import { useSeoulDay } from '../useSeoulDay';
import { seoulDate } from '../dates';
import type { Member } from '../plan/types';
import { composePersonalPlan, type PersonalSeed } from './planBridge';
import '../visitPlanSetup.css';

const unchecked={health:'',restrictions:'',current:''};

export function PersonalPlanSetup({seed,back,open}:{
  seed:PersonalSeed;back:()=>void;open:(draft:PersonalDraft)=>void;
}) {
  const today=useSeoulDay();
  const [member,setMember]=useState(seed.member);
  const [goal,setGoal]=useState<Member['goal']|''>(seed.goal);
  const [equipment,setEquipment]=useState<string>(()=>{
    const items=seed.member.equipment;
    if(!items.length)return '';
    return items.length===1 && items[0]==='맨몸'?'none':'custom';
  });
  const [start,setStart]=useState(()=>seoulDate());
  const [weeks,setWeeks]=useState(4);
  const [checks,setChecks]=useState(unchecked);
  const [error,setError]=useState('');
  const heading=useRef<HTMLHeadingElement>(null);
  const alert=useRef<HTMLParagraphElement>(null);
  useLayoutEffect(()=>{heading.current?.focus();},[]);
  useLayoutEffect(()=>{if(error)alert.current?.focus();},[error]);
  function invalidate() {
    setChecks(unchecked);
    setError('');
  }
  function change(patch:Partial<Member>){
    invalidate();
    setMember(current=>({...current,...patch}));
  }
  function create(){
    try {
      const draft=composePersonalPlan(seed,member,goal,start,weeks,checks);
      if(window.confirm('확인한 조건으로 초안을 만들고 계획 상담을 이어갈까요? 저장하지 않은 개인 대화와 입력 자료는 지워집니다.')){
        if(seoulDate()!==checks.current)throw Error('날짜가 바뀌었습니다. 오늘의 상태를 다시 확인하세요.');
        open(draft);
      }
    } catch(e) {
      setError(e instanceof Error ? e.message : '운동 조건을 다시 확인하세요.');
    }
  }
  return <div className="visit-plan-page">
    <button type="button" onClick={back}><ArrowLeft size={17}/>공유 항목으로 돌아가기</button>
    <div className="visit-plan-setup">
      <h2 tabIndex={-1} ref={heading}>운동 조건 확인</h2>
      <section className="visit-plan-context">
        <strong>본인이 선택한 상담 내용</strong>
        <div className="ph-plan-answers">{fields.map(key=>seed.answers[key] && <p key={key}>{labels[key]} · {seed.answers[key]}</p>)}</div>
        {seed.body && <p>{seed.body.measuredOn} 측정 · {seed.body.values.map(row=>metricName(row.metric)+' '+row.value+row.unit).join(' · ')}</p>}
      </section>
      <p>선택한 답변과 아래 조건을 대조하고 빈칸을 채워 주세요.
        {(seed.answers.barrier || seed.answers.support) && ' 어려움과 필요한 도움은 이 화면에서만 참고합니다.'}</p>
      <PlanFields personal original={seed.member} member={member} change={change}
        goal={goal} setGoal={value=>{invalidate();setGoal(value);}}
        equipment={equipment} setEquipment={setEquipment}
        start={start} setStart={value=>{invalidate();setStart(value);}}
        weeks={weeks} setWeeks={value=>{invalidate();setWeeks(value);}} minDate={today}/>
      <fieldset className="visit-plan-check">
        <legend>전문가와 함께 확인해 주세요</legend>
        <p>불편하거나 운동 제한이 있거나 확인하지 못한 항목이 있으면 계획 생성을 보류하세요.</p>
        {([['health','현재 불편 없음 확인'],['restrictions','운동 제한 없음 확인'],
          ['current','같은 사람의 활동·경험과 계획 조건을 대조하고 계획에 사용하는 데 동의받음']] as const).map(([key,label])=>
          <label key={key}><input type="checkbox" checked={checks[key]===today} onChange={e=>{
            setError('');setChecks({...checks,[key]:e.target.checked?seoulDate():''});
          }}/>{label}</label>)}
      </fieldset>
      {error && <p className="visit-plan-alert" tabIndex={-1} ref={alert} role="alert">{error}</p>}
      <button type="button" className="primary" disabled={!Object.values(checks).every(day=>day===today)} onClick={create}>
        계획 초안 만들기 <ArrowRight size={18}/>
      </button>
    </div>
  </div>;
}
