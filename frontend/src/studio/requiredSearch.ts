import { briefMinutes } from './impactTotals';
import { proposeAlternatives } from './plan/alternatives';
import { shortenSession, shorteningLimit } from './plan/shorten';
import { sessionTimingReady, totals } from './plan/timing';
import type { Alternative, AlternativeRequest, Member, Plan } from './plan/types';
import { weekForMove } from './plan/weekly';
import { priorityFacts } from './priorityAnswers';
import type { Requirement } from './priorityConflict';
import { validWeekdays } from './weekdays';

export type SearchChange={targetMinutes:number}|{targetFirstDate:string};
export type SearchAgain=(requirements:Requirement[],change?:SearchChange,preferred?:Requirement[])=>void;

// Freeze the thresholds confirmed in the original comparison. In particular,
// a new set of dates must not silently redefine “fewest moves”.
export function matchingOptions(member:Member,plan:Plan,options:Alternative[],requirements:Requirement[]){
  if(!requirements.length || !options.length)return options;
  const {rows}=priorityFacts(plan,options,member);
  return options.filter((_,i)=>requirements.every(({key,required})=>{
    const value=rows[i]?.score[key];
    if(value==null)return false;
    return key==='sets'||key==='aerobic'?Math.abs(value-required)<1e-9:value>=required-1e-9;
  }));
}

type Guide={text:string;changes:SearchChange[]};
export function requiredSearch(member:Member,plan:Plan,r:AlternativeRequest,required:Requirement[]):Guide{
  const unavailable=(text:string):Guide=>({text,changes:[]});
  const manual=member.rehab || member.goal==='rehab' || plan.goal==='rehab' ||
    plan.origin!=='generated' || !plan.sourceConfirmed;
  if(manual)return unavailable('원문과 담당자가 확인한 분량·일정을 먼저 대조하세요. 자동으로 다른 시간이나 날짜를 제안하지 않아요.');
  // Trial plans never become actionable cards. Search again with the current
  // body revision only when a person explicitly accepts a change.
  const matches=(patch:SearchChange)=>matchingOptions(member,plan,proposeAlternatives(member,plan,{...r,...patch}),required);
  if(r.objective==='shorten_session'){
    const session=plan.sessions.find(s=>s.id===r.sessionId);
    if(!session || !sessionTimingReady(session,member.rehab))return unavailable('회차의 운동 시간과 휴식을 먼저 확인하세요.');
    const current=totals([session]);
    const limit=shorteningLimit(member,current.minutes,r.targetMinutes);
    const floor=r.minAerobicMinutes??0;
    const sets=r.keepVolume==='sets'||required.some(c=>c.key==='sets');
    const aerobic=r.keepVolume==='aerobic'||required.some(c=>c.key==='aerobic')||floor>=current.aerobicMinutes;
    const info='현재 회차 '+briefMinutes(current.minutes)+(limit>0?' · 단축 목표 '+briefMinutes(limit)+' 이내':'')+
      (member.minutes?' · 회당 가능 시간 '+member.minutes+'분':'')+'.';
    if(sets && aerobic)return unavailable(info+' 세트 수와 유산소 시간을 모두 유지하면 이 방식으로는 단축할 수 없어요. 기존 회차 시간을 확보할 수 있는지 확인하거나 필수 조건을 다시 검토하세요.');
    const noTime=unavailable(info+' 필수 조건을 지키며 제안할 다른 목표 시간을 찾지 못했어요. 실제 가능한 시간을 직접 확인하세요.');
    if(!member.minutes || limit<=0 || limit>=current.minutes || floor<0 || floor>current.aerobicMinutes)return noTime;
    const trial=structuredClone(session);
    shortenSession(plan,trial,member,limit,floor,sets?'sets':aerobic?'aerobic':undefined);
    const minutes=Math.ceil(totals([trial]).minutes-1e-9);
    const patch={targetMinutes:minutes};
    if(minutes<=limit || minutes>=current.minutes || minutes>member.minutes || minutes>240 || !matches(patch).length)return noTime;
    return {text:info+` 목표만 ${minutes}분으로 바꾸면 다른 조건을 지키는 후보가 있어요. 실제로 시간이 더 있을 때만 선택하세요.`,changes:[patch]};
  }
  if(r.scope==='week' && r.week!=null){
    if(!validWeekdays(member.availableWeekdays))return unavailable('회원 정보에서 실제 운동 가능 요일을 먼저 확인하세요.');
    const first=weekForMove(plan,r.week).selected[0];
    const proposed=proposeAlternatives(member,plan,{...r,targetFirstDate:undefined});
    const rows=matchingOptions(member,plan,proposed,required);
    const dates=new Set(rows.map(o=>o.plan.sessions.find(s=>s.id===first?.id)?.date));
    const changes:SearchChange[]=[];
    for(const date of dates){
      if(!date || date===r.targetFirstDate)continue;
      const patch={targetFirstDate:date};
      if(matches(patch).length)changes.push(patch);
      if(changes.length===3)break;
    }
    if(!changes.length)return unavailable('이번 주의 가능 요일과 현재 이동 기준에서 첫 운동일만 바꿔 맞출 수 있는 일정을 찾지 못했어요. 앞뒤 회차와 가능한 요일을 확인하세요.');
    return {text:'첫 운동일만 바꿔 비교할 수 있어요. 이번 주 가능 요일과 기존 이동 기준을 지킨 날짜예요. 실제 일정과 앞뒤 회차의 간격을 확인하세요.',changes};
  }
  return unavailable('이 비교에서는 시간이나 첫 운동일을 바꿀 수 없어요. 교체할 장비 조건을 직접 확인하세요.');
}
