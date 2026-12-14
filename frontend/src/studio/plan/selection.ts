import { addDays } from '../dates';
import { activeChoices, forbidden, preference } from '../exerciseChoicesModel';
import { placeAt } from '../inventory';
import { matchesMovementRestriction } from '../resistanceDose';
import { restrictionIssue } from '../restrictionNotes';
import { sessionEnvironment } from '../sessionEquipment';
import { missingSettings } from '../tools';
import { CARDS, equipmentAvailable, machineCards } from './catalog';
import { selectionProblem } from './constraints';
import type { Card, Exercise, Goal, Member, Session, TrainingProfile } from './types';

export function usableResistance(env: Member, card: Pick<Card,'id'|'equipment'>) {
  return (!env.inventory || card.id !== 'wall-push' || env.equipment.includes('벽')) &&
    equipmentAvailable(env, card.equipment) && !missingSettings(card.equipment, env.tools).length;
}

// Check the current row, including hand edits, rather than its original ID.
export function representsCard(ex:Exercise,card:Card) {
  return ex.kind===card.kind && ex.equipment===card.equipment &&
    matchesMovementRestriction(ex.name,card,ex.equipment);
}
export const purposeKey=(purpose:string)=>purpose.normalize('NFKC').replace(/\s/g,'');

export function currentPurpose(ex:Exercise) {
  const card=CARDS.find(c=>representsCard(ex,c));
  return purposeKey(card?.purpose??ex.purpose);
}

export function samePurpose(ex:Exercise,card:Card) {
  return ex.kind===card.kind && currentPurpose(ex)===purposeKey(card.purpose);
}

// Describe only constraints visible in this session, including dated stock.
export function movementReasons(member:Member,session:Session) {
  const env=sessionEnvironment(member,session);
  const familiar=member.trainingProfile?.familiarResistanceIds??[];
  const rules=activeChoices(member,session.date);
  return CARDS.flatMap(card=>{
    const rule=rules.find(c=>c.cardId===card.id);
    if(!rule && !familiar.includes(card.id))return [];
    const selected=session.exercises.some(ex=>representsCard(ex,card));
    const reason=forbidden(member,session.date,card.id)?'제외·수행 불가':
      restrictionIssue(member,card)?'운동 제한 확인':
      !usableResistance(env,card)?(card.id==='wall-push'?'벽':card.equipment)+' 사용 조건 미충족':
      card.kind==='resistance' && member.trainingProfile?.familiarOnly && !familiar.includes(card.id)
        ? '확인한 동작만 사용' :
      rule?.kind==='avoid'?'덜 선호':rule?.kind==='prefer'?'선호':undefined;
    if(!reason)return [];
    const other=session.exercises.find(ex=>samePurpose(ex,card) && !representsCard(ex,card));
    const context=selected?'현재 포함':other?'같은 목적 · '+other.name:card.purpose+' 동작 미배치';
    return [card.name+' · '+reason+' / '+context];
  });
}

export function resistanceSelection(member: Member, session: Session) {
  const profile = member.trainingProfile;
  if (member.rehab || member.goal === 'rehab' || !profile?.familiarOnly) return;
  const problem = selectionProblem(member);
  const env = sessionEnvironment(member,session);
  const cards = CARDS.filter(card=>profile.familiarResistanceIds.includes(card.id));
  const available = cards.filter(card=>usableResistance(env,card) && !forbidden(member,session.date,card.id));
  const missing = cards.filter(card=>!available.includes(card)).map(card=>
    forbidden(member,session.date,card.id)?card.name+' (제외·수행 불가)':card.name+' ('+(card.id==='wall-push' ? '벽' : card.equipment)+')');
  const place = member.inventory && placeAt(member.inventory,session.placeId)?.name;
  return { available, missing, problem: problem || (!available.length
    ? [session.date,place,'사용할 수 있는 확인 동작이 없습니다.',missing.join(', '),
      '장비의 설정과 사용 기간, 회차 장소를 확인하세요.'].filter(Boolean).join(' · ') : undefined) };
}

// Keep a single movement per purpose. Counters belong to a schedule trial,
// so rejected dates or unavailable stock cannot consume a rotation.
export function chooseResistance(cards:Card[], counts:Map<string,number>, goal:Goal,
                          priority:(card:Card)=>number, recorded:(card:Card)=>boolean, preferenceFor:(card:Card)=>number, priorityIds:string[], index:number,
                          split:boolean, smallerHalf:boolean, capacity:number, alternatingPurpose?:string) {
  const count=(key:string)=>counts.get(key)??0;
  const scores=new Map(cards.map(c=>[c.id,priority(c)]));
  const score=(c:Card)=>scores.get(c.id)??0;
  const pending=(c:Card)=>Number(score(c)>=2);
  const due=(c:Card)=>Number(score(c)===3);
  const known=(c:Card)=>Number(priorityIds.includes(c.id));
  const usedThisWeek=(c:Card)=>Number((counts.get('last:'+c.purpose)??-1)>=index-index%7);
  const alternating=(c:Card)=>Number(c.purpose===alternatingPurpose);
  const previous=(c:Card)=>counts.get('last:'+c.purpose)===index-1;
  const byPurpose=new Map<string,Card>();
  for (const card of cards) {
    const other=byPurpose.get(card.purpose);
    if (!other || (due(card)-due(other) || pending(card)-pending(other) ||
        // A dislike matters before rotation but never overrides a chosen start.
        (preferenceFor(card) || preferenceFor(other) ? Number(score(card)>0)-Number(score(other)>0) : 0) ||
        preferenceFor(card)-preferenceFor(other) ||
        (goal==='strength'?0:count(other.id)-count(card.id)) ||
        score(card)-score(other) ||
        // Only break ties within a purpose. Preserve agreements and rotation.
        Number(recorded(card))-Number(recorded(other)) ||
        // After a dated exclusion, equal totals can hide a back-to-back repeat.
        (goal==='strength'?0:count('used:'+other.id)-count('used:'+card.id)))>0) byPurpose.set(card.purpose,card);
  }
  const options=[...byPurpose.values()];
  const fresh=options.filter(c=>!previous(c));
  // Prefer a split over repeating the same purpose under another name.
  // A sole available purpose must remain available, as must agreed starts.
  const repeated=options.length>0 && !fresh.length;
  const pool=repeated ? options : options.filter(c=>!previous(c) || pending(c));
  const size=split ? Math.max(1,smallerHalf ? Math.floor(options.length/2) : Math.ceil(options.length/2)) : 3;
  const slots=Math.min(capacity, Math.max(size,pool.filter(due).length));
  const ranked=pool.sort((a,b)=>due(b)-due(a) || pending(b)-pending(a) ||
    Number(previous(a))-Number(previous(b)) ||
    // The alternating lower-body slot may be unavailable on every other day.
    usedThisWeek(a)-usedThisWeek(b) || alternating(b)-alternating(a) || known(b)-known(a) || count(a.purpose)-count(b.purpose) || score(b)-score(a));
  const chosen=ranked.slice(0,slots);
  for(const card of chosen) {
    counts.set('last:'+card.purpose,index);
    counts.set('used:'+card.id,index+1);
    for(const key of [card.purpose,card.id]) counts.set(key,count(key)+1);
  }
  return chosen;
}

// With two separated visits, compare both lower-body orders before choosing
// exercises. Only swap if both new slots have a demonstrated, usable option.
export function hingeFirst(owner:Member,profile:TrainingProfile,start:string,offsets:number[]) {
  const book=owner.inventory;
  if(!book || offsets.length!==2 || offsets[1]-offsets[0]===1 || offsets[1]-offsets[0]===6)return false;
  const [first,second]=offsets.map((offset,i)=>{
    const date=addDays(start,offset);
    const env=sessionEnvironment(owner,{date,placeId:book.weekly[i]});
    const rank=(purpose:string)=>Math.max(0,...CARDS.filter(c=>c.purpose===purpose &&
      profile.familiarResistanceIds.includes(c.id) && usableResistance(env,c) &&
      !forbidden(owner,date,c.id) && !restrictionIssue(owner,c)).map(c=>1+preference(owner,date,c.id)));
    return {push:rank(machineCards.legPress.purpose),hinge:rank(machineCards.hipThrust.purpose)};
  });
  return first.hinge>0 && second.push>0 && first.hinge>=second.hinge && second.push>=first.push &&
    (first.hinge>second.hinge || second.push>first.push);
}
