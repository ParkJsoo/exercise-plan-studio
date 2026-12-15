import { healthLimitText } from '../restrictionNotes';
import { mentionsDose, writtenLimit } from '../doseLimits';
import { createEntryId } from '../entryId';
import { sessionEnvironment } from '../sessionEquipment';
import { secondsLabel } from '../sideDose';
import { unresolved } from '../tools';
import { canExtendAerobicExercise, CARDS, equipmentAvailable } from './catalog';
import { executionTextFields } from './constraints';
import { standardProgression } from './edit';
import { confirmedTraining, factReady } from './member';
import { reviewKey, reviewPlan } from './review';
import { finitePositive, sessionMinutes, sessionTimingReady } from './timing';
import type { AlternativeRequest, Exercise, Member, Plan, Session } from './types';

function limitWords(text:string) {
  return text.normalize('NFKC').replace(/\s/g,'').replaceAll('고정식자전거','자전거')
    .replace(/제한(?:사항|조건)?[:：]?(?:없음|없습니다|없다|해당없음)/g,'');
}

function extensionProhibited(text:string) {
  const value=limitWords(text).replace(/(?:불편|통증|증상|이상|반응)(?:이)?(?:발생)?(?:시|있으면|나타나면)(?:해당)?(?:걷기|자전거|운동|유산소)?(?:을|를)?(?:즉시)?중단/g,'');
  return /금지|불가|하지말|하지마|늘리지|보류|(?:donot|no)increase/i.test(value) ||
    /(?:늘리면|늘려선|늘려서는|늘려도|증량하면|연장하면|변경하면|길게하면)(?:절대|절대로)?안/.test(value) ||
    /(?:연장|증량|변경|늘리기|증가)(?:은|는)?[:·]?[xX×✕]/.test(value) ||
    /(?:보행량|운동량|시간|분량)(?:은|는|을|를)?(?:그대로|고정|유지)/.test(value) ||
    /(?:연장|추가|증량|증가|변경|늘리기)(?:은|는)?(?:안|없|불허|하지않|제한|할수없)/.test(value) ||
    /(?:걷기|보행|유산소|자전거|운동)(?:운동)?(?:시간|분량)?(?:은|는|을|를|만)?(?:즉시|당분간|오늘은?|현재|현행|기존|그대로)?(?:유지|고정|제한|늘리면안|중단|중지|제외|금함|그대로|하지않|하지못)/.test(value) ||
    /(?:시간|분량|운동량|현행|기존|그대로|분|초)(?:은|는|을|를|만|으로|로)?(?:현행|기존|그대로)?(?:유지|고정|둔다|두세요|변경없|변경하지|바꾸지)/.test(value);
}

// A custom progression can only be compared as an explicitly checked initial dose.
// Never interpret arbitrary wording as permission to advance the programme.
function initialAerobicObstacle(member:Member,plan:Plan,session:Session,ex:Exercise) {
  const card=CARDS.find(c=>c.id===ex.cardId);
  const profile=member.trainingProfile;
  if (!card || !['walk','cycle'].includes(card.id) || ex.name!==card.name || ex.purpose!==card.purpose ||
      ex.equipment!==card.equipment || ex.sourceQuote.trim() || ex.sets!=null || ex.reps!=null || ex.sideDose ||
      ex.blockMinutes!=null || ex.orderId || session.circuit)
    return '단일 걷기·고정식 자전거의 시간만 비교할 수 있습니다. 별도 지시와 운동 구성을 직접 대조하세요.';
  if (!confirmedTraining(member) || !factReady(member.health,true) || !factReady(member.restrictions,true))
    return '건강·운동 제한과 기본 정보의 출처 및 확인일을 먼저 확인하세요.';
  if (!profile || profile.aerobicCardId!==ex.cardId || !finitePositive(profile.maxAerobicMinutes))
    return '현재 수행하는 유산소 운동과 확인한 회당 유산소 시간 상한이 필요합니다.';
  if (profile.startAerobicMinutes!=null)
    return '이미 합의한 유산소 시작 시간이 있습니다. 새 분량을 다시 합의하고 직접 반영하세요.';
  if (unresolved(plan.progression) || executionTextFields.some(field=>unresolved(ex[field])))
    return '진행 조건과 유산소 수행 지시의 미확인 내용을 먼저 보완하세요.';
  const progression=standardProgression(plan)?'':plan.progression;
  const fields=[progression,session.title,member.information.value,healthLimitText(member),
    ...session.exercises.flatMap(e=>[e.sourceQuote,...executionTextFields.map(k=>e[k])])];
  // An observed duration in the history is not itself a limit on the new session.
  const historyLimit=[member.experience,member.activity].some(text=>
    /제한|미정|미확인|상한|초과|이내|최대|넘지|넘기지|이하|미만|까지만/.test(limitWords(text)));
  if (historyLimit || fields.some(text=>{
    const value=limitWords(text);
    return extensionProhibited(text) || /하지않|안됨|안돼|제외|제한|미정|미확인|고정|상한|초과|이내|최대|넘지|넘기지|이하|미만|까지만/.test(value) ||
      /(?:현행|기존|그대로|시간|분량|운동량)(?:은|는|을|를)?유지|(?:\d|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)분|\dmin/i.test(value);
  }) || [progression,...executionTextFields.map(k=>ex[k])].some(mentionsDose))
    return '진행 조건·회원 기록이나 운동 지시에 별도 분량 또는 제한이 있습니다. 원문을 대조하고 직접 조정하세요.';
  const blocker=reviewPlan(member,plan).findings.find(f=>f.blocking && (!f.sessionId || f.sessionId===session.id));
  if (blocker) return blocker.title+' · '+blocker.detail;
}

// Both the preview and its empty state must use the same limiting conditions.
function aerobicRange(member:Member,plan:Plan,session:Session,request:AlternativeRequest) {
  if (member.rehab || member.goal==='rehab' || plan.goal==='rehab') return '재활 회차는 허용 지시의 시간과 진행 조건을 직접 대조하세요.';
  if (!plan.sourceConfirmed) return '원문의 일정과 운동량을 먼저 확인하세요.';
  if (plan.origin==='imported' || plan.sourceText.trim()) return '가져온 계획은 원문에 적힌 제한을 대조한 뒤 유산소 시간을 직접 수정하세요.';
  if (!sessionTimingReady(session) || !finitePositive(member.minutes)) return '회당 가능 시간과 각 운동의 실행량·휴식을 먼저 확인하세요.';
  const maxAdded=request.maxAddedAerobicMinutes;
  if (!finitePositive(maxAdded) || !Number.isSafeInteger(maxAdded*2))
    return '최대 추가 유산소 시간을 0.5분(30초) 단위로 입력하세요.';
  if (request.targetMinutes!=null && !finitePositive(request.targetMinutes)) return '목표 시간을 양수로 입력하세요.';
  if ([member.information,member.health,member.restrictions].some(f=>f.status==='conflict'))
    return '회원 정보와 건강·제한 기록에서 상충하는 내용을 먼저 확인하세요.';
  if (member.restrictions.status==='confirmed' || member.restrictions.value.trim())
    return '운동 제한에 적힌 조건을 직접 대조하세요. 시간을 자동으로 늘리지 않습니다.';
  if ([healthLimitText(member),member.information.value,member.activity,member.experience,session.title,
      ...session.exercises.flatMap(ex=>[ex.sourceQuote,...executionTextFields.map(k=>ex[k])])].some(
      text=>writtenLimit(text) || extensionProhibited(text)))
    return '회원 정보나 회차에 적힌 분량 제한을 직접 대조하세요. 시간을 자동으로 늘리지 않습니다.';
  const cap=member.trainingProfile?.maxAerobicMinutes;
  if (cap!=null && !confirmedTraining(member)) return '기본 정보·환경에서 유산소 시간 상한의 출처와 확인일을 다시 확인하세요.';
  const choices=session.exercises.filter(e=>e.kind==='aerobic');
  const [aerobic]=choices;
  if (choices.length!==1) return '이 회차의 유산소 운동은 '+choices.length+'개입니다. 기존 걷기나 실내 자전거 한 가지가 있을 때만 자동으로 늘릴 수 있습니다.';
  if (!finitePositive(aerobic.minutes)) return '기존 유산소 운동 시간을 먼저 확인하세요.';
  const initial=!standardProgression(plan) || !canExtendAerobicExercise(aerobic);
  if (initial) {
    const problem=initialAerobicObstacle(member,plan,session,aerobic);
    if (problem) return problem;
    if (!finitePositive(request.targetMinutes)) return '진행 조건을 대조할 정확한 회차 목표 시간을 입력하세요.';
  }
  if (!equipmentAvailable(sessionEnvironment(member,session),aerobic.equipment))
    return aerobic.name+'에 필요한 장비를 이 회차에서 사용할 수 있는지 확인하세요.';
  const before=sessionMinutes(session);
  const limit=Math.min(request.targetMinutes??member.minutes,member.minutes);
  const room=(cap??Infinity)-aerobic.minutes;
  // Try the upper half-minute boundary first, then check the actual recomputed session.
  const upper=Math.ceil(Math.min(limit-before,room,maxAdded)*2)/2;
  const duration=(added:number)=>Number((aerobic.minutes!+added).toPrecision(15));
  let reached=before;
  for (const added of [upper,upper-0.5]) {
    if (added<0.5 || added>maxAdded) continue;
    const minutes=duration(added);
    if (cap!=null && minutes>cap) continue;
    const exercises=session.exercises.map(e=>e===aerobic?{...e,minutes}:e);
    const after=sessionMinutes({...session,exercises});
    if (after>limit) continue;
    if (!initial || after===request.targetMinutes) return {aerobic,minutes,limit,before,initial};
    reached=after;
    break;
  }
  if (initial && request.targetMinutes!>before) {
    const target=request.targetMinutes!;
    const required=duration(target-before);
    const time=(n:number)=>n>0 && n<1/60?'1초 미만':secondsLabel(Math.round(n*60));
    const constraints=[
      required>cap! && '확인한 유산소 상한 '+time(cap!),
      target>member.minutes && '회당 가능 시간 '+time(member.minutes),
      required>duration(maxAdded) && '최대 추가 시간 '+time(maxAdded)
    ].filter(Boolean).join(' · ') || '추가 시간은 30초 단위';
    return '목표 '+time(target)+'에 필요한 '+aerobic.name+' '+time(required)+' · '+constraints+
      '. 가능한 회차 '+time(reached)+' · 목표보다 '+time(target-reached)+' 부족합니다. 목표를 다시 합의하세요.';
  }
  if (cap!=null && duration(0.5)>cap)
    return '현재 유산소 '+aerobic.minutes+'분 · 확인한 상한 '+cap+'분. 30초 이상 늘릴 수 없습니다. 기존 상한을 대조하세요.';
  return '현재 회차 '+secondsLabel(Math.round(before*60))+' · 적용 상한 '+limit+'분. 30초 이상 늘릴 여유가 없습니다. 목표 시간과 회당 가능 시간을 확인하세요.';
}

// An opaque, transient key binds acknowledgement to the reviewed values, never to free text alone.
const initialChecks=new WeakMap<Plan,{member:Member; signature:string; key:string}>();

function initialSignature(member:Member,plan:Plan,request:AlternativeRequest) {
  return JSON.stringify([reviewKey(member,plan),request.sessionId,request.reason,request.goal,
    request.targetMinutes,request.maxAddedAerobicMinutes]);
}

export function aerobicConfirmation(member:Member,plan:Plan,request:AlternativeRequest) {
  const prior=initialChecks.get(plan);
  initialChecks.delete(plan);
  if (request.scope!=='session' || request.objective!=='extend_aerobic') return;
  const session=plan.sessions.find(s=>s.id===request.sessionId);
  if (!session) return;
  const range=aerobicRange(member,plan,session,request);
  if (typeof range==='string' || !range.initial) return;
  const signature=initialSignature(member,plan,request);
  const key=prior?.member===member && prior.signature===signature?prior.key:createEntryId();
  initialChecks.set(plan,{member,signature,key});
  return {key,exercise:range.aerobic,minutes:range.minutes};
}

export function aerobicExtension(member:Member,plan:Plan,session:Session,request:AlternativeRequest) {
  const range=aerobicRange(member,plan,session,request);
  if (typeof range==='string') return range;
  if (!range.initial) return request.aerobicConfirmationKey===undefined ? range : '변경된 조건에서 다시 비교하세요.';
  const checked=initialChecks.get(plan);
  if (!checked || checked.member!==member || request.aerobicConfirmationKey!==checked.key ||
      checked.signature!==initialSignature(member,plan,request))
    return '별도로 작성한 진행 조건과 수행 지시를 대조하고 이 회차의 초기 분량 변경이 허용되는지 확인하세요.';
  return range;
}
