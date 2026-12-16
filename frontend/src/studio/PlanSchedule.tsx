import { addDays, validDate } from './dates';
import { Field } from './EquipmentFields';
import type { PlanInputError } from './plan/edit';

type Props = {
  start: string;
  weeks: number;
  source?: string;
  error: PlanInputError | null;
  changeStart: (date:string) => void;
  changeWeeks: (count:number) => void;
};

export function PlanSchedule({start,weeks,source,error,changeStart,changeWeeks}:Props) {
  const dates = source?.split('\n').map(line=>line.trim()).filter(validDate).sort();
  const first = dates?.[0];
  const end = validDate(start) && Number.isInteger(weeks) && weeks>=1 && weeks<=8
    ? addDays(start,weeks*7-1) : null;
  return <section className="plan-schedule" aria-label="계획 기간">
    <h2>계획 기간</h2>
    <div className="calendar-fields">
      <Field label="계획 시작일" shortLabel="시작일" type="date" value={start} inputId="setup-startDate"
        errorId={error?.field==='startDate' ? 'period-error' : undefined} onChange={changeStart}/>
      <Field label="계획 기간 (주)" shortLabel="기간 (1~8주)" type="number" min={1} max={8} value={weeks || ''}
        inputId="setup-weeks" errorId={error?.field==='weeks' ? 'period-error' : undefined}
        onChange={v=>changeWeeks(Number(v))}/>
    </div>
    {error && <p id="period-error" role="alert" className="studio-notice error">{error.message}</p>}
    {end && <p className="end-date">종료일 <strong>{end.replaceAll('-', '. ')}</strong></p>}
    {first && first!==start && <button type="button" className="use-first-date" onClick={()=>changeStart(first)}>
      원문에서 가장 이른 날짜로 시작 · {first}
    </button>}
  </section>;
}
