import { revealField } from './disclosure';
import { useEffect, useRef, useState } from 'react';
import { addDays, CARDS, validDate, type Member } from './model';
import { memoFields, memoText } from './memoDose';
import { type ExerciseChoice, choicePrompts, choiceProblem } from './exerciseChoicesModel';
import './exerciseChoices.css';

const labels = { prefer:'선호', avoid:'덜 선호', exclude:'제외', unable:'수행 불가' };
type Kind = ExerciseChoice['kind'];
type Memo = NonNullable<ExerciseChoice['memo']>;
type Range = Pick<ExerciseChoice, 'from' | 'to'>;
type Props = {
  member:Member; startDate?:string; onChange:(choices:ExerciseChoice[])=>void;
  onPendingChange?:(pending:boolean)=>void;
  onVisitSource?:(memo:Memo,medical:boolean)=>void;
};
const movements = CARDS.filter(c=>c.kind==='resistance' || c.kind==='aerobic');
const nameOf = (id:string)=>movements.find(c=>c.id===id)?.name;
const complete = ({from,to}:Range)=>validDate(from) && validDate(to) && from<=to;

function Period({startDate,range,change,disabled}:{
  startDate?:string; range:Range; change:(range:Range)=>void; disabled?:boolean;
}) {
  const firstWeek = startDate && validDate(startDate) ? addDays(startDate,6) : '';
  return <div className="choice-period">
    <div className="choice-dates">
      <label className="studio-field"><span>적용 시작일</span>
        <input type="date" disabled={disabled} value={range.from} onChange={e=>change({...range,from:e.target.value})}/>
      </label>
      <label className="studio-field"><span>적용 종료일</span>
        <input type="date" disabled={disabled} value={range.to} onChange={e=>change({...range,to:e.target.value})}/>
      </label>
    </div>
    {startDate && validDate(firstWeek) && <div className="choice-line">
      <button type="button" disabled={disabled} onClick={()=>change({from:startDate,to:firstWeek})}>계획 첫 7일</button>
      <span>{startDate} ~ {firstWeek}</span>
    </div>}
    {range.from && range.to && !complete(range) &&
      <p role="alert">종료일을 시작일과 같거나 더 늦게 정하세요.</p>}
  </div>;
}

function MemoRequest({prompt,startDate,apply,jump,locked,range,setRange,visit}:{
  prompt:ReturnType<typeof choicePrompts>[number]; startDate?:string;
  visit:boolean;
  locked:boolean; range:Range; setRange:(range:Range)=>void;
  apply:(choice:ExerciseChoice)=>void; jump:(memo:Memo,medical?:boolean)=>void;
}) {
  const {memo,cardId,kind,timed,medical}=prompt;
  const name=nameOf(cardId);
  return <div role="group" aria-label="메모의 운동 조건 대조" className="choice-request">
    <span>{visit && memo.field==='information'?'활동·실천 여건':memoFields[memo.field]} · 적용 전</span>
    <q>{memo.quote}</q>
    {medical ? <>
      <p>증상이나 건강 관련 지시는 운동 선호로 처리할 수 없습니다. 건강과 운동 제한에 기록한 뒤 원문을 대조하세요.</p>
      <button type="button" onClick={()=>jump(memo,true)}>건강·운동 제한 확인</button>
    </> : !name ?
      <p>운동과 적용 조건을 구분하기 어렵습니다. 운동별로 요청을 나누고 분량 합의는 별도 문장에 적어 주세요.</p> :
      <>
        {timed && <>
          <p>요청한 기간의 실제 날짜를 확인하세요. 시작일과 종료일을 모두 포함합니다.</p>
          <Period startDate={startDate} range={range} change={setRange} disabled={locked}/>
          {(range.from || range.to) && <button type="button" onClick={()=>setRange({from:'',to:''})}>날짜 선택 취소</button>}
        </>}
        <button type="button" className="primary" disabled={locked || (timed && !complete(range))}
          onClick={()=>apply({cardId,kind,memo,...range})}>
          {name} {labels[kind]} · {timed?'지정 기간 적용':visit?'이번 상담에 적용':'기간 전체 적용'}
        </button>
      </>}
    <button type="button" onClick={()=>jump(memo)}>원문 수정</button>
  </div>;
}

function ChoiceEntry({initial,startDate,save,cancel,setPending}:{
  initial?:ExerciseChoice; startDate?:string; save:(choice:ExerciseChoice)=>void; cancel:()=>void;
  setPending:(pending:boolean)=>void;
}) {
  const [cardId,setCardId]=useState(initial?.cardId??'');
  const [kind,setKind]=useState<Kind|undefined>(initial?.kind);
  const [dated,setDated]=useState(!!(initial?.from || initial?.to));
  const [range,setRange]=useState({from:initial?.from??'',to:initial?.to??''});
  const linked=!!initial?.memo;
  const dirty=cardId!==(initial?.cardId??'') || kind!==initial?.kind ||
    dated!==!!(initial?.from || initial?.to) ||
    (dated && (range.from!==(initial?.from??'') || range.to!==(initial?.to??'')));
  useEffect(()=>{
    setPending(dirty);
    return ()=>setPending(false);
  },[dirty,setPending]);
  return <div className="choice-entry">
    <strong>{initial?'조건 수정 중':'새 운동 조건'} · 적용 전</strong>
    {!linked && <>
      <label className="studio-field"><span>조건을 정할 운동</span>
        <select value={cardId} onChange={e=>setCardId(e.target.value)}>
          <option value="">운동 선택</option>
          {movements.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <div className="choice-line" role="group" aria-label="운동 조건">
        {(Object.keys(labels) as Kind[]).map(k=><button key={k} type="button" aria-pressed={kind===k}
          onClick={()=>setKind(k)}>{labels[k]}</button>)}
      </div>
      <p>선호와 덜 선호는 순위에 반영합니다. 제외와 수행 불가는 해당 기간에 넣지 않습니다.</p>
      <div className="choice-line" role="group" aria-label="적용 기간">
        <button type="button" aria-pressed={!dated} onClick={()=>setDated(false)}>기간 전체</button>
        <button type="button" aria-pressed={dated} onClick={()=>setDated(true)}>날짜 지정</button>
      </div>
    </>}
    {dated && <Period startDate={startDate} range={range} change={setRange}/>}
    <div className="choice-line">
      <button type="button" className="primary" disabled={!dirty || !kind || !nameOf(cardId) || (dated && !complete(range))}
        onClick={()=>{if(kind)save({...initial,cardId,kind,...(dated?range:{from:'',to:''})});}}>
        {initial?'수정 적용':'조건 추가'}
      </button>
      <button type="button" onClick={cancel}>취소</button>
    </div>
  </div>;
}

export function ExerciseChoices({member,startDate,onChange,onPendingChange,onVisitSource}:Props) {
  const section=useRef<HTMLElement>(null);
  const [adding,setAdding]=useState(false);
  const [editing,setEditing]=useState<ExerciseChoice>();
  const [entryPending,setPending]=useState(false);
  const [dateDraft,setDateDraft]=useState<{key:string;range:Range}>();
  const [changed,setChanged]=useState(false);
  const choices=member.exerciseChoices??[];
  const prompts=new Map(choicePrompts(member).map(p=>[JSON.stringify([p.memo,startDate]),p]));
  const problem=choiceProblem(member);
  const activeDates=!!dateDraft && prompts.has(dateDraft.key);
  const pending=entryPending || activeDates;
  useEffect(()=>{
    if(dateDraft && !activeDates)setDateDraft(undefined);
  },[dateDraft,activeDates]);
  useEffect(()=>{
    onPendingChange?.(pending);
    return ()=>onPendingChange?.(false);
  },[pending,onPendingChange]);
  function change(next:ExerciseChoice[]) {
    setEditing(undefined);
    setAdding(false);
    setChanged(true);
    onChange(next);
    section.current?.focus({preventScroll:true});
  }
  function jump(memo:Memo,medical=false) {
    if(onVisitSource)return onVisitSource(memo,medical);
    const editor=section.current?.closest('.member-editor');
    const field=editor?.querySelector<HTMLSelectElement|HTMLTextAreaElement>(medical?
      'select[aria-label="확인 상태 · 현재 증상·건강 확인"]':'#member-'+memo.field);
    if(!field)return;
    revealField(field);
    field.focus({preventScroll:true});
    if(field instanceof HTMLTextAreaElement) {
      const index=field.value.indexOf(memo.quote);
      if(index>=0)field.setSelectionRange(index,index+memo.quote.length);
    }
    field.scrollIntoView({block:'center'});
  }
  return <section className="exercise-choices" tabIndex={-1} ref={section} aria-label="운동 선호와 제외">
    <strong>운동 선호와 제외 <small>{onVisitSource?(problem?'운동 선택 전 확인':'상담에 반영됨'):'선택'}</small></strong>
    {onVisitSource && (prompts.size>0 || changed) && <p role="status">운동 조건을 바꾸면 현장 수행과 합의를 다시 확인해야 합니다.</p>}
    {pending && <p role="status" tabIndex={-1} className="choice-warning">입력한 조건을 적용하거나 취소한 뒤 진행하세요.</p>}
    {problem && !prompts.size && <p role="status" className="choice-warning">{problem}</p>}
    {!onVisitSource && !pending && (changed || choices.length>0) && member.information.status!=='confirmed' &&
      <p role="status" className="choice-warning">운동 조건을 변경했습니다. 기본 정보·환경의 출처와 확인일을 대조하고 확인 상태를 다시 선택하세요.</p>}
    {choices.map((choice,i)=>{
      const {memo,from,to,cardId,kind}=choice;
      const stale=memo && memoText(member,memo.field)!==memo.raw;
      const name=nameOf(cardId)??'운동 재확인';
      return <div className="choice-saved" role="group" aria-label={name+' '+labels[kind]} key={i}>
        <strong>{name} · {labels[kind]} <small>{stale?'재확인':'등록됨'}</small></strong>
        <span>{from || to?(from||'시작일 미입력')+' ~ '+(to||'종료일 미입력'):onVisitSource?'이번 상담':'기간 전체'}</span>
        {memo && <q>{memo.quote}</q>}
        {stale && <p className="choice-warning">원문이 바뀌었습니다. 이전 연결을 해제하고 다시 확인하세요.</p>}
        {editing===choice ? <ChoiceEntry initial={choice} startDate={startDate} setPending={setPending}
          save={next=>change(choices.map((c,n)=>n===i?next:c))} cancel={()=>setEditing(undefined)}/> :
          <div className="choice-line">
            {memo && <button type="button" onClick={()=>jump(memo)}>원문 수정</button>}
            {!onVisitSource && (!memo || (!stale && (from || to))) && <button type="button" disabled={pending}
              onClick={()=>{setAdding(false);setEditing(choice);}}>{memo?'날짜 수정':'조건 수정'}</button>}
            {(!onVisitSource || memo) && <button type="button" disabled={pending} onClick={()=>change(choices.filter((_,n)=>n!==i))}>
              {memo?'연결 해제':'조건 해제'}
            </button>}
          </div>}
      </div>;
    })}
    {Array.from(prompts,([key,prompt])=><MemoRequest key={key} prompt={prompt} startDate={startDate} visit={!!onVisitSource}
      locked={pending && dateDraft?.key!==key} jump={jump} apply={choice=>change([...choices,choice])}
      range={dateDraft?.key===key?dateDraft.range:{from:'',to:''}}
      setRange={range=>{
        setAdding(false);
        setEditing(undefined);
        setDateDraft(range.from || range.to?{key,range}:undefined);
      }}/>)}
    {!onVisitSource && <details open={adding} onToggle={e=>{setAdding(e.currentTarget.open);if(e.currentTarget.open)setEditing(undefined);}}>
      <summary onClick={e=>{if(pending)e.preventDefault();}}>운동 조건 추가</summary>
      {adding && <ChoiceEntry startDate={startDate} setPending={setPending} save={choice=>change([...choices,choice])} cancel={()=>setAdding(false)}/>}
    </details>}
  </section>;
}
