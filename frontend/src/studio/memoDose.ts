import {linkedChoiceLine} from './exerciseChoicesModel';
import { CARDS } from './plan/catalog';
import type { Member } from './plan/types';
import {doseOptions, doseText, recordProblem, sameAmount, type Dose, type ResistanceRecord} from './resistanceDose';

export const memoFields = {
  information:'기본 정보·환경',activity:'현재 활동·확인한 기능',experience:'운동 경험·수행 가능한 동작',
} as const;
type MemoField=keyof typeof memoFields;
type Agreement = {field:MemoField; cardId:string; name:string; dose:Dose; quote:string};
type Check = {
  field:MemoField; source:string; detail:string; status:'unknown'|'conflict'|'linked';
  context?:boolean; other?:Agreement; agreement?:Agreement; candidate?:ResistanceRecord; equipment?:string;
};

// Only a marked agreement with an unambiguous movement, unit and scope is actionable.
// A record, a limit or a conditional suggestion must never silently seed a start.
function readPart(field:MemoField,quote:string):Agreement | undefined {
  const match=quote.normalize('NFC').replace(/[０-９]/g,d=>String(d.charCodeAt(0)-0xff10)).replace(/\s+/g," ").match(/^([^()]+?)(?:\s*\(([^()]+)\))?\s+(\d+)\s*세트\s*[×xX*]\s*(\d+)\s*회\s*[,·]?\s*(?:세트\s*사이(?:\s*휴식)?|휴식)\s*(\d+)\s*초$/);
  if (!match) return;
  const [,name,equipment,s,r,t]=match;
  const card=CARDS.find(c=>c.kind==='resistance' && c.name===name.trim());
  if (!card || (equipment && equipment.trim()!==card.equipment)) return;
  const dose={sets:Number(s),reps:Number(r),restSeconds:Number(t)};
  if (!Object.values(dose).every(Number.isSafeInteger) || !dose.sets || !dose.reps) return;
  return {field,name:card.name,cardId:card.id,dose,quote};
}

// A heading applies to the whole list. Keep the original spelling for comparison.
// Context belongs before the heading. Never infer a prescription from a past result.
const heading=/^(?:이번\s*(?:계획\s*)?합의(?:량|사항)?|시작량\s*합의|합의한\s*시작량|합의(?:량|사항)?(?=\s*[:·]))\s*(?:는|은|[:·])?\s*/;
const noDose=/^(?:별도\s*)?(?:저항운동\s*)?(?:시작량\s*)?(?:합의\s*)?(?:없음|없습니다|없다|해당\s*없음)$/;
const doseHint=/세트|휴식|반복|회씩|\d\s*[x×*]\s*\d|\d\s*(?:회|분|초)|\d\s*sets?\b/i;
const signal=/합의|약속한\s*분량|하기로\s*(?:함|했|정)/;
// Time belongs to the clause that says it. An observation is never a header
// granting permission to skip the next line, or a new starting prescription.
const past=/(?:과거|실제\s*(?:기록|수행)|지난\s*(?:달|주|번|회차|주말)|이전\s*(?:기록|회차|수행)|어제|그제|수행했|수행함|했던\s*기록)/;
const current=/(?:오늘|내일|이번|다음|앞으로|이제|지금|새로|현재|달리|이후|바꾸|정정|금주|금일|차주|변경|수정|조정|대신|적용|시작량|확정|금지|제외|취소|보류|줄이|늘리|감량|증량|하기로|부터|기준으로|와\s*같|대로)/;
const quantity=/(?:\d+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:회(?!\s*[차째])|번(?!\s*째)|개(?!\s*월)|초|세트)|\d+\s*[×x*]\s*\d/i;
const suspension=/중단|중지|생략|제외|금지|보류|취소|(?:^|\s)하지\s*(?:마|말|않)|쉬기|쉰다|빼기/;
function namedMovement(text:string) {
  const compact=text.replace(/\s/g,'');
  // Short machine names can signal a restriction, never a verified start.
  return /레그프레스|체스트프레스/.test(compact) || CARDS.some(c=>c.kind==='resistance' &&
    (compact.includes(c.name.replace(/\s/g,'')) ||
      c.id.startsWith('machine-') && compact.includes(c.equipment.replace(/\s/g,''))));
}
// An omitted subject can refer to a linked start or the preceding record.
// Keep the fragment for review; never attach it to a guessed exercise.
function ellipticalChange(amount:string) {
  const tail=amount.trim().replace(/^(?:어제|오늘|내일|(?:이번|다음)(?:\s*(?:주차|회차|주|회))?|앞으로|이제|지금|금일|현재|금주|차주)(?:\s*부터)?(?:은|는|엔|에는|만|에)?\s*[:·]?\s*/,'');
  if (/^(?:지난\s*주|이전|지난번|전주)(?:와|과|랑|처럼)\s*(?:같이|동일하게|같게|그대로|동일|같은\s*(?:양|분량|횟수|휴식))?$/.test(tail)) return true;
  if (suspension.exec(tail)?.index===0) return true;
  const q=quantity.exec(tail);
  if (!q || q.index!==0) return false;
  const rest=tail.slice(q[0].length).trim();
  if (/^(?:씩|만|으로|로)?\s*(?:걷기|걷는다|걷습니다|방문|상담|예약|측정|출석|참석)(?:\s*(?:함|예정|완료))?$/.test(rest)) return false;
  return !rest || /^(?:로|으로|만|씩|까지|이내|미만|이하|이상|에서|유지|고정|줄|늘|변경|수정|조정|확정|반복|[，,·])/.test(rest);
}
function isObservation(text:string) {
  const completed=/수행했|수행함|(?:수행|실시)\s*완료|완료했|실시했/.test(text);
  const observed=past.test(text) || completed || /마쳤|기록함/.test(text);
  if (/(세트(?!\s*사이)|휴식).*\1(?!\s*사이)/.test(text)) return false;
  if (!observed || signal.test(text) || /(?:보다|에서).*(?:으로|로)\s*(?:$|바)/.test(text)) return false;
  return !current.test(completed ? text.replace(/^(?:오늘|이번\s*주)\s*/,'') : text);
}

type Line={field:MemoField;source:string};
export function memoText(member:Member,field:MemoField) {
  return field==='information'?member.information.value:member[field];
}

// Only a non-quantitative aside following a dose can be confirmed as context.
// Never provide a general "ignore" switch for a failed dosage or a restriction.
function possibleContext(text:string) {
  return !signal.test(text) && !doseHint.test(text) &&
    !/[0-9]|[회번개초]씩|(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:회|번(?!\s*째)|개|분|초)|(?:회차|첫날|날|주차|요일)만(?:\s*적용|$)|하지\s*마|늘리면\s*안|금지|제한|보류|중단|고정|예외|제외|상한|불가|불허|통증|않|미확인|적당|만큼|생략|한쪽|각각|좌우/.test(text) &&
    !namedMovement(text);
}

function readMemo(member:Member,field:MemoField,items:Agreement[],checks:Check[],negatives:Line[]) {
  const raw=memoText(member,field);
  let active=false, pending='', seenAmount=false, followsRecord=false;
  const linked=member.trainingProfile?.resistanceRecords?.some(r=>r.start);
  const unknown=(source:string,context=false)=>{
    const mark=member.memoContext?.[field];
    const reviewed=context && mark?.raw===raw && mark.lines.includes(source);
    const detail=reviewed?'실행량 합의가 아닌 참고 내용으로 확인했습니다.':context?
      '추가 합의나 제한이 있는지 원문을 확인하세요.':
      '기존 시작량을 그대로 적용할 수 없습니다. 과거 수행과 이번 지시를 구분하고, 확인한 정수 분량만 ‘이번 합의’ 형식으로 적어 주세요. 소수는 반올림하지 마세요.';
    checks.push({field,source,status:reviewed?'linked':'unknown',detail,context});
  };
  for (const fragment of raw.split(/\.(?!\d)|[。!！\r\n;；/／]/)) {
    const original=fragment.trim();
    if (!original || linkedChoiceLine(member,field,original)) continue;
    const prefix=original.match(heading)?.[0];
    const normalized=original.normalize('NFKC');
    const previousDose=followsRecord;
    followsRecord=false;
    if (!prefix && isObservation(normalized)) {
      followsRecord=namedMovement(normalized) && quantity.test(normalized);
      if (pending) unknown(pending);
      // End automatic list parsing, but keep checking later qualifications
      // against any current agreement already seen in this field.
      active=false;
      pending='';
      continue;
    }
    let source=original;
    if (prefix) {
      if (pending) unknown(pending);
      active=true;
      pending=original;
      seenAmount=false;
      source=original.slice(prefix.length).trim();
      if (!source || /^(?:해당 동작이 있는 )?(?:모든 회차에 적용|매회 적용)$/.test(source)) continue;
    }
    const text=source.normalize('NFKC');
    if (noDose.test(text) && (active || /합의|시작량/.test(original))) {
      negatives.push({field,source:original});
      pending='';
      continue;
    }
    if (!active) {
      const named=namedMovement(text);
      const dosage=/세트|\d\s*[×x*]\s*\d/i.test(text);
      // Frequencies are not repetitions. A movement with an unlabelled dose
      // or a change of reps and rest still needs review without a list heading.
      const amount=text.replace(/(?:매주|주당|일주일에?|주|하루|매일)\s*(?:\d+(?:\s*[~–-]\s*\d+)?|한|두|세|네|다섯|여섯|일곱)\s*(?:회|번)/g,'');
      const shorthand=quantity.test(amount) && (named || /(?:회|번|개).*\d+\s*초|휴식\s*(?:은|을|:)?\s*\d+\s*초/.test(amount));
      const change=current.test(text) && (named || dosage || /휴식|횟수|반복|확정|시작량|조정|변경/.test(text));
      const omitted=(previousDose || linked) && ellipticalChange(amount);
      const suspended=named && suspension.test(text);
      const qualifier=seenAmount && !possibleContext(amount);
      if (omitted || suspended || qualifier || shorthand || (signal.test(text) && (named || doseHint.test(text) || /(?:번|개)만|횟수/.test(text))) ||
          (dosage && (named || /휴식|세트\s*사이/.test(text))) ||
          (change && (quantity.test(amount) || /금지|취소|제외|보류|시작량|확정/.test(text)))) unknown(original);
      continue;
    }
    pending='';
    const item=readPart(field,source);
    if (item) { items.push(item); seenAmount=true; }
    else unknown(source,seenAmount && possibleContext(text));
  }
  if (pending) unknown(pending);
}

export function memoChecks(member:Member):Check[] {
  if (member.goal==='rehab' || member.rehab) return [];
  const items:Agreement[]=[], checks:Check[]=[], negatives:Line[]=[];
  for (const field of Object.keys(memoFields) as MemoField[]) readMemo(member,field,items,checks,negatives);
  if (items.length || member.trainingProfile?.resistanceRecords?.some(row=>row.start)) {
    for (const line of negatives) checks.push({...line,status:'conflict',detail:'합의 없음과 입력한 시작량이 함께 있습니다. 원문과 동작별 시작량을 다시 확인하세요.'});
  }
  const profile=member.trainingProfile;
  for (const agreement of items) {
    const {name,cardId,dose,quote:source}=agreement;
    const index=items.findIndex(a=>a.cardId===cardId);
    if (items[index]!==agreement) continue;
    const row=profile?.resistanceRecords?.find(r=>r.cardId===cardId);
    const conflict=items.find(a=>a.cardId===cardId && !sameAmount(a.dose,dose));
    const base={field:agreement.field,source,agreement};
    if (conflict) {
      checks.push({...base,other:conflict,status:'conflict',detail:name+' 합의가 서로 다릅니다. '+doseText(dose)+' / '+doseText(conflict.dose)+' · 원문을 다시 확인하세요.'});
      continue;
    }
    if (row?.start && sameAmount(row.start,dose) && !recordProblem(member,row)) {
      checks.push({...base,status:'linked',detail:name+' · 시작량과 일치'});
      continue;
    }
    const options=doseOptions(member,cardId);
    const option=row ? options.find(o=>o.key===row.equipmentKey) : options.length===1 ? options[0] : undefined;
    const candidate:ResistanceRecord={...(row??{cardId,equipmentKey:option?.key??'',agreementOnly:true,performedOn:'',source:'',
      observed:{sets:null,reps:null,restSeconds:null}}),start:dose};
    const issue=recordProblem(member,candidate);
    const detail=name+' · 메모 '+doseText(dose)+(row?.start?' / 입력 '+doseText(row.start):' · 시작량 연결 필요');
    checks.push({...base,status:row?.start?'conflict':'unknown',detail:detail+(issue?' · '+issue:''),
      candidate:issue || !option ? undefined : candidate,equipment:option?.label});
  }
  return checks;
}
