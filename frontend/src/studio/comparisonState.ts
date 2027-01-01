import type { AlternativeRequest, compareAlternatives } from './model';

type Results=ReturnType<typeof compareAlternatives>;
type Active={chatDay?:string; request:AlternativeRequest; editedGoal:boolean; results:Results|null; manual?:boolean};
type Action=
  | {type:'open'; chatDay?:string; request:AlternativeRequest; results?:Results}
  | {type:'edit'; patch:Partial<AlternativeRequest>; goalLabel:string}
  | {type:'results'; request:AlternativeRequest; results:Results}
  | {type:'manual'; active:boolean}
  | {type:'invalidate'; chatDay?:string}
  | {type:'spacing'}
  | {type:'close'};

export function comparisonGoal(goal:string,objective:AlternativeRequest['objective'],keep?:AlternativeRequest['keepVolume']) {
  if(objective==='redistribute_week') return goal+' · 회차 순서와 운동 분량 유지';
  if(objective==='reschedule_week') return goal+' · 주 안에서 회차 간격과 운동 분량 유지';
  if(objective!=='shorten_session') return goal;
  const amount=keep==='sets'?'저항운동 세트·반복·휴식':keep==='aerobic'?'유산소 시간':'운동 순서와 휴식 간격';
  return goal+' · '+amount+' 및 준비·정리 유지';
}

export function comparisonReducer(state:Active|null,action:Action):Active|null {
  if(action.type==='close')return null;
  if(action.type==='open')return {chatDay:action.chatDay,request:action.request,editedGoal:false,results:action.results??null};
  if(!state)return null;
  switch(action.type){
    case 'manual':
      // Keep the last automatic settings for a return to that criterion, but
      // never revive its candidates, timers or exercise-specific approval.
      return {...state,manual:action.active,request:{...state.request,aerobicConfirmationKey:undefined},results:null};
    case 'invalidate':
      // Preserve user input, but detach old timers, proposals and approval.
      return {...state,chatDay:action.chatDay??state.chatDay,request:{...state.request,aerobicConfirmationKey:undefined},results:null};
    case 'edit': {
      const editedGoal=state.editedGoal || action.patch.goal!==undefined;
      const request={...state.request,aerobicConfirmationKey:undefined,...action.patch};
      if(!editedGoal)request.goal=comparisonGoal(action.goalLabel,request.objective,request.keepVolume);
      return {chatDay:state.chatDay,request,editedGoal,results:null};
    }
    case 'results':
      // Timers refer to a specific immutable request, even if its text repeats.
      return state.request===action.request && !state.results ? {...state,results:action.results} : state;
    case 'spacing': {
      const retry=state.results?.spacing;
      if(!retry || state.editedGoal)return state;
      return {chatDay:state.chatDay,request:retry.request,editedGoal:false,results:{options:retry.options}};
    }
  }
}
