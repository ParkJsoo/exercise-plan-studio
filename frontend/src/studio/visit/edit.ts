import { edition } from '../plan/references';
import { deferredGuide, guideSummary } from './guideDraft';
import { checkExecution, siteRule } from '../sideDose';
import { everyday } from '../everyday';
import { visitDependencies } from '../visitEquipment';
import { differentSettings } from '../tools';
import { type VisitDraft } from './types';
import { copy } from './draft';
import { visitAerobicLimit } from './duration';

// Changes to the basis of an exercise agreement require a fresh field check.
// Administrative edits and equipment for other actions are independent.
function exerciseContext({member:m,handoff}:VisitDraft) {
  return JSON.stringify([m.health,m.restrictions,m.rehab,m.goal,m.age,m.activity,m.experience,
    m.information.value,m.minutes,m.exerciseChoices ?? [],handoff.active]);
}
export function editVisit(draft: VisitDraft, update: (next: VisitDraft) => void): VisitDraft {
  const next = copy(draft); update(next); next.id = draft.id; next.revision = draft.revision + 1;
  const factsChanged=exerciseContext(draft)!==exerciseContext(next);
  for (const action of next.actions) {
    if (action.kind !== 'exercise') continue;
    const before = draft.actions.find(a=>a.id===action.id);
    const type=everyday(action.cardId,action.title)?.sideType;
    const site=siteRule(type);
    const siteChanged=site && before && (
      checkExecution(type) && (before.intensity!==action.intensity || before.method!==action.method) ||
      before.when!==action.when || before.where!==action.where ||
      before.recurrence!==action.recurrence || before.useFrom!==action.useFrom || before.useUntil!==action.useUntil || draft.date!==next.date);
    if (siteChanged && action.allocation) action.allocation.conditions=undefined;
    const changed = before && (draft.member.inventory || next.member.inventory) &&
      visitDependencies(draft,before)!==visitDependencies(next,action);
    const limitChanged = before && draft.member.trainingProfile?.maxAerobicMinutes !== next.member.trainingProfile?.maxAerobicMinutes &&
      (visitAerobicLimit(draft,before) || visitAerobicLimit(next,action));
    const contextChanged=before && (factsChanged || next.question!==draft.question || next.reason!==draft.reason ||
      next.preference!==draft.preference || next.place!==draft.place);
    if (contextChanged && !next.member.inventory && draft.place!==next.place && action.where===draft.place) action.where='';
    if (contextChanged || limitChanged || siteChanged || changed || differentSettings(action.equipment, draft.member.tools, next.member.tools).length ||
        (draft.member.equipment.includes(action.equipment) && !next.member.equipment.includes(action.equipment))) {
      action.fieldCheck = '';
      if (action.status === 'selected') action.status = 'candidate';
    }
  }
  if(draft.suggestedSummary || draft.suggestedCheck) {
    // Retire the original suggestions on a change of topic or a new exercise
    // agreement, even after a saved consultation has been reopened.
    const newTopic=next.question!==draft.question || next.reason!==draft.reason;
    const agreed=next.actions.some(a=>a.status==='selected' && a.kind==='exercise');
    if(draft.suggestedSummary && (newTopic || agreed || draft.summary!==next.summary)){
      if(draft.summary===next.summary) next.summary='';
      delete next.suggestedSummary;
    }
    if(draft.suggestedCheck && (newTopic || agreed || draft.nextCheck!==next.nextCheck)){
      if(draft.nextCheck===next.nextCheck) next.nextCheck='';
      delete next.suggestedCheck;
    }
  }
  if(draft.fromMemo) {
    const changed=draft.actions.some(before=>{
      const after=next.actions.find(a=>a.id===before.id);
      return before.kind==='exercise' && (!after || before.minutes!==after.minutes ||
        (before.fieldCheck && !after.fieldCheck) || (before.status==='selected' && after.status!=='selected'));
    });
    if(draft.teachBack && changed && next.teachBack===draft.teachBack) {
      next.previousTeachBack=draft.teachBack;
      next.teachBack='';
    }
    if(next.actions.some(a=>a.status==='selected') || next.question!==draft.question || next.reason!==draft.reason) {
      if(draft.summary===deferredGuide.summary && draft.summary===next.summary) next.summary='';
    }
    if(next.actions.some(a=>a.kind==='exercise' && a.status==='selected') &&
      draft.nextCheck===deferredGuide.nextCheck && draft.nextCheck===next.nextCheck) next.nextCheck='';
  }
  // Keep the edition check when background is appended or the original
  // sentence is restored. Never silently upgrade an older saved edition.
  if(next.fromMemo && next.summary!==draft.summary){
    if(next.guideline && !next.summary.includes(next.guideline.sentence)) delete next.guideline;
    const sentence=edition.rows.map(r=>r.sentence.split(' [')[0]).find(s=>next.summary.includes(s));
    if(sentence && !next.guideline) next.guideline={digest:edition.digest,sentence};
  }
  // Drop an unchanged generated sentence when its agreement changes, including
  // after restoring a draft. Never replace text the counselor has rewritten.
  if (draft.summary && draft.summary===next.summary && draft.summary===guideSummary(draft) &&
      next.summary!==guideSummary(next)) next.summary='';
  return next;
}
