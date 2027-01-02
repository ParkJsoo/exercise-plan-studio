import { results,readyForNext } from './weekReview';
import type { PersonalWeek } from './records';
import type { Session } from '../plan/types';

type Props={
  week:PersonalWeek;row:Session;today:string;editable:boolean;saved:boolean;
  onResult:(value:string)=>void;onNext:()=>void;
};

export function SessionResult({week,row,today,editable,saved,onResult,onNext}:Props){
  const recorded=week.checkIns?.find(r=>r.sessionId===row.id);
  if(!editable)return recorded?<p>운동 기록 · {results[recorded.result]}</p>:null;
  if(row.date>today)return null;
  const ready=readyForNext(week,today);
  return <div className="pw-record">
    <label>이 회차는 어땠나요?
      <select value={recorded?.result??''} onChange={e=>onResult(e.target.value)}>
        <option value="">기록 안 함</option>
        {Object.entries(results).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        <option value="hold">불편하거나 상태를 잘 모르겠어요</option>
      </select>
    </label>
    {recorded && <p>운동 기록 {week.checkIns!.length}/{week.plan.sessions.length}회차
      {!saved && ' · 계획을 저장해야 기록이 남아요.'}</p>}
    {ready && saved && <>
      <p>같은 요일과 장비를 사용해요. 버겁거나 쉬었던 회차만 줄이고 나머지는 유지해요.</p>
      <button type="button" onClick={onNext}>다음 주 초안 보기</button>
    </>}
  </div>;
}
