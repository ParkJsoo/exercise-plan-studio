import { addDays, daysBetween } from '../dates';
import { matchesRecord, selectedRecords } from '../resistanceDose';
import { restrictionIssue } from '../restrictionNotes';
import { assignStock, sessionEnvironment } from '../sessionEquipment';
import { hasResponse, totalRepetitions } from '../trainingResponse';
import { makeExercise } from './catalog';
import { confirmedRecentSessions, confirmedResistanceDays } from './member';
import { resistanceSelection } from './selection';
import type { Member, Session } from './types';

// Limit only the exact agreed movement and setup. The original review still
// checks actual totals, including manual edits and impossible schedules.
export function responseRotation(member:Member,start:string,offsets:number[]) {
  const profile = member.trainingProfile;
  if (!profile?.familiarOnly || profile.familiarResistanceIds.length<2 || offsets.length<2 ||
      (confirmedRecentSessions(member)!==1 && confirmedResistanceDays(member)!==1)) return;
  const limits = new Map<string,number>();
  const rows = selectedRecords(member).filter(row=>{
    const gap = daysBetween(row.performedOn,member.recentWeekEnd!);
    if (!hasResponse(row) || !(gap>=0 && gap<7)) return false;
    const before = totalRepetitions([row.observed]), next = totalRepetitions([row.start!]);
    if (!before || !next || next>before || next*offsets.length<=before) return false;
    limits.set(row.cardId,Math.floor(before/next));
    return true;
  });
  if (!rows.length) return;

  const slots = offsets.map((offset,i)=>{
    const session:Session = {id:'',title:'',exercises:[],date:addDays(start,offset),placeId:member.inventory?.weekly[i]};
    const env = sessionEnvironment(member,session);
    const cards = (resistanceSelection(member,session)?.available??[]).filter(c=>{
      const row=rows.find(r=>r.cardId===c.id);
      const ex=assignStock(member,session,makeExercise(c.id,env.tools));
      // The fallback dose depends on the previous day and is checked when
      // the session is assembled. Other restrictions still apply here.
      if(!row?.start || !matchesRecord(row,session,ex))return !restrictionIssue(member,{...c,deferCeiling:true});
      const dose={...ex,...row.start};
      return !restrictionIssue(member,{...dose,sessionRows:[dose]});
    });
    const limited = cards.filter(c=>{
      const row = rows.find(r=>r.cardId===c.id);
      return row && matchesRecord(row,session,assignStock(member,session,makeExercise(c.id,env.tools)));
    }).map(c=>c.id);
    return {limited,mandatory:cards.length===limited.length};
  });

  // Cover days without a fallback first. Each unit represents one use of
  // a lift, so a later day can reclaim it by moving an earlier assignment.
  const uses = [...limits].flatMap(([id,n])=>Array.from({length:n},()=>({id,day:-1})));
  function cover(day:number,seen:Set<number>):boolean {
    for(const [i,use] of uses.entries()) {
      if (seen.has(i) || !slots[day].limited.includes(use.id)) continue;
      seen.add(i);
      if (use.day===-1 || cover(use.day,seen)) {
        use.day = day;
        return true;
      }
    }
    return false;
  }
  for(const [day,slot] of slots.entries()) {
    if (slot.mandatory && !cover(day,new Set())) return;
  }
  // A purpose or time split may skip an eligible agreement. Charge only
  // an actual binding, while reserving coverage for later mandatory days.
  return (day:number,id:string,sessions:Session[])=>{
    if (!slots[day].limited.includes(id)) return true;
    const used = sessions.slice(sessions.length-day).filter(s=>s.exercises.some(e=>e.startBinding?.cardId===id)).length;
    const reserved = uses.filter(use=>use.id===id && use.day>day).length;
    return used+reserved<limits.get(id)!;
  };
}
