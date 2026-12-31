export const conditional = ['barrier','availability','support'] as const;
export const core = ['goal','activity','place','minutes','experience'] as const;
export const fields = [...core,...conditional] as const;

export type Field = typeof fields[number];
export const labels = {goal:'목표',barrier:'이어가기 어려운 이유',support:'도움이 필요한 부분',availability:'가능한 때',activity:'평소 활동',place:'장소',minutes:'가능 시간',experience:'운동 경험'};
