import { addDays, confirmedRecentSessions, confirmedResistanceDays, resistanceHistoryIssue, resistanceDayQuestion, factReady, seoulDate, type Fact, type Member } from './model';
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

export function StrengthHistory({member,startDate,change,openHistory}:{
  startDate:string;
  member:Member;
  change:(patch:Pick<Member,'recentResistanceDays'|'preferredDaysPerWeek'>)=>void;
  openHistory:()=>void;
}){
  const total=confirmedRecentSessions(member);
  if(total==null || (member.goal!=='strength' && member.goal!=='hypertrophy'))return null;
  const days=confirmedResistanceDays(member);
  const wish=member.preferredDaysPerWeek;
  const max=Math.min(7,member.daysPerWeek??0,member.availableWeekdays?.length??7);
  const restart=days===0 || total===0;
  const invalid=member.recentResistanceDays!=null && days==null;
  const end=member.recentWeekEnd!;
  const source=member.information;
  const start=addDays(end,-6);
  const conflict=resistanceHistoryIssue(member,startDate);
  const wishValid=wish!=null && wish>=1 && wish<=max && Number.isInteger(wish);
  const next=wishValid?'이번 계획은 주 '+wish+'회로 시작합니다.':
    wish==null?'이번에 시작할 횟수를 정하세요.':'희망 횟수와 가능한 일정을 대조하세요.';
  function guidance() {
    if(invalid)return '최근 운동 '+total+'회와 근력운동 '+member.recentResistanceDays+'일이 맞지 않습니다. 기록을 다시 확인하세요.';
    if(conflict)return conflict;
    if(total===0)return next;
    if(days==null)return '미확인으로 진행하면 수행 확인이나 합의가 없는 동작은 1세트로 제안합니다.';
    if(days===0)return '최근 근력운동 0일 · '+next;
    if(wish!=null)return '근력운동 '+days+'일 확인 · '+next;
    if(!Number.isInteger(max) || max<1)return '주당 가능 횟수와 요일을 확인하세요.';
    return '근력운동 '+days+'일 확인 · 이번 초안은 주 '+Math.min(days,max)+'회로 구성합니다.';
  }
  return <section className="strength-question" aria-label="근력운동 일정 확인">
    <div className="history-line">
      <span>{start} ~ {start.slice(0,4)===end.slice(0,4)?end.slice(5):end}</span>
      <button type="button" onClick={openHistory}>기록 수정</button>
    </div>
    <strong>{total===0?'최근 운동 0회':resistanceDayQuestion(member)}</strong>
    <p>{source.source} · {source.confirmedAt} 확인</p>
    {total>0 && <>
      <p>걷기만 했다면 0일입니다. 같은 날 여러 번 해도 1일로 확인하세요.</p>
      <div role="group" aria-label="기록과 대조한 근력운동 일수">
        {Array.from({length:Math.min(7,total)+1},(_,n)=>
          <button key={n} type="button" aria-pressed={days===n}
            onClick={()=>{if(days!==n)change({recentResistanceDays:n});}}>{n}일</button>)}
        <button type="button" aria-pressed={member.recentResistanceDays==null}
          onClick={()=>{if(member.recentResistanceDays!=null)change({recentResistanceDays:null});}}>미확인</button>
      </div>
    </>}
    <p role="status">{guidance()}</p>
    {invalid && total===0 && <div role="group" aria-label="이전 일수 정정">
      <button type="button" onClick={()=>change({recentResistanceDays:null})}>이전 근력운동 일수 지우기</button>
    </div>}
    {(restart || wish!=null) && <div className="start-frequency">
      <strong>희망 횟수 · 주당</strong>
      {Number.isInteger(max) && max>0 ? <div role="group" aria-label="이번 계획의 주당 희망 횟수">
        {Array.from({length:max},(_,i)=>i+1).map(n=>
          <button key={n} type="button" aria-pressed={wish===n}
            onClick={()=>{if(wish!==n)change({preferredDaysPerWeek:n});}}>{n}회</button>)}
        {wish!=null && <button type="button" onClick={()=>change({preferredDaysPerWeek:null})}>희망 해제</button>}
      </div> : <p>회원 정보에서 가능한 횟수와 요일을 먼저 확인하세요.</p>}
      {wish!=null && !wishValid && days==null && total>0 && <p>희망 횟수가 가능 범위를 벗어납니다.</p>}
    </div>}
  </section>;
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
