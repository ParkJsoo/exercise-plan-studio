import { briefMinutes } from '../impactTotals';
import { CARDS } from '../plan/catalog';
import { supportsMixedPriority } from '../plan/priority';
import { startingDose } from '../plan/resistance';
import { sessionTimingReady } from '../plan/timing';
import { GOAL_LABELS } from '../plan/types';
import type { Member, Plan, Session } from '../plan/types';
import type { startingApproach } from './startingWeek';
import { missingSettings } from '../tools';

export type Intro=ReturnType<typeof startingApproach>;
type Context={plan:Plan;session:Session;member:Member;original:boolean;intro?:Intro};

// Explain the current row only when it still matches the introductory rules.
// Never quote interview text, infer performance or regenerate a saved plan.
export function firstWeekReasons({plan,session,member,original,intro}:Context){
  if(!intro || !original || plan.revision!==1 || plan.origin!=='generated' || plan.weeks!==1 ||
    plan.goal!==member.goal || plan.goal==='rehab' || !member.minutes || !plan.sessions.includes(session) || !sessionTimingReady(session))return;
  const lifts=session.exercises.filter(e=>e.kind==='resistance');
  const aerobic=session.exercises.filter(e=>e.kind==='aerobic');
  const mixed=supportsMixedPriority(member);
  const base=startingDose(plan.goal);
  const single=intro.beginner || intro.inactive;
  if(!lifts.length || aerobic.length!==(mixed?1:0) ||
      lifts.some(e=>e.reps!==base.reps || e.sets!>(single?1:base.sets) || e.restSeconds!==base.restSeconds) ||
      session.exercises.some(e=>!CARDS.some(c=>c.id===e.cardId && c.name===e.name && c.kind===e.kind &&
        c.purpose===e.purpose && c.equipment===e.equipment)) ||
      (intro.inactive && aerobic.some(e=>e.minutes!>intro.aerobicCap)))return;

  const goal=mixed
    ? (plan.goal==='body_composition'
      ? '체지방 관리는 체력 키우기와 마찬가지로 근력 운동과 유산소 운동을 함께 해요. 감량 목표만으로 분량을 늘리지 않아요.'
      : '체력 키우기는 근력 동작과 유산소 운동을 함께 연습해요. 같은 여건이라면 체지방 관리와 첫 주 구성이 같을 수 있어요.')
    : GOAL_LABELS[plan.goal]+' 목표라 근력 동작에 집중하고 유산소 운동은 따로 넣지 않았어요.';
  const sets=single ? intro.notice : lifts.every(e=>e.sets===base.sets)
    ? '근력 운동은 동작마다 기본 '+base.sets+'세트예요. 활동이나 경험만으로 강도를 높이지 않아요.'
    : '가능 시간과 회차 간격에 맞춰 동작별 세트 수를 정해요.';
  const volume=sets+' 세트당 '+base.reps+'회는 이 목표에 쓰는 앱의 시작값이에요.';
  const cardio=aerobic[0];
  const time=(cardio?'준비·정리와 근력 운동, 휴식·전환 시간을 고려해 '+cardio.name+' '+briefMinutes(cardio.minutes!)+'을 배정했어요. ':'')+
    '회당 '+member.minutes+'분은 최대 시간이라 남는 시간을 채우지 않아도 돼요.';
  const used=[...new Set(session.exercises.map(e=>e.equipment).filter(name=>name!=='맨몸'))];
  const gear=used.length?'선택한 장비 중 '+used.join('·')+' 사용 동작을 넣었어요.':'별도 운동 기구가 필요 없는 동작을 골랐어요.';
  const band=member.equipment.includes('밴드') && missingSettings('밴드',member.tools).length
    ? ' 밴드는 저항과 고정 방법을 확인하지 못해 제외했어요.':'';
  const order='근력 동작은 '+lifts.map(e=>e.purpose).join(' → ')+' 순서예요.';
  return {goal,volume,time,equipment:gear+band,order};
}
