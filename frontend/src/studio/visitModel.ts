import { externalIntensity, externalIntensityNotice } from './importIntensity';
import {choiceProblem,choiceIssue,writtenChoiceIssue} from './exerciseChoicesModel';
import { excludedDirections, actionPeriod } from './visitDirections';
import { visitSlotFindings, type SlotEntry } from './visitSlots';
import { restrictionIssue, walkingCue } from './restrictionNotes';
import { responseHold } from './trainingResponse';
import { visitNoteIssue } from './aerobicNotes';
import { tugDoseFields, tugMention, tugNotice } from './assessment';
import { assistanceConflict, assistanceMessage, caneConflict, facilityAlternative, outsideDepth, facilityConflict, facilityLimit, unsupportedDomeModel } from './facility';
import { ambiguousVariant, sideMovement } from './sideMovement';
import { impactVariant, impactCorrection, impactLimit, impactMismatch } from './impact';
import { excludedMount, suspension, suspensionLimit, suspensionMismatch, suspensionMention } from './suspension';
import { checkExecution, siteRule, type SideDose } from './sideDose';
import { comparable, everyday, movementName } from './everyday';
import { visitPlaceId, visitDependencies, visitStockIssues } from './visitEquipment';
import { allocateCard, loan, pickStock, placeAt, requirement, allocationLabel } from './inventory';
import { sessionEnvironment } from './sessionEquipment';
import type { Requirement, Allocation } from './inventory';
import { differentSettings, missingSettings, setupLabel, toolKeys, unresolved } from './tools';
import { createEntryId } from './entryId';
import { ambiguousIntensity, blankMember, CARDS, GOAL_LABELS, seoulDate, validDate, factReady, type Member } from './model';
import type { BodyMeasurement } from './BodyInput';

export const VISIT_POLICY = 'single-visit-2026-12-15.40';
export type VisitCheckType = 'question' | 'measurement' | 'environment';
export type VisitAction = {
  sideDose?:SideDose;
  backup?: Requirement | null; placeId?: string; allocation?: Allocation; useFrom?: string; useUntil?: string;
  checkType?: VisitCheckType;
  id: string; kind: 'exercise' | 'check'; status: 'candidate' | 'selected' | 'held' | 'declined'; recurrence: 'once' | 'repeat';
  purpose: string; title: string; rationale: string; when: string; where: string; method: string; amount: string; intensity: string;
  rest: string; alternative: string; adjustment: string; fieldCheck: string; holdReason: string; equipment: string; minutes: number | null; cardId: string;
};
export type VisitDraft = {
  id: string; revision: number; date: string; reason: string; question: string; summary: string; nextCheck: string;
  teachBack: string; professional: string; organization: string; member: Member; body: BodyMeasurement | null; bodyRevision: number;
  publicFacts?: string; selectedMetrics: string[]; place: string; preference: string; actions: VisitAction[]; handoff: { active: boolean; procedure: string; record: string };
};
export type VisitFinding = { status: 'unknown' | 'conflict' | 'unsupported' | 'held' | 'clear'; blocking: boolean; title: string; detail: string; actionId?: string };
export type VisitReview = { key: string; policyVersion: string; reviewedAt: string; findings: VisitFinding[] };
export type VisitFinal = {
  id: string; visitId: string; revision: number; kind: 'practice' | 'explanation'; confirmedAt: string; policyVersion: string;
  draft: VisitDraft; review: VisitReview; selected: VisitAction[]; held: VisitAction[]; body: BodyMeasurement | null;
};
export type VisitAlternativeRequest = { useFrom?: string; useUntil?: string; objective: 'time' | 'equipment' | 'preference'; targetMinutes?: number; cardId?: string; equipment?: string };
export type VisitAlternative = { baseKey: string; actionId: string; title: string; changed: string; preserved: string; check: string; action: VisitAction };
const copy = <T>(value: T): T => structuredClone(value);
const nonblank = (value: string) => !!value.trim();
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
// Changes to the basis of an exercise agreement require a fresh field check.
// Administrative edits and equipment for other actions are independent.
function exerciseContext({member:m,handoff}:VisitDraft) {
  return JSON.stringify([m.health,m.restrictions,m.rehab,m.goal,m.age,m.activity,m.experience,
    m.information.value,m.minutes,handoff.active]);
}
export function editVisit(draft: VisitDraft, update: (next: VisitDraft) => void): VisitDraft {
  const next = copy(draft); update(next); next.id = draft.id; next.revision = draft.revision + 1;
  const factsChanged=exerciseContext(draft)!==exerciseContext(next);
  for (const action of next.actions) {
    if (action.kind !== 'exercise') continue;
    const before = draft.actions.find(a=>a.id===action.id);
    const type=everyday(action.cardId,action.title)?.sideType;
    const site=siteRule(type);
    const siteChanged=site && before && (
      checkExecution(type) && (before.intensity!==action.intensity || before.method!==action.method) ||
      before.when!==action.when || before.where!==action.where ||
      before.recurrence!==action.recurrence || before.useFrom!==action.useFrom || before.useUntil!==action.useUntil || draft.date!==next.date);
    if (siteChanged && action.allocation) action.allocation.conditions=undefined;
    const changed = before && (draft.member.inventory || next.member.inventory) &&
      visitDependencies(draft,before)!==visitDependencies(next,action);
    const limitChanged = before && draft.member.trainingProfile?.maxAerobicMinutes !== next.member.trainingProfile?.maxAerobicMinutes &&
      (visitAerobicLimit(draft,before) || visitAerobicLimit(next,action));
    const contextChanged=before && (factsChanged || next.question!==draft.question || next.reason!==draft.reason ||
      next.preference!==draft.preference || next.place!==draft.place);
    if (contextChanged && !next.member.inventory && draft.place!==next.place && action.where===draft.place) action.where='';
    if (contextChanged || limitChanged || siteChanged || changed || differentSettings(action.equipment, draft.member.tools, next.member.tools).length ||
        (draft.member.equipment.includes(action.equipment) && !next.member.equipment.includes(action.equipment))) {
      action.fieldCheck = '';
      if (action.status === 'selected') action.status = 'candidate';
    }
  }
  return next;
}
export const visitKey = (draft: VisitDraft) => JSON.stringify({ policy: VISIT_POLICY, draft });
export const visitReviewCurrent = (review: VisitReview | null, draft: VisitDraft) => review !== null && review.policyVersion === VISIT_POLICY && review.key === visitKey(draft);
type Issue = { status: 'unknown' | 'conflict' | 'unsupported'; detail: string };
const issue = (status: Issue['status'], detail: string): Issue => ({ status, detail });
function exerciseGate(draft: VisitDraft, today=seoulDate()): Issue | null {
  const m = draft.member;
  if (/설명만|운동(?:은|을)?(?:없이|보류|제외|안함|원하지않)|결과만/.test([draft.reason,draft.question,draft.preference].join(' ').replace(/\s/g,'')))
    return issue('unknown','설명만 원하거나 운동을 보류한 기록이 있습니다. 방문자의 현재 의사를 확인하세요.');
  if (draft.handoff.active) return issue('conflict', '현장 담당자가 인계 상태를 기록했습니다. 일반 운동 실행을 확정하지 않습니다.');
  if (m.rehab?.status === 'conflict') return issue('conflict', '재활 정보가 상충합니다. 담당자 지시를 확인할 행동으로 보류하세요.');
  if (m.rehab !== null || m.goal === 'rehab') return issue('unsupported', '재활 허용표·단계의 적용 판단은 이 상담의 운동 제안 범위 밖입니다. 담당자 지시를 확인할 행동으로 보류하세요.');
  if (!Number.isInteger(m.age) || m.age === null || m.age < 0 || m.age > 120) return issue('unknown', '일반 성인 적용 범위를 확인하세요.');
  if (m.age < 18) return issue('unsupported', '청소년·아동의 구체 운동 행동은 현재 상담 지원 범위 밖입니다.');
  if ([m.information,m.health,m.restrictions].some(f => f.status === 'conflict')) return issue('conflict', '방문자의 출처 간 상충을 확인한 뒤 행동을 다시 검토하세요.');
  if (!factReady(m.information,false,today) || unresolved(m.experience) || unresolved(m.activity)) return issue('unknown', '활동·경험과 출처·확인일을 확인하세요.');
  if (!factReady(m.health,true,today) || !factReady(m.restrictions,true,today)) return issue('unknown', '현재 불편과 제한의 상태, 출처와 오늘까지의 실제 확인일을 확인하세요.');
  if (m.restrictions.status==='not_applicable' && m.restrictions.value.trim())
    return issue('conflict','제한 없음과 기록된 내용이 함께 있습니다. 운동 제한의 내용과 출처를 대조하세요.');
  if (m.restrictions.status === 'confirmed') return issue('unsupported', '서술형 제한을 자동 해석할 수 없습니다. 허용 범위를 확인할 때까지 구체 운동을 보류하세요.');
  return null;
}
function cardSuggestion(draft: VisitDraft, cardId: string, prior?:VisitAction): VisitAction {
  const card = CARDS.find(c => c.id === cardId)!;
  const site = draft.member.inventory && placeAt(draft.member.inventory,visitPlaceId(draft,prior));
  const period = {date:prior?.useFrom || seoulDate(),until:prior?.useUntil};
  const item = site && pickStock(site, period,card.id==='wall-push'?'벽':card.equipment,undefined,card.id);
  const allocation = site && everyday(cardId) ? allocateCard(site,period,cardId) :
    item && (card.id==='wall-push'?{support:requirement(item)}:{primary:requirement(item)});
  const borrowed = site?.items.some(i=>loan(i) && (i.id===allocation?.primary?.itemId || i.id===allocation?.support?.itemId));
  return { ...createVisitAction('exercise'), placeId:visitPlaceId(draft,prior), allocation,
    ...(borrowed?{useFrom:prior?.useFrom,useUntil:prior?.useUntil}:{}), cardId: card.id, title: card.name, purpose: card.purpose, equipment: card.equipment,
    rationale: `방문 이유 ‘${draft.reason}’에 대해 ${site?.name || draft.place || '현장'}의 장비와 여건을 확인할 후보입니다.`, where: draft.member.inventory ? '' : draft.place,
    method: card.instructions, adjustment: '새로운 불편이나 예상과 다른 반응이 있으면 해당 행동을 멈추고 현장 담당자에게 확인합니다.' };
}
export function actionRestriction(draft:VisitDraft,action:VisitAction) {
  const card=CARDS.find(c=>c.id===action.cardId) ?? CARDS.find(c=>movementName(c.name)===movementName(action.title));
  const request=choiceProblem(draft.member);
  if(request)return {status:'unknown' as const,memberField:'information',detail:request};
  const {date,until,needsDate,loanMismatch}=actionPeriod(draft,action);
  if (loanMismatch)
    return {status:'unknown' as const,memberField:'information',detail:'시작 시점의 날짜와 대여 장비 실천 시작일을 대조하세요. 날짜는 YYYY-MM-DD 형식으로 적어 주세요.'};
  const dates=[date,...(draft.member.exerciseChoices??[]).map(c=>c.from).filter(d=>d>date && (!until || d<=until))];
  for(const day of dates){
    const conflict=choiceIssue(draft.member,day,{...action,name:action.title,instructions:action.method,load:action.amount}) ||
      writtenChoiceIssue(draft.member,day,action.alternative,action.when,action.where,action.rest);
    if(conflict && needsDate && day>date)
      return {status:'unknown' as const,memberField:'information',detail:conflict+' · 실천일을 확인하세요. 언제 시작할지에 날짜를 한 번만 적으세요 (YYYY-MM-DD).'};
    if(conflict)return {status:'conflict' as const,memberField:'information',detail:conflict};
  }
  return restrictionIssue(draft.member,{cardId:action.cardId || card?.id,name:action.title,kind:card?.kind,equipment:action.equipment,instructions:[action.method,action.amount].join('\n'),alternative:action.alternative},draft.preference,draft.question,draft.reason);
}
function visitNote(draft:VisitDraft,action:VisitAction) {
  const card=CARDS.find(c=>c.id===action.cardId);
  return visitNoteIssue(draft.member,draft.date,{...action,name:action.title,kind:card?.kind ?? 'aerobic'});
}

// These are editable prompts only. Agreement, amount, elapsed time and observed response stay blank.
function discussionCandidate(draft: VisitDraft, id: string): VisitAction {
  const action = cardSuggestion(draft,id);
  const {trainingProfile:profile,goal,minutes} = draft.member;
  const aerobic = id === 'walk' || id === 'cycle';
  const familiar = aerobic ? profile?.aerobicCardId === id : profile?.familiarResistanceIds.includes(id);
  const start = profile?.startAerobicMinutes;
  const cap = profile?.maxAerobicMinutes;
  action.rationale = [
    GOAL_LABELS[goal] + (familiar ? ' · 기존에 확인한 동작' : ' · 현장에서 가능 여부부터 확인'),
    draft.preference.trim() && '선호·여건 “'+draft.preference.trim()+'”',
    id==='walk' && walkingLimits(draft).map(q=>q.hint).join(' · '),
    minutes!=null && Number.isFinite(minutes) && minutes>0 && '가능 시간 '+minutes+'분',
    aerobic && familiar && start != null && Number.isFinite(start) && start>0 && '기간 계획 시작량 '+start+'분',
    aerobic && cap != null && Number.isFinite(cap) && cap>0 && '회당 유산소 상한 '+cap+'분',
    visitNote(draft,action).hint,
    '시작 시점과 휴식 포함 총시간은 따로 합의하세요.',
  ].filter(Boolean).join(' · ');
  action.adjustment = '새 불편이나 평소와 다른 반응이 있으면 중단하고 재개 전 담당자에게 확인하세요.';
  if (aerobic) {
    if (id==='walk' && /복도|통로|실내|도서관/.test(action.where)) {
      action.method = '통행을 막지 않는 평탄한 구간을 고르고 돌아올 지점을 정한 뒤 천천히 걸으세요.';
    }
    action.intensity = '말을 이어갈 수 있는 편안한 속도';
    action.rest = (id==='cycle' ? '페달을 천천히 멈추고 쉬세요.' : '통행을 피해 멈춰 쉬세요.') +
      ' 쉬는 시간도 총시간에 포함하세요.';
    action.alternative = id==='cycle'
      ? '안장 조절이나 조작이 어렵다면 타지 말고 사용법을 먼저 확인하세요.'
      : '붐비면 한산할 때 같은 길을 걸으세요. 시간이 없으면 오늘은 쉬세요.';
  } else {
    action.intensity = '확인한 자세와 움직임 범위를 유지할 수 있는 가벼운 노력';
    action.rest = '동작을 멈추고 첫 자세를 편안하게 잡을 수 있을 때까지 쉬세요.';
    action.alternative = id==='chair-squat' ? '의자가 흔들리면 시작하지 말고 고정된 의자를 확보하세요.'
      : '확인한 자세를 잡을 공간이나 지지가 부족하면 이번에는 건너뛰세요.';
  }
  return action;
}

// A complete, single preference can narrow the discussion. It never fills an agreement.
function isWalkAction(action:VisitAction) {
  const card=CARDS.find(c=>c.id===action.cardId) ?? CARDS.find(c=>movementName(c.name)===movementName(action.title));
  return card ? card.id==='walk' : [action.title,action.purpose,action.method,action.amount].some(walkingCue);
}

function walkingQuestion(source:string,field:string) {
  const text=source.normalize('NFKC').replace(/\d+\s*시\s*\d+\s*분/g,'').replace(/\s/g,'');
  if (!walkingCue(text)) return;
  const limits=[...text.matchAll(/(?:최대|상한:?|≤)(\d+(?:\.\d+)?)분|(\d+(?:\.\d+)?)분(?:이내|이하|까지|만|미만|(?:초과|이상)(?:은|는)?(?:금지|불가|제한)|(?:으로)?(?:제한|고정))/g)];
  if (!limits.length) {
    if (!/\d+(?:분|초|시간)/.test(text) || !/상한|최대|이상|초과|미만|이하|제한|고정|이내|까지|금지|불가|불허|넘지|넘기지|(?:초|시간|분)만|≤|</.test(text)) return;
    return {cap:0,unclear:true,hint:field+' “'+source+'”의 걷기 시간 조건을 확인하고 최대 시간을 분 단위로 구분해 적으세요.'};
  }
  const first=limits[0];
  const cap=Number(first[1] ?? first[2]);
  const unclear=limits.length!==1 || /자전거|사이클|스쿼트|미만|이상|고정|\d(?:초|시간)/.test(text) ||
    [...text.matchAll(/\d+분/g)].length!==1 || cap<=0;
  return {cap,unclear,hint:field+' “'+source+'”의 걷기 시간 조건과 원문을 대조하고 필요하면 정정하세요.'};
}
function walkingLimits(draft:VisitDraft) {
  return [walkingQuestion(draft.reason,'방문 이유'),walkingQuestion(draft.question,'질문')]
    .filter(q=>q!==undefined);
}
function walkingPreference(source:string) {
  const text=source.normalize('NFKC').trim().replace(/[.。!]$/,'').replace(/\s+/g,' ')
    .replace(/(이내|이하|까지)(?:입니다| *\(휴식 *포함\))$/,'$1');
  const match=/^(?:(?:아침|점심|저녁|식사|출근|퇴근) *(?:식사 *)?(?:후|뒤|전) *)?(?:(?:실내|평지|사무실|집) *)?(?:(?:복도|통로) *)?(?:에서 *)?걷기 *(?:만 *)?(?:(?:휴식 *포함 *)?(?:총 *)?(?:(?:최대 *)?(\d{1,3}(?:\.\d+)?) *분 *(?:이내|이하|까지)|최대 *(\d{1,3}(?:\.\d+)?) *분) *)?(?:선호|가능|원함|선호합니다|가능합니다)?$/.exec(text);
  if (!match) return null;
  const cap=match[1] ?? match[2];
  return cap && Number(cap)<=0 ? null : {cap:cap ? Number(cap) : null};
}

export function suggestVisitActions(draft: VisitDraft): VisitAction[] {
  if (draft.handoff.active || unresolved(draft.reason) || unresolved(draft.question)) return [];
  const subject = draft.reason+' '+draft.question;
  const measurement = /측정|결과지|인바디|체성분/.test(subject);
  const check = setVisitCheckType(createVisitAction('check'), measurement ? 'measurement' : 'question');
  const gate = exerciseGate(draft);
  check.rationale = measurement
    ? '측정일과 단위, 측정 조건을 원본에서 확인하세요. '+draft.question
    : '오늘 함께 확인할 질문 · '+draft.question;
  if (gate && /운동|걷기|걸을|자전거|근력/.test(subject)) check.rationale+=' · 운동 제안 보류 · '+gate.detail;
  if (gate) return [check];

  if (/(걷|걸|자전거|사이클|운동|스쿼트).{0,20}(어려|힘들|대신|말고|불가|못|제외|피하|싫|원하지|하지\s*말)/.test(subject)) {
    check.rationale='원하는 행동과 어려운 조건을 직접 확인하세요. '+subject;
    return [check];
  }
  const env = sessionEnvironment(draft.member,{date:seoulDate(),placeId:visitPlaceId(draft)});
  const profile = env.trainingProfile;
  const strength = env.goal==='strength' || env.goal==='hypertrophy';
  const text = draft.preference.replace(/\s/g,'').replace(/[.。!]$/,'');
  // Only unambiguous single preferences. Further qualifications require the original wording.
  const explicit = /^(?:집에서(?:는)?)?(?:(?:걷기|(?:고정식)?자전거)대신)?(걷기|(?:고정식)?자전거)(만)?(?:선호|가능|원함|선호합니다|가능합니다)?$/.exec(text);
  const walking=walkingPreference(draft.preference);
  const single = subject.replace(/\s/g,'').match(/(자전거|사이클|걷기)만/);
  if (single && ((!explicit && !walking) || (single[1]==='걷기')!==(!!walking || explicit?.[1]==='걷기'))) {
    check.rationale='원하는 운동과 실천 여건을 확인하세요. '+subject;
    return [check];
  }
  const askedWalk = !explicit && !/자전거/.test(subject) && /걸을까요|걸으면\s*될까요/.test(draft.question);
  const choice = walking ? 'walk' : explicit ? (explicit[1]==='걷기' ? 'walk' : 'cycle') : askedWalk ? 'walk' : null;
  const only = !!walking || !!single || askedWalk || (explicit && (explicit[2] || text.includes('대신')));
  const aerobic = choice || profile?.aerobicCardId || 'walk';
  const resistance = [...(profile?.familiarResistanceIds ?? []), ...(
    profile?.familiarOnly ? [] : ['squat','chair-squat','wall-push'])];
  const pool = only ? [aerobic] : strength && !choice ? resistance
    : [aerobic, aerobic==='cycle'?'walk':'cycle', ...resistance];
  const ids = [...new Set(pool)].filter(id=>{
    const card = CARDS.find(c=>c.id===id);
    return card && !responseHold(draft.member,id,card.name) && !everyday(id) && (card.kind==='resistance' || id==='walk' || id==='cycle') &&
      (id!=='wall-push' || env.equipment.includes('벽')) &&
      (card.equipment==='맨몸' || env.equipment.includes(card.equipment)) && !missingSettings(card.equipment,env.tools).length;
  });
  const unclear = !walking && !explicit && /미확인|미정|모름|걷|걸을|보행|자전거|스쿼트|금지|불가|제한|피하기|못해|힘들|어려|불편|통증/.test(text);
  if (unclear || /금지|불가|제외|못하|통증|불편/.test(subject) || (choice && !ids.includes(choice)) || !ids.length) {
    check.rationale = '선호·장비와 가능한 동작을 먼저 대조하세요. '+[draft.question,draft.preference].filter(Boolean).join(' · ');
    return [check];
  }
  const actions=ids.map(id=>discussionCandidate(draft,id));
  const available=actions.filter(action=>{
    const problem=actionRestriction(draft,action) ?? visitNote(draft,action).issue;
    if (problem && !check.rationale.includes(problem.detail)) check.rationale+=' · '+problem.detail;
    return !problem;
  });
  return [check,...available.slice(0,2)];
}
function selectedBody(draft: VisitDraft): BodyMeasurement | null {
  if (!draft.body || !draft.selectedMetrics.length) return null;
  const result = copy(draft.body); result.values = result.values.filter(v => draft.selectedMetrics.includes(v.metric)); return result;
}
function selectedBodyValid(body: BodyMeasurement | null, metrics: string[]): boolean {
  if (!metrics.length) return true;
  if (!body || !validDate(body.measuredOn) || !body.confirmedBy.trim() || !Number.isFinite(Date.parse(body.confirmedAt)) ||
    !body.conditions.trim() || new Set(metrics).size !== metrics.length) return false;
  const units: Record<string, string[]> = { height: ['cm','in'], weight: ['kg','lb'], skeletalMuscle: ['kg','lb'], fatMass: ['kg','lb'], fatPercent: ['%'] };
  return metrics.every(metric => {
    const rows = body.values.filter(row => row.metric === metric);
    return rows.length === 1 && !!units[metric]?.includes(rows[0].unit) && Number.isFinite(rows[0].value) && rows[0].value > 0 && (metric !== 'fatPercent' || rows[0].value <= 100);
  });
}
function statedMinutes(text: string): number | null {
  // A single, explicit total only; multiple segments/ranges/other time units need field confirmation.
  if (/(?:\d\s*(?:~|–|—|-|초|시간)|\d\s*(?:에서|부터)\s*\d)/.test(text)) return null;
  const hits = [...text.matchAll(/(\d+(?:\.\d+)?)\s*분/g)];
  return hits.length === 1 ? Number(hits[0][1]) : null;
}
// Compare visitor-facing durations with elapsed time even when no clinical cap was recorded.
const timedFields = [
  ['method','시작 방법'], ['amount','실행량'], ['rest','휴식'], ['alternative','어려울 때 대안'],
  ['adjustment','조절·중단 조건'], ['intensity','강도'], ['when','시작 시점'], ['purpose','행동 목적'], ['title','행동 이름'],
] as const;
const noBreak = (rest:string) => /^(?:휴식\s*)?(?:없음|없이|0\s*분|쉬지 않음|무휴식)$/.test(rest.trim());
function describedTimeIssue(action: VisitAction, limit: number | null): Issue | undefined {
  for (const [key,label] of timedFields) {
    // Calendar times are not durations. Keep any separate instruction following a clock time.
    const field = action[key].normalize('NFKC').replace(/\d{1,2}\s*시\s*\d{1,2}\s*분(?:\s*\d{1,2}\s*초)?/g,' ');
    let durations=0;
    for (const match of field.matchAll(/\d+(?:\.\d+)?\s*(?:시간|분|초)(?:\s*\d+(?:\.\d+)?\s*(?:시간|분|초))*/g)) {
      const before = field.slice(0,match.index);
      const after = field.slice(match.index + match[0].length);
      if ((key==='when' || key==='alternative') && /^\s*(?:뒤|후|전)(?=\s|에|부터|까지|$)/.test(after) &&
          !/중단|멈|종료|정지|마치/.test(after)) continue;
      if (++durations>1 || /^\s*(?:씩|[×xX*]\s*\d)/.test(after) || /(?:반복|나누어|나눠|두\s*번|세\s*번|\d+\s*(?:회|번))/.test(field))
        return issue('unknown',label+'의 구간별 시간이나 반복을 확인하세요. “'+action[key]+'” · 휴식 포함 총시간 하나로 정리하세요.');
      const parts = [...match[0].matchAll(/(\d+(?:\.\d+)?)\s*(시간|분|초)/g)];
      const minutes = parts.reduce((sum,[,value,unit]) =>
        sum + Number(value) * (unit === '시간' ? 3600 : unit === '초' ? 1 : 60), 0) / 60;
      const overTotal = action.minutes != null && minutes > action.minutes;
      const continuous = noBreak(action.rest) || /연속(?:으로)?\s*$/.test(before) || /^\s*(?:간|동안)?\s*연속/.test(after);
      const overCap = limit != null && minutes > limit && (continuous || key==='alternative');
      if (!overTotal && !overCap) continue;
      if (/금지|않|이상|초과|미만|피하|피해|말고|중단/.test(field))
        return issue('unknown', `${label}에 적은 ${match[0]}이 실행량인지 제한인지 불명확합니다. 총시간과 원문을 대조하고 해당 지시를 다시 확인하세요.`);
      const boundary = overCap ? `회당 유산소 상한 ${limit}분` : `휴식 포함 총시간 ${action.minutes}분`;
      return issue('conflict', `${label}에 적은 ${match[0]}이 ${boundary}을 넘습니다. 원문과 대조해 수정하거나 보류하세요.`);
    }
  }
}
// A visit records elapsed time including breaks. Never subtract an assumed rest interval.
export function visitAerobicLimit(draft: VisitDraft, action: VisitAction): { hint: string; problem?: Issue } | null {
  const limit = draft.member.trainingProfile?.maxAerobicMinutes ?? null;
  if (action.kind !== 'exercise') return null;
  const card = CARDS.find(c => c.id === action.cardId) ?? CARDS.find(c => movementName(c.name) === movementName(action.title));
  if (card && card.kind !== 'aerobic') return null;
  const walk = isWalkAction(action);
  const preferred=walkingPreference(draft.preference);
  if (walk && !preferred && walkingCue(draft.preference) && /분|초|시간|상한|이내|미만|최대/.test(draft.preference)) {
    const hint='걷기 시간 조건을 확인한 뒤 선호·여건을 한 가지 기준으로 정정하세요. “'+draft.preference+'”';
    return {hint,problem:issue('unknown',hint)};
  }
  const question=walk ? walkingLimits(draft).find(q=>q.unclear || action.minutes==null || action.minutes>q.cap) : undefined;
  if (question) {
    const hint=question.hint+(preferred?.cap!=null ? ' 선호·여건 “'+draft.preference+'”' : '');
    return {hint,problem:issue(question.unclear || action.minutes==null ? 'unknown' : 'conflict',hint)};
  }
  const cap = walk ? preferred?.cap : null;
  const preference = cap==null ? '' : `선호·여건 “${draft.preference.trim()}” · 휴식 포함 총시간은 ${cap}분 이내로 확인하세요.`;
  if (cap!=null) {
    if (action.minutes==null || !Number.isFinite(action.minutes) || action.minutes<=0)
      return {hint:preference,problem:issue('unknown',preference)};
    if (action.minutes>cap)
      return {hint:preference,problem:issue('conflict',`${action.minutes}분은 선호 시간을 넘습니다. ${preference}`)};
  }
  if (!card && !walk && action.equipment!=='자전거' && !/걷기|보행|자전거|사이클|유산소|조깅|달리기/.test(action.title + action.purpose)) {
    if (limit == null) return null;
    const hint = '회당 유산소 상한이 있습니다. 운동 카드를 연결해 해당 여부를 확인하거나 행동을 보류하세요.';
    return { hint, problem: issue('unknown', hint) };
  }
  if (limit != null && (!factReady(draft.member.information) || draft.member.information.confirmedAt > seoulDate() ||
      !Number.isFinite(limit) || limit <= 0 || limit > 240)) {
    const hint = '정보·측정에서 회당 유산소 상한과 활동·실천 여건을 다시 확인하세요.';
    return { hint, problem: issue(draft.member.information.status === 'conflict' ? 'conflict' : 'unknown', hint) };
  }
  const hint = [preference,limit == null ? '휴식 포함 총시간과 안내 문구를 대조하세요.' :
    `확인한 회당 유산소 상한 ${limit}분. 상담에서는 휴식 포함 총시간을 상한 이내로 적어 주세요.`].filter(Boolean).join(' ');
  const note=visitNote(draft,action);
  if (note.issue) return {hint:note.hint,problem:issue(note.issue.status,note.issue.detail)};
  const problem = describedTimeIssue(action,limit);
  if (problem) return {hint,problem};
  if (limit == null) {
    const combined=[preference,note.hint].filter(Boolean).join(' ');
    return combined ? {hint:combined} : null;
  }
  if (action.minutes == null || !Number.isFinite(action.minutes) || action.minutes <= 0)
    return { hint, problem: issue('unknown', hint) };
  if (action.minutes > limit) {
    if (noBreak(action.rest))
      return { hint, problem: issue('conflict', `휴식 없는 ${action.minutes}분이 회당 유산소 상한 ${limit}분을 넘습니다. 소요 시간을 줄이거나 행동을 보류하세요.`) };
    return { hint, problem: issue('unknown', `휴식 포함 총 ${action.minutes}분 중 실제 유산소 시간이 상한 ${limit}분 이내인지 알 수 없습니다. 총시간을 줄이거나 행동을 보류하세요.`) };
  }
  return { hint };
}
function otherMovementIssue(draft:VisitDraft,action:VisitAction) {
  const fields=[['시작 방법',action.method],['여건이 어려울 때의 대안',action.alternative]];
  for (const [label,value] of fields) {
    const walk=walkingCue(value);
    if (!walk && !/자전거|사이클|유산소/.test(value)) continue;
    const primaryWalk=isWalkAction(action);
    const question=walk && !primaryWalk && walkingLimits(draft)[0];
    if (question) return issue('unknown',label+'의 걷기는 별도 행동으로 분리하세요. '+question.hint);
    if (walk && !primaryWalk && walkingCue(draft.preference) && /분|초|시간|상한|이내|미만|최대/.test(draft.preference))
      return issue('unknown',label+'의 걷기는 별도 행동으로 분리해 시간을 확인하세요. 선호·여건 “'+draft.preference+'”');
    const name=value.replace(/걸으|걷다/g,'걷기');
    const note=visitNoteIssue(draft.member,draft.date,{id:action.id,name,cardId:'',equipment:'',kind:'aerobic',minutes:action.minutes});
    if (note.issue) return issue(note.issue.status,label+' · '+note.issue.detail);
    const other=/자전거|사이클/.test(name) && !/자전거|사이클/.test(action.title) ||
      /걷기|보행/.test(name) && !/걷기|보행/.test(action.title);
    if (other && note.hint) return issue('unknown',label+'에 적힌 운동의 제한을 별도 행동에서 확인하세요. '+note.hint);
  }
}

function exerciseIssues(draft: VisitDraft, action: VisitAction, today: string): Issue[] {
  const issues: Issue[] = [], gate = exerciseGate(draft,today); if (gate) issues.push(gate);
  const restriction=actionRestriction(draft,action);
  if (restriction) issues.push(restriction);
  const stop=responseHold(draft.member,action.cardId,action.title,action.equipment);
  if (stop) issues.push(issue('conflict',stop));
  const type=everyday(action.cardId,action.title)?.sideType;
  if([action.title,action.purpose,action.when,action.where,action.method,action.amount,action.alternative,
    action.equipment,action.intensity,action.rest,action.adjustment,action.fieldCheck,
    ...tugDoseFields.map(k=>action.sideDose?.[k] ?? '')].some(tugMention))
    issues.push(issue('unsupported',tugNotice));
  const variant=!type && ambiguousVariant(action.title);
  if (variant)
    issues.push(issue('unsupported',facilityLimit(variant) || (variant==='unsupported-suspension'?suspensionLimit:variant==='unsupported-impact'?impactLimit:'동작 구분 필요. 운동 카드를 선택하거나 자세와 지지물이 드러나도록 행동 이름을 수정하세요.')));
  if(type==='cane' && assistanceConflict(action.sideDose,action.method)) issues.push(issue('conflict',assistanceMessage));
  const depthIssue=outsideDepth(type,action.sideDose,action.allocation?.primary?.tools?.depthCm);
  if(depthIssue) issues.push(issue('conflict',depthIssue));
  const values=[type==='water'||type==='cane'?action.where:'',action.method,action.amount,action.equipment,action.sideDose?.position,action.sideDose?.accessPlan,action.sideDose?.gait,action.sideDose?.companion];
  const mismatch=values.map(value=>facilityConflict(type,value)).find(Boolean) || caneConflict(type,action.allocation?.primary?.tools?.caneHand,[...values,action.alternative]);
  if(mismatch) issues.push(issue('unsupported',mismatch));
  if(type==='dome' && [action.intensity,action.purpose,action.adjustment,action.where,action.rest,action.fieldCheck,action.when].some(unsupportedDomeModel))
    issues.push(issue('unsupported','이 기종은 지원하지 않습니다. 등록한 모델과 안내 문구를 대조하세요.'));
  if(facilityAlternative(type,action.alternative)) issues.push(issue('unsupported','현장 확인이 필요한 운동은 대안 문구 대신 별도 운동 행동으로 추가하세요.'));
  if (suspension(type) && excludedMount(action.where)) issues.push(issue('unsupported',suspensionLimit));
  if (suspensionMention(action.alternative) || suspensionMention(action.backup?.equipment??''))
    issues.push(issue('unsupported','서스펜션은 별도 운동 행동으로 추가해 장비와 전용 고정점을 확인하세요.'));
  if ([action.method,action.amount,action.equipment,action.sideDose?.position,action.sideDose?.strapMark,action.sideDose?.reach]
      .some(value=>value && suspensionMismatch(type,value))) issues.push(issue('unsupported',suspensionLimit));
  if (impactVariant(action.alternative))
    issues.push(issue('unsupported','여건별 대안에 점프·투척을 넣을 수 없습니다. 지원하는 동작은 별도 운동 행동으로 추가해 현장 조건을 확인하세요.'));
  if ([action.method,action.amount,action.sideDose?.position].some(value=>value && impactMismatch(type,value)))
    issues.push(issue('unsupported',impactCorrection));
  if (type) {
    const info=sideMovement(type,action.sideDose);
    for (const problem of info.issues) issues.push(issue(problem.status,problem.message));
    if (action.minutes!=null || action.amount.trim() || action.rest.trim())
      issues.push(issue('conflict','일반 실행량과 좌우 실행량이 겹칩니다. 동작 카드를 다시 선택하세요.'));
    action={...action,amount:info.summary,rest:info.seconds!=null ? action.sideDose!.rest+'초' : '',
      minutes:info.seconds==null?null:info.seconds/60};
  } else if (action.sideDose) issues.push(issue('conflict','기존 좌우 실행량이 남았습니다. 카드를 다시 선택하세요.'));
  if (unresolved(action.equipment)) issues.push(issue('unknown', '사용할 장비를 확인하세요.'));
  else if (!draft.member.inventory && action.equipment !== '맨몸' && !draft.member.equipment.includes(action.equipment)) issues.push(issue('conflict', '필요 장비가 방문자의 확인된 사용 가능 장비에 없습니다.'));
  for (const p of visitStockIssues(draft,action,today)) issues.push(issue(p.status,p.message));
  if (!draft.member.inventory && missingSettings(action.equipment, draft.member.tools).length) issues.push(issue('unknown', '정보·측정에서 ' + action.equipment + ' 설정을 확인하세요.'));
  if (draft.member.inventory && action.backup===undefined) issues.push(issue('unknown','여건이 어려울 때의 대안에 필요한 장비가 있는지 확인하세요.'));
  if (unresolved(action.fieldCheck)) issues.push(issue('unknown', '현장에서 실제 확인한 동작·반응과 부하 결정 결과를 기록하세요.'));
  if ([action.amount,action.intensity,action.rest,action.adjustment,action.method,action.when,...(draft.member.inventory ? [] : [action.where]),action.alternative].some(unresolved)) issues.push(issue('unknown', '실행량·강도와 척도·휴식·조절/중단 방법을 확인하세요.'));
  if (ambiguousIntensity(action.intensity)) issues.push(issue('unknown', externalIntensity(action.intensity) ? externalIntensityNotice : '자체 노력도는 척도 범위(0~10)와 목표값을, 백분율은 적용 기준을 명시하세요.'));
  const card = everyday(action.cardId,action.title) ?? CARDS.find(c => c.id === action.cardId) ??
    CARDS.find(c => c.name === action.title.trim() && (draft.member.inventory || toolKeys(c.equipment).length || toolKeys(action.equipment).length));
  if (card && (action.equipment !== card.equipment || movementName(action.title) !== movementName(card.name))) issues.push(issue('conflict', '연결한 운동 카드의 이름·필요 장비와 행동이 다릅니다. 다른 카드를 선택하거나 직접 작성한 변형으로 분리해 다시 확인하세요.'));
  if (card?.kind === 'aerobic' || (!everyday(action.cardId,action.title) && action.cardId === '' && /\d\s*분/.test(action.amount))) {
    const stated = statedMinutes(action.amount);
    if (action.minutes === null || stated === null) issues.push(issue('unknown', '시간 운동의 실행량은 휴식 포함 총시간을 분 단위로 하나만 적고 행동 소요 시간과 일치시켜 주세요.'));
    else if (stated !== action.minutes) issues.push(issue('conflict', '실행량에 적은 총시간이 확인한 행동 소요 시간과 다릅니다.'));
  }
  if (action.minutes !== null && (!Number.isFinite(action.minutes) || action.minutes <= 0)) issues.push(issue('unknown', '확인한 소요 시간은 양수여야 합니다.'));
  const backup=otherMovementIssue(draft,action);
  if(backup) issues.push(backup);
  const aerobic = visitAerobicLimit(draft, action);
  if (aerobic?.problem) issues.push(aerobic.problem);
  if (draft.member.minutes !== null && (!Number.isFinite(draft.member.minutes) || draft.member.minutes <= 0 || action.minutes === null)) issues.push(issue('unknown', '행동 소요 시간과 방문자가 가능한 시간을 확인하세요.'));
  else if (draft.member.minutes !== null && action.minutes !== null && action.minutes > draft.member.minutes) issues.push(issue('conflict', '행동 소요 시간이 방문자가 가능한 시간을 넘습니다.'));
  return issues;
}
function approvedCheck(action: VisitAction): boolean {
  if (!action.checkType || !Object.hasOwn(VISIT_CHECK_TEMPLATES, action.checkType)) return false;
  const template = VISIT_CHECK_TEMPLATES[action.checkType];
  return (Object.keys(template) as (keyof CheckText)[]).every(field => action[field] === template[field]);
}
export function reviewVisit(draft: VisitDraft, reviewedAt = new Date()): VisitReview {
  const findings: VisitFinding[] = [];
  const add = (status: VisitFinding['status'], blocking: boolean, title: string, detail: string, actionId?: string) => findings.push({status, blocking, title, detail, ...(actionId ? { actionId } : {})});
  if (draft.handoff.active) add('conflict', true, '상담 중단·현장 인계', '기관의 확인된 대응 절차와 기록을 따르세요. 일반 안내 확정·전달을 진행하지 않습니다.');
  const hasValidDate = validDate(draft.date);
  if (!hasValidDate || unresolved(draft.professional)) add('unknown', true, '상담일·상담자 확인 필요', '실제 상담일과 확인자를 기록하세요.');
  if (hasValidDate && draft.date > seoulDate(reviewedAt)) add('conflict', true, '상담일이 미래입니다', '상담은 한국시간 기준 오늘 또는 그 이전의 실제 상담일로만 확정할 수 있습니다.');
  if ([draft.reason,draft.question,draft.summary].some(unresolved)) add('unknown', true, '상담 이유·질문·요점 필요', '오늘 방문 이유와 핵심 질문, 실제 설명할 내용을 정리하세요.');
  if (unresolved(draft.teachBack)) add('unknown', true, '이해·질문 기회 확인 기록 필요', '방문자의 말이나 질문, 설명 기회를 제공한 결과를 실제 확인한 만큼만 기록하세요.');
  if (!selectedBodyValid(draft.body,draft.selectedMetrics)) add('conflict', true, '선택한 체성분 수치 확인 필요', '날짜·지표·단위·확인자·측정 조건을 확인하거나 해당 지표 선택을 해제하세요.');
  else if (draft.selectedMetrics.length && draft.body && hasValidDate &&
      (draft.body.measuredOn > draft.date || draft.body.measuredOn > seoulDate(new Date(draft.body.confirmedAt))))
    add('conflict',true,'측정일 확인 필요','정보·측정에서 상담일과 자료 확인일을 넘는 측정일('+draft.body.measuredOn+')을 정정하거나 이번 안내에서 지표를 제외하세요.');
  for (const message of excludedDirections(draft))
    add('unknown',true,'안내문에 남은 실행 지시 확인',message);
  const selected = draft.actions.filter(a => a.status === 'selected');
  const held = draft.actions.filter(a => a.status === 'held');
  if (!selected.length && unresolved(draft.nextCheck)) add('unknown', true, '설명·추가 확인 내용 필요', '선택 행동이 없으면 보류 이유 또는 질문·선택 결과와 다음 확인 방법을 기록하세요.');
  if (new Set(draft.actions.map(a => a.id)).size !== draft.actions.length) add('conflict', true, '행동 식별 중복', '서로 다른 행동을 다시 등록하세요.');
  if (selected.length > 3) add('clear', false, '선택 행동 수 확인', '1~3개는 가독성을 위한 제안입니다. 선택한 행동을 혼자 설명·시작할 수 있는지 확인하세요.');
  for (const action of draft.actions) {
    if (action.kind!=='exercise' || action.status!=='candidate') continue;
    const restriction=actionRestriction(draft,action);
    if (restriction) add(restriction.status,false,(action.title || '운동')+' · 실행 목록에서 제외',
      restriction.detail+' 오늘의 요점·확인 사실·먼저 확인할 내용에 이전 실행 지시가 남아 있지 않은지 대조하세요.',action.id);
  }
  for (const action of held) {
    // Needing a check is a reason to hold an action, never a clearance to perform it.
    const needsCheck=/^확인\s*필요[.。!]*$/.test(action.holdReason.trim());
    if (unresolved(action.title) || (unresolved(action.holdReason) && !needsCheck)) add('unknown', true, '보류 행동의 이름·사유 필요', '실행 목록과 분리해 무엇을 왜 확인해야 하는지 기록하세요.', action.id);
    else add('held', false, `${action.title} · 확인 전 보류`, action.holdReason, action.id);
  }
  const entries: SlotEntry[] = [];
  const limits=walkingLimits(draft).filter(q=>!q.unclear);
  const walkLimit=Math.min(...limits.map(q=>q.cap),walkingPreference(draft.preference)?.cap ?? Infinity);
  for (const action of selected) {
    const location = action.kind==='exercise' && draft.member.inventory ? placeAt(draft.member.inventory,visitPlaceId(draft,action))?.name ?? '' : action.where;
    if (action.kind==='exercise' && location.trim() && action.when.trim()) {
      const type=everyday(action.cardId,action.title)?.sideType;
      const duration=type ? (sideMovement(type,action.sideDose).seconds ?? 0)/60 : action.minutes;
      if (duration!=null && duration>0 && Number.isFinite(duration)) {
        const card=CARDS.find(c=>c.id===action.cardId) ?? CARDS.find(c=>movementName(c.name)===movementName(action.title));
        const name=action.title+action.purpose;
        const kind=isWalkAction(action) ? 'walk' : card && card.kind!=='aerobic' ? 'other' :
          card?.id==='cycle' || action.equipment==='자전거' || /자전거|사이클/.test(name) ? 'cycle' :
          card?.kind==='aerobic' || /유산소|조깅|달리기/.test(name) ? 'aerobic' : 'other';
        entries.push({action,location,kind,minutes:duration,continuous:noBreak(action.rest)});
      }
    }
    if ([action.title,action.purpose,action.method,action.when,location,action.alternative].some(unresolved)) add('unknown', true, '선택 행동의 시작 방법 필요', '목적·행동·언제/어디서·수행 방법·어려울 때 대안을 기록하세요.',action.id);
    if (action.kind === 'exercise') for (const problem of exerciseIssues(draft, action, seoulDate(reviewedAt))) add(problem.status, true, '운동 행동 확인 필요', problem.detail, action.id);
    else if (action.kind !== 'check' || !approvedCheck(action)) add('unsupported', true, '선택할 수 있는 단발 확인 유형 필요', '질문·측정 조건·장소/장비 확인 중 하나의 안내 유형을 선택하세요. 직접 쓴 내용은 후보·보류로 두거나 실제 운동 행동으로 분리합니다.', action.id);
    else if (action.sideDose || action.recurrence !== 'once' || action.cardId !== '' || action.minutes !== null || [action.amount,action.intensity,action.rest,action.fieldCheck,action.equipment].some(nonblank)) add('conflict', true, '단발 확인 행동에 운동 용량이 섞임', '이 종류는 자료·질문을 한 번 확인하는 행동입니다. 운동 실행은 운동 행동으로 구분하세요.', action.id);
  }
  findings.push(...visitSlotFindings(draft,entries,walkLimit));
  if (!findings.some(f => f.blocking)) add('clear', false, selected.length ? '선택 행동과 확인 상태 검토 완료' : '설명·추가 확인 안내 검토 완료', '사람이 확인한 내용의 범위와 형식을 검토했습니다. 운동 적합성이나 임상 안전성을 승인하지 않습니다.');
  return { key: visitKey(draft), policyVersion: VISIT_POLICY, reviewedAt: reviewedAt.toISOString(), findings };
}
function freeze<T>(value: T): T { if (value && typeof value === 'object') { Object.freeze(value); for (const child of Object.values(value)) freeze(child); } return value; }
export function finalizeVisit(draft: VisitDraft, review: VisitReview | null, confirmedAt = new Date()): VisitFinal {
  if (!visitReviewCurrent(review, draft)) throw new Error('방문자·정보·선택 행동이 바뀌었습니다. 현재 상담을 다시 검토하세요.');
  const verified = reviewVisit(draft, confirmedAt);
  if (verified.findings.some(f => f.blocking)) throw new Error('미확인 또는 인계 상태를 검토하세요. 해결하지 못한 운동은 보류하고 설명 안내로 진행할 수 있습니다.');
  const selected = copy(draft.actions.filter(a => a.status === 'selected'));
  return freeze({ id: createEntryId(), visitId: draft.id, revision: draft.revision, kind: selected.length ? 'practice' : 'explanation',
    confirmedAt: verified.reviewedAt, policyVersion: VISIT_POLICY, draft: copy(draft), review: verified, selected, held: copy(draft.actions.filter(a => a.status === 'held')), body: selectedBody(draft) });
}
function shortenedVisitAction(action:VisitAction,minutes:number):VisitAction {
  return {...copy(action),minutes,amount:`총 ${minutes}분 이내 (휴식 포함)`,intensity:'',rest:''};
}
// Leave the original instructions intact and never drop a duration-specific restriction.
export function visitTimeObstacle(draft:VisitDraft, action:VisitAction, targetMinutes:number):string|undefined {
  if (action.kind!=='exercise' || CARDS.find(c=>c.id===action.cardId)?.kind!=='aerobic') return;
  for (const [key,label] of timedFields) {
    const text=action[key].normalize('NFKC').replace(/\s/g,'').replaceAll('고정식자전거','자전거');
    if (/금지|고정|최소|반드시|줄이지|줄이면안|단축불가|변경불가|줄일수없|시간(?:은|을)?유지|(?:분|초|시간)(?:이상|이하로줄이지)/.test(text))
      return label+'에 고정 또는 제한 지시가 있습니다. 기존 지시와 변경 가능 여부를 먼저 확인하세요.';
  }
  if (/\d\s*(?:분|초|시간)/.test(action.intensity.normalize('NFKC')) ||
      /\d\s*(?:분|초|시간)/.test(action.rest.normalize('NFKC').replace(/(?:총|전체)\s*(\d+(?:\.\d+)?)\s*분\s*이내/g,
          (original,minutes)=>Number(minutes)===action.minutes ? '' : original)))
    return '강도 또는 휴식에 따로 정한 시간이 있습니다. 기존 안내를 대조하고 직접 수정하세요.';
  if (action.amount.trim() && (statedMinutes(action.amount)==null || statedMinutes(action.amount)!==action.minutes))
    return '기존 실행량과 총시간을 대조한 뒤 단축하세요.';
  // A selected dose loses its field approval. Never transfer its effort or rest automatically.
  const next=shortenedVisitAction(action,targetMinutes);
  return actionRestriction(draft,next)?.detail ?? otherMovementIssue(draft,next)?.detail ?? visitAerobicLimit(draft,next)?.problem?.detail;
}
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
