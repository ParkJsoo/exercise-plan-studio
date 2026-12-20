import { Fragment } from 'react';
import { ChevronRight } from 'lucide-react';
import { revealField } from './disclosure';
import { addDays, confirmedRecentSessions, confirmedResistanceDays, resistanceHistoryIssue, resistanceDayQuestion, factReady, seoulDate, type Fact, type Member } from './model';
import { unresolved } from './tools';
import { Field } from './EquipmentFields';

export function QuickNumber({label,values,value,onChange,max,unit,min=1,prefix}:{
  label:string;values:number[];value:number|null;onChange:(value:number|null)=>void;max:number;unit:string;min?:number;prefix?:string;
}){
  return <div className="quick-number">
    {prefix ? <label className="schedule-entry"><span>{prefix}</span>
      <span className="number-field"><input aria-label={label} type="number" inputMode="numeric" min={min} max={max}
        value={value??''} onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))}/>
        <span>{unit}까지</span></span>
    </label> : <Field type="number" min={min} max={max} value={value} label={label} onChange={n=>onChange(n===''?null:Number(n))}/>}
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

const factNames={information:'기본 정보·환경',health:'현재 증상·건강 확인',restrictions:'운동 제한'};
const keys=['information','health','restrictions'] as const;

export type FactKey=typeof keys[number];

export function factComplete(member:Member,key:FactKey){
  const fact=member[key];
  return factReady(fact,key!=='information') &&
    !(key==='restrictions' && fact.status==='not_applicable' && fact.value.trim());
}

// Native date editors expose an empty value while individual segments
// are still being typed. Refuse the whole operation before writing any pair.
function datesReady(button:HTMLButtonElement,fields:readonly FactKey[]){
  const editor=button.closest('.member-editor');
  return fields.every(key=>{
    const input=editor?.querySelector<HTMLInputElement>('input[aria-label="확인일 · '+factNames[key]+'"]');
    if(input && !input.validity.valid) revealField(input);
    return input?.reportValidity()===true;
  });
}

// Copy only missing source fields, never the judgment or the note. Derive choices
// from the current member so edits and case changes cannot leave stale options.
export function RecordSource({member,target,onChange}:{
  member:Member;target:FactKey;onChange:(fact:Fact)=>void;
}) {
  const fact=member[target];
  if((fact.source && fact.confirmedAt) || fact.status==='unknown' || fact.status==='conflict') return null;
  if(fact.status==='not_applicable' && (target==='information' || (target==='restrictions' && fact.value.trim()))) return null;
  type SourceField='source'|'confirmedAt';
  const choices=keys.filter(key=>key!==target && factComplete(member,key));
  function distinct(...fields:SourceField[]){
    return choices.filter((key,i)=>!choices.slice(0,i).some(other=>
      fields.every(field=>member[other][field]===member[key][field])));
  }
  if(!choices.length) return null;
  const bothEmpty=!fact.source && !fact.confirmedAt;
  function copy(button:HTMLButtonElement,key:FactKey,field?:SourceField){
    if(!factComplete(member,key) || !datesReady(button,[target,key])) return;
    const group=button.closest('fieldset');
    if(field){
      if(fact[field]) return;
      onChange({...fact,[field]:member[key][field]});
      if(bothEmpty){
        const next=field==='source'?'확인일':'출처';
        group?.querySelector<HTMLInputElement>('input[aria-label="'+next+' · '+factNames[target]+'"]')?.focus();
        return;
      }
    } else {
      if(!bothEmpty) return;
      const {source,confirmedAt}=member[key];
      onChange({...fact,source,confirmedAt});
    }
    group?.focus({preventScroll:true});
  }
  function single(field:SourceField,label:string){
    if(fact[field]) return null;
    const options=distinct(field);
    return options.map(key=><button type="button" key={key} onClick={e=>copy(e.currentTarget,key,field)}>
      <strong>{label}</strong> {member[key][field]}
      {!bothEmpty && options.length>1 && <small>{factNames[key]}</small>}
    </button>);
  }
  return <>
    {bothEmpty && <div className="source-shortcut record-source">
      <p>출처와 확인일이 모두 같다면 함께 가져오세요.</p>
      {distinct('source','confirmedAt').map(key=><button type="button" key={key} onClick={e=>copy(e.currentTarget,key)}>
        <strong>{factNames[key]}에서 가져오기</strong>
        <span>{member[key].source} · {member[key].confirmedAt}</span>
      </button>)}
    </div>}
    <div className="source-fields">
      {single('source','출처만')}
      {single('confirmedAt','확인일만')}
    </div>
  </>;
}

export function confirmationSummary(member:Member) {
  const labels={information:'기본 정보', health:'건강', restrictions:'제한'};
  const parts=keys.map(key=>{
    const {status,value}=member[key];
    const label=labels[key];
    if (status==='conflict') return label+' 자료 상충';
    if (status==='unknown') return label+' 미확인';
    if (key==='restrictions' && status==='not_applicable' && value.trim()) return '제한 기록 대조 필요';
    if (!factComplete(member,key)) return label+' 추가 확인 필요';
    if (key==='restrictions') return status==='not_applicable' ? '제한 없음 확인' : '제한 있음';
    return label+(status==='not_applicable' ? ' 해당 없음' : ' 확인됨');
  });
  if (member.rehab) parts.push('재활 기록 있음');
  else if (member.goal==='rehab') parts.push('재활 범위 입력 필요');
  return parts.join(' · ');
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

// These are the member checks shared by drafts and imported plans. The full
// review still owns plan-specific checks and is required after editing.
export function MemberReviewPrompt({member,required,open}:{
  member:Member;
  required:{name:string; selector:string}[];
  open:(target:string)=>void;
}) {
  const interview=!member.rehab && member.goal!=='rehab';
  const pending=[...required];
  for(const [key,name] of [['activity','평소 활동'],['experience','운동 경험']] as const) {
    if(unresolved(member[key])) pending.push({name,selector:interview
      ? '.interview-fold textarea[aria-label="'+name+' 직접 기록"]' : '#member-'+key});
  }
  for(const key of keys) {
    if(factComplete(member,key)) continue;
    const fact=member[key];
    const name={information:'기본 정보·환경',health:'건강 상태',restrictions:'운동 제한'}[key];
    const conflict=fact.status==='conflict' || (key==='restrictions' && fact.status==='not_applicable' && !!fact.value.trim());
    // Quick answers only exist for eligible questions. A partial record or
    // conflict opens its exact field in the full record instead.
    const target=recordTarget(member,key)[1];
    const selector=interview && fact.status==='unknown'
      ? ':is([data-interview-check="'+key+'"],'+target+')' : target;
    pending.push({name:conflict?name+' 상충':name,selector});
  }
  if(!pending.length) return null;
  return <button type="button" className="member-review-prompt"
    onClick={()=>open('#setup-member '+pending[0].selector)}>
    <strong>확정 전 확인할 회원 정보 {pending.length}개</strong>
    <span>{pending.map(({name},i)=><Fragment key={name}>{i>0 && ', '}<span>{name}</span></Fragment>)}</span>
    <ChevronRight size={20} aria-hidden="true"/>
  </button>;
}

export function ScheduleWish({member}:{member:Member}) {
  if (member.rehab || member.goal==='rehab' || (member.preferredDaysPerWeek==null && member.preferredMinutes==null)) return null;
  function schedule(days?:number|null,minutes?:number|null) {
    return [days==null?'':'주 '+days+'회',minutes==null?'':'회당 '+minutes+'분 이내'].filter(Boolean).join(' · ');
  }
  const available=schedule(member.daysPerWeek,member.minutes);
  return <p className="schedule-wish">
    <strong>희망 {schedule(member.preferredDaysPerWeek,member.preferredMinutes)}</strong>
    {available && <span>가능 상한 {available}</span>}
  </p>;
}

export function SourceShortcut({member,onChange}:{member:Member;onChange:(patch:Partial<Member>)=>void}){
  const names={information:'기본 정보',health:'건강',restrictions:'운동 제한'};
  const empty=keys.filter(key=>{
    const f=member[key];
    return !f.source && !f.confirmedAt && f.status==='unknown';
  });
  const first=member.information;
  const today=seoulDate();
  function apply(button:HTMLButtonElement,{source,confirmedAt}:Pick<Fact,'source'|'confirmedAt'>) {
    if(!datesReady(button,empty)) return;
    const patch:Partial<Member>={};
    for(const key of empty)patch[key]={...member[key],source,confirmedAt};
    onChange(patch);
  }
  const incomplete=keys.filter(key=>!factComplete(member,key));
  const pending=incomplete.filter(k=>member[k].status==='confirmed' || member[k].status==='not_applicable');
  return <div id="intake-check" tabIndex={-1}>
    <h3>확인 기록 <small>입력 완료 {keys.length-incomplete.length} / 3</small></h3>
    {pending.length>0 && <div className="missing-records">
      <span>더 필요한 정보</span>
      {pending.map(key=>{
        const [label,target]=recordTarget(member,key);
        return <button type="button" key={key} onClick={e=>{
          const field=e.currentTarget.closest('.member-editor')?.querySelector<HTMLElement>(target);
          revealField(field);
          field?.focus({preventScroll:true});
          field?.scrollIntoView({block:'center'});
        }}>{label}</button>;
      })}
    </div>}
    {empty.length>0 && <div className="source-shortcut">
      <p>{empty.map(key=>names[key]).join(' · ')}에 출처와 날짜만 함께 입력합니다.</p>
      <button type="button" onClick={e=>apply(e.currentTarget,{source:'회원 면담',confirmedAt:today})}>오늘 회원 면담 · {today}</button>
      {factReady(first) && <button type="button" onClick={e=>apply(e.currentTarget,first)}>기본 정보와 동일 · {first.source} · {first.confirmedAt}</button>}
    </div>}
  </div>;
}
