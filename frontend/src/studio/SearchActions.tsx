import { useMemo } from 'react';
import type { AlternativeRequest, Member, Plan } from './plan/types';
import type { Requirement } from './priorityConflict';
import { requiredSearch, type SearchAgain } from './requiredSearch';

export type SearchProps={member:Member;plan:Plan;request:AlternativeRequest;again:SearchAgain};
const empty:Requirement[]=[];
export function SearchActions({plan,member,request,again,required=empty,preferred,disabled,manual=true}:SearchProps & {
  required?:Requirement[];preferred?:Requirement[];disabled?:boolean;manual?:boolean;
}){
  const guide=useMemo(()=>requiredSearch(member,plan,request,required),[member,plan,request,required]);
  if(!manual && !guide.changes.length)return null;
  const week=request.scope==='week';
  return <div className="required-search" role="group" aria-label="조건 수정과 새 대안 검색">
    <strong>{week?'첫 운동일을 조정할 수 있나요?':'운동 시간을 더 확보할 수 있나요?'}</strong>
    <p>{guide.text}</p>
    <div className="retry-actions">
      {guide.changes.map(change=>{
        const caption='targetMinutes' in change?change.targetMinutes+'분으로':'첫 운동일 '+change.targetFirstDate+' ·';
        return <button key={caption} type="button" disabled={disabled} onClick={()=>again(required,change,preferred)}>
          {caption} 다시 찾기</button>;
      })}
      {manual && <button type="button" disabled={disabled} onClick={()=>again(required,undefined,preferred)}>
        {week?'첫 운동일':'목표 시간'} 직접 수정</button>}
    </div>
  </div>;
}
