import type { Goal } from '../plan/types';

const labels = {
  fitness:'체력 키우기', body_composition:'체지방 관리', strength:'근력 키우기', hypertrophy:'근비대',
} satisfies Record<Exclude<Goal,'rehab'>,string>;
export const goalChoices=Object.values(labels);

// Accept only a complete statement about one goal. Keep the source in answers
// so a rejected proposal, a correction or a re-opened record keeps its wording.
export function personalGoal(text=''):keyof typeof labels | undefined {
  const q=text.normalize('NFKC').replace(/\s/g,'').replace(/[.!。]+$/,'')
    .replace(/^(?:저는|제가)?(?:제)?(?:운동)?목표(?:는|가)?/,'')
    .replace(/^(?:저는|제가|저도)/,'')
    .replace(/(?:이|가)?(?:제)?(?:운동)?목표(?:예요|에요|입니다|야)?$/,'')
    .replace(/(?:을|를)위해운동하고싶(?:어요|습니다)$/,'')
    .replace(/(?:이에요|예요|입니다|이요)$/,'');
  const build=/^(체력|근력|지구력)(?:(?:을|를)?(?:키우|기르|늘리|높이|올리|향상시키|강화하)(?:기|고싶(?:어(?:요)?|습니다|다)|려고(?:해요|합니다)|는것)|향상|강화|증진|증가)?$/.exec(q);
  if(build)return build[1]==='근력'?'strength':'fitness';
  if(/^(?:체지방(?:률|량)?|체중|살)(?:을|를)?(?:관리|감량|줄이기|빼기|(?:관리하|감량하|(?:좀|조금)?(?:빼|줄이|낮추))고싶(?:어(?:요)?|습니다|다))$/.test(q) ||
      /^(?:다이어트|감량)(?:하고싶(?:어요|습니다))?$/.test(q))return 'body_composition';
  if(/^(?:근비대|근육(?:량)?(?:을|를)?(?:증가|늘리기|키우기|(?:늘리|키우)고싶(?:어(?:요)?|습니다|다)))$/.test(q))return 'hypertrophy';
  if(q==='건강관리')return 'fitness';
}

// Only for checking context. The original turn and the confirmed answer
// stay independent, including when the user picks a different goal.
export function weightLossContext(text:string) {
  const clauses=text.normalize('NFKC').split(/[.!。,]/).map(part=>part.trim()).filter(Boolean);
  const rest=clauses.filter(clause=>!/빼|줄이|낮추/.test(clause.replace(/\s/g,'')) || personalGoal(clause)!=='body_composition');
  return rest.length<clauses.length ? rest : undefined;
}

export function goalLabel(text:string) {
  const goal=personalGoal(text);
  return goal && labels[goal];
}
