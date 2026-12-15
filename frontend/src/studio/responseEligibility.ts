import { addDays, validDate } from './dates';
import { forbidden } from './exerciseChoicesModel';
import { availability, placeAt, placeIssue } from './inventory';
import { CARDS } from './plan/catalog';
import { factReady } from './plan/member';
import type { Member, Plan } from './plan/types';
import { doseOptions, type ResistanceRecord } from './resistanceDose';
import { restrictionIssue } from './restrictionNotes';
import { draftPatterns, validWeekdays } from './weekdays';

// Keep the original place, item and settings in the recorded equipment key.
function optionsAt(member:Member,cardId:string,date:string,slot:number) {
  if (forbidden(member,date,cardId)) return [];
  const book = member.inventory;
  if (!book) return doseOptions(member,cardId);
  const place = placeAt(book,book.weekly[slot]);
  if (!place || placeIssue(book,place)) return [];
  const items = place.items.filter(i=>!availability(i,{date},cardId).length);
  return doseOptions({...member,inventory:{...book,places:[{...place,items}]}},cardId);
}

// Preview only. A manual or edited plan has real slots to inspect instead.
export function responseEligibility(member:Member,row:ResistanceRecord,days:number,period?:Pick<Plan,'startDate'|'weeks'>) {
  const cardId = row.cardId;
  const card = CARDS.find(c=>c.id===cardId);
  if (!card) return '수행한 동작을 확인하세요.';
  const issue = restrictionIssue(member,{...card,cardId});
  if (issue) return issue.detail;
  if (!factReady(member.health,true) || !factReady(member.restrictions,true))
    return '현재 증상·건강 확인과 운동 제한의 상태, 출처, 확인일을 먼저 대조하세요.';
  const excluded = member.exerciseChoices?.some(c=>c.kind==='exclude' || c.kind==='unable');
  const restricted = member.trainingProfile?.familiarOnly;
  const others = restricted ? CARDS.filter(c=>c.id!==cardId && member.trainingProfile!.familiarResistanceIds.includes(c.id) &&
    !restrictionIssue(member,{...c,cardId:c.id})) : [];
  if (!excluded && !member.inventory) {
    if (!restricted) return;
    const usable = others.filter(c=>doseOptions(member,c.id).length);
    return {requiredSlots:usable.length ? 0 : days, singlePurpose:usable.every(c=>c.purpose===card.purpose)};
  }
  const unavailable = card.name+' · 제외·수행 불가 기간, 가능한 요일과 회차별 장비를 확인하세요.';
  if (forbidden(member,'',cardId)) return unavailable;
  if (!period || !validDate(period.startDate) || !Number.isInteger(period.weeks) || period.weeks<1 || period.weeks>8)
    return '제외 기간과 장비를 대조할 계획 시작일과 주 수를 확인하세요.';
  const available = member.availableWeekdays;
  if ((available && !validWeekdays(available)) || !Number.isInteger(days) || days<1 || days>7)
    return '가능한 요일과 희망 횟수를 확인하세요.';
  const {patterns,tryOtherDates} = draftPatterns(member,period.startDate,period.weeks,days);
  let possible = false, adjacent = false, previous = -2, requiredSlots = 0;
  for(let week=0;week<period.weeks;week++) {
    let minimum = Infinity, earliestEnd = Infinity;
    for(const offsets of tryOtherDates ? patterns : patterns.slice(0,1)) {
      let last = previous, spaced = true, match = false, required = 0;
      const fits = offsets.every((offset,slot)=>{
        const index = 7*week+offset;
        const date = addDays(period.startDate,index);
        const options = optionsAt(member,cardId,date,slot);
        const alternatives = others.filter(c=>optionsAt(member,c.id,date,slot).length);
        if (restricted && !options.length && !alternatives.length) return false;
        const same = options.some(o=>o.key===row.equipmentKey);
        match ||= same;
        if (same && !alternatives.length) required++;
        if (alternatives.some(c=>c.purpose!==card.purpose)) last = -2;
        else {
          if (index===last+1) spaced = false;
          last = index;
        }
        return true;
      });
      if (!fits) continue;
      possible ||= match;
      minimum = Math.min(minimum,required);
      // The earliest final use leaves the most room in the following week.
      if (spaced) earliestEnd = Math.min(last,earliestEnd);
    }
    if (!Number.isFinite(minimum)) return unavailable+' '+(week+1)+'주차에 주 '+days+'회를 배치하기 어렵습니다.';
    if (!Number.isFinite(earliestEnd)) adjacent = true;
    // Use the week with the most unavoidable matches, even after trying
    // all its legal weekdays. Actual review still counts the real slots.
    requiredSlots = Math.max(requiredSlots,minimum);
    previous = earliestEnd;
  }
  if (!possible) return unavailable;
  if (restricted) return {adjacent,requiredSlots};
}
