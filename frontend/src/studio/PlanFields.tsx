import type { Member } from './model';
import { EquipmentEditor, goals } from './MemberEditor';
import { unresolved } from './tools';
import { weekdayNames } from './weekdays';

const range=(n:number)=>Array.from({length:n},(_,i)=>i+1);
const asNumber=(value:string)=>value?Number(value):null;

export function PlanFields({personal=false,original,member,change,goal,setGoal,equipment,setEquipment,start,setStart,weeks,setWeeks,minDate}:{
  personal?:boolean;
  original:Member; member:Member; change:(patch:Partial<Member>)=>void;
  goal:Member['goal']|''; setGoal:(goal:Member['goal'])=>void;
  equipment:string; setEquipment:(kind:string)=>void;
  start:string; setStart:(day:string)=>void; weeks:number; setWeeks:(weeks:number)=>void; minDate:string;
}) {
  const days=member.availableWeekdays;
  const weekdays=<div role="group" aria-label="운동 가능한 요일" className="visit-plan-week">
    {weekdayNames.map((name,i)=><button type="button" key={name} aria-pressed={days?.includes(i+1)??false}
      onClick={()=>{
        const selected=days?.includes(i+1)?days.filter(d=>d!==i+1):[...days??[],i+1].sort();
        change(personal?{availableWeekdays:selected}:{availableWeekdays:selected,daysPerWeek:selected.length||null});
      }}>{name}</button>)}
  </div>;
  return <>
    <div className="visit-plan-fields">
      <label>계획 목표<select aria-label="기간 계획 목표" value={goal}
        onChange={e=>setGoal(e.target.value as Member['goal'])}>
        <option value="">목표 선택</option>
        {Object.entries(goals).filter(([key])=>key!=='rehab').map(([key,name])=><option value={key} key={key}>{name}</option>)}
      </select></label>
      <label>주당 가능 횟수<select value={!personal && days?'days':member.daysPerWeek??''} aria-label="주당 가능 횟수"
        onChange={e=>change(personal?{daysPerWeek:asNumber(e.target.value)}:
          e.target.value==='days'?{daysPerWeek:null,availableWeekdays:[]}:
          {daysPerWeek:asNumber(e.target.value),availableWeekdays:null})}>
        <option value="">횟수 선택</option>
        {!personal && <option value="days">{days?.length?'요일 지정 · 주 '+days.length+'회':'요일로 선택'}</option>}
        {range(7).map(i=><option key={i} value={i}>주 {i}회</option>)}
      </select></label>
      {!personal && days && weekdays}
      {original.age==null && <label>만 나이<input type="number" min="18" max="120" value={member.age??''}
        onChange={e=>change({age:asNumber(e.target.value)})}/></label>}
      {original.minutes==null && <label>회당 가능 시간 (분)<input type="number" min="1" max="240" value={member.minutes??''}
        onChange={e=>change({minutes:asNumber(e.target.value)})}/></label>}
      {unresolved(original.activity) && <label>현재 활동<input value={member.activity} onChange={e=>change({activity:e.target.value})}/></label>}
      {unresolved(original.experience) && <label>운동 경험<input value={member.experience} onChange={e=>change({experience:e.target.value})}/></label>}
      <label>시작일<input type="date" aria-label="계획 시작일" min={minDate} value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label>계획 기간<select aria-label="계획 기간" value={weeks} onChange={e=>setWeeks(+e.target.value)}>
        {range(8).map(i=><option key={i} value={i}>{i}주</option>)}
      </select></label>
    </div>
    {personal && <div className="visit-plan-check">
      <strong>운동 가능한 요일 (선택)</strong>
      <p>선택한 요일 중에서 주당 횟수에 맞춰 일정을 정합니다.</p>
      {weekdays}
      {days && <button type="button" onClick={()=>change({availableWeekdays:null})}>요일 미지정으로 변경</button>}
      {days && !days.length && <p role="alert">요일을 선택하거나 미지정으로 바꿔 주세요.</p>}
    </div>}
    <label>사용 장비<select aria-label="사용 장비" value={equipment} onChange={e=>{
      const kind=e.target.value;
      setEquipment(kind);
      if(personal && !kind)change({equipment:[],tools:undefined,inventory:undefined});
      else change({equipment:kind==='none'?['맨몸']:original.equipment,tools:kind==='none'?undefined:original.tools,inventory:undefined});
    }}>
      <option value="">장비 선택</option>
      {!personal && !!original.equipment.length && <option value="existing">{original.equipment.join(' · ')}</option>}
      <option value="none">장비 없음 · 맨몸</option>
      <option value="custom">장비 직접 선택</option>
    </select></label>
    {equipment==='custom' && <EquipmentEditor member={member} onChange={change}/>}
  </>;
}
