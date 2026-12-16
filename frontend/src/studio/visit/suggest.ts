import { responseHold } from '../trainingResponse';
import { everyday } from '../everyday';
import { visitPlaceId } from '../visitEquipment';
import { allocateCard, loan, pickStock, placeAt, requirement } from '../inventory';
import { sessionEnvironment } from '../sessionEquipment';
import { missingSettings, unresolved } from '../tools';
import { CARDS, GOAL_LABELS, seoulDate } from '../model';
import { type VisitAction, type VisitDraft } from './types';
import { createVisitAction, setVisitCheckType } from './draft';
import { exerciseGate, actionRestriction, visitNote } from './restrictions';
import { walkingLimits, walkingPreference } from './duration';

export function cardSuggestion(draft: VisitDraft, cardId: string, prior?:VisitAction): VisitAction {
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

// These are editable prompts only. Agreement, amount, elapsed time and observed response stay blank.
export function discussionCandidate(draft: VisitDraft, id: string): VisitAction {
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
