import { detachGoalDose } from './goalDose';
import type { Exercise, Plan } from './model';
import { everyday } from './everyday';
import { resetStrapChecks } from './inventory';
import { checkExecution } from './sideDose';
import { sideOf } from './sideMovement';

// Hand-tool confirmations stay in the full editor, before this draft mutation.
export function applyExercisePatch(draft:Plan, sessionId:string, exerciseId:string, patch:Partial<Exercise>) {
  const e=draft.sessions.find(s=>s.id===sessionId)?.exercises.find(ex=>ex.id===exerciseId);
  if (!e) return;
  if (draft.origin==='generated' && !e.orderId) {
    patch={...patch};
    detachGoalDose(e,draft.goal,patch);
  }
  if (checkExecution(sideOf(e)) && e.allocation && ('load' in patch || 'instructions' in patch || 'intensity' in patch))
    e.allocation.conditions=undefined;
  if (everyday(e.cardId,e.name)) {
    if ('sets' in patch || 'reps' in patch || 'restSeconds' in patch || 'kind' in patch || 'equipment' in patch ||
        'tools' in patch || 'name' in patch || ('allocation' in patch && patch.allocation?.conditions===undefined)) e.blockMinutes=null;
    if (e.allocation && ('kind' in patch || 'tools' in patch || 'name' in patch)) e.allocation.conditions='tools' in patch ? resetStrapChecks(e.allocation) : undefined;
  }
  if (patch.name!==undefined && (sideOf(e) || everyday('',patch.name)?.sideType) &&
      everyday(e.cardId,e.name)?.id!==everyday('',patch.name)?.id) {
    Object.assign(e,{sideDose:undefined,sets:null,reps:null,restSeconds:null,minutes:null,allocation:undefined,blockMinutes:null});
  }
  Object.assign(e, patch);
}
