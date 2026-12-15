import { copy } from './draft';
import { walkingCue } from '../restrictionNotes';
import { visitNoteIssue } from '../aerobicNotes';
import { movementName } from '../everyday';
import { CARDS, seoulDate, factReady } from '../model';
import { type VisitAction, type VisitDraft, type Issue, issue } from './types';
import { actionRestriction, visitNote } from './restrictions';

// A complete, single preference can narrow the discussion. It never fills an agreement.
export function isWalkAction(action:VisitAction) {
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
export function walkingLimits(draft:VisitDraft) {
  return [walkingQuestion(draft.reason,'방문 이유'),walkingQuestion(draft.question,'질문')]
    .filter(q=>q!==undefined);
}
export function walkingPreference(source:string) {
  const text=source.normalize('NFKC').trim().replace(/[.。!]$/,'').replace(/\s+/g,' ')
    .replace(/(이내|이하|까지)(?:입니다| *\(휴식 *포함\))$/,'$1');
  const match=/^(?:(?:아침|점심|저녁|식사|출근|퇴근) *(?:식사 *)?(?:후|뒤|전) *)?(?:(?:실내|평지|사무실|집) *)?(?:(?:복도|통로) *)?(?:에서 *)?걷기 *(?:만 *)?(?:(?:휴식 *포함 *)?(?:총 *)?(?:(?:최대 *)?(\d{1,3}(?:\.\d+)?) *분 *(?:이내|이하|까지)|최대 *(\d{1,3}(?:\.\d+)?) *분) *)?(?:선호|가능|원함|선호합니다|가능합니다)?$/.exec(text);
  if (!match) return null;
  const cap=match[1] ?? match[2];
  return cap && Number(cap)<=0 ? null : {cap:cap ? Number(cap) : null};
}

export function statedMinutes(text: string): number | null {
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
export const noBreak = (rest:string) => /^(?:휴식\s*)?(?:없음|없이|0\s*분|쉬지 않음|무휴식)$/.test(rest.trim());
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
export function otherMovementIssue(draft:VisitDraft,action:VisitAction) {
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

export function shortenedVisitAction(action:VisitAction,minutes:number):VisitAction {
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
