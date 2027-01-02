import { Button, ValidatedInput } from '../components/Controls';
import type { Ref } from 'react';
import { issueText, type Outcome } from './bodyReader';
import { metrics, type Metric } from './bodyMeasurement';
import type { Draft } from './bodyRows';

type Props = {
  metric: typeof metrics[number];
  row: Draft['rows'][Metric];
  error?:string;
  item?:Outcome;
  fieldRef:Ref<HTMLFieldSetElement>;
  change:(value:string)=>void;
  blur:()=>void;
  compare?:()=>void;
};

export function MeasurementField({metric,row,error,item,fieldRef,change,blur,compare}:Props) {
  const {label,units} = metric;
  return <fieldset ref={fieldRef} tabIndex={-1}>
    <legend>{label}</legend>
    <div className="body-measurement">
      <ValidatedInput error={error} unit={units[0]} aria-label={label+' 값'}
        data-confirmed={row.checked} type="text" inputMode="decimal" value={row.value}
        onBlur={blur} onChange={event=>change(event.target.value.trim())}/>
      {compare && <Button className="body-compare-metric" aria-label={label+' 원본 대조'} onClick={compare}>원본 대조</Button>}
    </div>
    {item && !row.typed && !error && (item.status === 'candidate'
      ? <small>판독 후보 · {item.raw} {item.unit}</small>
      : <small className="issue">{issueText[item.status]} · 원본에서 직접 확인하세요.</small>)}
  </fieldset>;
}
