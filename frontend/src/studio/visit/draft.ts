import { createEntryId } from '../entryId';
import { blankMember, type Member } from '../model';
import { type BodyMeasurement } from '../bodyMeasurement';
import { type VisitCheckType, type VisitAction, type VisitDraft, type VisitReview } from './types';

export const VISIT_POLICY = 'single-visit-2026-12-15.47';

export const copy = <T>(value: T): T => structuredClone(value);
export const nonblank = (value: string) => !!value.trim();
export function newVisit(date: string, context?: { member?: Member; body?: BodyMeasurement | null; bodyRevision?: number }): VisitDraft {
  return { id: createEntryId(), revision: 1, date, reason: '', question: '', summary: '', nextCheck: '', teachBack: '', professional: '', organization: '',
    member: copy(context?.member ?? blankMember()), body: copy(context?.body ?? null), bodyRevision: context?.bodyRevision ?? 0,
    publicFacts: '', selectedMetrics: [], place: '', preference: '', actions: [], handoff: { active: false, procedure: '', record: '' } };
}
export function createVisitAction(kind: VisitAction['kind']): VisitAction {
  return { id: createEntryId(), kind, status: 'candidate', recurrence: kind === 'check' ? 'once' : 'repeat', purpose: '', title: '', rationale: '',
    when: '', where: '', method: '', amount: '', intensity: '', rest: '', alternative: '', adjustment: '', fieldCheck: '', holdReason: '', equipment: '', minutes: null, cardId: '' };
}
type CheckText = Pick<VisitAction, 'title' | 'purpose' | 'when' | 'where' | 'method' | 'alternative' | 'adjustment'>;
/** A selected non-exercise action has a closed, visitor-facing instruction set. Custom notes are draft/held only. */
export const VISIT_CHECK_TEMPLATES: Readonly<Record<VisitCheckType, Readonly<CheckText>>> = Object.freeze({
  question: Object.freeze({ title:'상담 질문을 담당자에게 확인하기', purpose:'질문 확인', when:'상담 중 한 번', where:'상담 현장', method:'궁금한 점을 담당자에게 묻고 알 수 있는 점과 더 확인할 점을 구분합니다.', alternative:'현장에서 답을 확인할 수 없으면 질문을 적어 두고 확인할 담당자를 정합니다.', adjustment:'답을 듣기 전에는 확인하지 않은 운동을 시작하지 않습니다.' }),
  measurement: Object.freeze({ title:'측정 조건을 원본과 대조하기', purpose:'측정 기록 확인', when:'상담 중 한 번', where:'결과지를 대조할 수 있는 곳', method:'기록의 측정일·지표 이름·단위·측정 조건을 확인합니다. 불분명한 값은 사용하지 않습니다.', alternative:'원본이 없다면 추정하지 않고 확인할 항목만 적어 둡니다.', adjustment:'서로 다른 날짜나 조건을 한 번의 측정으로 합치지 않습니다.' }),
  environment: Object.freeze({ title:'사용할 수 있는 장소·장비 확인하기', purpose:'실천 여건 확인', when:'실천을 정하기 전 한 번', where:'상담 현장 또는 이용하려는 시설', method:'이용할 수 있는 장소와 장비, 가능한 시간을 확인해 적어 둡니다. 이 행동은 운동 실행 지시가 아닙니다.', alternative:'직접 확인하기 어렵다면 시설 담당자에게 이용 조건을 문의합니다.', adjustment:'여건을 확인하기 전에는 해당 장비를 사용하는 운동을 정하지 않습니다.' }),
});
export function setVisitCheckType(action: VisitAction, type: VisitCheckType): VisitAction {
  const template = VISIT_CHECK_TEMPLATES[type];
  if (action.kind !== 'check' || !template) throw new Error('단발 확인 행동의 안내 유형을 선택하세요.');
  return { ...createVisitAction('check'), ...template, id: action.id, checkType: type, rationale:action.rationale };
}

export const visitKey = (draft: VisitDraft) => JSON.stringify({ policy: VISIT_POLICY, draft });
export const visitReviewCurrent = (review: VisitReview | null, draft: VisitDraft) => review !== null && review.policyVersion === VISIT_POLICY && review.key === visitKey(draft);

export function approvedCheck(action: VisitAction): boolean {
  if (!action.checkType || !Object.hasOwn(VISIT_CHECK_TEMPLATES, action.checkType)) return false;
  const template = VISIT_CHECK_TEMPLATES[action.checkType];
  return (Object.keys(template) as (keyof CheckText)[]).every(field => action[field] === template[field]);
}
