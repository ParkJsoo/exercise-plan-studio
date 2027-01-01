import { useLayoutEffect, useRef } from 'react';
import type { Alternative, Member, Plan } from './plan/types';
import { validDate } from './dates';
import { comparisonChanges } from './impactTotals';
import { comparisonFacts } from './comparisonAnswers';
import { searchReport, type SearchContext } from './searchReport';

export function ConfirmAlternative({plan,member,option,index,search,cancel,apply}:{
  plan:Plan;member:Member;option:Alternative;index:number;search?:SearchContext;cancel:()=>void;apply:()=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  const date=comparisonChanges(plan,option)[0]?.before.date;
  const facts=comparisonFacts(plan,option,member);
  const report=search && searchReport(member,plan,option,search);
  return <dialog className="confirm-alternative no-print" aria-labelledby="confirm-choice" ref={dialog}
    onCancel={e=>{e.preventDefault();cancel();}}>
    <h3 id="confirm-choice">후보 {index+1} 적용 전 확인</h3>
    <p>현재 초안에서 달라지는 내용입니다. 적용해도 회원용으로 확정되지 않아요.</p>
    <h4>변경 내용{option.scope!=='week' && date && validDate(date) && ' · '+date+' 회차'}</h4><p>{facts.difference}</p>
    {report && <><h4>지킨 조건과 양보한 점</h4><p>{report.keep}</p><p>{report.cost}</p></>}
    <h4>확인할 점</h4><p>{facts.cost}</p>
    <div className="button-row">
      <button type="button" onClick={cancel}>돌아가기</button>
      <button type="button" className="primary" onClick={apply}>초안에 적용하고 재검토</button>
    </div>
  </dialog>;
}
