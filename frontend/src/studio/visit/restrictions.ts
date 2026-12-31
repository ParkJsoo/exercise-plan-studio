import { choiceProblem, choiceIssue, writtenChoiceIssue } from '../exerciseChoicesModel';
import { actionPeriod } from '../visitDirections';
import { restrictionIssue } from '../restrictionNotes';
import { visitNoteIssue } from '../aerobicNotes';
import { movementName } from '../everyday';
import { unresolved } from '../tools';
import { CARDS, seoulDate, factReady } from '../model';
import { type VisitAction, type VisitDraft, type Issue, issue } from './types';

export function needsIndividualReview({member:{health,restrictions,rehab}}:VisitDraft) {
  const noSymptoms=health.status==='confirmed' && health.value.trim()==='현재 불편 없음';
  return !!rehab || health.status==='conflict' || (!noSymptoms && (health.status==='confirmed' || !!health.value.trim())) ||
    restrictions.status==='conflict' || restrictions.status==='confirmed' || !!restrictions.value.trim();
}

export function exerciseGate(draft: VisitDraft, today=seoulDate()): Issue | null {
  if (/설명만|운동(?:은|을)?(?:없이|보류|제외|안함|원하지않)|결과만/.test([draft.reason,draft.question,draft.preference].join(' ').replace(/\s/g,'')))
    return issue('unknown','설명만 원하거나 운동을 보류한 기록이 있습니다. 방문자의 현재 의사를 확인하세요.');
  if (draft.handoff.active) return issue('conflict', '현장 담당자가 인계 상태를 기록했습니다. 일반 운동 실행을 확정하지 않습니다.');
  return memberExerciseGate(draft.member,today);
}

export function memberExerciseGate(m:VisitDraft['member'],today=seoulDate()):Issue|null {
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
export function visitNote(draft:VisitDraft,action:VisitAction) {
  const card=CARDS.find(c=>c.id===action.cardId);
  return visitNoteIssue(draft.member,draft.date,{...action,name:action.title,kind:card?.kind ?? 'aerobic'});
}
