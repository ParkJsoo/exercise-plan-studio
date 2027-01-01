import { useEffect, useLayoutEffect, useMemo, useReducer } from 'react';
import { applicable } from './repeatConditions';
import type { Requirement } from './priorityConflict';
import { matchingOptions, type SearchAgain } from './requiredSearch';
import type { ChatChange } from './planChange';
import { editionState } from './plan/evidence';
import { comparisonGoal, comparisonReducer } from './comparisonState';
import { sessionEnvironment } from './sessionEquipment';
import { aerobicConfirmation, differentStart, compareAlternatives, proposeAlternatives, daysBetween,
  sessionMinutes, sessionTimingReady, type Member, type Plan, type AlternativeRequest, type Session, type Exercise } from './model';

export function useComparison(member:Member,plan:Plan|null,bodyRevision:number,goalLabel:string,setError:(value:string)=>void,today:string) {
  const [state,dispatch]=useReducer(comparisonReducer,null);
  const chatDay=state?.chatDay;
  const changedDay=!!chatDay && chatDay!==today;
  const edition=editionState(today);
  useLayoutEffect(()=>dispatch({type:'invalidate'}),[edition,changedDay]);
  const alternativeRequest=state?.request;
  const manual=!!state?.manual;
  const raw=state?.results?.options??null;
  const required=state?.required;
  const alternatives=useMemo(()=>required && raw && plan?matchingOptions(member,plan,raw,required):raw,
    [raw,required,member,plan]);
  const spacing=required?undefined:state?.results?.spacing;
  const alternativeSession = plan?.sessions.find(session => session.id === alternativeRequest?.sessionId);
  const canCompareStart=plan?.sourceConfirmed && alternativeSession?.exercises.some(ex=>
    ex.id===alternativeRequest?.exerciseId && differentStart(member,alternativeSession,ex));
  const needsSessionTiming = (alternativeRequest?.objective === 'shorten_session' || alternativeRequest?.objective === 'extend_aerobic') &&
    (!alternativeSession || !sessionTimingReady(alternativeSession,member.rehab));
  const needsNewEquipment=alternativeRequest?.objective==='replace_exercise' && alternativeRequest.reason.trim()==='장비 변경' &&
    (!alternativeRequest.targetEquipment || alternativeRequest.targetEquipment===alternativeSession?.exercises.find(ex=>ex.id===alternativeRequest.exerciseId)?.equipment);
  const ready=!changedDay && !manual && !needsNewEquipment && !!alternativeRequest && !needsSessionTiming && !!alternativeRequest.reason.trim() && !!alternativeRequest.goal.trim() &&
    (alternativeRequest.objective!=='extend_aerobic' || !!alternativeRequest.maxAddedAerobicMinutes);
  const confirmation=ready && plan && alternativeRequest?.objective==='extend_aerobic'
    ? aerobicConfirmation(member,plan,alternativeRequest) : undefined;
  const spacingGoal=alternativeRequest?.objective==='reschedule_week' && !state?.editedGoal
    ? comparisonGoal(goalLabel,'redistribute_week') : undefined;
  useEffect(()=>{
    if (!ready || !alternativeRequest || !plan || alternatives!==null) return;
    const timer=window.setTimeout(()=>{
      try { dispatch({type:'results',request:alternativeRequest,results:compareAlternatives(member,plan,alternativeRequest,bodyRevision,spacingGoal)}); }
      catch { setError('비교 결과를 불러오지 못했습니다. 조건을 확인한 뒤 대안 찾기를 다시 눌러 주세요.'); }
    },300);
    return ()=>window.clearTimeout(timer);
  },[ready,alternativeRequest,plan,alternatives,member,bodyRevision,spacingGoal,setError]);
  function start(input: AlternativeRequest['scope']|ChatChange, session: Session, exercise?: Exercise, useStart=false, extend=false, fitLimit=false) {
    if (!plan) return;
    const change=typeof input==='object'?input:undefined;
    const scope=typeof input==='string'?input:input.scope;
    if (change) {
      if(state || !plan.sessions.includes(session))return;
      if(change.scope==='exercise')exercise=session.exercises.find(e=>e.id===change.exerciseId);
      extend=change.objective==='extend_aerobic';
    }

    if (useStart) {
      const request:AlternativeRequest={scope,sessionId:session.id,exerciseId:exercise?.id,
        reason:'선택한 시작량 반영',goal:goalLabel,objective:'use_start'};
      dispatch({type:'open',request,results:{options:proposeAlternatives(member,plan,request,bodyRevision)}});
      return '.alternative-results';
    }
    const equipment=new Set(['맨몸',...sessionEnvironment(member,session).equipment]);
    const objective=scope==='exercise'?'replace_exercise':scope==='week'?'reschedule_week':extend?'extend_aerobic':'shorten_session';
    const strength=session.exercises.filter(ex=>ex.kind==='resistance');
    const fixed=objective==='shorten_session' && strength.length>0 && strength.every(ex=>ex.startBinding)
      && session.exercises.some(ex=>ex.kind==='aerobic');
    const keepVolume=fixed?'sets':undefined;
    const request:AlternativeRequest={
      scope, sessionId:session.id, exerciseId:exercise?.id, week:Math.floor(daysBetween(plan.startDate,session.date)/7),
      reason:fitLimit?'운동 시간 부족':'',goal:comparisonGoal(goalLabel,objective,keepVolume),objective,keepVolume,
      ...(scope==='exercise' && equipment.size===1 && !member.rehab && member.goal!=='rehab' ? {targetEquipment:'맨몸'} : {}),
      ...(scope==='session' && sessionTimingReady(session,member.rehab)
        ? {targetMinutes:extend || fitLimit ? member.minutes??undefined : Math.max(1, Math.floor(sessionMinutes(session)*0.75))} : {}),
    };
    if(change){
      request.reason=change.scope==='week'?'주간 일정 변경 요청':change.scope==='exercise'?'운동 교체 요청':
        change.objective==='shorten_session'?'회차 시간 단축 요청':'유산소 시간 추가 요청';
      if(change.objective==='shorten_session')request.targetMinutes=change.targetMinutes;
      if(change.objective==='extend_aerobic')request.maxAddedAerobicMinutes=change.maxAddedAerobicMinutes;
      const repeat=applicable(change.repeat,change.objective)?change.repeat:undefined;
      if(change.objective==='shorten_session' && repeat?.floor)request.minAerobicMinutes=repeat.floor;
      const required=repeat?.required.length?repeat.required:undefined;
      const spacingGoal=scope==='week'?comparisonGoal(goalLabel,'redistribute_week'):undefined;
      const results=compareAlternatives(member,plan,request,bodyRevision,spacingGoal);
      dispatch({type:'open',request,results,chatDay:today,required,
        note:required?{preferred:[],targetMinutes:request.targetMinutes}:undefined});
      return '.alternative-results';
    }
    const results=fitLimit?proposeAlternatives(member,plan,request,bodyRevision):null;
    dispatch({type:'open',request,results:results ? {options:results} : undefined});
    return results?'.alternative-results':'.alternative-panel';
  }
  function updateAlternative(patch: Partial<AlternativeRequest>) {
    dispatch({type:'edit',patch,goalLabel});
  }
  function selectAlternativeObjective(objective: AlternativeRequest['objective']) {
    if (objective==='manual' || (manual && objective===alternativeRequest?.objective)) {
      dispatch({type:'manual',active:objective==='manual'});
      return;
    }
    const targetMinutes = objective === 'extend_aerobic' ? member.minutes ?? undefined
      : objective === 'shorten_session' && alternativeSession && sessionTimingReady(alternativeSession,member.rehab)
        ? Math.max(1, Math.floor(sessionMinutes(alternativeSession) * 0.75)) : undefined;
    updateAlternative({ objective, targetMinutes, targetEquipment:undefined,
      ...(objective==='use_start'?{reason:'선택한 시작량 반영'}:
        alternativeRequest?.objective==='use_start'?{reason:''}:{}), keepVolume:undefined, minAerobicMinutes: undefined, maxAddedAerobicMinutes: undefined });
  }
  function search() {
    if (!plan || !ready || !alternativeRequest || alternatives) return;
    dispatch({type:'results',request:alternativeRequest,results:compareAlternatives(member,plan,alternativeRequest,bodyRevision,spacingGoal)});
  }
  const searchAgain:SearchAgain=(conditions,change,preferred=[])=>{
    if(!plan || !ready || !alternativeRequest || !state?.results)return;
    const request={...alternativeRequest,...change};
    const results=change?compareAlternatives(member,plan,request,bodyRevision,spacingGoal):state.results;
    // A new negotiation after an unfiltered search starts from the visible inputs.
    const note=conditions.length || change
      ?state.required?state.note:{preferred,targetMinutes:alternativeRequest.targetMinutes,targetFirstDate:alternativeRequest.targetFirstDate}
      :undefined;
    dispatch({type:'retry',previous:alternativeRequest,request,results,required:conditions,note});
  };
  function confirmConditions(confirmed?:Requirement[]){
    if(alternativeRequest)dispatch({type:'confirmed',request:alternativeRequest,confirmed});
  }
  return {start,search,searchAgain,required,confirmConditions,confirmed:state?.confirmed,note:state?.note,manual,chatDay,changedDay,recheckDate:()=>dispatch({type:'invalidate',chatDay:today}),editedGoal:state?.editedGoal,close:()=>dispatch({type:'close'}),showSpacing:()=>dispatch({type:'spacing'}),
    alternativeRequest,alternatives,spacing,alternativeSession,needsNewEquipment,canCompareStart,
    needsSessionTiming,ready,confirmation,updateAlternative,selectAlternativeObjective};
}
