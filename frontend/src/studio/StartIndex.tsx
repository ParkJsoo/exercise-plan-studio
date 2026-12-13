import { useImperativeHandle, useRef, useState } from 'react';
import { CARDS } from './model';
import { everyday } from './everyday';
import type { ResistanceRecord } from './resistanceDose';

const movements=CARDS.filter(card=>card.kind==='resistance' && !everyday(card.id));
export function movementExperience(ids:string[]) {
  const names=ids.map(id=>movements.find(c=>c.id===id)?.name);
  return names.length && names.every(Boolean) ? '수행 확인 · '+names.join(', ') : '';
}
const key=(text:string)=>text.normalize('NFKC').replace(/\s/g,'').toLowerCase();

export function StartIndex({records,selected,onSelect,children,ref}:{
  ref:React.Ref<() => void>;
  children:React.ReactNode;records:ResistanceRecord[];selected:string[];onSelect:(ids:string[])=>void;
}) {
  const [query,setQuery]=useState('');
  const search=useRef<HTMLInputElement>(null);
  const [selectedOnly,setSelectedOnly]=useState(false);
  const filtered=selectedOnly && selected.length>0;
  const terms=query.trim().split(/\s+/).map(key);
  const visible=movements.filter(card=>{
    if(filtered)return selected.includes(card.id);
    const fields=[card.name,card.purpose,card.equipment].map(key);
    return fields.some(f=>f.includes(key(query))) || terms.every(term=>fields.some(f=>f.includes(term)));
  });
  function go(selector:string,index=0) {
    const field=search.current?.closest('.resistance-settings')?.querySelectorAll<HTMLElement>(selector)[index];
    field?.focus({preventScroll:true});
    field?.scrollIntoView({block:field.matches('fieldset')?'start':'center'});
  }
  useImperativeHandle(ref,()=>()=>{
    const section=search.current?.closest<HTMLDetailsElement>('details.resistance-settings');
    if(!section)return;
    section.open=true;
    setQuery('');
    setSelectedOnly(selected.length>0);
    go(selected.length ? '.movement-search button[aria-pressed]' : '.movement-search input');
  });
  return <>
    <nav className="start-index" aria-label="시작 분량 바로가기">
      <button type="button" onClick={()=>go('.movement-search input')}>저항운동 · {selected.length}</button>
      <button type="button" onClick={()=>go('.aerobic-start select')}>유산소</button>
      <button type="button" onClick={()=>go('.start-limits input')}>분량 상한</button>
    </nav>
    {records.length>0 && <nav className="record-index" aria-label="입력 중인 운동">
      {records.map((row,i)=><button key={row.cardId} type="button" onClick={()=>go('.resistance-record',i)}>
        <strong>{CARDS.find(card=>card.id===row.cardId)?.name}</strong>
        <span>{row.agreementOnly?'직접 합의':row.response?'수행 반응':'수행 기록'} · {row.start
          ? '시작 '+(row.start.sets??'–')+'세트 × '+(row.start.reps??'–')+'회 · '+(row.start.restSeconds??'–')+'초'
          : '시작량 미선택'}</span>
      </button>)}
    </nav>}
    {children}
    <div className="movement-search">
      <input type="search" ref={search} aria-label="저항운동 찾기" value={query}
        placeholder="동작명, 장비, 목적 검색" onChange={e=>{setSelectedOnly(false);setQuery(e.target.value);}}/>
      {selected.length>0 && <button type="button" aria-pressed={filtered}
        onClick={()=>{setSelectedOnly(!filtered);setQuery('');}}>선택만 · {selected.length}</button>}
      {query && <button type="button" onClick={()=>{setQuery('');search.current?.focus();}}>전체 보기</button>}
    </div>
    <fieldset className="equipment-options movement-list">
      <legend>수행을 확인한 저항운동</legend>
      {!visible.length && <p role="status">일치하는 운동이 없습니다. 이름을 줄여 보세요.</p>}
      {visible.map(card=><label key={card.id}>
        <input type="checkbox" checked={selected.includes(card.id)}
          onChange={e=>{
            if(!e.target.checked && selected.length===1)setSelectedOnly(false);
            onSelect(e.target.checked?[...selected,card.id]:selected.filter(id=>id!==card.id));
          }}/>
        {card.name}
      </label>)}
    </fieldset>
  </>;
}
