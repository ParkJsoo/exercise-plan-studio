import { equipmentIssues } from '../../sessionEquipment';
import type { Alternative, AlternativeRequest, Member, Plan } from '../types';
import { collectCandidates } from './candidates';
import { extendAerobic, shortenOptions } from './duration';
import { exerciseOptions, rankReplacements } from './exercise';
import { prepareSearch } from './request';
import { weekOptions } from './week';

export function buildAlternatives(
  member: Member, plan: Plan, request: AlternativeRequest, bodyRevision: number, reasons?: string[],
): Alternative[] {
  const input = prepareSearch(member, plan, request);
  if (!input) return [];
  const search = collectCandidates(input, bodyRevision, reasons);
  const {objective, proposals, restricted, outsideSelection} = search;
  const session = plan.sessions.find(item => item.id === request.sessionId);

  switch (request.scope) {
    case 'exercise':
      if (!session) return [];
      exerciseOptions(search, session);
      if (objective === 'use_start') return proposals;
      break;
    case 'session':
      if (!session || outsideSelection(session) || session.exercises.some(ex => equipmentIssues(member, session, ex).length))
        return [];
      if (objective === 'extend_aerobic') extendAerobic(search, session);
      else shortenOptions(search, session);
      break;
    case 'week':
      weekOptions(search);
      break;
  }

  // Check weekday-specific instructions before asking for a fresh source comparison.
  if ((restricted || request.scope==='week') && plan.origin==='imported')
    for (const proposal of proposals) proposal.plan.sourceConfirmed=false;
  if (!restricted && session && objective === 'replace_exercise') rankReplacements(search, session);
  return proposals;
}
