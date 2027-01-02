import { aerobicNoteIssue } from '../../aerobicNotes';
import { circuitFindings } from '../../circuit';
import { daysBetween, validDate } from '../../dates';
import { everyday, sideTimingHint, timingHint } from '../../everyday';
import { choiceIssue, forbidden, writtenChoiceIssue } from '../../exerciseChoicesModel';
import { placeAt, placeIssue } from '../../inventory';
import { omissions, pendingComparison } from '../../rehabOrders';
import { scheduledDoseIssue } from '../../scheduledDose';
import { sideOf } from '../../sideMovement';
import { isoWeekday, weekdayNames } from '../../weekdays';
import { allowedExercise } from '../catalog';
import { exerciseRestriction, planDirectionIssue } from '../constraints';
import { resistanceLimitKey, resistanceTotals } from '../resistance';
import { finitePositive, sessionMinutes, sessionTimeText, sessionTimingReady, totals } from '../timing';
import type { ReviewContext } from './inputs';
import { checkExercises } from './exercises';

export function checkSessions(context: ReviewContext) {
  const {member, plan, add, rehab, profile, days, compareRequest, selectionIssue, limits, profileIssues, notes} = context;
  const sessionIds = new Set<string>(), exerciseIds = new Set<string>();
  for (const session of plan.sessions) {
    const loc = { sessionId: session.id };
    if (days && validDate(session.date) && !days.includes(isoWeekday(session.date))) {
      const label = weekdayNames[isoWeekday(session.date)-1];
      const available = weekdayNames.filter((_,i) => days.includes(i+1)).join("·");
      add("conflict",true,"운동 가능 요일 밖", session.date + " (" + label + ") · 가능한 요일 " + available + ". 회차 날짜를 다시 선택하세요.", {...loc,planField:"schedule"});
    }
    const direction=writtenChoiceIssue(member,session.date,session.title,plan.progression);
    if(direction)add('conflict',true,'제외한 운동의 안내 확인',session.date+' · '+direction,loc);
    const titleIssue=planDirectionIssue(member,'회차 제목',session.title);
    if(titleIssue)add(titleIssue.status,true,'상담 기록의 제한 대조',session.date+' · '+titleIssue.detail,loc);
    const note=aerobicNoteIssue(notes,session);
    if (note) add(note.status,true,'메모의 유산소 제한 대조',note.detail,{...loc,exerciseId:note.exerciseId});
    if (!rehab && member.goal!=='rehab' && plan.goal!=='rehab' && plan.sourceConfirmed) {
      const issue=scheduledDoseIssue(plan,session);
      if (issue) add('conflict',true,issue.resistance?'안내와 저항운동 실행량 대조':'안내와 유산소 실행 시간 대조',issue.detail,{...loc,exerciseId:issue.exerciseId});
    }
    for(const ex of session.exercises) {
      const excluded=choiceIssue(member,session.date,ex);
      if(excluded)add('conflict',true,'제외한 운동이 포함됨',session.date+' · '+excluded,{...loc,exerciseId:ex.id});
      const block=exerciseRestriction(member,ex,session.exercises);
      if(block && note?.exerciseId!==ex.id) add(block.status,true,'상담 기록의 제한 대조',session.date+' · '+block.detail,{...loc,exerciseId:ex.id,memberField:block.memberField});
    }
    const operation=circuitFindings(member,session);
    if (operation.length) {
      const status=operation.some(i=>i.status==='unsupported')?'unsupported':operation.some(i=>i.status==='conflict')?'conflict':'unknown';
      const messages=operation.filter(i=>i.status===status).map(i=>i.message);
      add(status,true,session.date+' 그룹 순환표 확인',messages.slice(0,3).join(' / ')+
        (operation.length>3?' 외 '+(operation.length-Math.min(messages.length,3))+'건':''),{...loc,planField:'circuit'});
    }
    if (member.inventory) {
      const problem = placeIssue(member.inventory, placeAt(member.inventory, session.placeId));
      if (problem) add(problem.status,true,"회차 장소 확인",problem.message,loc);
    }
    if (member.inventory && !rehab && !profile?.familiarOnly && plan.origin==="generated" && !session.exercises.some(e=>e.purpose==="상체 밀기"))
      add("option",false,"상체 밀기가 없는 회차",session.date+" · 벽이나 해당 머신을 사용할 수 있는지, 이 회차에 해당 동작이 필요한지 확인하세요.",loc);
    if (sessionIds.has(session.id)) add("conflict", true, "세션 식별자 중복", "중복 세션을 다시 추가하세요.", loc); sessionIds.add(session.id);
    if (!validDate(session.date) || !validDate(plan.startDate) || daysBetween(plan.startDate, session.date) < 0 || daysBetween(plan.startDate, session.date) >= plan.weeks * 7) add("conflict", true, "일정이 계획 기간 밖", "세션 날짜를 계획 시작일부터 기간 마지막 날 사이로 옮기세요.", {...loc,planField:"schedule"});
    if (!session.exercises.length) add("unknown", true, "빈 세션", "운동을 추가하거나 휴식일이면 세션을 삭제하세요.", loc);
    if (finitePositive(member.minutes) && sessionTimingReady(session,rehab) && sessionMinutes(session) > member.minutes) add("conflict", true, "회당 시간 제한 초과", `휴식·전환 포함 약 ${session.exercises.some(sideOf) ? sessionTimeText(session) : sessionMinutes(session).toFixed(1)+"분"} / 확인한 상한 ${member.minutes}분. ${session.exercises.some(sideOf) ? sideTimingHint : session.exercises.some(e=>everyday(e.cardId,e.name)) ? timingHint : "반복당 3초, 운동 간 전환 30초의 추정입니다."}`, loc);
    if (compareRequest && member.preferredMinutes != null && sessionTimingReady(session) && sessionMinutes(session) > member.preferredMinutes) {
      add("option", false, "희망 시간 초과", session.date + " · 예상 " + sessionTimeText(session) + " / 희망 " + member.preferredMinutes +
        "분 이내. 조정이 필요한지 확인하세요.", loc);
    }
    if (compareRequest && profile?.startAerobicMinutes!=null && profile.aerobicCardId && forbidden(member,session.date,profile.aerobicCardId))
      add('conflict',true,'유산소 합의와 운동 조건 대조',session.date+' · 합의한 유산소 동작과 제외 기간이 겹칩니다.',{memberField:'exerciseChoices'});
    if (compareRequest && profile?.startAerobicMinutes != null && sessionTimingReady(session)) {
      const aerobic = session.exercises.filter(ex => ex.kind === "aerobic");
      if (aerobic.some(ex => ex.cardId !== profile.aerobicCardId) || Math.abs(totals([session]).aerobicMinutes - profile.startAerobicMinutes) > 1e-9)
        add("option", false, "합의한 유산소 시작 분량과 다름", session.date + " · 시작 기준 " +
          (profile.aerobicCardId === "walk" ? "걷기" : "고정식 자전거") + " " + profile.startAerobicMinutes +
          "분 / 현재 " + (aerobic.map(ex => ex.name + " " + ex.minutes + "분").join(", ") || "유산소 없음") +
          ". 의도한 변경인지 확인하세요.", loc);
    }
    if (profile?.familiarOnly && !selectionIssue && plan.origin==='generated' && !session.exercises.some(ex=>ex.kind==='resistance'))
      add('unknown',true,'확인한 저항운동이 없는 회차',session.date+' · 확인 목록에서 이 장소에 맞는 동작을 추가하세요.',loc);
    if (limits && !profileIssues.length) {
      const action = rehab ? "담당자와 재활 지시 및 상한을 다시 확인하세요." : "활동 시간을 조정하세요.";
      const aerobicMinutes = totals([session]).aerobicMinutes;
      if (limits.maxAerobicMinutes != null && aerobicMinutes > limits.maxAerobicMinutes + 1e-9) {
        add("conflict", true, "확인한 회당 유산소 시간 상한 초과",
          `유산소 ${aerobicMinutes}분 / 확인한 상한 ${limits.maxAerobicMinutes}분. ${action}`, loc);
      }
      if (limits.maxResistanceSets != null) for (const [key,count] of resistanceTotals(session.exercises)) {
        if (count <= limits.maxResistanceSets) continue;
        const exercise = session.exercises.find(ex=>ex.kind==="resistance" && resistanceLimitKey(ex)===key)!;
        add("conflict", true, "확인한 운동당 세트 상한 초과",
          `${exercise.name} ${count}세트 / 확인한 상한 ${limits.maxResistanceSets}세트.` + (rehab ? " " + action : ""),
          { ...loc, exerciseId: exercise.id });
      }
    }
    if (rehab && !pendingComparison(rehab,session)) for(const detail of omissions(rehab,session,row=>allowedExercise(row).name))
      add('conflict',true,'회차별 재활 지시 확인',detail,loc);
    checkExercises(context, session, exerciseIds);
  }
}
