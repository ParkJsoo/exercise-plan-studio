import { addDays, daysBetween, validDate } from '../../dates';
import { equipmentIssues } from '../../sessionEquipment';
import { isoWeekday } from '../../weekdays';
import { editPlan } from '../edit';
import { weekdayProblem } from '../member';
import { adjustedWeekDates, changedIntervals, weekForMove } from '../weekly';
import type { CandidateSearch } from './candidates';

export function weekOptions(search: CandidateSearch) {
  const {member, plan, request, objective, outsideSelection, push} = search;
  const {targetFirstDate} = request;
  const adjustWeek = objective === 'redistribute_week';
  if (!Number.isInteger(request.week) || !validDate(plan.startDate)) return;
  const week = request.week!;
  if (week < 0 || week >= plan.weeks) return;
  const {start,selected}=weekForMove(plan,week);
  if (!selected.length || selected.some(outsideSelection) || weekdayProblem(member)) return;
  const moving = new Set(selected.map(s => s.id));
  const days = member.availableWeekdays;
  const shifts = targetFirstDate !== undefined ? [daysBetween(selected[0].date, targetFirstDate)]
    : days == null ? [1, -1] : [1,-1,2,-2,3,-3,4,-4,5,-5,6,-6];
  const schedules = adjustWeek ? adjustedWeekDates(plan,start,selected,days,targetFirstDate)
    : shifts.filter(shift=>shift!==0 && Math.abs(shift)<=6)
      .map(shift=>selected.map(s=>addDays(s.date,shift)))
      .filter(row=>row.every(date=>date>=start && date<=addDays(start,6) && (!days || days.includes(isoWeekday(date)))));
  for (const shifted of schedules) {
    const next = editPlan(plan, (draft) => { selected.forEach((session, i) => { draft.sessions.find((item) => item.id === session.id)!.date = shifted[i]; }); });
    if (next.sessions.some(s => moving.has(s.id) &&
        s.exercises.some(ex => equipmentIssues(member,s,ex).length))) continue;
    const shift=daysBetween(selected[0].date,shifted[0]);
    const offset = Math.abs(shift) === 1 ? "하루" : `${Math.abs(shift)}일`;
    const dates = selected.map((session, i) => `${session.date} → ${shifted[i]}`).join(" · ");
    const edges=changedIntervals(plan,new Map(selected.map((s,i)=>[s.id,shifted[i]])));
    const moved=selected.flatMap((s,i)=>s.date!==shifted[i]?[i+1]:[]);
    push(adjustWeek ? `${week+1}주 간격 조정 · ${moved.join('·')}회차 이동` : `${week + 1}주 일정 ${offset} ${shift > 0 ? "뒤로" : "앞으로"}`,
      [dates,...edges].join('\n'), "앞뒤 회차의 실제 시각과 회복 상태를 확인하세요." + (next.origin === "imported" ? " 적용 후 원문과 바뀐 일정을 다시 대조하세요." : ""), next, {moving});
  }
}
