import { editVisit } from '../edit';

import type { VisitDraft } from '../types';
import { facilityQuestion, minutesValue, signals } from './extract';
import type { InterviewSession, Token } from './types';

const targets = ['reason','question','place','preference','activity','experience','minutes'] as const;
export type PatchTarget = typeof targets[number];
// Only values the counselor explicitly selected or entered for comparison.
// Missing fields leave the current draft untouched.
export type PatchSelection = {
  values: Partial<Record<PatchTarget,string>>;
  hold?: boolean;
  safety?: 'recorded'|'pending'|'excluded';
  restrictionNote?: string;
};
type Change = { turnIds:number[] } & (
  { target:'minutes'; before:number|null; after:number } |
  { target:Exclude<PatchTarget,'minutes'>|'restrictionNote'; before:string; after:string }
);
export type InterviewPatch = {
  base: Token;
  selection: PatchSelection;
  changes: Change[];
  invalidateInformation: boolean;
};

const stale = () => new Error('면담이나 상담 내용이 바뀌었습니다. 변경할 내용을 다시 대조하세요.');
const hold = '운동 보류';
const hasHold = (value:string) => value.split(/\r?\n/).some(line => line.trim()===hold);
const text = (value:string) => {
  if (typeof value!=='string' || !value.trim() || value.length>32768)
    throw new Error('선택한 내용을 확인하거나 빈 항목의 선택을 해제하세요.');
  return value.trim();
};

function sourceTurns(session:InterviewSession, target:PatchTarget, value:string|number) {
  const matches = session.candidates.filter(c => {
    if (target==='reason') return false;
    if (target==='question') return c.field==='request' && (c.quote===value || facilityQuestion(c.quote)===value);
    if (target==='preference' && ['preference','availability','barrier'].includes(c.field))
      return value===c.quote || String(value).split('\n').includes(c.quote);
    if (c.field!==target) return false;
    return target==='minutes' ? minutesValue(c.quote)===value : c.quote===value;
  });
  const selected = matches.filter(c=>c.state==='proposed');
  if(matches.some(c=>!selected.some(a=>a.field===c.field && (target==='question' || a.quote===c.quote))))
    throw new Error('상충하거나 정정한 답변을 다시 대조하세요.');
  return [...new Set(selected.map(c=>{
    const turn = session.turns.find(t=>t.id===c.turnId);
    if(!turn || c.start<0 || c.end>turn.text.length || turn.text.slice(c.start,c.end)!==c.quote)
      throw stale();
    // The opening question may contain an old amount even if only the amount
    // was corrected. Keep independent excerpts such as a place available.
    if(session.candidates.some(other=>other.turnId===c.turnId && other.state!=='proposed' &&
        (target==='question' || (other.start>=c.start && other.end<=c.end))))
      throw new Error('정정하거나 상충하는 내용이 포함되어 있습니다. 원문과 대조해 직접 고쳐 주세요.');
    return c.turnId;
  }))];
}

function checkSafety(draft:VisitDraft, session:InterviewSession, selection:PatchSelection) {
  const {health,restrictions:r} = draft.member;
  if (session.hold && selection.hold!==true)
    throw new Error('운동을 보류한다는 뜻을 대조한 뒤 여건에 남기세요.');
  if (selection.safety==='pending') {
    if (r.status!=='unknown' || r.source || r.confirmedAt || r.value)
      throw new Error('기존 운동 제한 기록을 보존하려면 정보·측정에서 직접 대조하세요.');
    return text(selection.restrictionNote ?? '');
  }
  if (selection.safety==='recorded') {
    if (!r.value.trim() && !health.value.trim())
      throw new Error('불편이나 운동 제한을 직접 기록한 뒤 다시 대조하세요.');
    if (session.safety && r.status==='not_applicable')
      throw new Error('면담의 불편·제한 단서와 제한 없음 기록을 다시 대조하세요. 허용 범위가 불분명하면 제한을 미확인으로 남기세요.');
  } else if (session.safety && selection.safety!=='excluded')
    throw new Error('불편이나 제한에 관한 답변을 대조하고 처리 방법을 선택하세요.');
}

export function previewPatch(draft:VisitDraft, session:InterviewSession, selection:PatchSelection):InterviewPatch {
  const {token} = session;
  if(draft.id!==token.visitId || draft.revision!==token.draftRevision ||
      draft.handoff.active || session.handoff || draft.actions.length || draft.fromMemo) throw stale();
  if(Object.keys(selection.values).some(key=>!targets.some(t=>t===key))) throw stale();
  const note = checkSafety(draft,session,selection);
  const changes:Change[] = [];
  for(const target of targets) {
    const picked = Object.hasOwn(selection.values,target);
    if(!picked && !(selection.hold && target==='preference')) continue;
    let after = picked ? text(selection.values[target]!) : draft.preference;
    if (target==='minutes') {
      const minutes = minutesValue(after.endsWith('분') ? after : after+'분');
      if (minutes===undefined) throw new Error('한 번에 가능한 시간을 1~240분 사이의 정수로 적으세요.');
      const before = draft.member.minutes;
      if (minutes!==before) changes.push({target,before,after:minutes,turnIds:sourceTurns(session,target,minutes)});
      continue;
    }
    const before = target==='experience' || target==='activity' ? draft.member[target] : draft[target];
    if(target==='preference' && (selection.hold || hasHold(draft.preference))) {
      const previous=draft.preference.trim();
      if(previous && !after.includes(previous)) after=text(previous+'\n'+after);
      if(!hasHold(after)) after=text(after ? after+'\n'+hold : hold);
    }
    if(before===after) continue;
    if (target==='experience' && draft.member.experienceFromMovements ||
        (target==='activity' || target==='experience') && draft.member.memoContext?.[target])
      throw new Error('연결된 활동이나 운동 경험은 기존 기록에서 직접 대조하세요.');
    if (signals(after).privateNote) throw new Error('개인정보와 내부 기록은 선택한 내용에서 빼세요.');
    if (session.privateNote && target==='question' && session.turns.some(t=>after.includes(t.text)))
      throw new Error('비공개 원문을 제외하고 회원용 질문을 직접 작성하세요.');
    changes.push({target,before,after,turnIds:sourceTurns(session,target,after)});
  }
  if (note) changes.push({target:'restrictionNote',before:'',after:note,turnIds:[]});
  const invalidateInformation = !['conflict','unknown'].includes(draft.member.information.status) &&
    changes.some(({target})=>target!=='reason' && target!=='question' && target!=='restrictionNote');
  return {base:{...token},selection:structuredClone(selection),changes,invalidateInformation};
}

export function applyPatch(draft:VisitDraft, session:InterviewSession, patch:InterviewPatch):VisitDraft {
  const current = previewPatch(draft,session,patch.selection);
  if(JSON.stringify(current)!==JSON.stringify(patch)) throw stale();
  if (!current.changes.length) return draft;
  return editVisit(draft,v=>{
    let memberChanged=false;
    for(const {target,after} of current.changes) {
      if(target!=='reason' && target!=='question') memberChanged=true;
      switch(target) {
        case 'minutes': v.member.minutes=after; break;
        case 'activity': case 'experience': v.member[target]=after; break;
        case 'restrictionNote': v.member.restrictions.value=after; break;
        case 'question': case 'reason': case 'preference': case 'place': v[target]=after; break;
      }
    }
    if(memberChanged) v.member.revision++;
    if(current.invalidateInformation) v.member.information.status='unknown';
  });
}
