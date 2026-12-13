import { factReady, seoulDate, type Fact, type Member } from './model';
import { unresolved } from './tools';
import { Field } from './EquipmentFields';

export function QuickNumber({label,values,value,onChange,max,unit,min=1}:{
  label:string;values:number[];value:number|null;onChange:(value:number|null)=>void;max:number;unit:string;min?:number;
}){
  return <div className="quick-number">
    <Field type="number" min={min} max={max} value={value} label={label} onChange={n=>onChange(n===''?null:Number(n))}/>
    <div role="group" aria-label={label+' 빠른 선택'}>{values.map(n=><button type="button" key={n}
      aria-pressed={n===value} onClick={()=>{if(value!==n)onChange(n);}}>{n}{unit}</button>)}</div>
  </div>;
}

export function IntakeLinks({member}:{member:Member}){
  const rehab=member.rehab || member.goal==='rehab';
  const links=[
    ['기본','#intake-basics'],
    ['장비','#intake-gear'],
    ...(rehab?[]:[['시작량','.resistance-settings']]),
    ['확인','#intake-check'],
    ['재활','.rehab-editor']
  ];
  return <nav className="intake-links" aria-label="회원 입력 바로가기">
    {links.map(([text,selector])=><button type="button" key={text} onClick={e=>{
      const element=e.currentTarget.closest('.member-editor')?.querySelector<HTMLElement>(selector);
      if(element instanceof HTMLDetailsElement)element.open=true;
      element?.focus({preventScroll:true});
      element?.scrollIntoView({block:'start'});
    }}>{text}</button>)}
  </nav>;
}

const factNames={information:'기본 정보·환경',health:'현재 증상·건강 확인',restrictions:'운동 제한'};
const keys=['information','health','restrictions'] as const;

function factComplete(member:Member,key:typeof keys[number]){
  const fact=member[key];
  return factReady(fact,key!=='information') &&
    !(key==='restrictions' && fact.status==='not_applicable' && fact.value.trim());
}

function recordTarget(member:Member,key:typeof keys[number]){
  const label=factNames[key], fact=member[key];
  const state='select[aria-label="확인 상태 · '+label+'"]';
  if(fact.status==='unknown' || fact.status==='conflict' ||
     (fact.status==='not_applicable' && (key==='information' || (key==='restrictions' && fact.value.trim()))))
    return [label,state];
  if(fact.status==='confirmed' && unresolved(fact.value))
    return [label+' 내용',key==='information'?'#member-information':'input[aria-label="내용 · '+label+'"]'];
  const field=unresolved(fact.source)?'출처':'확인일';
  return [label+' '+field,'input[aria-label="'+field+' · '+label+'"]'];
}

export function SetupSummary({member,goal,move}:{member:Member;goal:string;move:(target:string)=>void}){
  const general=!member.rehab && member.goal!=='rehab';
  function schedule(days?:number|null,minutes?:number|null){
    return [days==null?'':'주 '+days+'회',minutes==null?'':'회당 '+minutes+'분 이내'].filter(Boolean).join(' · ');
  }
  const wish=general && schedule(member.preferredDaysPerWeek,member.preferredMinutes);
  const available=schedule(member.daysPerWeek,member.minutes);
  const missing=[
    ...(!Number.isInteger(member.age) || !member.age || member.age<18 || member.age>120 ? [['나이','.intake-basics input']] : []),
    ...(!Number.isInteger(member.daysPerWeek) || !member.daysPerWeek || member.daysPerWeek<1 || member.daysPerWeek>7 ? [['주당 횟수','.intake-availability input']] : []),
    ...(!member.minutes || member.minutes<=0 ? [['회당 시간','.intake-availability .quick-number:last-child input']] : []),
    ...(unresolved(member.experience)?[['운동 경험','#member-experience']]:[]),
    ...(unresolved(member.activity)?[['현재 활동','#member-activity']]:[]),
    ...keys.filter(k=>!factComplete(member,k)).map(k=>recordTarget(member,k))
  ];
  return <div className="setup-summary">
    <strong>{goal}</strong>
    {wish && <b>희망 {wish}</b>}
    {available && <span>가능 상한 {available}</span>}
    {missing.length>0 ? <div className="intake-todo">
      <span>회원 정보에서 확인할 항목 · {missing.length}</span>
      {missing.map(([label,target])=><button type="button" key={label} onClick={()=>move(target)}>{label}</button>)}
    </div> : <button type="button" onClick={()=>move('#intake-check')}>확인 기록 보기 →</button>}
  </div>;
}

export function SourceShortcut({member,onChange}:{member:Member;onChange:(patch:Partial<Member>)=>void}){
  const names={information:'기본 정보',health:'건강',restrictions:'운동 제한'};
  const empty=keys.filter(key=>{
    const f=member[key];
    return !f.source && !f.confirmedAt && f.status==='unknown';
  });
  const first=member.information;
  const today=seoulDate();
  function apply({source,confirmedAt}:Pick<Fact,'source'|'confirmedAt'>) {
    const patch:Partial<Member>={};
    for(const key of empty)patch[key]={...member[key],source,confirmedAt};
    onChange(patch);
  }
  const count=keys.filter(key=>factComplete(member,key)).length;
  return <div id="intake-check" tabIndex={-1}>
    <h3>확인 기록 <small>입력 완료 {count} / 3</small></h3>
    {empty.length>0 && <div className="source-shortcut">
      <p>{empty.map(key=>names[key]).join(' · ')}에 출처와 날짜만 채웁니다. 확인 상태는 각각 선택하세요.</p>
      <button type="button" onClick={()=>apply({source:'회원 면담',confirmedAt:today})}>오늘 회원 면담 · {today}</button>
      {factReady(first) && <button type="button" onClick={()=>apply(first)}>기본 정보와 동일 · {first.source} · {first.confirmedAt}</button>}
    </div>}
  </div>;
}
