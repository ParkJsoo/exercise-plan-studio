import { createContext, useContext, useState } from 'react';
import { compareHistory, selectedPerformance, type HistoryScope, type ResponseHistory } from './responseHistory';
import { doseText } from './resistanceDose';

export const PreviousPlans=createContext<ResponseHistory>([]);

// Selecting a date collapses the comparison. A second click at the same
// position could otherwise hit an unrelated control under the removed button.
function guardRepeat({clientX,clientY,detail}:React.MouseEvent<HTMLButtonElement>) {
  if (!detail) return;
  const controller=new AbortController();
  window.setTimeout(()=>controller.abort(),500);
  document.addEventListener('click',event=>{
    if (event.detail && Math.hypot(event.clientX-clientX,event.clientY-clientY)<10) {
      event.preventDefault();
      event.stopPropagation();
    }
  },{capture:true,once:true,signal:controller.signal});
}

function effort(r:{rpe:number|null;rir:number|null}) {
  return [r.rpe!=null && '노력도 '+r.rpe, r.rir!=null && '여유 '+r.rir+'회'].filter(Boolean).join(' · ');
}

export function ResponseHistoryPanel({member,row,period,onSelect,children}:Omit<HistoryScope,'finals'> & {
  children:React.ReactNode;
  onSelect:(selection:ReturnType<typeof selectedPerformance>)=>void;
}) {
  const finals=useContext(PreviousPlans);
  const [grant,setGrant]=useState<HistoryScope>();
  const r=row.response;
  if (!finals.length || !r) return children;
  const scope={finals,member,row,period};
  const result=compareHistory(scope,grant);
  return <>
  <section className="response-history no-print" aria-label="이전 수행 대조">
    <strong>확정본에서 직전 수행 찾기</strong>
    <p>이 작업의 이전 28일 수행 기록만 대조합니다. 비교 허용은 저장되지 않습니다.</p>
    <label className="check-line"><input type="checkbox" checked={!!result}
      onChange={e=>setGrant(e.target.checked?scope:undefined)}/>같은 회원이며 기록을 비교할 권한이 있습니다</label>
    {result && ('reason' in result ? <p role="status">{result.reason}</p> : <>
      <p role="status">같은 조건의 이전 수행 {result.series.length}일 · {doseText(row.observed)}</p>
      <p>개인 목표 · {effort({rpe:r.targetRpe,rir:r.targetRir})}</p>
      <ol>
        {[{version:0,performedOn:row.performedOn,...r},...result.series].map(item=>
          <li key={item.performedOn}>
            <b>{item.version?'확정본 '+item.version:'이번 수행'} · {item.performedOn}</b>
            <span>{effort(item)} · 회복 확인 {item.checkedOn}</span>
          </li>)}
      </ol>
      <p>두 수행 사이에 다른 수행이나 중단이 없고 부하와 방법도 같은지 확인하세요. 수행일과 회복 확인일을 함께 입력합니다. 시작량은 따로 선택하세요.</p>
      {r.priorOn && (r.priorOn!==result.previous.performedOn || (r.priorCheckedOn && r.priorCheckedOn!==result.previous.checkedOn)) &&
        <p className="resistance-warning">입력한 날짜와 확정본이 다릅니다. 아래 버튼을 누르면 확정본의 두 날짜로 바뀝니다.</p>}
      <button type="button" onClick={event=>{
        const fresh=compareHistory(scope,grant);
        if (fresh && 'previous' in fresh && fresh.previous.performedOn===result.previous.performedOn &&
            fresh.previous.checkedOn===result.previous.checkedOn) {
          guardRepeat(event);
          onSelect(selectedPerformance(member,row,fresh.previous));
        }
      }}>조건 확인 후 {result.previous.performedOn} 입력</button>
    </>)}
    {result && r.priorOn && <p>원기록을 직접 확인하려면 위의 비교 권한 체크를 해제하세요.</p>}
  </section>
  {!result && children}
  </>;
}
