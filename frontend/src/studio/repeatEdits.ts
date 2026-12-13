import { simpleMachineLine } from './importer';
import { placeAt, placeIssue } from './inventory';
import { mentionsDose } from './doseLimits';
import { memoChecks } from './memoDose';
import { everyday } from './everyday';
import { ambiguousIntensity, CARDS, confirmedTraining, type Member, daysBetween, validDate, type Exercise, type Plan, type Session } from './model';
import { directed } from './rehabOrders';
import { equipmentIssues, normalizedExerciseName } from './sessionEquipment';
import { sideOf } from './sideMovement';
import { toolKeys, unresolved } from './tools';

const descriptions = ['purpose','intensity','load','instructions','adjustment'] as const;
const amounts = ['sets','reps','minutes','restSeconds'] as const;
type Candidate = { round:number; session:Session; exercise:Exercise; reason:string };

const machineRow=(exercise:Exercise)=>exercise.cardId.startsWith('machine-');

function machineIssue(member:Member|undefined, session:Session, exercise:Exercise):string {
  const source=simpleMachineLine(exercise.sourceQuote);
  if (source?.card.id!==exercise.cardId || amounts.some(key=>source.dose[key]!==exercise[key]))
    return '머신 이름·실행량과 원문 개별 대조';
  if (!member || !confirmedTraining(member)) return '기본 정보와 사용 장비 확인 필요';
  if (member.rehab || member.goal==='rehab') return '재활 지시 개별 확인';
  if (exercise.tools || toolKeys(exercise.equipment).length || equipmentIssues(member,session,exercise).length)
    return '머신 설정과 사용 가능 여부 확인 필요';
  if (!member.inventory) return member.equipment.includes(exercise.equipment)?'':'해당 머신의 사용 가능 여부 확인 필요';
  const use=exercise.allocation;
  const item=use?.primary;
  const place=placeAt(member.inventory,session.placeId);
  if (!item || !place || placeIssue(member.inventory,place) || !item.itemId ||
      member.inventory.places.filter(p=>p.id===place.id).length!==1 ||
      place.items.filter(i=>i.id===item.itemId).length!==1 || item.tools || item.kg!=null ||
      (item.quantity??1)!==1 || use?.support || use?.other || use?.conditions) return '장소별 머신 설정 개별 확인';
  return '';
}

function individualDetails(member:Member|undefined, exercise:Exercise) {
  if (member && (member.trainingProfile?.resistanceRecords?.some(row=>row.cardId===exercise.cardId) ||
      memoChecks(member).some(check=>check.agreement?.cardId===exercise.cardId || !check.agreement && !check.context)))
    return '운동별 합의와 수행 기록 개별 확인';
  // Preserve the effort scale, but do not batch personal loads or seat settings.
  const text=descriptions.map(key=>exercise[key]).join(' ').normalize('NFKC');
  const amount=/(?:\d|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|십|[일이삼사오육칠팔구십백천영공]{1,12}(?=\s*(?:kg|lb|%|퍼센트|프로|킬로|키로|파운드))|[일이삼사오육칠팔구십백천영공]{2,12})\s*(?:kg|lb|%|퍼센트|프로|킬로|키로|파운드|판|칸|단계|단(?!계|위)|장(?!비|소))/i;
  const setup=/(?:좌석|의자|안장|시트|등받이|핀|발판|손잡이|중량|무게)(?:은|는|을|를|이|가)?\s*(?:위치|높이|번호|설정)?\s*[:：]?\s*(?:\d|[A-Za-z](?![A-Za-z])|[일이삼사오육칠팔구십]+\s*(?:번|단|칸|위치))/;
  const specific=/지난\s*(?:회차|주|번)|직전|개인\s*(?:중량|설정)|증량|감량|오늘|이\s*날만|[월화수목금토일]요일|(?:첫|이번)\s*(?:날|주|회차|만)/;
  if (mentionsDose(text) || /\d/.test(exercise.load.normalize('NFKC')) ||
      amount.test(text) || setup.test(text) || specific.test(text))
    return '개인 부하·설정·분량 개별 확인';
}

function simpleRow(plan:Plan, session:Session, exercise:Exercise, member?:Member):string {
  if (plan.origin!=='imported' || !exercise.sourceQuote.trim()) return '가져온 원문 없음';
  if (plan.goal==='rehab' || plan.sourceComparedWithOrders || exercise.orderId || directed(exercise.cardId))
    return '재활 지시 개별 확인';
  if (session.exercises.filter(e=>e.cardId===exercise.cardId).length>1) return '회차 내 반복 운동 개별 확인';
  const day=daysBetween(plan.startDate,session.date);
  if (!validDate(session.date) || !Number.isFinite(day) || day<0 || day>=plan.weeks*7) return '회차 날짜 확인 필요';
  if (session.circuit || exercise.blockMinutes!=null || exercise.startBinding || exercise.sideDose ||
      sideOf(exercise) || everyday(exercise.cardId,exercise.name)) return '운동별 수행 조건 확인 필요';
  const card=CARDS.find(c=>c.id===exercise.cardId);
  if (!card || exercise.name!==card.name || exercise.kind!==card.kind ||
      (!machineRow(exercise) && !exercise.sourceQuote.includes(card.name)))
    return '원문과 운동 종류 확인 필요';
  if (exercise.equipment!==card.equipment) return '장비 설정 개별 확인';
  if (machineRow(exercise)) {
    const issue=machineIssue(member,session,exercise);
    if (issue) return issue;
  } else if (!['맨몸','의자'].includes(card.equipment) || exercise.allocation ||
      exercise.tools || toolKeys(exercise.equipment).length) return '장비 설정 개별 확인';
  const {sets,reps,minutes,restSeconds}=exercise;
  const doseReady=exercise.kind==='resistance'
    ? sets!=null && Number.isSafeInteger(sets) && sets>0 && reps!=null && Number.isSafeInteger(reps) && reps>0 && minutes==null
    : minutes!=null && Number.isFinite(minutes) && minutes>0 && sets==null && reps==null;
  if (!doseReady || restSeconds==null || !Number.isFinite(restSeconds) || restSeconds<0) return '실행량·휴식 확인 필요';
  return '';
}

// Source confirmation is renewed after editing. Match the literal imported lines
// here without treating their presence as confirmation or replacing any text.
export function repeatCandidates(plan:Plan, session:Session, exercise:Exercise, member?:Member):Candidate[] {
  for (const ids of [plan.sessions.map(s=>s.id),plan.sessions.flatMap(s=>s.exercises.map(e=>e.id))]) {
    if (ids.some(id=>!id) || new Set(ids).size!==ids.length) return [];
  }
  const sourceIssue=simpleRow(plan,session,exercise,member) ||
    (machineRow(exercise) && individualDetails(member,exercise)) ||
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
        simpleRow(plan,other,row,member) ||
        (machineRow(exercise) && (row.allocation?.primary?.itemId!==exercise.allocation?.primary?.itemId ||
          row.allocation?.primary?.quantity!==exercise.allocation?.primary?.quantity) && '머신 배정이나 설정이 다름') ||
        (amounts.some(key=>row[key]!==exercise[key]) && '실행량이나 휴식이 다름') ||
        (row.sourceQuote!==exercise.sourceQuote && '가져온 원문이 다름') ||
        (descriptions.some(key=>row[key]!=='') && '이미 입력한 내용이 있음') || '';
      result.push({round:ordered.indexOf(other)+1,session:other,exercise:row,reason});
    }
  }
  return result;
}
