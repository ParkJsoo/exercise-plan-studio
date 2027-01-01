import { aerobicNoteIssue } from '../../aerobicNotes';
import { comparable, everyday } from '../../everyday';
import { choiceIssue, preference } from '../../exerciseChoicesModel';
import { allocationLabel } from '../../inventory';
import { orderFor } from '../../rehabOrders';
import { doseText, matchesRecord, selectedRecords } from '../../resistanceDose';
import { assignStock, equipmentIssues, sessionEnvironment } from '../../sessionEquipment';
import { sideInfo } from '../../sideMovement';
import { setupLabel, toolKeys } from '../../tools';
import { allowedExercise, CARDS, equipmentAvailable, makeExercise, setupMatches } from '../catalog';
import { exerciseRestriction } from '../constraints';
import { editPlan } from '../edit';
import { confirmedTraining } from '../member';
import { compareObservation, namedMovement, replacementLimit, startChange } from '../replace';
import { exerciseIdentity } from '../resistance';
import { usableResistance } from '../selection';
import { sessionMinutes, sessionTimeText, sessionTimingReady } from '../timing';
import type { Alternative, Exercise, Session } from '../types';
import type { CandidateSearch } from './candidates';

export function exerciseOptions(search: CandidateSearch, session: Session) {
  const {member, plan, request, reasons, only, restricted, notes, push, objective} = search;
  const {targetEquipment} = request;
  const env = sessionEnvironment(member, session);
  const exercise = session.exercises.find((item) => item.id === request.exerciseId);
  if (!exercise) return;
  if (objective === 'use_start') {
    const next=startChange(member,plan,request);
    if (typeof next==='string') return;
    const after=next.sessions.find(s=>s.id===session.id)!;
    const over=member.preferredMinutes!=null && sessionMinutes(after)>member.preferredMinutes;
    push(exercise.name+' · 선택한 시작량 반영','이 회차의 세트·반복·휴식만 선택한 값으로 맞춥니다.',
      (over?'희망 시간 '+member.preferredMinutes+'분을 넘습니다. ':'')+
      '기존 분량을 다르게 정한 이유와 수행 반응을 확인하세요.'+
      (!next.sourceConfirmed?' 적용 후 원문을 다시 대조하세요.':''),next);
    return;
  }
  if (!restricted && replacementLimit(member,plan,session,exercise)) return;
  const previousMovement = everyday(exercise.cardId,exercise.name);
  const from=restricted ? orderFor(member.rehab!,exercise) : undefined;
  if (restricted && from?.role!=='choice') return;
  const candidates = restricted ? member.rehab!.allowed.filter(row=>row.role==='choice' &&
    row.group?.trim()===from!.group?.trim() && row.sideDose?.mode===from!.sideDose?.mode).map(allowedExercise)
    : CARDS.filter(card => card.kind === exercise.kind && card.purpose === exercise.purpose &&
      !session.exercises.some(e=>namedMovement(e,card)) && comparable(exerciseIdentity(exercise),card.id)).map(card => ({
      ...makeExercise(card.id, env.tools), sets: exercise.sets, reps: exercise.reps, minutes: exercise.minutes, restSeconds: exercise.restSeconds,
    }));
  if (reasons && only && exercise.kind==='resistance' && !candidates.some(c=>only.includes(c.cardId)))
    reasons.push('수행 확인 목록에서 이번 회차의 ‘'+exercise.purpose+'’ 동작과 바꿀 운동을 찾지 못했습니다. 기존 동작과 확인 기록을 대조하세요.');
  const missingEquipment=new Set<string>();
  for (const raw of candidates) {
    if (!restricted && (exerciseIdentity(exercise)===raw.cardId ||
      session.exercises.some(e=>e.id!==exercise.id && exerciseIdentity(e)===raw.cardId))) continue;
    if (targetEquipment!==undefined && raw.equipment!==targetEquipment) continue;
    if (reasons && restricted && raw.cardId!==exercise.cardId) {
      const issue=exerciseRestriction(member,raw);
      if(issue){reasons.push(issue.detail);continue;}
    }
    const excluded=choiceIssue(member,session.date,raw);
    if(excluded){reasons?.push(excluded);continue;}
    if (only && raw.kind==='resistance' && !only.includes(raw.cardId)) continue;
    if (reasons && !restricted && !member.inventory) {
      if (everyday(raw.cardId)) reasons.push(raw.name+' · 장소별 장비 관리에서 사용 조건을 확인하세요.');
      else if (!equipmentAvailable(member,raw.equipment)) missingEquipment.add(raw.equipment);
      else if (!equipmentAvailable(env,raw.equipment)) reasons.push(...equipmentIssues(member,session,raw).map(i=>i.message));
    }
    if (only && raw.kind==='resistance' && !usableResistance(env,{id:raw.cardId,equipment:raw.equipment})) continue;
    const candidate = assignStock(member,session,raw,restricted);
    if (member.inventory ? (candidate.equipment !== "맨몸" && !candidate.allocation?.primary) :
        !equipmentAvailable(env, candidate.equipment) || !setupMatches(env, candidate)) continue;
    const movement = everyday(candidate.cardId);
    // The new movement can be discussed before the person-specific checks, never confirmed.
    if (equipmentIssues(member,session,candidate).some(p=>restricted || p.status==="conflict" ||
        (movement ? p.target!=="conditions" && p.target!=="grip" : p.target!=="quantity"))) continue;
    if (candidate.cardId === exercise.cardId || candidate.purpose !== exercise.purpose ||
        (restricted && [candidate.cardId, exercise.cardId].includes("step-up"))) continue;
    const replacement = { ...candidate, id: exercise.id, sourceQuote:exercise.sourceQuote };
    const starts=selectedRecords(member);
    const agreed=starts.find(row=>matchesRecord(row,session,replacement));
    if (agreed && !restricted && !movement && !previousMovement) {
      const proposal=startChange(member,plan,request,replacement);
      if (typeof proposal==='string') {
        reasons?.push(replacement.name+' · '+proposal);
        continue;
      }
      const after=proposal.sessions.find(s=>s.id===session.id)!;
      const over=member.preferredMinutes!=null && sessionMinutes(after)>member.preferredMinutes;
      push(exercise.name+' → '+replacement.name,
        '교체 운동의 시작량 · '+doseText(agreed.start!)+' · '+replacement.equipment,
        (over?'희망 시간 '+member.preferredMinutes+'분 초과. ':'')+
        '교체 운동의 부하와 강도를 다시 확인하세요.'+(!proposal.sourceConfirmed?' 원문을 다시 대조하세요.':''),proposal);
      continue;
    }
    const toolChange = !!(candidate.kind==='resistance' || exercise.startBinding || starts.some(row=>matchesRecord(row,session,exercise) || row.cardId===candidate.cardId) ||
      movement || previousMovement || candidate.allocation || exercise.allocation ||
      toolKeys(candidate.equipment).length || toolKeys(exercise.equipment).length);
    if (!restricted && toolChange) {
      // A step count or load cannot be carried across different movement variants.
      if (movement || previousMovement) {
        replacement.intensity=""; replacement.load=""; replacement.minutes=null;
      }
      replacement.sets = null; replacement.reps = null; replacement.restSeconds = null;
    }
    const next = editPlan(plan, (draft) => { draft.sessions.find((item) => item.id === session.id)!.exercises = session.exercises.map((item) => item.id === exercise.id ? replacement : structuredClone(item)); });
    if(next.origin==="imported") next.sourceConfirmed=false;
    const tradeoff = restricted
      ? "대안 운동에 대해 담당자가 확인한 실행량·휴식·강도·부하 조건을 따릅니다."
      : movement ? movement.checks.join(" · ") + "\n적용 후 세트·반복·휴식·강도·부하와 총시간을 새로 입력하세요."
      : previousMovement ? "적용 후 세트·반복·휴식·강도와 부하를 새로 입력하세요."
      : toolChange ? "교체 운동에 맞는 시작량이 없어 세트·반복·휴식을 비웠습니다. 새 분량과 강도를 확인하세요."+
        (next.origin==='imported'?' 원문을 다시 대조하세요.':'')
      : "동작 난이도와 부하를 현장에서 다시 정합니다. 기존 중량은 그대로 넘어가지 않습니다.";
    const dose = (item: Exercise) => sideInfo(item)?.summary ?? (item.kind === "resistance"
      ? item.sets===null && item.reps===null ? "세트·반복 미확인" : `${item.sets ?? "?"}세트 × ${item.reps ?? "?"}회` : `${item.minutes ?? "미확인"}분`);
    const rest = (item: Exercise) => sideInfo(item)?.rest ?? (item.restSeconds === null ? "미확인" : `${item.restSeconds}초`);
    if(from) {
      const nextSession=next.sessions.find(s=>s.id===session.id)!;
      const limit=reasons && aerobicNoteIssue(notes,nextSession);
      if(limit){reasons?.push(limit.detail);continue;}
      const gear=(e:Exercise)=>[e.equipment,allocationLabel(e.allocation)||setupLabel(e.equipment,e.tools)].filter(Boolean).join(' · ');
      const duration=(s:Session)=>sessionTimingReady(s,member.rehab)?sessionTimeText(s):'계산 대기';
      const changed=[
        '택일 묶음  '+from.group,
        '실행량  '+dose(exercise)+' → '+dose(replacement),
        '회차 예상  '+duration(session)+' → '+duration(nextSession),
        '장비  '+gear(exercise)+' → '+gear(replacement),
        '휴식  '+rest(replacement)+' · 강도  '+replacement.intensity,
        sideInfo(replacement)?.timing, sideInfo(replacement)?.setup,
        '수행  '+replacement.instructions,
        '부하  '+replacement.load,
        '중단  '+replacement.adjustment,
      ].filter(Boolean).join('\n');
      push(exercise.name+' → '+replacement.name,changed,tradeoff,next);
      continue;
    }
    const changed = [
      ...(only && replacement.kind==='resistance' ? ['수행 확인 목록 · '+replacement.purpose] : []),
      `장비 ${exercise.equipment} → ${replacement.equipment}`,
      ...(toolChange ? [allocationLabel(replacement.allocation) || setupLabel(replacement.equipment, replacement.tools), replacement.instructions].filter(Boolean) : []),
      ...(dose(exercise) !== dose(replacement) ? [`실행량 ${dose(exercise)} → ${dose(replacement)}`] : []),
      ...(rest(exercise) !== rest(replacement) ? [`휴식 ${rest(exercise)} → ${rest(replacement)}`] : []),
      ...(exercise.blockMinutes!=null ? [`총시간 ${exercise.blockMinutes}분 → 다시 계산 필요`] : []),
      ...(exercise.intensity !== replacement.intensity ? [`강도 ${exercise.intensity || "미확인"} → ${replacement.intensity || "미확인"}`] : []),
    ];
    const observation=!restricted && !movement && !previousMovement && exercise.kind==='resistance'
      ? compareObservation(member,plan,request,session,replacement) : undefined;
    push(`${exercise.name} → ${replacement.name}`, changed.join(movement || previousMovement ? "\n" : " · "), tradeoff, next,{observation});
  }
  if (missingEquipment.size)
    reasons?.push('회차에 등록되지 않은 장비 · '+[...missingEquipment].join('·')+'. 사용 가능한 장비를 확인하세요.');
}

export function rankReplacements(search: CandidateSearch, session: Session) {
  const {proposals, member, request} = search;
  const rank=(a:Alternative)=>{
    const slot=a.plan.sessions.find(s=>s.id===session.id)!;
    const ex=slot.exercises.find(e=>e.id===request.exerciseId)!;
    if(selectedRecords(member).some(r=>matchesRecord(r,slot,ex)))return 20;
    return 5*preference(member,slot.date,ex.cardId)+(a.observation?.plan?2:
      confirmedTraining(member) && member.trainingProfile?.familiarResistanceIds.includes(ex.cardId)?1:0);
  };
  proposals.sort((a,b)=>rank(b)-rank(a));
}
