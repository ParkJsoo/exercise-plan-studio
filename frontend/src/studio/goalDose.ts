import type { Exercise, Goal } from './model';

// Draft starting points for a normal training week. No measured weight or
// exercise tolerance is inferred from the goal or a past repetition count.
const effort={
  strength:'근력 · 자세가 무너지거나 속도가 떨어지면 멈추세요.',
  hypertrophy:'근비대 · 동작 범위가 줄거나 자세가 흐트러지면 멈추세요.',
};
const reserve={
  strength:'근력 · 같은 자세로 세 번 더 할 여유를 남기세요.',
  hypertrophy:'근비대 · 같은 범위로 두세 번 더 할 여유를 남기세요.',
};
const target={
  strength:'근력 · 자세 유지 기준으로',
  hypertrophy:'근비대 · 목표 반복 기준으로',
};
function setting(ex:Exercise) {
  if (ex.cardId==='chair-squat') return '의자 높이와 손 지지를 맞추세요.';
  if (ex.cardId==='wall-push') return '벽과 발 사이 거리를 맞추세요.';
  if (ex.cardId==='push-up') return '지지면 높이를 맞추세요.';
  if (ex.equipment==='맨몸') return '추가 중량 없이 동작 범위를 맞추세요.';
  if (ex.equipment==='밴드') return '확인한 고정점에서 밴드 장력을 맞추세요.';
  if (ex.equipment.includes('머신')) return '좌석과 가동 범위를 맞춘 뒤 담당자와 가벼운 중량부터 확인하세요.';
  return '담당자와 부하를 정하고 확인한 장비 설정을 유지하세요.';
}

export function goalDose(ex:Exercise,goal:Goal,familiar:boolean) {
  if ((goal!=='strength' && goal!=='hypertrophy') || ex.kind!=='resistance' || ex.cardId==='bird-dog' || ex.cardId==='dead-bug') return;
  return {
    restSeconds:goal==='strength'?120:90,
    intensity:familiar?reserve[goal]:effort[goal],
    load:target[goal]+' '+setting(ex),
  };
}

// Remove only the generated cue when its original movement no longer applies.
export function detachGoalDose(ex:Exercise,goal:Goal,patch:Partial<Exercise>) {
  const base=goalDose(ex,goal,false);
  if (!base || !(['cardId','kind','equipment'] as const).some(k=>patch[k]!=null && patch[k]!==ex[k])) return;
  if (ex.load===base.load && patch.load===undefined) patch.load='';
  if ((ex.intensity===base.intensity || ex.intensity===goalDose(ex,goal,true)?.intensity) && patch.intensity===undefined)
    patch.intensity='';
}
