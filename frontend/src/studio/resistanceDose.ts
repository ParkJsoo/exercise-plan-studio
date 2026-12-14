import type { TrainingResponse } from './trainingResponse';
import { daysBetween, seoulDate } from './dates';
import { CARDS } from './plan/catalog';
import { confirmedTraining } from './plan/member';
import type { Exercise, Member, Session } from './plan/types';
import { validDate } from './dates';
import { everyday } from './everyday';
import { availability, requirement, spec, type Place, type Requirement } from './inventory';
import { missingSettings, setupLabel, toolKeys, unresolved, type ToolSettings } from './tools';

export type Dose={sets:number|null;reps:number|null;restSeconds:number|null};
export type ResistanceRecord={
  cardId:string; equipmentKey:string; performedOn:string; source:string;
  historyOnly?:boolean; observed:Dose; start:Dose|null; agreementOnly?:boolean; response?:TrainingResponse;
};

export function doseText(d:Dose) {
  return (d.sets??'?')+'세트 × '+(d.reps??'?')+'회 · 휴식 '+(d.restSeconds??'?')+'초';
}

function setup(name:string, tools?:ToolSettings) {
  return toolKeys(name).map(k=>tools?.[k]??null);
}

// Only settings specific to this activity belong to the match, never the entire gym.
function identity(name:string,tools?:ToolSettings,place?:string,item?:Requirement) {
  return JSON.stringify([name,setup(name,tools),place,item?.itemId,item?.kg,item?.detail,setup(name,item?.tools)]);
}
export function doseOptions(member:Member,cardId:string) {
  const card=CARDS.find(c=>c.id===cardId && c.kind==='resistance' && !everyday(c.id));
  if (!card) return [];
  const name=cardId==='wall-push'?'벽':card.equipment;
  if (name==='맨몸') return [{key:identity(name),label:name}];
  if (!member.inventory) {
    if ((name!=='벽' && !member.equipment.includes(name)) || missingSettings(name,member.tools).length) return [];
    return [{key:identity(name,member.tools),label:[name,setupLabel(name,member.tools)].filter(Boolean).join(' · ')}];
  }
  return member.inventory.places.flatMap(place=>place.items.filter(item=>item.equipment===name && !missingSettings(name,item.tools).length)
    .map((item,i,items)=>({key:identity(name,item.tools,place.id,requirement(item)),
      label:[place.name,name,items.length>1?'목록 '+(i+1):'',spec(item)].filter(Boolean).join(' · ')})));
}

export function recordedStock(member:Member,place:Place,date:string,equipment:string,cardId?:string) {
  if (!confirmedTraining(member)) return;
  for (const row of selectedRecords(member)) {
    if (recordProblem(member,row)) continue;
    if (cardId && row.cardId!==cardId) continue;
    const match=place.items.find(item=>item.equipment===equipment &&
      identity(equipment,item.tools,place.id,requirement(item))===row.equipmentKey &&
      !availability(item,{date},row.cardId).length);
    if (match) return match;
  }
}

export function recordProblem(member:Member,row:ResistanceRecord,startDate?:string) {
  if(row.historyOnly && (row.start || row.agreementOnly || row.response))return '보관 기록과 합의 또는 수행 반응이 겹칩니다. 사용 범위를 확인하세요.';
  if (!member.trainingProfile?.familiarResistanceIds.includes(row.cardId)) return '수행을 확인한 저항운동 목록을 다시 확인하세요.';
  if (!doseOptions(member,row.cardId).some(o=>o.key===row.equipmentKey)) return '기록과 일치하는 수행 장비·설정을 확인하세요.';
  if (row.agreementOnly) {
    if (row.performedOn || row.source || Object.values(row.observed).some(v=>v!=null))
      return '직접 합의한 시작량과 과거 수행 자료를 구분해 입력하세요.';
    if (!row.start) return '직접 합의한 시작 세트·반복·휴식을 모두 입력하세요.';
  } else {
    if (!validDate(row.performedOn) || row.performedOn>seoulDate()) return '수행일을 오늘까지의 날짜로 입력하세요.';
    if (row.start && ((validDate(member.information.confirmedAt) && row.performedOn>member.information.confirmedAt) ||
        (startDate && validDate(startDate) && row.performedOn>startDate)))
      return '시작량에 연결한 실제 수행일을 기본 정보 확인일과 계획 시작일 이전 또는 당일로 대조하세요.';
    if (unresolved(row.source)) return '실제 수행을 확인한 출처를 입력하세요.';
  }
  const valid=(d:Dose)=>Number.isSafeInteger(d.sets) && d.sets!>0 && Number.isSafeInteger(d.reps) && d.reps!>0 &&
    Number.isSafeInteger(d.restSeconds) && d.restSeconds!>=0;
  if (!row.agreementOnly && !valid(row.observed)) return '실제 세트·반복은 양의 정수, 휴식은 0초 이상의 정수로 확인하세요.';
  if (row.start && !valid(row.start)) return '시작 세트·반복은 양의 정수, 휴식은 0초 이상의 정수로 확인하세요.';
  const cap=member.trainingProfile.maxResistanceSets;
  if (row.start && cap!=null && row.start.sets!>cap) return '시작 '+row.start.sets+'세트가 확인한 운동당 상한 '+cap+'세트를 넘습니다.';
}

// An unfinished optional record must not act like zero repetitions.
export function priorRecords(member:Member,startDate:string) {
  if (member.rehab || member.goal==='rehab' || !confirmedTraining(member)) return [];
  const rows=member.trainingProfile?.resistanceRecords??[];
  return rows.filter(r=>!r.historyOnly && !r.agreementOnly && !recordProblem(member,r) &&
    r.performedOn<=startDate && r.performedOn<=member.information.confirmedAt &&
    (r.start!=null || (daysBetween(r.performedOn,member.information.confirmedAt)<=28 && daysBetween(r.performedOn,startDate)<=28)) &&
    rows.filter(other=>other.cardId===r.cardId).length===1);
}

type Binding=Pick<ResistanceRecord,'cardId'|'equipmentKey'>;
const compact=(text:string)=>text.normalize('NFKC').replace(/\s/g,'');
export function sameMovementName(name:string,card:{name:string;equipment:string}) {
  const label=compact(name);
  const movement=compact(card.name);
  return label===movement || label===movement+'('+compact(card.equipment)+')' ||
    (movement==='벽밀기' && label==='벽밀기(벽)');
}

// Use machine aliases only for holds and aggregate limits. An alias cannot
// establish that a previous load, dose or equipment setup still applies.
export function matchesMovementRestriction(name:string,card:{id:string;name:string;equipment:string},selectedEquipment='') {
  if (sameMovementName(name,card)) return true;
  if (!card.id.startsWith('machine-')) return false;
  const label=compact(name);
  const equipment=compact(card.equipment);
  const bare=equipment.replace(/머신$/,'');
  return label===equipment || label===bare+'(머신)' || label===bare+'('+equipment+')' ||
    (label===bare && (compact(selectedEquipment)===equipment || card.id==='machine-leg-press' || card.id==='machine-chest-press'));
}

export function matchesRecord(row:Binding,session:Session,ex:Exercise) {
  const card=CARDS.find(c=>c.id===row.cardId);
  if (!card || (ex.cardId!==card.id && ex.cardId!=='custom') || !sameMovementName(ex.name,card) ||
      ex.equipment!==card.equipment || ex.kind!=='resistance' || ex.sideDose) return false;
  const name=card.id==='wall-push'?'벽':ex.equipment;
  if (ex.allocation?.other || (card.id==='wall-push'?ex.allocation?.primary:ex.allocation?.support)) return false;
  const item=card.id==='wall-push'?ex.allocation?.support:ex.allocation?.primary;
  if (item && (item.equipment!==name || (item.quantity??1)!==1)) return false;
  return row.equipmentKey===identity(name,ex.tools,name==='맨몸'?undefined:session.placeId,item);
}

export function selectedRecords(m:Member) {
  return m.rehab || m.goal==='rehab' ? [] : (m.trainingProfile?.resistanceRecords??[]).filter(r=>r.start!=null);
}
export function sameAmount(a:Dose,b:Dose) {
  return a.sets===b.sets && a.reps===b.reps && a.restSeconds===b.restSeconds;
}
