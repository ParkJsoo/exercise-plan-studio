import { useId, useRef, useState } from 'react';
import { ToolFields } from './EquipmentFields';
import { extras, InventoryEditor } from './InventoryEditor';
import { matchesTool } from './communityTools';
import { startInventory } from './inventory';
import { MACHINE_EQUIPMENT, type Member } from './model';
import { setupLabel, toolKeys } from './tools';
import './equipmentPicker.css';

const categories = [
  { name: '기본·유산소', items: ['맨몸', '의자', '매트', '자전거'] },
  { name: '소도구', items: ['밴드', '스텝박스', '메디슨볼'] },
  { name: '프리웨이트', items: ['덤벨', '바벨'] },
  { name: '머신', items: [...MACHINE_EQUIPMENT, '머신'] },
];
const catalog = categories.flatMap(group => group.items);
const quick = ['맨몸', '의자', '덤벨', '바벨', '밴드', '자전거'];
const display = (item: string) => item === '머신' ? '머신 (종류 미확인)' : item === '자전거' ? '고정식 자전거' : item;
function matches(item: string, term: string) {
  return matchesTool(item, term) || matchesTool(display(item), term)
    || (item === '맨몸' && matchesTool('bodyweight', term));
}

export function EquipmentEditor({ member, onChange, visit }: {
  visit?: boolean; member: Member; onChange: (patch: Partial<Member>) => void;
}) {
  const [query,setQuery] = useState('');
  const [group,setGroup] = useState('');
  const [expanded,setExpanded] = useState(false);
  const listId = useId();
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Keep saved selections in view on entry without moving a checkbox as it is checked.
  const [ordered] = useState(() => [...new Set([
    ...catalog.filter(name => member.equipment.includes(name)), ...quick, ...catalog,
  ])]);
  const term = query.trim();
  const extra = term ? extras.filter(name => matchesTool(name, term)) : [];
  if (member.inventory) return <InventoryEditor book={member.inventory} frequency={visit ? null : member.daysPerWeek}
    names={catalog.filter(n => n !== '맨몸')} initialQuery={extra.length ? term : ''}
    onChange={inventory => onChange({inventory})} />;

  const active = categories.find(c => c.name === group);
  const visible = term ? ordered.filter(item => matches(item,term)) : active?.items ?? ordered;
  const selected = catalog.filter(item => member.equipment.includes(item));
  const limited = !group && !term;
  function filter(text: string, category: string) {
    setQuery(text);
    setGroup(category);
    if (list.current) list.current.scrollTop = 0;
  }
  function toggle(item: string, checked: boolean) {
    const tools = { ...member.tools };
    if (!checked) for (const key of toolKeys(item)) delete tools[key];
    onChange({ tools, equipment: checked ? [...member.equipment, item] : member.equipment.filter(v => v !== item) });
  }

  return <section className="equipment-editor equipment-picker" tabIndex={-1} aria-label="사용 가능한 장비">
    <div className="picker-heading">
      <strong>사용 가능한 장비</strong>
      <span>선택 {selected.length}개</span>
    </div>
    <div className="picker-controls">
      <input type="search" aria-label="전체 장비 검색" ref={search} value={query} placeholder="장비 검색 · 한/영"
        onChange={e => filter(e.target.value,'')}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') filter('','');
          if (e.key === 'Enter') {
            e.preventDefault();
            list.current?.querySelector<HTMLInputElement>('input')?.focus();
          }
        }}/>
      <select aria-label="장비 분류" value={group} onChange={e => filter('',e.target.value)}>
        <option value="">전체 분류</option>
        {categories.map(c => <option key={c.name}>{c.name}</option>)}
      </select>
    </div>
    {selected.length > 0 && <p className="picker-selected" aria-live="polite">
      {selected.map(display).join(' · ')}
    </p>}
    {!limited && <div className="picker-feedback">
      <span role="status">{visible.length + extra.length ? '검색 결과 '+(visible.length + extra.length)+'개' : '일치하는 장비가 없습니다.'}</span>
      <button type="button" onClick={()=>{filter('','');search.current?.focus();}}>전체 보기</button>
    </div>}
    <div ref={list} id={listId} className="picker-grid" data-compact={limited && !expanded}>
      {visible.map(item => <label key={item} data-selected={selected.includes(item)}>
        <input type="checkbox" aria-label={item === '자전거' ? '자전거' : display(item)} aria-description={item === '자전거' ? '고정식' : undefined}
          checked={selected.includes(item)} onChange={e => toggle(item,e.target.checked)} />
        {display(item)}
      </label>)}
    </div>
    {limited && <button type="button" className="picker-expand" aria-controls={listId} aria-expanded={expanded}
      onClick={() => {
        if (list.current) list.current.scrollTop = 0;
        setExpanded(!expanded);
      }}>{expanded ? '목록 줄이기' : '장비 '+catalog.length+'개 모두 펼치기'}</button>}
    {selected.filter(item => toolKeys(item).length).map(item =>
      <div className="tool-setup" key={item}>
        <strong>{item} · 이번에 사용할 설정</strong>
        <ToolFields equipment={item} tools={member.tools} prefix="사용 가능 · " onChange={tools => onChange({ tools })} />
        {!setupLabel(item, member.tools) && <small>설정을 확인하면 대안에 반영됩니다. 높이·중량은 0보다 크게 입력하세요.</small>}
      </div>)}
    <div className="picker-inventory">
      {extra.length > 0 && <p><strong>장소별 등록 필요</strong> · {extra.join(' · ')}</p>}
      <p>규격·수량·대여 기간이 필요하면 선택한 장비를 기본 장소로 옮기세요. 작성 중인 운동의 장비는 다시 선택해야 합니다.</p>
      <button type="button" onClick={() => onChange({inventory:startInventory(member), equipment:[], tools:undefined})}>장소별 장비 관리 시작</button>
    </div>
  </section>;
}
