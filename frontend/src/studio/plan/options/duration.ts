import { secondsLabel } from '../../sideDose';
import { sideOf } from '../../sideMovement';
import { aerobicExtension } from '../aerobic';
import { trainingProfileIssues } from '../constraints';
import { editPlan } from '../edit';
import { factReady } from '../member';
import { draftPriority } from '../priority';
import { representsCard } from '../selection';
import { shorteningLimit, shortenSession } from '../shorten';
import { finitePositive, sessionMinutes, sessionTimeText, sessionTimingReady, totals } from '../timing';
import type { AlternativeRequest, Exercise, Session } from '../types';
import type { CandidateSearch } from './candidates';

export function extendAerobic(search: CandidateSearch, session: Session) {
  const {member, plan, request, push} = search;
  const extension=aerobicExtension(member,plan,session,request);
  if (typeof extension==='string') return;
  const {aerobic,minutes,limit,before}=extension;
  const next = editPlan(plan, draft => {
    const target = draft.sessions.find(item => item.id === session.id)!;
    target.exercises.find(item => item.id === aerobic.id)!.minutes = minutes;
  });
  const after = sessionMinutes(next.sessions.find(item => item.id === session.id)!);
  if (after <= limit) {
    const precise=extension.initial || session.exercises.some(sideOf);
    const elapsed=(value:number)=>secondsLabel(Math.round(value*60));
    const change=precise ? elapsed(before)+" → "+elapsed(after) : before+" → "+after+"분";
    const changed=extension.initial ? `${aerobic.name} ${elapsed(aerobic.minutes!)} → ${elapsed(minutes)} · 회차 예상 ${change} · 목표 일치` :
      `${aerobic.name} ${aerobic.minutes} → ${minutes}분 · 회차 예상 ${change} · 상한 ${limit}분까지 약 ${precise ? elapsed(limit-after) : (limit-after).toFixed(1)+"분"} 여유`;
    push("기존 유산소 시간 늘리기", changed,
      extension.initial ? "이 회차의 초기 분량만 조정합니다. 기존 진행 조건과 재확인일은 유지됩니다." :
        "추가 시간은 비교용입니다. 현재 활동·건강 조건과 늘린 분량을 실제로 수행할 수 있는지 확인하세요.", next);
  }
}

export function shortenOptions(search: CandidateSearch, session: Session) {
  const {member, plan, request, restricted, proposals, push} = search;
  const {minAerobicMinutes, targetMinutes: requestedMinutes} = request;
  if (!sessionTimingReady(session, member.rehab) || !plan.sourceConfirmed) return;
  if (!restricted && member.trainingProfile && factReady(member.information) && trainingProfileIssues(member.trainingProfile).length) return;
  const before = totals([session]);
  const limit = shorteningLimit(member,before.minutes,requestedMinutes);
  const floor = minAerobicMinutes ?? 0;
  if (!finitePositive(limit) || limit >= before.minutes || floor > before.aerobicMinutes + 1e-9) return;
  const compare = (keep: AlternativeRequest["keepVolume"], protect?:Exercise) => {
    const next = editPlan(plan, draft => {
      const target = draft.sessions.find(s => s.id === session.id)!;
      shortenSession(draft, target, member, limit, floor, keep, protect?.id);
      if (draft.origin === "imported") draft.sourceConfirmed = false;
    });
    const target = next.sessions.find(s => s.id === session.id)!;
    const after = totals([target]);
    if (after.minutes > limit || after.aerobicMinutes + 1e-9 < floor) return;
    const setsLost = before.sets - after.sets;
    const aerobicLost = before.aerobicMinutes - after.aerobicMinutes;
    if (!keep) {
      if (setsLost<=0 || aerobicLost<=1e-9) return;
      // Compare only feasible alternatives for this session. A mixed cut
      // must preserve more of at least one amount than each existing option.
      if (proposals.some(option=>{
        const other=totals(option.plan.sessions.filter(s=>s.id===session.id));
        return other.sets>=after.sets && other.aerobicMinutes+1e-9>=after.aerobicMinutes;
      })) return;
    }
    const title = protect ? protect.name+' 세트'+(before.aerobicMinutes?'와 유산소 시간':'')+' 유지'
      : keep === "sets" ? (before.sets ? "저항운동 세트 유지" : "유산소 시간 줄이기")
      : keep === "aerobic" ? (before.aerobicMinutes ? "유산소 시간 유지" : "저항운동 세트 줄이기")
      : "세트와 유산소 함께 조절";
    const change = session.exercises.some(sideOf) ? sessionTimeText(session) + " → " + sessionTimeText(target)
      : before.minutes.toFixed(1) + " → " + after.minutes.toFixed(1) + "분";
    const losses = [setsLost ? "저항운동 " + setsLost + "세트 감소" : "",
      aerobicLost ? "유산소 시간이 줄어듭니다" : ""].filter(Boolean).join(" · ");
    const reduced=protect ? session.exercises.flatMap((ex,i)=>{
      const now=target.exercises[i].sets;
      return ex.sets!=null && now!=null && now<ex.sets ? [ex.name+' '+ex.sets+' → '+now+'세트'] : [];
    }) : [];
    push(title, [`회차 예상 ${change} · 목표 ${limit}분 이하`, ...reduced].join(' · '), losses +
      ". 운동 효과와 추가 요청은 별도로 확인하세요." + (!next.sourceConfirmed ? " 적용 후 원문을 다시 대조하세요." : ""), next);
  };
  const {lead,priority}=plan.origin==='generated' && plan.goal===member.goal ? draftPriority(member) : {};
  const keepAerobic=()=>{
    const index=proposals.length;
    compare('aerobic');
    const regular=proposals[index]?.plan.sessions.find(s=>s.id===session.id);
    if(!regular || !lead) return;
    const lifts=session.exercises.filter(ex=>representsCard(ex,lead));
    const lift=lifts[0];
    // Only offer a distinct cut. Never claim to preserve a split movement.
    if(lifts.length!==1 || regular.exercises.find(ex=>ex.id===lift.id)?.sets===lift.sets) return;
    compare('aerobic',lift);
    if(proposals.length>index+1) proposals.splice(index,0,proposals.pop()!);
  };
  if(request.keepVolume==='sets') compare('sets');
  else if(request.keepVolume==='aerobic') keepAerobic();
  else {
    if(priority==='aerobic') keepAerobic();
    compare('sets');
    if(priority!=='aerobic') keepAerobic();
    compare(undefined);
  }
}
