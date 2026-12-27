import { factReady, type Fact } from '../../model';
import type { VisitRecord } from '../../visitStorage';
import type { VisitDraft } from '../types';
import { editVisit } from '../edit';

export const clinicalFields=['health','restrictions'] as const;
export type ClinicalField=typeof clinicalFields[number];
export type PreviousFacts=Pick<VisitDraft['member'],ClinicalField>;
export const factNames={health:'불편·건강 상태',restrictions:'담당자 운동 제한'};
const labels={unknown:'미확인',confirmed:'확인함',not_applicable:'해당 없음',conflict:'상충'};
export function describeFact(fact:Fact){
  return [labels[fact.status],fact.value,fact.source,fact.confirmedAt].filter(Boolean).join(' · ');
}

export function historicalPractice(record:VisitRecord,index:number){
  return index>=0 && index<(record.priorPracticeThrough??0) &&
    record.entries[index]?.final.selected.some(a=>a.kind==='exercise');
}

// Only the draft loses its prior approvals. Neither interview text nor a
// snapshot of the previous member is added to the stored record.
export function prepareResume(record:VisitRecord):VisitRecord {
  const {draft,entries}=record;
  const reset=clinicalFields.some(k=>['confirmed','not_applicable'].includes(draft.member[k].status)) ||
    draft.actions.some(a=>a.kind==='exercise' && (a.status==='selected' || a.fieldCheck));
  const retire=entries.some((entry,i)=>i>=(record.priorPracticeThrough??0) &&
    entry.final.selected.some(a=>a.kind==='exercise'));
  if(!reset && !retire)return record;
  return {...record,...(retire?{priorPracticeThrough:entries.length}:{}),
    draft:editVisit(draft,v=>{
      for(const key of clinicalFields){
        const fact=v.member[key];
        if(fact.status!=='conflict')fact.status='unknown';
      }
      v.member.revision++;
      for(const a of v.actions)if(a.kind==='exercise'){
        if(a.status==='selected')a.status='candidate';
        a.fieldCheck='';
      }
    })};
}

export function canReconfirm(before:Fact,now:Fact){
  return factReady(before,true) && now.status==='unknown' &&
    before.value===now.value && before.source===now.source && before.confirmedAt===now.confirmedAt;
}
