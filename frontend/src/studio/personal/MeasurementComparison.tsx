import { useState } from 'react';
import { metricName, measurementWarning } from '../bodyMeasurement';
import type { RecordEntry } from './records';

export function MeasurementComparison({entries}:{entries:RecordEntry[]}) {
  const [first,setFirst]=useState('');
  const [second,setSecond]=useState('');
  const a=entries.find(entry=>entry.id===first)?.session.body;
  const b=entries.find(entry=>entry.id===second)?.session.body;
  if(entries.length<2)return null;
  const shared=a?.values.flatMap(value=>{
    const next=b?.values.find(row=>row.metric===value.metric && row.unit===value.unit);
    return next ? [{...value,latest:next.value}] : [];
  });
  return <details className="ph-card">
    <summary>두 측정일 비교하기</summary>
    <p>본인의 기록 두 개를 선택하세요. 같은 항목과 단위만 나란히 표시해요.</p>
    <div className="ph-dates">
      {(['이전 측정','이후 측정'] as const).map((label,index)=>
        <label key={label}>{label}
          <select value={index===0?first:second} onChange={event=>(index===0?setFirst:setSecond)(event.target.value)}>
            <option value="">측정일 선택</option>
            {entries.map(({id,session,savedAt})=><option key={id} value={id}>
              {session.body?.measuredOn} · {new Date(savedAt).toLocaleString('ko-KR')} 저장
            </option>)}
          </select>
        </label>)}
    </div>
    {a && b && (a.measuredOn>=b.measuredOn ? <p role="alert">서로 다른 두 측정일을 시간순으로 선택해 주세요.</p>
      : measurementWarning(a) || measurementWarning(b) ? <p role="alert">수치가 서로 맞지 않는 기록이 있어요. 원본을 다시 확인한 뒤 비교해 주세요.</p>
      : !shared?.length ? <p role="status">항목과 단위가 일치하는 수치가 없어요.</p>
      : <table aria-label="측정일별 수치">
        <thead><tr><th>항목</th><th>{a.measuredOn}</th><th>{b.measuredOn}</th></tr></thead>
        <tbody>{shared.map(({metric,value,latest,unit})=><tr key={metric}>
          <th scope="row">{metricName(metric)}</th><td>{value} {unit}</td><td>{latest} {unit}</td>
        </tr>)}</tbody>
      </table>)}
  </details>;
}
