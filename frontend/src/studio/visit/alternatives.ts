import { responseHold } from '../trainingResponse';
import { comparable, everyday } from '../everyday';
import { visitPlaceId, visitStockIssues } from '../visitEquipment';
import { allocationLabel } from '../inventory';
import { sessionEnvironment } from '../sessionEquipment';
import { missingSettings, setupLabel } from '../tools';
import { CARDS, seoulDate } from '../model';
import { type VisitAction, type VisitDraft, type VisitAlternativeRequest, type VisitAlternative } from './types';
import { copy, visitKey } from './draft';
import { exerciseGate, actionRestriction, visitNote } from './restrictions';
import { shortenedVisitAction, visitTimeObstacle } from './duration';
import { editVisit } from './edit';
import { cardSuggestion } from './suggest';

export function proposeVisitAlternatives(draft: VisitDraft, actionId: string, request: VisitAlternativeRequest): VisitAlternative[] {
  const old = draft.actions.find(a => a.id === actionId);
  if (!old || old.kind !== 'exercise' || exerciseGate(draft)) return [];
  const base = request.objective==='time' ? old : {...old,useFrom:request.useFrom || old.useFrom,
    useUntil:old.recurrence==='repeat' ? request.useUntil || old.useUntil : undefined};
  const env = sessionEnvironment(draft.member,{date:base.useFrom || seoulDate(), placeId:visitPlaceId(draft,old)});
  const candidates: VisitAlternative[] = [];
  const add = (action: VisitAction, changed: string, preserved: string) => {
    if (actionRestriction(draft,action) || visitNote(draft,action).issue) return;
    const missing = visitStockIssues(draft,action,seoulDate());
    const movement = everyday(action.cardId);
    if (missing.some(p=>p.status==='conflict' || (movement ? p.target!=='conditions' && p.target!=='grip' : p.target!=='quantity'))) return;
    // Replacing a candidate or an agreed action never carries forward selection or field approval.
    action.status = 'candidate'; action.fieldCheck = ''; action.holdReason = '';
    candidates.push({ baseKey: visitKey(draft), actionId, title: action.title, changed, preserved,
      check: (movement ? '수행 조건 확인 · '+movement.checks.join(' / ')+'. ' : '') + '새 실행량·현장 반응과 방문자 선택을 다시 확인하세요. 이전 선택은 자동 적용되지 않습니다.', action });
  };
  const original = CARDS.find(c => c.id === old.cardId);
  if (original && (old.equipment !== original.equipment || old.title !== original.name)) return [];
  if (request.objective === 'time') {
    const time = request.targetMinutes;
    // Only timed activities can be shortened without inferring sets, repetitions or pauses.
    const card = CARDS.find(c => c.id === old.cardId);
    if (!card || card.kind !== 'aerobic' || old.minutes === null || time === undefined || !Number.isFinite(time) || time <= 0 || time >= old.minutes ||
      draft.member.minutes !== null && time > draft.member.minutes || (old.equipment !== '맨몸' && !env.equipment.includes(old.equipment))) return [];
    if (visitTimeObstacle(draft,old,time)) return [];
    const next = shortenedVisitAction(old,time);
    add(next, `휴식 포함 ${old.minutes}분 → ${time}분 이내로 변경합니다. 기존 강도·휴식은 재확인합니다.`, `같은 운동·목적·장비·장소: ${old.title}, ${old.purpose}`);
  } else if (request.objective === 'equipment' || request.objective === 'preference') {
    for (const card of CARDS) {
      if (responseHold(draft.member,card.id,card.name)) continue;
      if (!comparable(everyday(old.cardId,old.title)?.id ?? old.cardId,card.id) || missingSettings(card.equipment, env.tools).length || card.id === old.cardId || card.purpose !== old.purpose || card.equipment !== '맨몸' && !env.equipment.includes(card.equipment)) continue;
      if (request.objective === 'equipment' && (!request.equipment || card.equipment !== request.equipment)) continue;
      if (request.objective === 'preference' && (!request.cardId || card.id !== request.cardId)) continue;
      const next = cardSuggestion(draft, card.id, base); next.id = old.id; next.when = old.when; next.where = old.where; next.recurrence = old.recurrence;
      const changedPeriod = old.useFrom !== next.useFrom || old.useUntil !== next.useUntil;
      if (changedPeriod) next.when='';
      const schedule = changedPeriod ? ' 실천 기간 변경 · '+[next.useFrom,next.useUntil].filter(Boolean).join(' ~ ')+' 시작 시점을 다시 입력하세요.' : '';
      add(next, `${old.title} (${old.equipment}) → ${card.name} (${[card.equipment, allocationLabel(next.allocation) || setupLabel(card.equipment, env.tools)].filter(Boolean).join(' · ')}). 실행량·부하를 새로 확인합니다.`+schedule, `같은 움직임 목적: ${old.purpose}. ${changedPeriod ? "장소 유지" : "시작 시점·장소 유지"}.`);
    }
  }
  return candidates;
}
export function applyVisitAlternative(draft: VisitDraft, alternative: VisitAlternative): VisitDraft {
  if (alternative.baseKey !== visitKey(draft) || !draft.actions.some(a => a.id === alternative.actionId)) throw new Error('상담 정보·원문·선택이 바뀌었습니다. 현재 행동에서 대안을 다시 비교하세요.');
  return editVisit(draft, next => { next.actions = next.actions.map(a => a.id === alternative.actionId ? copy(alternative.action) : a); });
}
