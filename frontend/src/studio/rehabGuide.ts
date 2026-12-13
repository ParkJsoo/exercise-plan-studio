import { CARDS, ambiguousIntensity, seoulDate, validDate, type AllowedExercise, type Rehab } from './model';
import { directed, missingOrderGrade, orderLabel } from './rehabOrders';
import { sideMovement } from './sideMovement';
import { missingSettings, TOOL_LABELS, unresolved } from './tools';
import { noAnchor } from './inventory';

export const commonFields = {
  protocol:'프로토콜·수술/상태', version:'프로토콜 버전', source:'담당자 지시 출처',
  stage:'확인한 현재 단계', functionalStatus:'확인한 기능·동반 처치',
  restrictions:'금지·허용 범위와 중단 조건', progression:'다음 검토·진행 조건',
  confirmedBy:'허용 범위 확인자', confirmedAt:'허용 범위 확인일',
};
export const directions = {
  intensity:'허용 강도·척도', instructions:'허용 범위·수행 지시',
  load:'확인 부하·결정 방법', adjustment:'확인 조절·중단 조건',
};
export const amounts = {
  sets:'확인 세트', reps:'확인 반복', minutes:'확인 시간 (분)', restSeconds:'확인 휴식 (초)',
  maxSets:'허용 세트 상한 (선택)', maxReps:'허용 반복 상한 (선택)', maxMinutes:'허용 시간 상한 (분, 선택)',
};
type Target = { key:string; label:string };
const positive = (v?:number|null) => v!=null && Number.isFinite(v) && v>0;
const whole = (v?:number|null) => positive(v) && Number.isInteger(v);

// Find fields for navigation only. Generation and review own the complete validation.
export function commonGaps(rehab:Rehab): Target[] {
  const gaps:Target[]=[];
  for (const key of Object.keys(commonFields) as (keyof typeof commonFields)[]) {
    if (key==='confirmedAt') {
      if (!validDate(rehab[key]) || rehab[key]>seoulDate()) gaps.push({key,label:'허용 범위 확인일 · 오늘까지'});
    } else if (unresolved(rehab[key])) gaps.push({ key, label:commonFields[key] });
  }
  if (!whole(rehab.maxSessionsPerWeek) || rehab.maxSessionsPerWeek!>7)
    gaps.push({key:'maxSessionsPerWeek',label:'주당 세션 상한 · 1~7회'});
  if ((rehab.allowed.some(r=>directed(r.exerciseId)) || rehab.sessionsPerWeek!=null) &&
      (!whole(rehab.sessionsPerWeek) || rehab.sessionsPerWeek!>(rehab.maxSessionsPerWeek??7)))
    gaps.push({key:'sessionsPerWeek',label:'주당 구성 횟수 · 상한 이내'});
  return gaps;
}

export function rowGuide(row:AllowedExercise,inventory:boolean) {
  const task=directed(row.exerciseId);
  const card=CARDS.find(c=>c.id===row.exerciseId);
  const gaps:Target[]=[];
  const add=(key:string,label:string)=>gaps.push({key,label});
  const name=task?.name || row.name || card?.name || '운동 선택 필요';
  const title=orderLabel(row,name);
  if (!task && !card) add('exerciseId','지시한 운동');
  if (!row.role) add('role','필수·선택·택일');
  if (row.role==='choice' && unresolved(row.group??'')) add('group','택일 묶음 이름');
  let dose='';
  if (task) {
    const info=sideMovement('directed',row.sideDose);
    for (const {field,message} of info.issues) {
      const key='side-'+field;
      if (!gaps.some(g=>g.key===key)) add(key,message);
    }
    const mode=row.sideDose?.mode;
    const amount=mode==='left'||mode==='right'?row.sideDose?.[mode]:undefined;
    if (amount) dose=(amount.sets??'–')+'세트 × '+(amount.reps??'–')+'회 · 유지 '+(amount.hold??'–')+'초';
    if (row.sideDose?.rest!=null) dose+=' · 휴식 '+row.sideDose.rest+'초';
    if (!row.variantConfirmed) add('variantConfirmed','동작과 수행 조건 대조');
  }
  if (inventory && card?.equipment==='덤벨') {
    if (!positive(row.unitKg)) add('unitKg','개당 무게');
    if (!whole(row.units)) add('units','사용 수량');
  }
  const equipment=task?.equipment??card?.equipment??'';
  for (const key of missingSettings(equipment,row.tools)) add('tool-'+key,TOOL_LABELS[key]);
  if (missingOrderGrade(row)) add(equipment==='밴드'?'tool-bandGrade':'tool-puttyGrade','저항 등급');
  if (task?.equipment==='밴드' && row.tools?.bandAnchor && noAnchor(row.tools.bandAnchor))
    add('tool-bandAnchor','밴드 고정 위치·방법');
  if (card && !task) {
    const resistance=(row.kind??card.kind)==='resistance';
    if (resistance) {
      if (!whole(row.sets)) add('sets',amounts.sets);
      if (!whole(row.reps)) add('reps',amounts.reps);
      dose=(row.sets??'–')+'세트 × '+(row.reps??'–')+'회';
    } else {
      if (!positive(row.minutes)) add('minutes',amounts.minutes);
      dose=(row.minutes??'–')+'분';
    }
    if (row.restSeconds==null || row.restSeconds<0) add('restSeconds',amounts.restSeconds);
    dose+=' · 휴식 '+(row.restSeconds??'–')+'초';
    for (const [max,key] of [['maxSets','sets'],['maxReps','reps'],['maxMinutes','minutes']] as const) {
      const n=row[max];
      if (n!=null && (!(key==='minutes'?positive(n):whole(n)) || n<(row[key]??0)))
        add(max,amounts[max]+' · 실행량 대조');
    }
  }
  if (task || card) for(const k of Object.keys(directions) as (keyof typeof directions)[]) {
    if (unresolved(row[k]??'') || k==='intensity' && ambiguousIntensity(row.intensity)) add(k,directions[k]);
  }
  return {title, dose, gaps};
}
