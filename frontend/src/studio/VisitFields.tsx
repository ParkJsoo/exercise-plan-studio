import type { VisitAction } from './visit/types';

export const statusNames: Record<VisitAction['status'], string> = { candidate: '논의할 후보', selected: '함께 선택', held: '보류', declined: '미선택' };

export function Note({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <label className="studio-field"><span>{label}</span><textarea aria-label={label} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={2} /></label>;
}

function isStatus(value:string): value is VisitAction['status'] {
  return Object.hasOwn(statusNames,value);
}

export function ActionDisposition({action,onChange}:{
  action:VisitAction;
  onChange:(patch:Partial<VisitAction>)=>void;
}) {
  const exercise=action.kind==='exercise';
  return <>
    <label className="studio-field"><span>선택 상태</span>
      <select aria-label="선택 상태" value={action.status} onChange={event=>{
        const status=event.currentTarget.value;
        if(isStatus(status))onChange({status});
      }}>
        {Object.entries(statusNames).map(([key,label])=>
          <option key={key} value={key} disabled={key==='selected' && !exercise && !action.checkType}>{label}</option>)}
      </select>
    </label>
    {action.status==='held' && <Note label="보류 이유와 필요한 확인" value={action.holdReason}
      onChange={holdReason=>onChange({holdReason})}
      placeholder={exercise?'어떤 정보가 없어 무엇을 확인할지':undefined}/>}
  </>;
}
