import { canReconfirm, clinicalFields, describeFact, factNames } from './visit/interview/resume';
import { facilityQuestion } from './visit/interview/extract';
import { summarizeInterview } from './visit/interview/summary';
import { mentionsAlias } from './visit/interview/client';
import { useState } from 'react';
import { visitReasons } from './VisitTranscript';
import { applyPatch, previewPatch, reviewSignals, type InterviewPatch, type PatchSelection, type PatchTarget } from './visit/interview/patch';
import type { InterviewSession, Field } from './visit/interview/types';
import type { VisitDraft } from './visit/types';

export const fieldNames:Record<Field,string>={
  request:'회원용 질문',goal:'목표',barrier:'중단 계기',availability:'시간대',minutes:'가능 시간',
  place:'장소',preference:'선호·여건',activity:'현재 활동',experience:'운동 경험',equipment:'장비',
};
const labels:Record<PatchTarget|'restrictionNote'|keyof typeof factNames,string>={
  ...factNames,
  ...fieldNames,question:fieldNames.request,reason:'방문 이유',restrictionNote:'운동 제한 미확인',
};
const fields=['question','place','minutes','preference','activity','experience'] as const;
export type Choices={
  edits:PatchSelection['values']; checks:Partial<Record<PatchTarget,boolean>>;
  reconfirm?:PatchSelection['reconfirm']; asQuestion?:boolean; safety?:PatchSelection['safety']; restrictionNote?:string; hold?:boolean;
};

function suggestions(session:InterviewSession,draft:VisitDraft) {
  const defaults:PatchSelection['values']={};
  if(session.privateNote)return defaults;
  const notes=[draft.preference];
  for(const c of session.candidates){
    if(c.state!=='proposed')continue;
    if(session.candidates.some(a=>a.turnId===c.turnId && a.state!=='proposed' &&
        (c.field==='request'||(a.start>=c.start && a.end<=c.end))))continue;
    switch(c.field){
      case 'request': defaults.question=c.quote;break;
      case 'place':case 'minutes':case 'activity':case 'experience':defaults[c.field]=c.quote;break;
      case 'preference':case 'availability':case 'barrier':notes.push(c.quote);break;
    }
  }
  if(notes.length>1)defaults.preference=[...new Set(notes.filter(Boolean))].join('\n');
  return defaults;
}

export function InterviewComparison({draft,session,choices,update,apply,edit,back,alias,automatic,changing}:{
  automatic:boolean;changing:boolean;
  alias:string;
  draft:VisitDraft;session:InterviewSession;choices:Choices;update:(value:Choices)=>void;
  apply:(next:VisitDraft)=>void;edit:()=>void;back:()=>void;
}){
  const {edits,checks,safety,restrictionNote,hold}=choices;
  const [more,setMore]=useState(false);
  const [individual,setIndividual]=useState(false);
  const [reason,setReason]=useState('');
  const suggested=suggestions(session,draft);
  const values={...suggested,...edits};
  const phrasing=session.purpose==='facility' && !session.hold && !session.safety &&
    suggested.question && edits.question===undefined && facilityQuestion(suggested.question);
  if(choices.asQuestion && phrasing)values.question=phrasing;
  const selected:PatchSelection={values:{},safety,restrictionNote,hold,reconfirm:choices.reconfirm};
  const previous=session.previous;
  for(const key of fields)if(checks[key])selected.values[key]=values[key]??'';
  if(values.reason)selected.values.reason=values.reason;
  const risk=reviewSignals(session,selected.values);
  const comparable=previous && !risk.hold && !risk.safety && !session.privateNote && !session.clarify &&
    !session.candidates.some(c=>c.state==='conflict');
  if(!comparable)selected.reconfirm=undefined;
  if(!risk.safety)selected.safety=undefined;
  if(!risk.hold)selected.hold=undefined;
  let patch:InterviewPatch|undefined;
  let error='';
  try {
    if(fields.some(key=>mentionsAlias(selected.values[key]??'',alias)) || (safety==='pending' && mentionsAlias(restrictionNote??'',alias)))
      throw new Error('반영할 문장에서 임시 호칭을 빼고 다시 대조하세요.');
    patch=previewPatch(draft,session,selected);
  }
  catch(e){error=(e as Error).message;}
  const [failed,setFailed]=useState('');
  const change=(v:Partial<Choices>)=>{
    setFailed('');
    const next={...choices,...v};
    if(v.edits || v.checks){
      const edits={...suggested,...next.edits};
      const picked=Object.fromEntries(fields.filter(k=>next.checks[k]).map(k=>[k,edits[k]]));
      const updated=reviewSignals(session,{...picked,reason:edits.reason});
      if(updated.hold || updated.safety)next.reconfirm=undefined;
      if(updated.hold || risk.hold)next.hold=undefined;
      if(updated.safety || risk.safety)next.safety=undefined;
    }
    update(next);
  };
  function commit(){
    if(!patch)return;
    try{ apply(applyPatch(draft,session,patch)); }
    catch(e){ setFailed((e as Error).message); }
  }
  const summary=automatic && !individual && !Object.keys(edits).length && !Object.keys(checks).length &&
    !restrictionNote && !choices.asQuestion && summarizeInterview(draft,session,alias,suggested,reason);
  if(summary){
    const {values:v,facility,request,preference}=summary;
    const confirm=()=>{
      if(!v.reason || changing)return;
      const fresh=summarizeInterview(draft,session,alias,suggestions(session,draft),reason);
      if(!fresh || JSON.stringify(fresh)!==JSON.stringify(summary)){
        setIndividual(true);setFailed('내용이 바뀌었습니다. 항목별로 다시 확인하세요.');return;
      }
      apply(fresh.next);
    };
    return <div className="guided-compare guided-summary">
      <h3>면담 내용 확인</h3>
      <div className="guided-public">
        <small>안내문에 실릴 질문{summary.knownReason && ' · '+v.reason}</small>
        <strong>{v.question}</strong>
        {request!==v.question && <p>원문 · {request}</p>}
      </div>
      {!summary.knownReason && <label className="guided-reason">방문 이유
        <select aria-label="방문 이유 선택" value={reason} onChange={e=>setReason(e.target.value)}>
          <option value="">선택하세요</option>
          {visitReasons.map(r=><option key={r}>{r}</option>)}
        </select>
      </label>}
      {facility ? <p>이 질문만 반영하고 설명 안내를 작성합니다. 앞선 운동 답변은 저장하지 않습니다.</p> :
        <>
          <dl>{fields.slice(1).map(k=>v[k] && <div key={k}><dt>{labels[k]}</dt><dd>{v[k]}</dd></div>)}</dl>
          <p>회원 면담 · {draft.date}{preference && <><br/>이번 상담에 적용 · {preference}</>}</p>
        </>}
      <button type="button" className="primary" disabled={changing || !v.reason} onClick={confirm}>
        {facility?'질문 확인하고 안내 작성':'질문과 운동 여건 확인·반영'}
      </button>
      <div className="guided-row">
        <button type="button" className="guided-link" onClick={back}>면담으로</button>
        <button type="button" className="guided-link" onClick={()=>{
          if(reason)change({edits:{...edits,reason}});
          setIndividual(true);
        }}>항목별 수정·선택</button>
      </div>
    </div>;
  }
  // Only group new, unambiguous context. Text displayed to the member and
  // all safety decisions always require their own selection.
  const context=fields.filter(key=>key!=='question' && values[key]?.trim());
  const groupRisk=reviewSignals(session,values);
  const together=!groupRisk.hold && !groupRisk.safety && !previous && !risk.hold && !risk.safety && !session.privateNote && !session.clarify &&
    !session.candidates.some(c=>c.state==='conflict') && context.length>1;
  const all=context.every(key=>checks[key]);
  function renderField(key:typeof fields[number]) {
    const value=values[key]??'';
    const label=labels[key];
    if(!more && !value && (key!=='question' || previous && draft.question) && !(key in edits))return null;
    return <div className="guided-pick" key={key}>
      <label><input type="checkbox" aria-label={'반영 · '+label} checked={!!checks[key]}
        onChange={e=>change({checks:{...checks,[key]:e.target.checked}})}/>{label}</label>
      <textarea aria-label={label} rows={1} value={value}
        placeholder="직접 적은 뒤 항목을 선택하세요"
        onChange={e=>change({edits:{...edits,[key]:e.target.value}})}/>
      {key==='question' && phrasing && !choices.asQuestion && !checks.question && <div className="guided-row">
        <small>질문으로 바꾸기</small>
        <button type="button" className="guided-link" onClick={()=>change({asQuestion:true})}>{phrasing}</button>
      </div>}
      {key==='question' && suggested.question && value!==suggested.question &&
        <button type="button" className="guided-link" onClick={()=>{
          const reset={...edits};delete reset.question;
          change({edits:reset,asQuestion:false,checks:{...checks,question:false}});
        }}>답변 원문 사용</button>}
    </div>;
  }
  return <div className="guided-compare">
    <h3>상담에 옮길 내용</h3>
    <p>원문과 대조한 항목만 선택하세요. 방문 이유와 회원용 질문은 안내문에도 실립니다.</p>
    {session.privateNote && <p className="guided-warning">비공개 내용이 있어 원문을 옮기지 않았습니다. 공유해도 되는 문장만 직접 작성하고 다시 대조하세요.</p>}
    <label className="guided-reason">방문 이유
      <select aria-label="방문 이유 선택" value={values.reason??''} onChange={e=>change({edits:{...edits,reason:e.target.value}})}>
        <option value="">{draft.reason || '선택하지 않음'}</option>
        {[...new Set([...visitReasons,'시설·이용 문의'])].map(r=><option key={r}>{r}</option>)}
      </select>
    </label>
    {renderField('question')}
    {together && <label><input type="checkbox" checked={all} onChange={e=>change({
      checks:{...checks,...Object.fromEntries(context.map(key=>[key,e.target.checked]))},
    })}/>운동 여건 {context.length}개 함께 선택</label>}
    {fields.slice(1).map(renderField)}

    {!more && <button className="guided-link" type="button" onClick={()=>setMore(true)}>다른 항목 직접 입력</button>}
    {comparable && clinicalFields.map(key=>canReconfirm(previous[key],draft.member[key]) && <label key={key} className="guided-prior">
      <input type="checkbox" aria-label={factNames[key]+' 기존 확인 유지'} checked={!!choices.reconfirm?.[key]}
        onChange={e=>change({reconfirm:{...choices.reconfirm,[key]:e.target.checked}})}/>
      {factNames[key]} · 이번에도 같은 내용임을 직접 확인함
      <small>{describeFact(previous[key])}</small>
    </label>)}
    {risk.hold && <label className="guided-warning"><input type="checkbox" checked={!!hold}
      onChange={e=>change({hold:e.target.checked})}/>운동 보류 의사를 대조하고 여건에 남깁니다</label>}
    {risk.safety && <div className="guided-warning">
      <strong>불편·제한 단서 대조</strong>
      <p>면담 원문과 기존 확인 기록을 함께 살펴보세요. 미확인 상태에서는 운동을 보류합니다.</p>
      <button type="button" onClick={edit}>불편·제한 직접 기록</button>
      <select aria-label="제한 단서 처리" value={safety??''}
        onChange={e=>change({safety:(e.target.value||undefined) as Choices['safety']})}>
        <option value="">대조 결과 선택</option>
        <option value="pending">허용 범위 미확인으로 남기기</option>
        <option value="recorded">직접 기록한 불편·제한과 대조함</option>
        <option value="excluded">이번 대상과 무관한 표현임을 확인함</option>
      </select>
      {safety==='pending' && <textarea aria-label="미확인 제한 메모" placeholder="확인해야 할 제한을 적어 주세요"
        value={restrictionNote??''} onChange={e=>change({restrictionNote:e.target.value})}/>}
    </div>}
    {patch && <section className="guided-preview" aria-label="반영할 변경">
      {patch.changes.filter(c=>c.before || c.target==='preference' && risk.hold || c.target==='restrictionNote').map(c=><div key={c.target}>{labels[c.target]} · {c.before||'미입력'}{c.target==='minutes' && c.before!=null?'분':''} → <b>{c.after}{c.target==='minutes'?'분':''}</b></div>)}
      {patch.invalidateInformation && <p>달라진 활동과 여건은 다시 확인해야 합니다.</p>}
    </section>}
    {(error || failed) && <p role="alert" className="guided-warning">{error||failed}</p>}
    <p>선택하지 않은 내용과 임시 원문은 반영 후 사라집니다.</p>
    <div className="guided-row">
      <button type="button" onClick={back}>면담으로</button>
      <button type="button" className={patch?.changes.length===0?undefined:'primary'} disabled={!patch}
        onClick={commit}>{patch?.changes.length===0?'변경 없이 직접 작성':'선택한 내용 반영'}</button>
    </div>
  </div>;
}
