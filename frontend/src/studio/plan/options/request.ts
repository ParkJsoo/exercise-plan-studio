import { validDate } from '../../dates';
import { choiceProblem } from '../../exerciseChoicesModel';
import { selectedRecords } from '../../resistanceDose';
import { equipmentAvailable, setupMatches } from '../catalog';
import { draftRequestIssues, rehabIssues, rehabLimitProblem, resistanceMismatch, selectionProblem } from '../constraints';
import { confirmedTraining } from '../member';
import { finitePositive, kindConflict } from '../timing';
import type { AlternativeObjective, AlternativeRequest, Member, Plan, Session } from '../types';


export type SearchRequest = NonNullable<ReturnType<typeof prepareSearch>>;

export function prepareSearch(member: Member, plan: Plan, request: AlternativeRequest) {
  if (choiceProblem(member) || (member.exerciseChoices?.length && !confirmedTraining(member)) ||
      plan.sessions.some(s=>s.exercises.some(kindConflict))) return null;
  if (!request.reason.trim() || !request.goal.trim()) return null;
  const expectedObjective: Record<AlternativeRequest["scope"], AlternativeObjective> = { exercise: "replace_exercise", session: "shorten_session", week: "reschedule_week" };
  const objective = request.objective ?? expectedObjective[request.scope];
  const extending = request.scope === "session" && objective === "extend_aerobic";
  const useStart = request.scope === "exercise" && objective === "use_start";
  const adjustWeek = request.scope === "week" && objective === "redistribute_week";
  if (adjustWeek && (!plan.sourceConfirmed || member.rehab || member.goal==='rehab' || plan.goal==='rehab')) return null;
  if (!extending && !useStart && !adjustWeek && objective !== expectedObjective[request.scope]) return null;
  const { targetEquipment, targetFirstDate, minAerobicMinutes, maxAddedAerobicMinutes, targetMinutes: requestedMinutes } = request;
  if (requestedMinutes !== undefined && (request.scope !== "session" || !finitePositive(requestedMinutes))) return null;
  if (!extending && (maxAddedAerobicMinutes !== undefined || request.aerobicConfirmationKey!==undefined)) return null;
  if (request.keepVolume !== undefined && (objective !== "shorten_session" || !["sets", "aerobic"].includes(request.keepVolume))) return null;
  if (minAerobicMinutes !== undefined && (objective !== "shorten_session" || !finitePositive(minAerobicMinutes))) return null;
  if (targetEquipment !== undefined && (objective !== "replace_exercise" || (!member.inventory && !equipmentAvailable(member, targetEquipment)))) return null;
  if (targetFirstDate !== undefined && ((objective !== "reschedule_week" && !adjustWeek) || !validDate(targetFirstDate))) return null;
  const restricted = member.rehab !== null || member.goal === "rehab";
  if (restricted && (!member.rehab || rehabIssues(member.rehab).length)) return null;
  if (selectionProblem(member) || rehabLimitProblem(member)) return null;
  if (draftRequestIssues(member,plan.startDate).some(issue=>issue.memberField==='memoDose' || selectedRecords(member).length>0)) return null;
  const only = !restricted && member.trainingProfile?.familiarOnly ? member.trainingProfile.familiarResistanceIds : undefined;
  const outsideSelection = (slot: Session) => only && (
    slot.exercises.some(ex=>resistanceMismatch(ex,only) ||
      (!member.inventory && (!equipmentAvailable(member,ex.equipment) || !setupMatches(member,ex)))) ||
    (plan.origin==='generated' && !slot.exercises.some(ex=>ex.kind==='resistance')));
  return {member, plan, request, objective, restricted, only, outsideSelection};
}
