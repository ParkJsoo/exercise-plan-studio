import { externalIntensity, externalIntensityNotice } from '../../importIntensity';
import { tugDoseFields, tugMention, tugNotice, tugSourceMention } from '../../assessment';
import { daysBetween, validDate } from '../../dates';
import { everyday, movementName } from '../../everyday';
import {
  assistanceConflict, assistanceMessage, caneConflict, facility, facilityConflict,
  facilityLimit, unsupportedDomeModel, outsideDepth,
} from '../../facility';
import { goalDose, reserveConflict } from '../../goalDose';
import { impactCorrection, impactLimit, impactMismatch } from '../../impact';
import { directed, orderFor, sameDose } from '../../rehabOrders';
import { doseText, matchesRecord, priorRecords, sameAmount, sameMovementName, selectedRecords } from '../../resistanceDose';
import { inScope } from '../../scheduledDose';
import { equipmentIssues } from '../../sessionEquipment';
import { handTool, siteRule } from '../../sideDose';
import { ambiguousVariant, sideInfo } from '../../sideMovement';
import { suspension, suspensionLimit, suspensionMismatch } from '../../suspension';
import { differentSettings, missingSettings, setupLabel, toolKeys, unresolved } from '../../tools';
import { hasResponse } from '../../trainingResponse';
import { allowedExercise, CARDS, equipmentAvailable } from '../catalog';
import { ambiguousIntensity, executionTextFields, resistanceMismatch } from '../constraints';
import { confirmedTraining, factReady } from '../member';
import { differentStart, exerciseIdentity, responseLoad } from '../resistance';
import { blockTimeReady, finitePositive, kindConflict, wholePositive } from '../timing';
import type { ExerciseField, Session } from '../types';
import { observationScheduleIssue, weekForMove } from '../weekly';
import type { ReviewContext } from './inputs';

// IDs must be unique across the whole plan. Name checks restart with each session.
export function checkExercises(context: ReviewContext, session: Session, exerciseIds: Set<string>) {
  const {member, plan, add, rehab, profile, agreements, verifiedDays, compareRequest, selectionIssue} = context;
  const loc = {sessionId: session.id};
  const names = new Set<string>();
  const boundNames = new Set<string>();
  for (const ex of session.exercises) {
    const exLoc = { ...loc, exerciseId: ex.id };
    // Reconcile an unchanged generated cue after a history correction.
    // A hand-written intensity or a prior finalized snapshot is never rewritten.
    if (plan.origin==='generated' && validDate(session.date) && validDate(plan.startDate) && ex.intensity===goalDose(ex,plan.goal,true)?.intensity &&
        (verifiedDays==null || verifiedDays===0 || !profile?.familiarResistanceIds.includes(ex.cardId) ||
         member.goal!==plan.goal || !factReady(member.health,true) || member.restrictions.status!=='not_applicable' ||
         !!member.restrictions.value.trim() || !factReady(member.restrictions,true) ||
         weekForMove(plan,Math.floor(daysBetween(plan.startDate,session.date)/7)).selected.length>verifiedDays))
      add('unknown',true,'이전 반복 여유 안내 재확인',ex.name+' · 근력운동 일수 또는 수행 조건이 달라졌습니다. 강도를 직접 정하거나 현재 회원 정보로 초안을 다시 구성하세요.',{...exLoc,exerciseFields:['intensity']});
    if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.sourceConfirmed) {
      const conflict=reserveConflict(ex,plan.progression,session,scope=>inScope(scope,plan,session));
      if (conflict) add('conflict',true,'반복 여유 지시 대조',session.date+' · '+conflict,exLoc);
    }
    const start=compareRequest && plan.sourceConfirmed && differentStart(member,session,ex);
    const agreement=agreements.find(a=>selectedRecords(member).some(row=>row.cardId===a.cardId && matchesRecord(row,session,ex)));
    if (agreement && !sameAmount(ex,agreement.dose)) {
      add('conflict',true,agreement.name+' · 메모의 합의와 다름',
        '모든 해당 회차에 합의한 '+doseText(agreement.dose)+' · 동작과 장비, 실행량을 확인하세요.',exLoc);
    } else if (start) add('option',false,'선택한 시작량과 다름',
      '현재 '+doseText(ex)+' → 선택 '+doseText(start)+'. 이번 회차의 차이가 의도한 것이라면 그대로 두세요.',exLoc);
    if (ex.load.trim()===responseLoad && !selectedRecords(member).some(row=>
      row.response?.sameLoad && confirmedTraining(member) && matchesRecord(row,session,ex)))
      add('unknown',true,'지난 수행과 부하 대조 필요',ex.name+' · 같은 부하로 확인한 수행 기록과 시작량이 없습니다. 부하 안내를 정정하거나 초안을 다시 구성하세요.',
        {...exLoc,exerciseFields:['load']});
    const observed=ex.startBinding?.observed;
    if (observed) {
      const record=priorRecords(member,plan.startDate).find(r=>!r.start && !hasResponse(r) && matchesRecord(r,session,ex));
      if (!record || record.performedOn!==observed.performedOn || !sameAmount(ex,record.observed) ||
          observed.memberRevision!==member.revision || observed.sessionDate!==session.date || observed.sessionId!==session.id ||
          observationScheduleIssue(member,plan,session,ex) || session.circuit || ex.blockMinutes!=null ||
          daysBetween(record.performedOn,session.date)>28 || record.performedOn>session.date)
        add('unknown',true,'교체 운동의 수행 기록 재확인',ex.name+' · 적용 당시와 기록·회원 정보·회차 조건이 달라졌습니다. 운동 상세에서 분량을 직접 검토하고 기록 연결을 해제하세요.',exLoc);
    }
    if (ex.startBinding && !matchesRecord(ex.startBinding,session,ex))
      add('conflict',true,'시작량을 선택한 운동·장비와 다름','변경된 동작과 장비에 맞게 실행량과 휴식을 다시 확인하세요.',exLoc);
    const tests:ExerciseField[] = [
      ...([...executionTextFields,'equipment'] as const).filter(k=>tugMention(ex[k])),
      ...tugDoseFields.filter(k=>tugMention(ex.sideDose?.[k] ?? '')),
    ];
    if(ex.sourceQuote && tugSourceMention(ex.sourceQuote))
      add('unsupported',true,'검사와 운동 구분',tugNotice+' 주의·제한은 유지하고 이 항목을 삭제한 뒤 실제 운동만 다시 입력하세요.',exLoc);
    else if(tests.length) add('unsupported',true,'검사와 운동 구분',tugNotice,{...exLoc,exerciseFields:tests});
    if (exerciseIds.has(ex.id)) add("conflict", true, "운동 식별자 중복", "복사한 항목은 새 식별자로 추가하세요.", exLoc); exerciseIds.add(ex.id);
    if (rehab && ex.sourceQuote && !orderFor(rehab,ex)) {
      add('unknown',true,'원문과 재활 지시 대조 필요',ex.name+' · 수행할 쪽과 실행량을 확인한 뒤 허용 지시와 대조하세요.',exLoc);
      continue;
    }
    const movement = everyday(ex.cardId,ex.name);
    if (!rehab && (directed(ex.cardId) || ex.orderId)) add('unsupported',true,'재활 허용표 필요','현재 지시와 적용할 쪽을 확인하세요.',exLoc);
    const measured=sideInfo(ex);
    const variant=!movement && ambiguousVariant(ex.name);
    if (variant)
      add("unsupported",true,"동작 구분 필요",facilityLimit(variant) || (variant==='unsupported-suspension'?suspensionLimit:variant==='unsupported-impact'?impactLimit:"수행 자세·지지물·운동할 쪽을 확인한 뒤 구체적인 동작 이름을 적으세요."),{...exLoc,exerciseFields:["name"]});
    if(movement?.sideType==='cane' && assistanceConflict(ex.sideDose,ex.instructions,ex.load))
      add('conflict',true,'동반자 지원 범위 확인',assistanceMessage,{...exLoc,exerciseFields:['gait','companion']});
    const depthIssue=outsideDepth(movement?.sideType,ex.sideDose,ex.allocation?.primary?.tools?.depthCm);
    if(depthIssue) add('conflict',true,'수중 구간 재선택',depthIssue,{...exLoc,exerciseFields:['allocation','minDepth','maxDepth']});
    for(const field of ['instructions','load','equipment','position','accessPlan','gait','companion'] as const){
      const value=field==='instructions'||field==='load'||field==='equipment'?ex[field]:ex.sideDose?.[field];
      const problem=facilityConflict(movement?.sideType,value) || caneConflict(movement?.sideType,ex.allocation?.primary?.tools?.caneHand,[value]);
      if(problem) add('unsupported',true,'현장 동작 조건 확인',problem,{...exLoc,exerciseFields:[field]});
    }
    if(movement?.sideType==='dome') {
      const fields=(['purpose','intensity','adjustment'] as const).filter(k=>unsupportedDomeModel(ex[k]));
      if(fields.length) add('unsupported',true,'현장 동작 조건 확인','이 기종은 지원하지 않습니다. 등록한 모델과 안내 문구를 대조하세요.',{...exLoc,exerciseFields:fields});
    }
    const strapFields=(['instructions','load','equipment','position','strapMark','reach'] as const).filter(field=>{
      const value=field==='position'||field==='strapMark'||field==='reach'?ex.sideDose?.[field]:ex[field];
      return value && suspensionMismatch(movement?.sideType,value);
    });
    if (strapFields.length) add('unsupported',true,'서스펜션 방식 확인',suspensionLimit,{...exLoc,exerciseFields:strapFields});
    const impactFields=(['instructions','load','position'] as const).filter(field=>{
      const value=field==='position' ? ex.sideDose?.position : ex[field];
      return value && impactMismatch(movement?.sideType,value);
    });
    if (impactFields.length) add('unsupported',true,'점프·투척 방식 확인',impactCorrection,{...exLoc,exerciseFields:impactFields});
    if (measured) {
      for (const issue of measured.issues)
        add(issue.status,true,siteRule(movement?.sideType)?"현장 조건과 실행량 확인":"좌우 실행량 확인",issue.message,{...exLoc,exerciseFields:[issue.field]});
      if ([ex.sets,ex.reps,ex.minutes,ex.restSeconds,ex.blockMinutes].some(v=>v!=null))
        add("conflict",true,"기존 실행량과 좌우 입력이 겹칩니다","원문과 대조하고 수행 방식을 다시 선택하세요.",{...exLoc,exerciseFields:["mode"]});
    } else if (ex.sideDose) add("conflict",true,"좌우 실행량이 남아 있습니다","운동 이름과 실행량을 다시 확인하세요.",exLoc);
    if (movement) {
      if (rehab || member.goal==="rehab") add("unsupported",true,"재활 지원 범위 밖","일반·생활 운동은 재활 허용표로 대조할 수 없습니다.",exLoc);
      if (ex.kind!==movement.kind || movementName(ex.name)!==movementName(movement.name))
        add("conflict",true,"동작 구분 확인",movement.name+" · 운동 이름과 종류를 확인하세요. "+(movement.kind==="mobility"?"가동성·준비·정리":"저항운동"),exLoc);
      if (!measured && !blockTimeReady(ex)) add(ex.blockMinutes==null?"unknown":"conflict",true,"동작 총시간 확인",
        "이 운동으로 전환하는 시간과 준비·수행·세트 사이 휴식을 합쳐 입력하세요. 총시간은 휴식 합계보다 길어야 합니다.",{...exLoc,exerciseFields:["blockMinutes"]});
    }
    if (!movement && kindConflict(ex)) add('conflict',true,'운동 종류와 동작 불일치',
      ex.name+' · 운동 종류에 따라 시간과 세트 계산이 달라집니다. 운동 이름과 종류를 대조하고 실행량을 다시 확인하세요.',exLoc);
    const missingText = executionTextFields.filter(field => unresolved(ex[field]));
    if (missingText.length) add("unknown", true, "운동 실행 정보 부족", "", { ...exLoc, exerciseFields: missingText });
    if (ambiguousIntensity(ex.intensity)) add("unknown", true, "강도 척도 확인 필요", externalIntensity(ex.intensity) ? externalIntensityNotice : "자체 노력도는 0~10 범위와 목표값을, 백분율은 HRmax·HRR·1RM 등 기준을 명시하세요. 숫자만으로 다른 척도로 변환하지 않습니다.", { ...exLoc, exerciseFields: ["intensity"] });
    const doseFields = ex.kind === "resistance"
      ? (["sets", "reps"] as const).filter(field => !wholePositive(ex[field]))
      : (["minutes"] as const).filter(field => !finitePositive(ex[field]));
    if (!measured && doseFields.length) add("unknown", true, "실행량 확인 필요", ex.kind === "resistance" ? "세트와 반복은 1 이상의 정수로 입력하세요." : "운동 시간은 0보다 커야 합니다.", { ...exLoc, exerciseFields: doseFields });
    if (!measured && (ex.restSeconds === null || !Number.isFinite(ex.restSeconds) || ex.restSeconds < 0)) add("unknown", true, "휴식 시간 확인 필요", "휴식이 없으면 0, 미확인이면 빈 값으로 구분하세요.", { ...exLoc, exerciseFields: ["restSeconds"] });
    if (unresolved(ex.equipment)) add("unknown", true, "장비 확인 필요", "", { ...exLoc, exerciseFields: ["equipment"] });
    else if (!member.inventory && !equipmentAvailable(member, ex.equipment)) add("conflict", true, "확인한 장비와 불일치", `${ex.equipment} 장비를 확인하거나 다른 운동과 비교하세요.`, { ...exLoc, exerciseFields: ["equipment"] });
    if (ex.equipment.trim()) for (const problem of equipmentIssues(member,session,ex))
      add(problem.status, true, "회차 장비 확인", problem.message, {...exLoc, exerciseFields:[member.inventory ? problem.target ?? "allocation" : "equipment"]});
    const card = CARDS.find(c => c.id === ex.cardId) ?? CARDS.find(c => c.name === ex.name.trim());
    const label=ex.name.normalize('NFKC').replace(/\s/g,'').match(/^([^()]+)\(([^()]+)\)$/);
    const named=label && CARDS.find(c=>c.kind==='resistance' && sameMovementName(label[1],c));
    const equipmentLabel=label && (label[2]==='벽'?'벽':CARDS.find(c=>c.equipment.replace(/\s/g,'')===label[2])?.equipment);
    const expected=named?.id==='wall-push' && equipmentLabel==='벽'?'맨몸':equipmentLabel;
    if (named && expected && ex.equipment && expected!==ex.equipment)
      add('conflict',true,'운동명과 장비 표기 대조',ex.name+' · 선택한 장비는 '+ex.equipment+'입니다. 운동명과 장비를 대조하세요.',
        {...exLoc,exerciseFields:['name','equipment']});
    if (profile?.familiarOnly && !selectionIssue) {
      const mismatch = resistanceMismatch(ex,profile.familiarResistanceIds);
      if (mismatch==='unknown')
        add('unknown',true,'저항운동 이름 대조 필요',ex.name+' · 확인한 동작의 이름과 장비를 대조하세요.',{...exLoc,exerciseFields:['name']});
      if (mismatch==='conflict')
        add('conflict',true,'확인한 저항운동과 불일치',ex.name+' · 회원 정보에서 확인한 동작과 종류·장비가 일치해야 합니다.',exLoc);
    }
    if (card && (member.inventory || toolKeys(card.equipment).length || toolKeys(ex.equipment).length) && ex.equipment !== card.equipment)
      add("conflict", true, "운동 카드의 필요 장비와 다름", `${card.name}에는 ${card.equipment} 장비가 필요합니다.`, { ...exLoc, exerciseFields: ["equipment"] });
    const missing = missingSettings(ex.equipment, ex.tools);
    const mismatch = differentSettings(ex.equipment, ex.tools, member.tools);
    if (missing.length && !facility(movement?.sideType) && !suspension(movement?.sideType)) add("unknown", true, "사용할 장비 설정 확인", "장비 조건은 원문 또는 현장에서 확인하세요. 높이와 중량은 양수로 입력하세요.", { ...exLoc, exerciseFields: missing });
    else if (!member.inventory && mismatch.length && equipmentAvailable(member, ex.equipment)) {
      const current = setupLabel(ex.equipment, member.tools);
      add(current ? "conflict" : "unknown", true, current ? "사용 가능한 설정과 다름" : "회원의 장비 설정 확인 필요",
        current ? `회원 환경은 ${current}입니다. 실제 사용할 설정을 대조하세요.` : "회원 정보에서 사용할 장비의 설정을 입력하고 기본 정보·환경을 확인하세요.",
        current ? { ...exLoc, exerciseFields: mismatch } : { memberField: "equipment" });
    }
    const identity = rehab ? ex.orderId || ex.cardId || ex.name :
      handTool(movement?.sideType) ? movement!.id+':'+ex.sideDose?.mode : exerciseIdentity(ex);
    if (agreement && boundNames.has(identity)) add('conflict',true,'합의한 운동의 중복',
      agreement.name+' · 회차별 합의량을 넘지 않도록 한 항목으로 합치세요.',exLoc);
    else if (names.has(identity)) add(rehab ? "conflict" : "option", !!rehab, "세션 안 같은 운동 반복", rehab ? "허용 운동을 여러 항목으로 나누면 확인한 세션 용량을 초과할 수 있습니다. 하나의 항목으로 합쳐 확인한 범위에서 구성하세요." : "의도한 구성인지 확인하세요. 중복 자체를 위험이나 오류로 단정하지 않습니다.", exLoc);
    names.add(identity);
    if (agreement) boundNames.add(identity);
    if (rehab) {
      const allowed = orderFor(rehab,ex);
      if (!allowed) add("conflict", true, "확인된 허용 운동 밖", ex.name+" · 운동과 수행할 쪽을 허용 지시와 대조한 뒤 수정하세요.", exLoc);
      else {
        const expected = allowedExercise(allowed);
        if (!sameDose(ex.sideDose,expected.sideDose) || differentSettings(expected.equipment, ex.tools, expected.tools).length || ex.kind !== expected.kind || ex.name !== expected.name || ex.equipment !== expected.equipment || ex.purpose !== expected.purpose ||
          (ex.sets ?? 0) < (allowed.minSets ?? expected.sets ?? 0) || (ex.sets ?? 0) > (allowed.maxSets ?? expected.sets ?? 0) || (ex.reps ?? 0) < (allowed.minReps ?? expected.reps ?? 0) || (ex.reps ?? 0) > (allowed.maxReps ?? expected.reps ?? 0) ||
          (ex.minutes ?? 0) < (allowed.minMinutes ?? expected.minutes ?? 0) || (ex.minutes ?? 0) > (allowed.maxMinutes ?? expected.minutes ?? 0) || ex.intensity !== expected.intensity || ex.instructions !== expected.instructions ||
          ex.load !== expected.load || ex.adjustment !== expected.adjustment || ex.restSeconds !== expected.restSeconds) {
          add("conflict", true, "확인된 허용 용량·방법과 다름", "강도·척도·가동 범위·휴식·부하는 확인값을 유지하고 실행량 상한을 넘지 않아야 합니다. 명시 하한·상한이 없으면 확인한 실행량 그대로 유지합니다. 변경 허용은 담당자에게 다시 확인하세요.", exLoc);
        }
      }
    }
  }
}
