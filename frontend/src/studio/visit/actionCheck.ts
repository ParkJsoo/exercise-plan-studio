import { seoulDate } from '../dates';
import { factReady } from '../plan/member';
import { secondsLabel } from '../sideDose';
import { unresolved } from '../tools';
import { inspectVisitSlots } from '../visitSlots';
import { actionTiming, exerciseRestrictions, exerciseTimeIssues, walkingCap } from './review';
import type { VisitDraft, VisitAction } from './types';

function duration(minutes:number){
  const seconds=minutes*60;
  if(seconds<1-1e-8)return '1초 미만';
  if(Math.abs(seconds-Math.round(seconds))<1e-8)return secondsLabel(Math.round(seconds));
  return Number(minutes.toFixed(6))+'분';
}

function checkRow(draft:VisitDraft,action:VisitAction,index:number,today:string){
  const {minutes,entry,location,timed,issues}=actionTiming(draft,action);
  const restrictions=exerciseRestrictions(draft,action,today);
  const timing=[...issues,...exerciseTimeIssues(draft,timed)];
  return {action,number:index+1,minutes,entry,restrictions,timing,
    missingSlot:unresolved(action.when)||unresolved(location)};
}
type Row=ReturnType<typeof checkRow>;

// The selected set is fixed. Each candidate is compared on its own against
// that set, never against other candidates or a fabricated weekly schedule.
export function actionCheck(draft:VisitDraft){
  const selected:Row[]=[], candidates:Row[]=[];
  const today=seoulDate();
  draft.actions.forEach((a,index)=>{
    if(a.kind!=='exercise')return;
    if(a.status==='selected')selected.push(checkRow(draft,a,index,today));
    if(a.status==='candidate')candidates.push(checkRow(draft,a,index,today));
  });
  if(!selected.length && !candidates.length)return null;
  const raw=draft.member.minutes;
  const available=raw!=null && Number.isFinite(raw) && raw>0?raw:null;
  const cap=walkingCap(draft);
  const aerobic=draft.member.trainingProfile?.maxAerobicMinutes;
  const {health,restrictions}=draft.member;
  const conflictFacts=[health,restrictions].some(f=>f.status==='conflict') ||
    (restrictions.status==='not_applicable' && !!restrictions.value.trim());
  const clinical=conflictFacts?'건강·제한 상충':
    !factReady(restrictions,true,today)?'운동 제한 미확인':
    !factReady(health,true,today)?'건강 상태 미확인':
    restrictions.status==='confirmed'?'운동 제한 기록 있음':'담당자 운동 제한 없음으로 기록';
  function compare(candidate?:Row){
    const all=candidate?[...selected,candidate]:selected;
    const own=candidate?[candidate]:selected;
    const entries=all.flatMap(r=>r.entry && !r.missingSlot?[r.entry]:[]);
    const {groups,findings}=inspectVisitSlots(draft,entries,cap,candidate?.action);
    const pending=all.some(r=>r.minutes==null || all.length>1 && r.missingSlot);
    const longest=Math.max(...own.map(r=>r.minutes??0),...groups.map(g=>g.total));
    const shortage=available!=null && longest>available+1e-9?longest-available:null;
    const issues=[...own.flatMap(r=>[...r.restrictions,...r.timing]),...findings];
    const conflict=conflictFacts || shortage!=null || issues.some(i=>i.status==='conflict');
    const multiple=candidate?groups.length>1:all.length>1 && !groups.some(g=>g.rows.length===all.length);
    const label=candidate ? (selected.length && groups.length?'후보 추가 시':'후보') : '선택';
    const time=pending&&!shortage?(all.length===1?'시간 입력 필요':'합산 대기'):
      (pending?'최소 ':multiple?'최장 ':groups.length?'합계 ':'')+duration(longest);
    return {
      label:label+' '+time+(shortage!=null?' · '+duration(shortage)+' 부족':''),
      minutes:pending?null:longest,shortage,
      state:conflict?'conflict':pending || available==null || issues.length?'unknown':'neutral',
      details:[
        ...own.map(r=>r.number+'번 '+(r.action.title || '운동')+' · '+(r.minutes==null?'시간 입력 필요':duration(r.minutes))),
        ...groups.map(g=>(g.days.length?g.days.join('·')+'요일 · ':'')+
          g.rows.map(row=>all.find(r=>r.action===row.action)!.number+'번').join(' + ')+' = '+duration(g.total)),
        ...(pending && all.length>1?['소요 시간과 시작 시점·장소를 모두 입력해야 합산할 수 있습니다.']:[]),
        ...new Set(issues.map(issue=>issue.detail)),
      ],
    };
  }
  const actual=selected.length?compare():null;
  const previews=candidates.map(compare);
  const checks=actual?[actual,...previews]:previews;
  const state=checks.some(c=>c.state==='conflict')?'conflict':checks.some(c=>c.state==='unknown')?'unknown':'neutral';
  const short=previews.filter(p=>p.shortage!=null).length;
  const text=[actual?.label,previews.length===1?previews[0].label:short?'후보 '+short+'개 시간 부족':
    previews.length?'후보 '+previews.length+'개 별도 비교':'',
    available==null?'가능 시간 미확인':'가능 '+duration(available),
    conflictFacts?clinical:state==='conflict'?'시간·제한 충돌':state==='unknown'?'시간·제한 확인 필요':'시간·제한 대조'];
  const limits=[clinical,Number.isFinite(cap)?'걷기 상한 '+duration(cap):'',
    aerobic!=null && Number.isFinite(aerobic) && aerobic>0 && aerobic<=240 && factReady(draft.member.information,false,today)
      ?'유산소 상한 '+duration(aerobic):''];
  return {actual,previews,state,summary:text.filter(Boolean).join(' · '),limits:limits.filter(Boolean).join(' · ')};
}
