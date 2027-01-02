import { briefMinutes } from '../impactTotals';
import { sessionMinutes } from '../plan/timing';
import { adjustments, needsChoice, nextWeekIssue, results, shouldReduce } from './weekReview';
import type { PersonalWeek } from './records';
import type { Session } from '../plan/types';

type Props={
  week:PersonalWeek;row:Session;today:string;editable:boolean;saved:boolean;
  onResult:(value:string,adjustment?:string)=>void;onNext:()=>void;
};

// Only the unedited preview has the previous week as its undo target.
export function WeekChange({previous,index,row}:{previous:PersonalWeek;index:number;row:Session}){
  const before=previous.plan.sessions[index];
  const record=previous.checkIns?.find(r=>r.sessionId===before.id);
  if(!record)return null;
  return <div className="pw-change">
    <strong>{shouldReduce(record)?'분량 줄임':'계획 분량 유지'} · {briefMinutes(sessionMinutes(before))} → {briefMinutes(sessionMinutes(row))}</strong>
    <p>지난주 {results[record.result]}{record.adjustment && ' · '+adjustments[record.adjustment]}</p>
  </div>;
}

export function SessionResult({week,row,today,editable,saved,onResult,onNext}:Props){
  const recorded=week.checkIns?.find(r=>r.sessionId===row.id);
  if(!editable)return recorded?<p>운동 기록 · {results[recorded.result]}
    {needsChoice(recorded.result) && ' · '+(recorded.adjustment?adjustments[recorded.adjustment]:'다음 주 분량 미선택')}</p>:null;
  if(row.date>today)return null;
  const issue=nextWeekIssue(week,today);
  return <div className="pw-record">
    <label>이 회차는 어땠나요?
      <select value={recorded?.result??''} onChange={e=>onResult(e.target.value)}>
        <option value="">기록 안 함</option>
        {Object.entries(results).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        <option value="hold">불편하거나 상태를 잘 모르겠어요 · 보류</option>
      </select>
    </label>
    {recorded && needsChoice(recorded.result) && <>
      <label>이유와 다음 주 분량
        <select value={recorded.adjustment??''} onChange={e=>onResult(recorded.result,e.target.value)}>
          <option value="">나중에 선택</option>
          {Object.entries(adjustments).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <p>이번 주 계획을 기준으로 조정해요. 실제 수행량은 추정하지 않아요. 불편하거나 상태가 불확실하면 첫 항목에서 보류하세요.</p>
    </>}
    {recorded && <p>운동 기록 {week.checkIns!.length}/{week.plan.sessions.length}회차
      {!saved && ' · 계획을 저장해야 기록이 남아요.'}</p>}
    {issue && <p>{issue}</p>}
    {!issue && saved && <>
      <p>같은 요일과 운동을 유지해요. 버겁게 마쳤거나 줄이기를 선택한 회차만 분량을 줄여요.</p>
      <button type="button" onClick={onNext}>다음 주 초안 보기</button>
    </>}
  </div>;
}
