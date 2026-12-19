import { useState } from 'react';
import { ResponseHistoryPanel } from './ResponseHistoryPanel';
import { currentPriorMatch, priorDateIssue, priorMatch } from './priorPerformance';
import { addDays, validDate } from './dates';
import { CARDS, confirmedTraining, seoulDate, type Member, type Plan } from './model';
import { doseText, sameAmount, type Dose, type ResistanceRecord } from './resistanceDose';
import { compatibleStart, totalRepetitions, emptyResponse, hasResponse, responseProposal, type TrainingResponse } from './trainingResponse';

export type ResponsePeriod = Pick<Plan,'startDate'|'weeks'>;
const labels = {check:'추가 확인',hold:'해당 동작 보류',reduce:'분량 줄이기',maintain:'분량 유지',increase:'반복 늘리기'};
const signals = [
  ['fatigue','수행 후 피로',{usual:'평소 수준 이하',high:'평소보다 큼'}],
  ['pain','운동 전과 비교한 통증',{none:'전후 모두 없음',stable:'기존 통증 유지',better:'기존 통증 감소',new:'새로 생김',worse:'악화됨'}],
  ['recovery','다음 운동 전 회복',{ready:'회복됨',partial:'일부만 회복',not_ready:'회복되지 않음'}],
] as const;
const effort = [
  ['rpe','실제 노력도'],['targetRpe','목표 노력도'],
  ['rir','실제 반복 여유'],['targetRir','목표 반복 여유'],
] as const;

export function TrainingResponseEditor({member,row,period,onChange,onConfirm}:{
  onConfirm?:()=>void;
  member:Member; row:ResistanceRecord; period?:ResponsePeriod;
  onChange:(next:ResistanceRecord,selection?:boolean)=>void;
}) {
  const [comparing,setComparing]=useState(false);
  const r=row.response;
  if (!r) return <button type="button" onClick={()=>onChange({...row,response:emptyResponse()},true)}>수행 반응으로 시작량 비교</button>;
  const rehab=!!member.rehab || member.goal==="rehab";
  const update=(patch:Partial<TrainingResponse>)=>onChange({...row,response:{...r,...patch}});
  const verified=currentPriorMatch(member,row);
  const priorIssue=r.priorOn && priorDateIssue(row.performedOn,r.priorOn,r.priorCheckedOn);
  const current=validDate(row.performedOn) ? row.performedOn : undefined;
  const resetPrior={priorOn:'',priorCheckedOn:undefined,priorMatch:undefined};
  const manualCheck=r.priorOn && <div className="prior-check">
    <strong>{CARDS.find(card=>card.id===row.cardId)?.name} · {doseText(row.observed)}</strong>
    <p>출처 · {row.source} / 이번 수행 · {row.performedOn}</p>
    {priorIssue ? <p className="resistance-warning">{priorIssue}</p> :
      !r.priorCheckedOn ? <p>직전 수행 뒤 회복을 확인한 날을 원기록에서 찾아 입력하세요. 확인할 수 없으면 직전일을 비워 두세요.</p> : <>
        <p>같은 출처에서 부하·장비·방법·분량·휴식·목표가 같고 중간에 다른 수행이나 중단이 없었는지 대조하세요. 자세를 지키며 목표보다 여유가 있었고, 통증 없이 피로가 평소 수준 이하이며 다음 운동 전에 회복한 경우만 체크하세요.</p>
        <label className="check-line"><input type="checkbox" aria-label="원기록에서 같은 동작의 실제 수행 확인" checked={verified}
          onChange={e=>update({priorMatch:e.target.checked?priorMatch(member,row,r.priorOn,r.priorCheckedOn!):undefined})}/>
          원기록에서 {r.priorOn}에 같은 동작을 실제로 수행했고 위 조건을 충족했음을 확인했습니다.</label>
      </>}
  </div>;
  const proposal=responseProposal(member,row,period);
  const {kind,reason,dose,reductionLimits}=proposal;
  const before=totalRepetitions([row.observed]);
  const after=dose && totalRepetitions([dose]);
  const manual=!dose && reductionLimits;
  const percent=(amount:number)=>Number((100*amount).toFixed(1))+'%';
  const ready=confirmedTraining(member);
  const tooLate=period && r.checkedOn>period.startDate;
  const canChoose=ready && dose && !tooLate;
  const selected=dose && row.start && sameAmount(dose,row.start);
  const choose=(next:Dose)=>{
    if (row.start && !sameAmount(row.start,next) &&
      !window.confirm('기존 시작량 '+doseText(row.start)+'을 '+doseText(next)+'로 변경할까요? 메모에 합의한 내용도 대조하세요.')) return;
    onChange({...row,start:{...next}},true);
  };
  return <section className="response-entry" aria-label="수행 반응 비교" tabIndex={-1} data-response={row.cardId}>
    {!rehab && <>
    <strong>마지막 본세트 · 실제와 개인 목표</strong>
    <p>지난 수행 당시의 목표와 실제를 한 쌍 이상 입력하세요. 노력도는 0(노력 없음)~10(최대), 반복 여유는 같은 자세로 더 할 수 있던 횟수입니다. 모르면 비워 두세요.</p>
    <div className="effort-grid">{effort.map(([key,title],i)=>
      <label className="studio-field" key={key}><span>{title} {i<2?'(0~10)':'(회)'}</span>
        <input type="number" inputMode={i<2?'decimal':'numeric'} step={i<2?'any':1} min={0} max={i<2?10:undefined}
          value={r[key]??''} onChange={e=>update({[key]:e.target.value===''?null:Number(e.target.value),...resetPrior})}/>
      </label>)}</div>
    </>}
    <strong>수행 후부터 다음 운동 전까지</strong>
    <div className="resistance-source">
      {signals.map(([key,title,options])=><label key={key} className="studio-field"><span>{title}</span>
        <select aria-label={title} value={r[key]} onChange={e=>update({[key]:e.target.value})}>
          <option value="unknown">미확인</option>
          {Object.entries(options).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>)}
      <label className="studio-field"><span>회복 확인일</span><input type="date" max={seoulDate()}
        value={r.checkedOn} onChange={e=>update({checkedOn:e.target.value})}/></label>
    </div>
    <p>수행 다음 날부터 계획 시작 전까지 확인한 반응을 기록하세요.</p>
    {!rehab && <>
    <label className="check-line"><input type="checkbox" checked={r.completed} onChange={e=>update({completed:e.target.checked})}/>목표 분량과 자세를 끝까지 유지함</label>
    <label className="check-line"><input type="checkbox" checked={r.sameLoad} onChange={e=>update({sameLoad:e.target.checked,...resetPrior})}/>다음에도 같은 부하·장비·방법으로 수행</label>
    <details open={r.priorOn?true:undefined} onToggle={e=>setComparing(e.currentTarget.open)}>
      <summary>직전 수행과 비교해 증량 검토 (선택)</summary>
      <p>직전에 같은 동작을 실제로 한 날을 찾으세요. 회복 확인일, 다른 운동을 한 날, 예약일과 구분하세요.</p>
      <div className="resistance-source">
        <label className="studio-field"><span>직전 양호 수행일</span>
          <input type="date" min={current && addDays(current,-28)} max={current && addDays(current,-1)}
            value={r.priorOn} onChange={e=>update({...resetPrior,priorOn:e.target.value})}/>
        </label>
        {r.priorOn && <label className="studio-field"><span>직전 수행 후 회복 확인일</span>
          <input type="date" min={validDate(r.priorOn)?addDays(r.priorOn,1):undefined} max={current}
            value={r.priorCheckedOn??''} onChange={e=>update({priorCheckedOn:e.target.value,priorMatch:undefined})}/>
        </label>}
      </div>
      {comparing && ready && kind==='maintain' && !verified && period ?
        <ResponseHistoryPanel key={[member.revision,period.startDate,period.weeks].join('/')}
          member={member} row={row} period={period} onSelect={update}>{manualCheck}</ResponseHistoryPanel>
        : manualCheck}
    </details>
    </>}
    <div tabIndex={-1} role="status" className={'response-result'+(kind==='hold'?' resistance-warning':'')}>
      <strong>{dose && (!ready || tooLate)?'비교 전 확인':labels[kind]}</strong>
      {canChoose ? <>
        <div>실제　{doseText(row.observed)}</div>
        <div><b>제안　{doseText(dose)}</b></div>
        <p>{reason}</p>
        {before && after && <p>회당 총 {before}회 → {after}회
          {after!==before && <b> · {percent(Math.abs(after-before)/before)} {after<before?'감소':'증가'}</b>}</p>}
        {reductionLimits?.length===2 && before && <p>
          {dose.sets===row.observed.sets
            ? '한 세트를 빼면 총반복이 '+percent(1/row.observed.sets!)+' 줄어듭니다. 세트를 유지하는 안을 먼저 비교하세요.'
            : '세트당 1회를 빼면 총반복이 '+percent(1/row.observed.reps!)+' 줄어듭니다. 한 세트를 줄이는 쪽이 변화가 작습니다.'}
        </p>}
        <p>같은 동작과 장비의 모든 회차에 적용합니다. 주간 합계는 초안에서 확인하세요.</p>
        {selected ? <b>제안량 선택됨</b> :
          <button type="button" className="primary" onClick={()=>choose(dose)}>제안량을 시작량으로 선택</button>}
        {kind==='increase' && <button type="button" disabled={!!row.start && sameAmount(row.start,row.observed)} onClick={()=>choose(row.observed)}>실제 분량 유지</button>}
      </> : <>
        {!dose && <p>{rehab && kind!=='hold'?'기존 반응을 대조하고 재활 허용표와 중단 조건을 확인하세요.':reason}</p>}
        {manual && ready && !tooLate && !row.start && <button type="button" onClick={()=>{
          choose({sets:null,reps:null,restSeconds:row.observed.restSeconds});
        }}>합의한 감량 직접 입력</button>}
        {tooLate && <p>회복 확인일이 계획 시작일보다 늦습니다.</p>}
        {!ready && onConfirm && <div className="response-verify">
          <p>기본 정보·환경 · {member.information.value}</p>
          <p>{member.information.source} · {member.information.confirmedAt}</p>
          <button type="button" onClick={onConfirm}>변경한 반응과 기본 정보 재확인</button>
        </div>}
        {!ready && <button type="button" onClick={()=>{
          const field=document.querySelector<HTMLElement>('select[aria-label="확인 상태 · 기본 정보·환경"]');
          field?.focus(); field?.scrollIntoView({block:'center'});
        }}>기본 정보·환경 확인으로 이동</button>}
      </>}
      {!rehab && row.start && (!canChoose || !selected) && <p>기존 선택 · {doseText(row.start)}<br/>{
        ready && !tooLate && (dose || manual) ? compatibleStart(row,proposal)
          ? '기존 선택을 유지할 수 있습니다. 일정과 합의 조건은 초안에서 다시 대조합니다.'
          : '아래 시작량에서 세트·반복·휴식을 다시 대조하세요.' : '현재 반응과 대조하세요.'}</p>}
    </div>
    {!rehab && <button type="button" className="danger-quiet" onClick={()=>{
      const active=hasResponse(row);
      if (active && !window.confirm('수행 반응과 시작량 선택을 지울까요? 잘못 기록한 경우에만 삭제하세요.')) return;
      const {response,...rest}=row;
      onChange({...rest,start:active?null:row.start},!active);
    }}>반응 기록 삭제</button>}
  </section>;
}
