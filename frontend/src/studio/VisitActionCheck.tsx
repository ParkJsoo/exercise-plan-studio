import { actionCheck } from './visit/actionCheck';
import type { VisitDraft } from './visit/types';

export function VisitActionCheck({draft}:{draft:VisitDraft}){
  let check;
  try {
    check=actionCheck(draft);
  }catch{
    return <p className="visit-action-check" data-state="unknown" role="status">
      시간과 제한을 계산하지 못했습니다. 입력한 행동과 가능 시간을 직접 대조하세요.
    </p>;
  }
  if(!check)return null;
  const {actual,previews,limits}=check;
  return <details className="visit-action-check" data-state={check.state}>
    <summary><span aria-live="polite">{check.summary}</span></summary>
    <div>
      <p>같은 시점과 장소의 운동만 합산합니다. 보류·미선택·비운동 행동은 제외합니다.</p>
      {previews.length>0 && <p>후보는 하나씩 더해 비교합니다. 선택한 운동에는 포함되지 않습니다.</p>}
      {limits && <p>{limits}</p>}
      {[...(actual?[actual]:[]),...previews].map((group,i)=><div key={i}>
        <strong>{group.label}</strong>
        <ul>{group.details.map((line,j)=><li key={j}>{line}</li>)}</ul>
      </div>)}
    </div>
  </details>;
}
