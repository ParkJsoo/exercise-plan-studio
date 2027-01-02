import { useState } from 'react';
import { weekdayNames } from '../weekdays';
import type { PlanField } from './fields';
import { equipmentValues, weekdayValues } from './planAnswers';
import type { Chat } from './useBodyChat';

const tools=['의자','매트','밴드','덤벨','바벨','고정식 자전거','스텝박스','메디슨볼'];
const times=Array.from({length:7},(_,i)=>'주 '+(i+1)+'회');

export function PlanQuestion({field,session,busy,select,skip}:
  Pick<Chat,'session'|'busy'|'select'|'skip'> & {field:PlanField}) {
  const {answers,editing}=session;
  const current=answers[field]??'';
  const days=field==='weekdays';
  const [selected,setSelected]=useState<string[]>(()=>{
    if(days)return weekdayValues(current)?.map(day=>weekdayNames[day-1])??[];
    return equipmentValues(current)?.map(tool=>tool==='자전거'?'고정식 자전거':tool).filter(tool=>tools.includes(tool))??[];
  });
  const choices=days?weekdayNames:tools;
  function toggle(value:string) {
    setSelected(old=>old.includes(value)?old.filter(v=>v!==value):choices.filter(v=>v===value || old.includes(v)));
  }
  const save=(value:string)=>select(field,value);
  const prompt=field==='frequency'?'일주일에 몇 번 운동할 수 있나요?'
    : days?'운동할 수 있는 요일은 언제인가요?':'어떤 운동 장비를 쓸 수 있나요?';
  const help=field==='frequency'?'횟수만 정해도 돼요. 요일과 장비를 함께 적어도 좋아요.'
    : days?(answers.frequency ? answers.frequency+' 운동할 날을 고를 수 있도록 ' : '')+'가능한 요일을 모두 골라 주세요.'
    :'쓸 수 있는 장비를 모두 골라 주세요. 무게나 설정이 확실하지 않으면 사용 전에 전문가에게 확인하세요.';
  return <>
    <strong>{prompt}</strong>
    <p>{help}</p>
    {field==='frequency' ? <div className="bc-choices">
      {times.map(time=><button type="button" key={time} disabled={busy} onClick={()=>save(time)}>{time}</button>)}
    </div> : <div className="bc-choices bc-plan-options" data-days={days} role="group" aria-label={days?'가능한 요일':'사용 가능한 장비'}>
      {choices.map(value=><button type="button" key={value} disabled={busy} aria-pressed={selected.includes(value)}
        onClick={()=>toggle(value)}>{value}</button>)}
    </div>}
    <div className="bc-choices">
      {field!=='frequency' && <>
        <button type="button" className="primary" disabled={busy || !selected.length}
          onClick={()=>save(selected.join('·'))}>{days?'요일 확인':'장비 확인'}</button>
        {(!selected.length || editing) && <button type="button" disabled={busy}
          onClick={()=>save(days?'요일 상관없음':'장비 없음')}>{days?'요일 상관없음':'장비 없음'}</button>}
      </>}
      <button type="button" disabled={busy} onClick={skip}>{editing?'수정 취소':'이번 질문 건너뛰기'}</button>
    </div>
  </>;
}
