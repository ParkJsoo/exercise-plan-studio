import { createEntryId } from '../entryId';
import type { SavedWorkspace } from '../storage';

// Carry the member and draft forward, never the original's history or acknowledgements.
export function copyWorkspace(source: SavedWorkspace): SavedWorkspace {
  if (!source.plan) throw new Error('복사할 초안이 없습니다.');
  const plan = structuredClone(source.plan);
  plan.id = createEntryId();
  plan.revision = 1;
  if (plan.origin === 'imported') {
    plan.sourceConfirmed = false;
    plan.sourceComparedWithOrders = false;
  }
  const member = structuredClone(source.member);
  for (const row of member.trainingProfile?.resistanceRecords ?? []) {
    if (row.response) delete row.response.priorMatch;
  }
  return {
    version: 1, plan, member, finals: [],
    setup: structuredClone(source.setup), body: structuredClone(source.body), bodyRevision: source.bodyRevision,
  };
}
