export const conditional = ['barrier','availability','support'] as const;
export const core = ['goal','activity','place','minutes','experience'] as const;
export const interviewFields = [...core,...conditional] as const;
export const planFields = ['frequency','weekdays','equipment'] as const;
export const fields = [...interviewFields,...planFields] as const;

export type PlanField=typeof planFields[number];
export function isPlanField(field?:Field):field is PlanField {
  return planFields.some(key=>key===field);
}

export type Field = typeof fields[number];
export const labels = {goal:'목표',barrier:'이어가기 어려운 이유',support:'도움이 필요한 부분',availability:'가능한 때',activity:'평소 활동',place:'장소',minutes:'가능 시간',experience:'운동 경험',
  frequency:'주당 횟수',weekdays:'가능한 요일',equipment:'사용 장비'};
