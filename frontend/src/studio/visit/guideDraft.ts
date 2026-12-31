import {facilityQuestion} from './facilityQuestion';
import type {VisitDraft,VisitAction} from './types';
import {discussionCandidate} from './suggest';
import {actionRestriction,exerciseGate,visitNote} from './restrictions';
import {visitAerobicLimit} from './duration';

export const deferredGuide={
  summary:'운동을 어디까지 해도 되는지 확인이 필요해 오늘은 구체적인 실천을 정하지 않았습니다.',
  nextCheck:'운동을 시작하기 전에 담당자에게 가능한 활동과 제한 사항을 확인하세요.',
};

// Only offer wording for a complete public question. The counselor chooses
// whether this was actually the place they directed the visitor to.
export function deskWording(draft:VisitDraft) {
  if(draft.reason!=='시설·이용 문의' || draft.handoff.active || draft.actions.length ||
      draft.summary || draft.nextCheck || draft.fromMemo)return;
  const match=/^(.+)(은|는) 어디서 확인하나요\?$/.exec(draft.question);
  if(!match || facilityQuestion(match[1]+' 문의')!==draft.question)return;
  const subject=match[1];
  const object=subject+(match[2]==='은'?'을':'를');
  return {summary:subject+' 확인 방법을 안내했습니다.',
    nextCheck:'이용할 체육관 안내 데스크에서 '+object+' 확인하세요.'};
}

// Only echo fields already intended for the visitor, never the private interview.
export function guideSummary(draft:VisitDraft) {
  if (!draft.actions.length && draft.nextCheck.trim()) {
    return '오늘은 구체적인 실천을 정하지 않았습니다. 아래 확인 사항을 먼저 살펴보세요.';
  }
  const [a]=draft.actions;
  if (draft.actions.length!==1 || !a || a.kind!=='exercise' || a.status!=='selected' ||
      !a.fieldCheck.trim() || !a.where.trim() || !a.when.trim() || !a.title.trim()) return '';
  const where=a.where.trim();
  if(a.cardId==='walk' && a.title==='걷기' && a.minutes && a.minutes>0 && !/에서$/.test(where)){
    return a.when.trim()+', '+where+'에서 쉬는 시간까지 총 '+a.minutes+'분간 걷기로 했습니다.';
  }
  return '함께 정한 실천은 '+a.title.trim()+'입니다. 시작 시점은 '+a.when.trim()+', 장소는 '+where+'입니다.';
}

export function guideWording(draft:VisitDraft,action:VisitAction){
  if(action.kind!=='exercise' || !['walk','cycle','chair-squat','squat','wall-push'].includes(action.cardId) ||
    draft.member.inventory || action.status!=='candidate' || action.fieldCheck || action.method ||
    action.intensity || action.rest || action.alternative || action.adjustment ||
    exerciseGate(draft) || actionRestriction(draft,action) || visitNote(draft,action).issue) return null;
  const {method,intensity,rest,alternative,adjustment}=discussionCandidate({...draft,place:action.where},action.cardId);
  const wording={method,intensity,rest,alternative,adjustment};
  return actionRestriction(draft,{...action,...wording}) ? null : wording;
}

export function memoWalk(draft:VisitDraft, id:string|undefined) {
  const [a]=draft.actions;
  if(!id || draft.actions.length!==1 || !a || a.id!==id || a.cardId!=='walk' || a.title!=='걷기' ||
      !a.when.trim() || !a.where.trim() || !a.minutes || a.minutes<=0 ||
      !draft.member.minutes || a.minutes>draft.member.minutes || visitAerobicLimit(draft,a)?.problem) return null;
  return guideWording(draft,a);
}
