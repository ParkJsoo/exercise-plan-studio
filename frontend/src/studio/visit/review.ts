import { editionState } from '../plan/evidence';
import { edition } from '../plan/references';
import { freezeSnapshot } from '../snapshot';
import { externalIntensity, externalIntensityNotice } from '../importIntensity';
import { excludedDirections } from '../visitDirections';
import { visitSlotFindings, type SlotEntry } from '../visitSlots';
import { responseHold } from '../trainingResponse';
import { tugDoseFields, tugMention, tugNotice } from '../assessment';
import { assistanceConflict, assistanceMessage, caneConflict, facilityAlternative, outsideDepth, facilityConflict, facilityLimit, unsupportedDomeModel } from '../facility';
import { ambiguousVariant, sideMovement } from '../sideMovement';
import { impactVariant, impactCorrection, impactLimit, impactMismatch } from '../impact';
import { excludedMount, suspension, suspensionLimit, suspensionMismatch, suspensionMention } from '../suspension';
import { everyday, movementName } from '../everyday';
import { visitPlaceId, visitStockIssues } from '../visitEquipment';
import { placeAt } from '../inventory';
import { missingSettings, toolKeys, unresolved } from '../tools';
import { createEntryId } from '../entryId';
import { ambiguousIntensity, CARDS, seoulDate, validDate } from '../model';
import { validReading, type BodyMeasurement } from '../bodyMeasurement';
import { type VisitAction, type VisitDraft, type VisitFinding, type VisitReview, type VisitFinal, type Issue, issue } from './types';
import { VISIT_POLICY, copy, nonblank, visitKey, visitReviewCurrent, approvedCheck } from './draft';
import { exerciseGate, actionRestriction, needsIndividualReview } from './restrictions';
import { isWalkAction, walkingLimits, walkingPreference, statedMinutes, noBreak, visitAerobicLimit, otherMovementIssue } from './duration';

function selectedBody(draft: VisitDraft): BodyMeasurement | null {
  if (!draft.body || !draft.selectedMetrics.length) return null;
  const result = copy(draft.body); result.values = result.values.filter(v => draft.selectedMetrics.includes(v.metric)); return result;
}
function selectedBodyValid(body: BodyMeasurement | null, metrics: string[]): boolean {
  if (!metrics.length) return true;
  if (!body || !validDate(body.measuredOn) || !body.confirmedBy.trim() || !Number.isFinite(Date.parse(body.confirmedAt)) ||
    !body.conditions.trim() || new Set(metrics).size !== metrics.length) return false;
  return metrics.every(metric => {
    const rows = body.values.filter(row => row.metric === metric);
    return rows.length === 1 && validReading(metric, rows[0].value, rows[0].unit);
  });
}

export function exerciseRestrictions(draft: VisitDraft, action: VisitAction, today: string): Issue[] {
  const issues: Issue[] = [], gate = exerciseGate(draft,today); if (gate) issues.push(gate);
  const restriction=actionRestriction(draft,action);
  if (restriction) issues.push(restriction);
  const stop=responseHold(draft.member,action.cardId,action.title,action.equipment);
  if (stop) issues.push(issue('conflict',stop));
  return issues;
}

function exerciseIssues(draft: VisitDraft, action: VisitAction, today: string, timing:ReturnType<typeof actionTiming>): Issue[] {
  const issues=exerciseRestrictions(draft,action,today);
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
  issues.push(...timing.issues);
  action=timing.timed;
  if (unresolved(action.equipment)) issues.push(issue('unknown', '사용할 장비를 확인하세요.'));
  else if (!draft.member.inventory && action.equipment !== '맨몸' && !draft.member.equipment.includes(action.equipment)) issues.push(issue('conflict', '필요 장비가 방문자의 확인된 사용 가능 장비에 없습니다.'));
  for (const p of visitStockIssues(draft,action,today)) issues.push(issue(p.status,p.message));
  if (!draft.member.inventory && missingSettings(action.equipment, draft.member.tools).length) issues.push(issue('unknown', '정보·측정에서 ' + action.equipment + ' 설정을 확인하세요.'));
  if (draft.member.inventory && action.backup===undefined) issues.push(issue('unknown','여건이 어려울 때의 대안에 필요한 장비가 있는지 확인하세요.'));
  if (unresolved(action.fieldCheck)) issues.push(issue('unknown', '현장에서 실제 확인한 동작·반응과 부하 결정 결과를 기록하세요.'));
  if ([action.amount,action.intensity,action.rest,action.adjustment,action.method,action.when,...(draft.member.inventory ? [] : [action.where]),action.alternative].some(unresolved)) issues.push(issue('unknown', '실행량·강도와 척도·휴식·조절/중단 방법을 확인하세요.'));
  if (ambiguousIntensity(action.intensity)) issues.push(issue('unknown', externalIntensity(action.intensity) ? externalIntensityNotice : '자체 노력도는 척도 범위(0~10)와 목표값을, 백분율은 적용 기준을 명시하세요.'));
  const card = exerciseCard(draft,action);
  if (card && (action.equipment !== card.equipment || movementName(action.title) !== movementName(card.name))) issues.push(issue('conflict', '연결한 운동 카드의 이름·필요 장비와 행동이 다릅니다. 다른 카드를 선택하거나 직접 작성한 변형으로 분리해 다시 확인하세요.'));
  return [...issues,...exerciseTimeIssues(draft,action,card)];
}

function exerciseDose(action:VisitAction,issues:Issue[]){
  const type=everyday(action.cardId,action.title)?.sideType;
  if (type) {
    const info=sideMovement(type,action.sideDose);
    for (const problem of info.issues) issues.push(issue(problem.status,problem.message));
    if (action.minutes!=null || action.amount.trim() || action.rest.trim())
      issues.push(issue('conflict','일반 실행량과 좌우 실행량이 겹칩니다. 동작 카드를 다시 선택하세요.'));
    action={...action,amount:info.summary,rest:info.seconds!=null ? action.sideDose!.rest+'초' : '',
      minutes:info.seconds==null?null:info.seconds/60};
  } else if (action.sideDose) issues.push(issue('conflict','기존 좌우 실행량이 남았습니다. 카드를 다시 선택하세요.'));
  return action;
}

function exerciseCard(draft:VisitDraft,action:VisitAction){
  return everyday(action.cardId,action.title) ?? CARDS.find(c => c.id === action.cardId) ??
    CARDS.find(c => c.name === action.title.trim() && (draft.member.inventory || toolKeys(c.equipment).length || toolKeys(action.equipment).length));
}

export function exerciseTimeIssues(draft:VisitDraft,action:VisitAction,card=exerciseCard(draft,action)):Issue[]{
  const issues:Issue[]=[];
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

export function walkingCap(draft:VisitDraft){
  const limits=walkingLimits(draft).filter(q=>!q.unclear);
  return Math.min(...limits.map(q=>q.cap),walkingPreference(draft.preference)?.cap ?? Infinity);
}

// The editor can show a duration before a time and place are available.
// Only complete entries participate in same-slot accounting.
export function actionTiming(draft:VisitDraft,action:VisitAction){
  const location=action.kind==='exercise' && draft.member.inventory ? placeAt(draft.member.inventory,visitPlaceId(draft,action))?.name ?? '' : action.where;
  const issues:Issue[]=[];
  const timed=action.kind==='exercise'?exerciseDose(action,issues):action;
  const duration=timed.minutes;
  const minutes=action.kind==='exercise' && duration!=null && duration>0 && Number.isFinite(duration) ? duration : null;
  let entry:SlotEntry|undefined;
  if(minutes!=null && location.trim() && action.when.trim()){
    const card=CARDS.find(c=>c.id===action.cardId) ?? CARDS.find(c=>movementName(c.name)===movementName(action.title));
    const name=action.title+action.purpose;
    const kind=isWalkAction(action) ? 'walk' : card && card.kind!=='aerobic' ? 'other' :
      card?.id==='cycle' || action.equipment==='자전거' || /자전거|사이클/.test(name) ? 'cycle' :
      card?.kind==='aerobic' || /유산소|조깅|달리기/.test(name) ? 'aerobic' : 'other';
    entry={action,location,kind,minutes,continuous:noBreak(action.rest)};
  }
  return {location,minutes,entry,timed,issues};
}

export function reviewVisit(draft: VisitDraft, reviewedAt = new Date()): VisitReview {
  const findings: VisitFinding[] = [];
  const add = (status: VisitFinding['status'], blocking: boolean, title: string, detail: string, actionId?: string) => findings.push({status, blocking, title, detail, ...(actionId ? { actionId } : {})});
  if (draft.handoff.active) add('conflict', true, '상담 중단·현장 인계', '기관의 확인된 대응 절차와 기록을 따르세요. 일반 안내 확정·전달을 진행하지 않습니다.');
  if(draft.guideline){
    const {digest,sentence}=draft.guideline;
    const row=edition.rows.find(r=>r.sentence.split(' [')[0]===sentence);
    const {age}=draft.member;
    if(!row || digest!==edition.digest || editionState(seoulDate(reviewedAt))!=='active' ||
      (age!==null && (age<row.min || age>row.max)) || needsIndividualReview(draft))
      add('conflict',true,'일반 지침 다시 확인','판본·기한 또는 대상 조건이 맞지 않습니다. 상담 요점에서 가져온 지침을 제외하고 직접 설명하세요.');
  }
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
  const walkLimit=walkingCap(draft);
  for (const action of selected) {
    const timing=actionTiming(draft,action);
    const {location,entry}=timing;
    if(entry)entries.push(entry);
    if ([action.title,action.purpose,action.method,action.when,location,action.alternative].some(unresolved)) add('unknown', true, '선택 행동의 시작 방법 필요', '목적·행동·언제/어디서·수행 방법·어려울 때 대안을 기록하세요.',action.id);
    if (action.kind === 'exercise') for (const problem of exerciseIssues(draft, action, seoulDate(reviewedAt),timing)) add(problem.status, true, '운동 행동 확인 필요', problem.detail, action.id);
    else if (action.kind !== 'check' || !approvedCheck(action)) add('unsupported', true, '선택할 수 있는 단발 확인 유형 필요', '질문·측정 조건·장소/장비 확인 중 하나의 안내 유형을 선택하세요. 직접 쓴 내용은 후보·보류로 두거나 실제 운동 행동으로 분리합니다.', action.id);
    else if (action.sideDose || action.recurrence !== 'once' || action.cardId !== '' || action.minutes !== null || [action.amount,action.intensity,action.rest,action.fieldCheck,action.equipment].some(nonblank)) add('conflict', true, '단발 확인 행동에 운동 용량이 섞임', '이 종류는 자료·질문을 한 번 확인하는 행동입니다. 운동 실행은 운동 행동으로 구분하세요.', action.id);
  }
  findings.push(...visitSlotFindings(draft,entries,walkLimit));
  if (!findings.some(f => f.blocking)) add('clear', false, selected.length ? '선택 행동과 확인 상태 검토 완료' : '설명·추가 확인 안내 검토 완료', '사람이 확인한 내용의 범위와 형식을 검토했습니다. 운동 적합성이나 임상 안전성을 승인하지 않습니다.');
  return { key: visitKey(draft), policyVersion: VISIT_POLICY, reviewedAt: reviewedAt.toISOString(), findings };
}
export function finalizeVisit(draft: VisitDraft, review: VisitReview | null, confirmedAt = new Date()): VisitFinal {
  if (!visitReviewCurrent(review, draft)) throw new Error('방문자·정보·선택 행동이 바뀌었습니다. 현재 상담을 다시 검토하세요.');
  const verified = reviewVisit(draft, confirmedAt);
  if (verified.findings.some(f => f.blocking)) throw new Error('미확인 또는 인계 상태를 검토하세요. 해결하지 못한 운동은 보류하고 설명 안내로 진행할 수 있습니다.');
  const selected = copy(draft.actions.filter(a => a.status === 'selected'));
  return freezeSnapshot({ id: createEntryId(), visitId: draft.id, revision: draft.revision, kind: selected.length ? 'practice' : 'explanation',
    confirmedAt: verified.reviewedAt, policyVersion: VISIT_POLICY, draft: copy(draft), review: verified, selected, held: copy(draft.actions.filter(a => a.status === 'held')), body: selectedBody(draft) });
}
