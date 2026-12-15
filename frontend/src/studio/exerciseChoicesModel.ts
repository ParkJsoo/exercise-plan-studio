import { validDate } from './dates';
import { domeMentions } from './facility';
import { CARDS } from './plan/catalog';
import type { Card, Exercise, Member } from './plan/types';

const fields=['information','activity','experience'] as const;
type Field=typeof fields[number];
type Origin={field:Field;raw:string;quote:string};
export type ExerciseChoice={
  cardId:string; kind:'prefer'|'avoid'|'exclude'|'unable';
  from:string;to:string;memo?:Origin;
};
type Prompt={memo:Origin;cardId:string;kind:ExerciseChoice['kind'];timed:boolean;medical:boolean};
const compact=(s:string)=>domeMentions(s.normalize('NFKC').toLowerCase().replace(/[\s·_()\[\]–-]/g,''));
export function exerciseAliases(c:Card) {
  const names=[compact(c.name)];
  if(c.id.startsWith('machine-'))names.push(compact(c.equipment));
  if(['machine-leg-press','machine-chest-press'].includes(c.id))names.push(compact(c.name).slice(2));
  if(c.id==='cycle')names.push('자전거','사이클');
  if(c.id==='push-up')names.push('푸시업','팔굽혀펴기');
  if(c.id==='chair-squat')names.push('의자스쿼트');
  return names;
}
// Exact aliases may veto a swap, never authorize carrying over a dose.
export function matchesChoiceName(name:string,card:Card) {
  return exerciseAliases(card).includes(compact(name));
}
function subjects(s:string) {
  return CARDS.filter(c=>(c.kind==='resistance'||c.kind==='aerobic') && exerciseAliases(c).some(a=>s.includes(a)));
}
const physical=/통증|아파|아프|아픔|부상|질환|손상|수술|재활|의사|의료|의학|진단|금기|어깨|무릎|허리|증상|불편|저림|치료/;
const timed=/이번만|이번엔|이번주|다음주|금주|한주|주차|당분간|오늘|내일|모레|첫날|첫주|이번달|저번주|지난주|주말|이번회|다음회|요일|부터|까지|동안|일간|\d+[월일주회]|\d{4}/;
// Catch requests before trying to infer a particular exercise or duration.
// A broad negative may require clarification even when no card is recognised.
const refusal=/제외|할수없|수행불가|쉬겠|쉬어|쉬기|쉼|쉽니다|생략|빼[주줘고면는자기달세]|뺄|싫|기피|꺼려|(?<!분동|초동|시간동|일동|주동|개월동)안[하함합할했해될돼되됩넣쓰씀쓸사용]|못[하함할했해합쓰씀쓸]|지않|지말|지마|말고|대신|거부|피하|피할|피해|제거|넣지|건너뛰|쉬고싶|패스|생략|스킵|미실시/;
const limited=(s:string)=>/제한(?!없|이없|사항없|사항이없|해제|하지않|아님)/.test(s) && !/^(?:걷기|자전거|고정식자전거|유산소)(?:는|은)?(?:최대)?\d+분(?:으로|이내로)?제한$/.test(s);
// Exclude only the local rest cue. A separate refusal in the same sentence still applies.
export function withoutRoutineRest(text:string) {
  return text.replace(/(?:세트사이(?:에|에는)?|사이에|중간에|\d+(?:분|초)(?:간|만|씩만?)?|(?:운동|세트|스쿼트|걷기|보행|산책|자전거)(?:후|뒤)|(?:불편|아프|증상이있|통증이있)(?:하면|면|으면)|숨(?:을)?(?:깊게|편하게|천천히)?(?:내|들이)?)(?:잠시|즉시)?쉬기(?!로)/g,'');
}
const decline=(s:string)=>limited(s) || refusal.test(withoutRoutineRest(s)
  .replace(/(?:악화되|심해지|증가하)지(?:는)?않(?:았)?(?:음|습니다)/g,'')
  .replace(/(?:금지|보류|중단)(?:하|되)지않(?:았)?(?:음|습니다)/g,''));
const cue=/선호|좋아해|좋아함|비선호|별로|하고싶|원해|원함/;
const medicalRefusal=/불가|금지|보류|중지/;
const amount=/세트|\d+\s*(?:회(?!차)|개|분|초|kg|[×x])|반복|시작량|휴식|증량|감량|부하|중량/;
const fragments=/[。!！\r\n;；]|\.(?!\d)/;
const value=(m:Member,f:Field)=>f==='information'?m.information.value:m[f];
// A standalone rest interval or instruction to keep an exercise is not a refusal.
// Do not exempt adjacent clauses or turn an omission request into permission.
export const keepActivity=(s:string)=>/^(?:걷기|산책|보행|(?:실내|고정식)?자전거|사이클|(?:맨몸)?스쿼트)(?:은|는|을|를)?(?:생략(?:하지(?:마세요|말아주세요|않음|않습니다|않기)|할필요(?:가)?없(?:음|습니다))|(?:후|뒤)\d+(?:분|초)(?:간)?(?:쉬세요|쉽니다|쉬어주세요))$/.test(s);

export function onlyHistoryOrRelease(text:string) {
  const s=compact(text);
  if(!/제외|빼지|안함|안했/.test(s))return false;
  // Only an entire, single-subject history or negated omission is exempt.
  // Use the same short names as the restriction checker, without resolving
  // ambiguous names into a specific exercise choice.
  const names=['보행','산책',...CARDS.flatMap(c=>[...exerciseAliases(c),compact(c.name).replace(/^(머신|맨몸|고정식)/,'')])];
  return names.some(name=>{
    if(!name || !s.includes(name))return false;
    const text=s.replace(name,'#');
    return /^(?:지난주|저번주|과거|이전|예전|어제)(?:에는|에|는)?#(?:는|은|를|을)?(?:안함|안했음|안했습니다|제외했음|제외했다)$/.test(text) ||
      /^#(?:는|은|를|을)?(?:제외하지(?:마세요|말고유지|않음|않습니다)|빼지마세요)$/.test(text);
  });
}
function prompts(m:Member):Prompt[] {
  const result:Prompt[]=[];
  for(const field of fields) {
    const raw=value(m,field);
    for(const part of raw.split(fragments)) {
      const quote=part.trim(),s=compact(quote);
      if(!s || (!decline(s) && !cue.test(s)))continue;
      if(limited(s) && !subjects(s).length && !refusal.test(s))continue;
      const cards=subjects(s);
      if(!cards.length && !/제외|빼주|빼줘|원치않|안함|하지않|못합|비선호|말고|대신|넣지|피해주세요|운동|프레스|스쿼트|로우|밀기/.test(s))continue;
      // A quantity or a change to a dose must still go through the dose checker.
      if(amount.test(s) && !decline(s))continue;
      if(!cards.length && /(?:최근|지난주|과거)(?:에|에는)?(?:근력)?운동(?:을)?하지않았(?:음|습니다)(?:을확인)?$/.test(s) && !/제외|빼|금지/.test(s))continue;
      if(!cards.length && /^(?:이전에?|지난주|과거)헬스장이용안함$/.test(s))continue;
      if(!cards.length && (/^(?:(?:지난주|저번주|어제|최근)(?:에는|에|는)?)?(?:근력운동|운동경험|운동|운동을|흡연및음주|음주|흡연|기구는상관)(?:하지않음|안함)$/.test(s)))continue;
      const negative=/제외해제|제외안|제외하지|빼지|싫지|안하는건아|안하는것은아|제외아|제외가아|지않는건아/.test(s);
      const past=/지난주|저번주|과거|이전|예전|어제/.test(s);
      if(onlyHistoryOrRelease(s))continue;
      const medical=limited(s)||physical.test(compact(raw).replace(/(?:어깨|허리|무릎)?(?:통증|증상)(?:이|은|는)?없(?:음|습니다)/g,''))||medicalRefusal.test(s.replace(/수행불가/g,''));
      const soft=/덜선호|비선호|별로|싫어|기피/;
      const mixed=soft.test(s) && decline(s.replace(/덜선호|비선호|별로|싫어|기피/g,''));
      const kind=soft.test(s) && !mixed?'avoid':
        /못하|못함|못합|할수없|수행불가/.test(s)?'unable':refusal.test(s)?'exclude':'prefer';
      const unclear=mixed || negative || past || /안됩|안돼|안되|안될|어려|불편/.test(s) || (refusal.test(s) && cue.test(s) && !/비선호|하고싶지않/.test(s)) || /[?？]|대신|말고|여부|일지도|조건|경우|하면|인데|일단보류/.test(s) ||
        amount.test(s);
      // A cue only opens a question. It never signs a constraint on its own.
      result.push({memo:{field,raw,quote},cardId:!unclear && cards.length===1?cards[0].id:'',
        kind,timed:timed.test(s),medical});
    }
  }
  return result;
}
function binds(c:ExerciseChoice,p:Prompt) {
  return !p.medical && !!p.cardId && c.cardId===p.cardId && c.kind===p.kind &&
    c.memo?.field===p.memo.field && c.memo.raw===p.memo.raw && c.memo.quote===p.memo.quote &&
    (!p.timed || !!c.from && !!c.to);
}
export function choicePrompts(m:Member) {
  return prompts(m).filter(p=>!m.exerciseChoices?.some(c=>binds(c,p)));
}
export function linkedChoiceLine(m:Member,field:Field,quote:string) {
  return onlyHistoryOrRelease(compact(quote)) || !!m.exerciseChoices?.some(c=>c.memo?.field===field && c.memo.raw===value(m,field) &&
    c.memo.quote===quote && !amount.test(compact(quote)));
}
// Leave an explicit second activity to the per-exercise restriction check.
// Free-form requests still require a separate confirmation.
const separateOmission=/^(?:걷기|산책|보행|(?:실내|고정식)?자전거|사이클)(?:은|는)?(?:허용|가능)(?:하되|하지만|하나)(?:걷기|산책|보행|(?:실내|고정식)?자전거|사이클)(?:은|는)?생략$/;
// A direct prohibition with one explicit subject is checked by restrictionIssue.
const directBan=/^(?:(?:걷기|산책|보행|(?:실내|고정식)?자전거|사이클)(?:은|는|을|를)?(?:이용|사용)?(?:해도되지만|(?:허락|허용|가능)(?:하되|하지만|하나))|걸어도되지만|다만|단,?)?(?:걷기|산책|보행|(?:실내|고정식)?자전거|사이클)(?:은|는|을|를)?(?:이용|사용|실시)?하지(?:마십시오|마세요|말것)$/;
// These complete, single-subject orders are checked per activity. A more
// complex refusal still needs the usual explicit confirmation.
const scopedHold=/^(?:걷기|산책|보행|(?:실내|고정식)?자전거|사이클)(?:은|는|을|를)?(?:아직|당분간)?(?:(?:허가|허락|허용|승인)(?:를|을|이|가)?(?:(?:받|되)지(?:않았|못했|못)(?:음|습니다|어요|함)|필요하지않(?:음|습니다))|쉬어야(?:합니다)?|타지않기)$/;
export function choiceProblem(m:Member):string|undefined {
  const choices=m.exerciseChoices??[];
  for(const fact of [m.health,m.restrictions]) {
    const request=fact.value.split(fragments).find(part=>{
      const sentence=part.normalize('NFKC').replace(/\s/g,'');
      const text=compact(part);
      return !scopedHold.test(sentence) && !directBan.test(sentence) && !separateOmission.test(text) &&
        !keepActivity(text) && decline(text) && subjects(text).length && !onlyHistoryOrRelease(part);
    });
    if(request) return '건강·운동 제한에 적힌 요청 “'+request.trim()+'”을 확인하고 금지 운동과 허용 범위를 명확히 기록하세요.';
  }
  const all=prompts(m);
  const pending=all.find(p=>!choices.some(c=>binds(c,p)));
  if(pending)return '메모 “'+pending.memo.quote+'” · '+(pending.medical?'건강·운동 제한과 허용 범위를 먼저 대조하세요.':
    !pending.cardId?'운동과 적용 조건을 한 문장씩 나누어 확인하세요.':pending.timed?'운동 요청의 실제 적용 날짜를 확인하세요.':'운동 선호와 제외에서 회원 요청을 확인하세요.');
  for(const c of choices) {
    const name=CARDS.find(card=>card.id===c.cardId && ['resistance','aerobic'].includes(card.kind))?.name;
    if(!name || !['prefer','avoid','exclude','unable'].includes(c.kind))return '운동 조건의 동작과 종류를 확인하세요.';
    if(c.memo && !all.some(p=>binds(c,p)))return name+' · 연결된 원문이 바뀌었습니다. 이전 연결을 해제하고 원문과 다시 대조하세요.';
    if((c.from || c.to) && (!validDate(c.from) || !validDate(c.to) || c.from>c.to))return name+' · 적용 시작일과 종료일을 확인하세요.';
    if(choices.some(o=>o!==c && o.cardId===c.cardId && o.kind!==c.kind &&
      (!o.from || !c.from || o.from<=c.to && o.to>=c.from) && (o.kind==='prefer'||c.kind==='prefer')))
      return name+' · 같은 기간에 선호와 반대 조건이 겹칩니다. 적용 날짜를 대조하세요.';
  }
  return undefined;
}
export function activeChoices(m:Member,date:string) {
  return (m.exerciseChoices??[]).filter(c=>!c.from || (date>=c.from && date<=c.to));
}
export function forbidden(m:Member,date:string,id:string) {
  return activeChoices(m,date).some(c=>c.cardId===id && (c.kind==='exclude'||c.kind==='unable'));
}
export function preference(m:Member,date:string,id:string) {
  const rules=activeChoices(m,date).filter(c=>c.cardId===id);
  return rules.some(c=>c.kind==='prefer')?1:rules.some(c=>c.kind==='avoid')?-1:0;
}
export function positiveMention(card:Card,text:string,allowFacts=false) {
  return text.split(fragments).some(part=>{
    const s=compact(part);
    const names=exerciseAliases(card);
    const nonAction=/^(?:은|는|를|을)?(?:(?:제외|금지|보류|중지|중단)(?:합니다|입니다|함)?|수행불가|하지마세요|하지않(?:음|습니다)|하지말것)$/;
    if(names.some(a=>s.startsWith(a) && nonAction.test(s.slice(a.length))))return false;
    if(allowFacts && names.some(name=>{
      const phrase=s.replace(name,'#');
      return /^(?:지난주|어제|기존|과거|이전)#(?:를|을)?(?:[0-9]+(?:회|세트|분))*?(?:수행|수행함|했음|했습니다|기록)$/.test(phrase) ||
        /^#(?:은|는|를|을)?(?:수행)?(?:가능여부|여부|가능한지|해도될까요|해도되나요|가능한가요|가능할까요)(?:를?확인(?:하세요|합니다)?)?[?？]?$/.test(phrase);
    }))return false;
    return names.some(a=>s.includes(a));
  });
}
export function writtenChoiceIssue(m:Member,date:string,...texts:string[]) {
  for(const c of activeChoices(m,date)){
    if(c.kind!=='exclude' && c.kind!=='unable')continue;
    const card=CARDS.find(card=>card.id===c.cardId);
    if(card && texts.some(t=>positiveMention(card,t)))return card.name+' · 제외 기간의 실행 지시에 등장합니다. 원문을 대조하세요.';
  }
}
export function choiceIssue(m:Member,date:string,ex:Pick<Exercise,'cardId'|'name'|'equipment'|'instructions'> &
    Partial<Pick<Exercise,'load'|'adjustment'|'intensity'|'purpose'>>) {
  for(const c of activeChoices(m,date)){
    if(c.kind!=='exclude' && c.kind!=='unable')continue;
    const card=CARDS.find(card=>card.id===c.cardId);
    if(!card)continue;
    const original=CARDS.find(c=>c.id===ex.cardId);
    const named=original?.name!==ex.name && exerciseAliases(card).some(a=>compact(ex.name).includes(a));
    const instructions=[original?.instructions===ex.instructions?'':ex.instructions,ex.load,ex.adjustment,ex.intensity,ex.purpose];
    if(instructions.some(t=>t && positiveMention(card,t)))return card.name+' · 제외 기간의 실행 지시를 대조하세요.';
    if(c.cardId===ex.cardId || named || (card.id.startsWith('machine-') && compact(ex.equipment)===compact(card.equipment)))
      return card.name+' · '+(c.kind==='unable'?'수행 불가':'회원 제외 요청')+' ('+(c.from?c.from+' ~ '+c.to:'기간 전체')+')';
  }
}
