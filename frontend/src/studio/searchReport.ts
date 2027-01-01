import type { SearchNote } from './comparisonState';
import { briefMinutes } from './impactTotals';
import type { Alternative, AlternativeRequest, Member, Plan } from './plan/types';
import { priorityFacts } from './priorityAnswers';
import type { Requirement } from './priorityConflict';
import { matchingOptions } from './requiredSearch';

export type SearchContext={note:SearchNote;required:Requirement[];request:AlternativeRequest};

export function searchReport(member:Member,plan:Plan,option:Alternative,{note,required,request}:SearchContext){
  const row=priorityFacts(plan,[option],member).rows[0];
  if(!row || !matchingOptions(member,plan,[option],required).length)return;
  const keep=required.map(c=>c.must);
  const cost:string[]=[];
  if(request.objective==='shorten_session'){
    const floor=request.minAerobicMinutes;
    if(floor && row.score.aerobic!=null && row.score.aerobic+1e-9>=floor)
      keep.push('유산소 최소 '+briefMinutes(floor)+' 충족');
    if(request.targetMinutes && note.targetMinutes && note.targetMinutes!==request.targetMinutes)
      cost.push('검색 목표 '+briefMinutes(note.targetMinutes)+' → '+briefMinutes(request.targetMinutes));
    if(row.cost)cost.push('기존 회차보다 '+row.cost+' 감소');
  }else if(request.scope==='week'){
    if(request.targetFirstDate!==note.targetFirstDate)
      cost.push('첫 운동일 조건 '+(note.targetFirstDate??'미지정')+' → '+(request.targetFirstDate??'미지정'));
  }
  for(const {key,must,required:goal} of note.preferred){
    const actual=row.score[key];
    if(actual==null)continue;
    if(actual>=goal-1e-9)keep.push('선호도 충족 · '+must);
    else {
      const gap=goal-actual;
      const difference=key==='distance'?gap+'일':key==='moves'?gap+'회차':key==='sets'?gap+'세트':briefMinutes(gap);
      cost.push('선호한 조건과 '+difference+' 차이 · '+must);
    }
  }
  return {keep:[...keep,row.text].join(' · '),cost:cost.join('. ')||'확인한 조건에서 추가로 양보한 항목이 없어요.'};
}
