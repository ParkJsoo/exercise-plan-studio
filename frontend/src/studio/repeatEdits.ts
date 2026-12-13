import { everyday } from './everyday';
import { ambiguousIntensity, CARDS, daysBetween, validDate, type Exercise, type Plan, type Session } from './model';
import { directed } from './rehabOrders';
import { normalizedExerciseName } from './sessionEquipment';
import { sideOf } from './sideMovement';
import { toolKeys, unresolved } from './tools';

const descriptions = ['purpose','intensity','load','instructions','adjustment'] as const;
const amounts = ['sets','reps','minutes','restSeconds'] as const;
type Candidate = { round:number; session:Session; exercise:Exercise; reason:string };

function simpleRow(plan:Plan, session:Session, exercise:Exercise):string {
  if (plan.origin!=='imported' || !exercise.sourceQuote.trim()) return '가져온 원문 없음';
  if (plan.goal==='rehab' || plan.sourceComparedWithOrders || exercise.orderId || directed(exercise.cardId))
    return '재활 지시 개별 확인';
  if (session.exercises.filter(e=>e.cardId===exercise.cardId).length>1) return '회차 내 반복 운동 개별 확인';
  const day=daysBetween(plan.startDate,session.date);
  if (!validDate(session.date) || !Number.isFinite(day) || day<0 || day>=plan.weeks*7) return '회차 날짜 확인 필요';
  if (session.circuit || exercise.blockMinutes!=null || exercise.startBinding || exercise.sideDose ||
      sideOf(exercise) || everyday(exercise.cardId,exercise.name)) return '운동별 수행 조건 확인 필요';
  const card=CARDS.find(c=>c.id===exercise.cardId);
  if (!card || exercise.name!==card.name || exercise.kind!==card.kind || !exercise.sourceQuote.includes(card.name))
    return '원문과 운동 종류 확인 필요';
  if (exercise.equipment!==card.equipment || !['맨몸','의자'].includes(card.equipment) ||
      exercise.allocation || exercise.tools || toolKeys(exercise.equipment).length) return '장비 설정 개별 확인';
  const {sets,reps,minutes,restSeconds}=exercise;
  const doseReady=exercise.kind==='resistance'
    ? sets!=null && Number.isSafeInteger(sets) && sets>0 && reps!=null && Number.isSafeInteger(reps) && reps>0 && minutes==null
    : minutes!=null && Number.isFinite(minutes) && minutes>0 && sets==null && reps==null;
  if (!doseReady || restSeconds==null || !Number.isFinite(restSeconds) || restSeconds<0) return '실행량·휴식 확인 필요';
  return '';
}

// Source confirmation is renewed after editing. Match the literal imported lines
// here without treating their presence as confirmation or replacing any text.
export function repeatCandidates(plan:Plan, session:Session, exercise:Exercise):Candidate[] {
  for (const ids of [plan.sessions.map(s=>s.id),plan.sessions.flatMap(s=>s.exercises.map(e=>e.id))]) {
    if (ids.some(id=>!id) || new Set(ids).size!==ids.length) return [];
  }
  const sourceIssue=simpleRow(plan,session,exercise) ||
    (descriptions.some(key=>unresolved(exercise[key])) || ambiguousIntensity(exercise.intensity)
      ? '기준 운동의 다섯 항목 확인 필요' : '');
  const name=normalizedExerciseName(exercise.name);
  const result:Candidate[]=[];
  const ordered=[...plan.sessions].sort((a,b)=>a.date.localeCompare(b.date));
  for (const other of ordered) {
    if (other.id===session.id) continue;
    for (const row of other.exercises) {
      // Unrelated manually entered movements share the placeholder card ID.
      if (!(name && normalizedExerciseName(row.name)===name) &&
          (!exercise.cardId || exercise.cardId==='custom' || row.cardId!==exercise.cardId)) continue;
      const reason=sourceIssue ||
        ((row.cardId!==exercise.cardId || row.kind!==exercise.kind || row.name!==exercise.name) && '운동 종류나 이름이 다름') ||
        (other.placeId!==session.placeId && '장소가 다름') ||
        (other.title!==session.title && '회차 이름이 다름') ||
        (row.equipment!==exercise.equipment && '장비가 다름') ||
        simpleRow(plan,other,row) ||
        (amounts.some(key=>row[key]!==exercise[key]) && '실행량이나 휴식이 다름') ||
        (row.sourceQuote!==exercise.sourceQuote && '가져온 원문이 다름') ||
        (descriptions.some(key=>row[key]!=='') && '이미 입력한 내용이 있음') || '';
      result.push({round:ordered.indexOf(other)+1,session:other,exercise:row,reason});
    }
  }
  return result;
}
