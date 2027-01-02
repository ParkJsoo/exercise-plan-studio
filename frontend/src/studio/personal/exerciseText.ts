import { defaultLoads } from '../plan/catalog';
import { startingDose } from '../plan/resistance';
import type { Exercise, Plan } from '../plan/types';

export function dose(e:Exercise){
  if(e.minutes!=null)return e.minutes+'분';
  return e.sets+'세트 × '+e.reps+'회'+(e.sets!>1 && e.restSeconds ? ' · 휴식 '+e.restSeconds+'초':'');
}

// Preserve any individually recorded guidance. Only the exact old default is interchangeable.
const oldResistance='가벼운 부하로 동작을 확인한 뒤 목표 반복을 정확한 형태로 수행할 부하를 전문가가 선택합니다. 첫 세션 반응을 보고 조정합니다.';

export function cues(e:Exercise){
  const load=e.equipment==='맨몸' && (e.load===defaultLoads.resistance || e.load===oldResistance)?'맨몸 운동 · 추가 중량 없음':e.load;
  return [...new Set([e.instructions,e.intensity,load,e.adjustment].filter(Boolean))];
}

// Compare to the generator's starting values, not a clinical safety threshold.
// Recheck the whole plan, including restored records and combined edits.
export function doseChanges(plan:Plan){
  const start=startingDose(plan.goal);
  const changes:string[]=[];
  for(const row of plan.sessions){
    for(const ex of row.exercises){
      if(ex.kind!=='resistance')continue;
      if((ex.sets??0)>start.sets || (ex.reps??0)>start.reps ||
          ((ex.sets??0)>1 && (ex.restSeconds??0)<start.restSeconds))
        changes.push(row.date+' · '+ex.name+' · '+dose(ex));
    }
  }
  return changes;
}

export function confirmDose(plan:Plan){
  const changes=doseChanges(plan);
  return !changes.length || window.confirm(
    '기본 분량보다 세트나 반복이 많거나 휴식이 짧아요.\n'+changes.join('\n')+
    '\n이 분량에 맞는 수행 능력을 확인하지 않았어요. 입력한 값과 단위를 다시 확인하셨나요?');
}
