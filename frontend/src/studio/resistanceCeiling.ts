import { exerciseAliases } from './exerciseNames';
import { CARDS } from './plan/catalog';
import type { Exercise } from './plan/types';
import { directedCards } from './rehabOrders';
import { sides } from './sideDose';

const compact=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
const movements=[
  ...CARDS.filter(c=>c.kind==='resistance').map(c=>({id:c.id,
    names:[...exerciseAliases(c),compact(c.name).replace(/^(맨몸|머신)/,'')]})),
  ...directedCards.map(c=>({id:c.id,names:[compact(c.name)]})),
];

// Only an explicit upper bound on a named movement. Never turn an observed
// amount, frequency, progression criterion or lower bound into an order.
export function resistanceCeiling(source:string) {
  if(!source.includes('세트')) return;
  const text=compact(source.normalize('NFKC').replace(/(\d)\s+(?=\d)/g,'$1?'));
  const parts=/^(.+?)(?:은|는|:)?(?:회차당|회당)?(세트당|한세트에|세트마다)?(최대|상한:?|≤|<)?(\d+)(세트|회)(이하|이내|까지(?:만)?|미만|만|(?:초과|이상)(?:는|은)?(?:금지|불가|불허))?(?:으로|로)?(제한)?(?:입니다|합니다)?[!]*$/.exec(text);
  if(!parts)return;
  const [,subject,perSet,prefix,amount,unit,suffix,limitWord]=parts;
  if ((!prefix && !suffix && !limitWord) || !!perSet!==(unit==='회') || !Number.isSafeInteger(Number(amount)))return;
  const targets=movements.filter(c=>c.names.includes(subject) || (subject==='스쿼트' && c.names.some(name=>name.endsWith('스쿼트'))));
  if(!targets.length)return;
  return {targets,subject,limit:Number(amount),sets:unit==='세트',
    strict:prefix==='<' || suffix==='미만' || !!suffix?.startsWith('이상')};
}
type Ceiling=NonNullable<ReturnType<typeof resistanceCeiling>>;
type Activity={quotedCeiling?:Ceiling;name:string;cardId?:string;sessionRows?:Exercise[];instructions?:string;alternative?:string};

export function matchesCeiling(rule:Ceiling,ex:Activity) {
  if(ex.quotedCeiling?.targets.some(other=>rule.targets.some(c=>c.id===other.id)))return true;
  const name=compact(ex.name);
  return name.includes(rule.subject) || rule.targets.some(c=>c.id===ex.cardId || c.names.includes(name));
}

export function ceilingIssue(rule:Ceiling,activity:Activity) {
  if(!matchesCeiling(rule,activity)) {
    if([activity.instructions,activity.alternative].some(text=>text && matchesCeiling(rule,{name:text})))
      return {status:'unknown' as const,detail:'안내에 언급한 동작의 분량과 상한을 대조하세요.'};
    return;
  }
  const quoted=activity.quotedCeiling;
  if(quoted) {
    // Independent bounds on sets and reps can coexist. Compare integer
    // limits in the same unit, including strict vs inclusive endpoints.
    if(quoted.sets!==rule.sets || quoted.limit-Number(quoted.strict)<=rule.limit-Number(rule.strict))return;
    return {status:'conflict' as const,detail:'안내에 더 높은 상한이 적혀 있습니다. 두 기록을 대조하세요.'};
  }
  // An action or suggestion without a structured dose needs confirmation.
  const rows=(activity.sessionRows??[]).filter(ex=>matchesCeiling(rule,ex)).flatMap<Pick<Exercise,'sets'|'reps'>|undefined>(ex=>
    ex.sideDose?sides(ex.sideDose).map(side=>ex.sideDose![side]):[ex]);
  const missing={status:'unknown' as const,detail:'상한과 비교할 실행량을 확인하세요.'};
  if(!rows.length)return missing;
  let actual=0;
  for(const row of rows) {
    const value=rule.sets?row?.sets:row?.reps;
    if(value==null || !Number.isSafeInteger(value) || value<1)return missing;
    actual=rule.sets?actual+value:Math.max(actual,value);
  }
  if(actual>rule.limit || (rule.strict && actual===rule.limit))
    return {status:'conflict' as const,detail:(rule.sets?'회차 합계 '+actual+'세트':'세트당 '+actual+'회')+
      ' · 기록된 상한과 충돌합니다. 원문과 지시량을 대조하세요.'};
}
