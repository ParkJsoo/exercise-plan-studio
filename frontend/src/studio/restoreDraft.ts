import { editPlan, type FinalizedPlan, type Member } from './model';
import type { SavedWorkspace } from './storage';

export const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);

// Reconcile the entire history before replacing any live editor state.
export function restoreDraft(saved:SavedWorkspace,current:SavedWorkspace['finals']) {
  const retained = new Map(saved.finals.map(item => [item.snapshot.id, item]));
  for (const [index,item] of current.entries()) {
    if (saved.finals[index] && saved.finals[index].snapshot.id!==item.snapshot.id)
      throw new Error(`확정본 ${index+1}의 판번호가 다른 창의 확정본과 겹칩니다. 현재 판을 유지합니다. 다른 창에서 저장본을 확인하세요.`);
    const duplicate = retained.get(item.snapshot.id);
    if (duplicate && canonical(duplicate) !== canonical(item)) throw new Error('같은 확정본의 내용이 저장 자료와 다릅니다. 현재 작업을 유지하며 불러오기를 중단했습니다.');
    retained.set(item.snapshot.id, item);
  }
  const restoredFinals = [...retained.values()];
  // Earlier drafts have no evidence of a comparison after the last order change.
  // Reopen only the working copy. Never rewrite a historical approval.
  const draft=saved.plan;
  const reopen=draft?.origin==='imported' && saved.member.rehab && draft.sourceConfirmed && !draft.sourceComparedWithOrders;
  const continuation=saved.continuation?.finalId===restoredFinals.at(-1)?.snapshot.id?saved.continuation:undefined;
  return {restoredFinals,continuation,reopen:!!reopen,draft:reopen ? editPlan(draft,p=>{p.sourceConfirmed=false;}) : draft};
}

// Returning to an approved edition discards only the derived plan, not updated orders.
export function reopenAfterCorrection(snapshot:FinalizedPlan,member:Member){
  const copy=structuredClone(snapshot.plan);
  if(copy.origin==='imported' && canonical(member.rehab)!==canonical(snapshot.member.rehab)){
    copy.sourceConfirmed=false;
    copy.sourceComparedWithOrders=false;
  }
  return copy;
}
