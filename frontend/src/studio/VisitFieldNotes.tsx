import { useLayoutEffect, useRef, useState } from 'react';
import { editVisit, visitAerobicLimit, type VisitDraft } from './visitModel';
import { guideSummary } from './visit/guideDraft';
import { actionRestriction, exerciseGate } from './visit/restrictions';

const observations=[
  '천천히 왕복하며 대화함',
  '왕복 중 편하게 대화하고 멈춰 쉬는 방법을 시연함',
  '멈춰 쉬는 방법을 시연함',
];

export function VisitFieldNotes({initial,original,apply,cancel}:{
  initial:VisitDraft; original:string; apply:(draft:VisitDraft,review:boolean)=>void; cancel:()=>void;
}) {
  const [draft,setDraft]=useState(initial);
  const [changed,setChanged]=useState(false);
  const reply=useRef<HTMLTextAreaElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{
    heading.current?.focus({preventScroll:true});
    heading.current?.closest('dialog')?.scrollTo(0,0);
  },[]);
  const [a]=draft.actions;
  const issue=exerciseGate(draft) || actionRestriction(draft,a) || visitAerobicLimit(draft,a)?.problem;
  const limit=draft.member.minutes!;
  function changeTime(minutes:number|null){
    if(a.minutes===minutes) return;
    setChanged(true);
    setDraft(editVisit(draft,v=>{
      Object.assign(v.actions[0],{minutes,amount:minutes?'휴식 포함 총 '+minutes+'분':'',fieldCheck:''});
    }));
  }
  function observe(value:string){
    setDraft(editVisit(draft,v=>{v.actions[0].fieldCheck=value;}));
  }
  const ready=!!a.minutes && a.minutes>0 && a.minutes<=limit && !issue;
  return <div className="field-notes">
    <header>
      <h2 tabIndex={-1} ref={heading} id="transcript-heading">걷기 초안과 현장 확인</h2>
      <button type="button" onClick={cancel}>취소</button>
    </header>
    <div className="transcript-columns">
      <div>
        <b>회원에게 전할 내용 · 합의 전</b>
        <p>{draft.question}</p>
        <h3>{a.when} · {a.where}</h3>
        <strong>반복 실천 후보 · {a.amount || '총시간 확인 필요'}</strong>
        <dl>{[['방법',a.method],['강도',a.intensity],['휴식',a.rest],['대안',a.alternative],['중단',a.adjustment],['확인',draft.nextCheck]]
          .map(([key,value])=>value && <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
        <b>면담 원문 · 전달 제외</b><p>{original}</p>
      </div>
      <div>
        <b>휴식 포함 총시간 · 가능 {limit}분</b>
        <div className="field-minutes" role="group" aria-label="걷기 시간 선택">
          {Array.from({length:Math.min(limit,15)},(_,i)=>i+1).map(n=>
            <button type="button" key={n} aria-pressed={n===a.minutes} onClick={()=>changeTime(n)}>{n}분</button>)}
        </div>
        {limit>15 && <label>직접 입력 (분)<input type="number" min={1} max={limit} value={a.minutes??''}
          onChange={e=>changeTime(e.target.value?Number(e.target.value):null)}/></label>}
        {!ready && <p role="alert">{issue?.detail || '가능 시간 내에서 총시간을 정하세요.'}</p>}
        <b>직접 관찰한 내용 · 전달 제외</b>
        <p role="status">{changed && !a.fieldCheck ? '시간을 바꿨습니다. 현장 수행과 회원 답변을 다시 확인하세요.' :
          '관찰과 일치할 때만 선택하거나 직접 적으세요. 총시간을 바꾸면 두 기록을 다시 받습니다.'}</p>
        <div className="field-observations">{observations.map(value=>
          <button key={value} type="button" disabled={!ready} aria-pressed={value===a.fieldCheck}
            onClick={()=>{observe(value);reply.current?.focus();}}>{value}</button>)}</div>
        <label>현장 기록 {a.minutes ? '· '+a.minutes+'분 기준' : ''}
          <textarea rows={2} value={a.fieldCheck} disabled={!ready} aria-label="직접 관찰한 내용" placeholder="직접 본 방법과 반응"
            onChange={e=>observe(e.target.value)}/></label>
        {draft.previousTeachBack && <details><summary>변경 전 회원 답변 · 전달 제외</summary><p>{draft.previousTeachBack}</p></details>}
        <label>회원 답변·질문 기회 기록 · 전달 제외
          <textarea ref={reply} rows={2} value={draft.teachBack} disabled={!ready} aria-label="회원 답변"
            placeholder="방법을 설명하거나 질문한 실제 내용"
            onChange={e=>setDraft(editVisit(draft,v=>{v.teachBack=e.target.value;}))}/></label>
      </div>
    </div>
    <footer>
      <button type="button" onClick={()=>apply(draft,false)}>상세 수정·보류</button>
      <span>{draft.date} 면담에서 현재 불편과 운동 제한이 모두 없음을 확인했습니다.</span>
      <button type="button" className="primary" disabled={!ready || !a.fieldCheck.trim() || !draft.teachBack.trim()} onClick={()=>{
        apply(editVisit(draft,v=>{v.actions[0].status='selected';v.summary=guideSummary(v);}),true);
      }}>회원과 {a.minutes}분 걷기 합의 후 검토</button>
    </footer>
  </div>;
}
