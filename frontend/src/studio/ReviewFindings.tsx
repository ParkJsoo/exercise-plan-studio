import { ReviewQuickEdit, focusMissing, useReviewEdits, type QuickReviewProps } from './ReviewQuickEdit';
import { facility } from './facility';
import { sideOf } from './sideMovement';
import { suspension } from './suspension';
import { impact, pauseLabel, ranges, timeLabel } from './sideDose';
import { TOOL_LABELS, toolKeys } from './tools';
import { EXERCISE_FIELD_LABELS, sessionTimingReady, type Finding, type Plan, type Session, type ExerciseField } from './model';

const findingLabels = { conflict: '조건 충돌', unknown: '추가 확인', unsupported: '지원 범위 밖', option: '선택 검토', clear: '검토 결과' };

// Only collapse generic omissions. Specific clinical limits and contradictions keep their full text.
const basicTitles=new Set([
  '나이 확인 필요','회원 정보 확인 필요','현재 증상·건강 관련 확인 확인 필요','운동 제한 확인 필요',
  '경험·현재 활동 확인 필요','최근 활동 확인 필요','횟수·시간 확인 필요'
]);
function basicOmission(item:Finding) {
  return item.blocking && item.status==='unknown' && !!item.memberField && !item.sessionId && basicTitles.has(item.title);
}
// Activity and scheduling edits invalidate the confirmation of basic information.
// Order only the displayed omissions. Keep the signed review and conflicts intact.
const intakeOrder=['age','daysPerWeek','experience','activity','information','health','restrictions'];
function displayOrder(a:Finding,b:Finding) {
  if(basicOmission(a) && basicOmission(b))
    return intakeOrder.indexOf(a.memberField!) - intakeOrder.indexOf(b.memberField!);
  return priority(a)-priority(b);
}
function memberAction(item:Finding) {
  switch (item.memberField) {
    case 'recentResistanceDays': return '근력운동 일수 입력';
    case 'restrictions': return '운동 제한 확인하기';
    case 'experience': return '운동 경험 확인하기';
    case 'activity': return '최근 활동 확인하기';
    default: return '회원 조건 확인하기 · '+titleOf(item);
  }
}
function titleOf(item:Finding) {
  return item.title==='현재 증상·건강 관련 확인 확인 필요' ? '현재 증상·건강 확인 필요' : item.title;
}

// Preserve the order of quick-edit fields and the identity of the review batch.
function priority(finding: Finding) {
  if (finding.blocking) return finding.status !== 'unknown' ? 0 : basicOmission(finding) ? 1 : 2;
  return finding.status === 'clear' ? 3 : 4;
}

export function ReviewFindings({ findings, plan, onNavigate, onShorten, ...props }: QuickReviewProps & {
  onShorten: (session: Session) => void;
  findings: Finding[]; plan: Plan; onNavigate: (finding: Finding, field?: ExerciseField) => void;
}) {
  const sessions = new Map([...plan.sessions].sort((a, b) => a.date.localeCompare(b.date))
    .map((session, index) => [session.id, { session, round: index + 1 }]));
  const ordered=[...findings].sort(displayOrder);
  const omissions=ordered.filter(basicOmission);
  const quick=useReviewEdits(plan,findings,props);
  const sourcePending=plan.origin==='imported' && !plan.sourceConfirmed;
  const recheck=quick.editing && <button className="primary quick-review-action" type="button" onClick={props.onReview}>
    {sourcePending?'원문 대조 후 재검토':'입력한 계획 재검토'}
  </button>;
  return <>
    {quick.count>0 && quick.active && <div className="review-quick-lead" tabIndex={-1}>
      <div aria-live="polite" aria-atomic="true">
        <span>{quick.remaining ? '바로 입력할 값 '+quick.remaining+'개' : '입력 완료 · 재검토 필요'}</span>
        {quick.next && <>
          <strong>{sessions.get(quick.next.session.id)?.round}회차 · {quick.next.exercise.name.trim() || '이름 미확인 운동'}</strong>
          <p>{quick.nextFields.join(' / ')}</p>
        </>}
      </div>
      {quick.remaining>0 && <p className="enter-hint">Enter로 다음 빈칸에 이동합니다.</p>}
      {plan.origin==='imported' && <p>수정 후 원문과 다시 대조하세요.</p>}
      {quick.wording()}
      {!quick.remaining && recheck}
      {quick.remaining>0 && <button className="primary" type="button" onClick={e=>focusMissing(e.currentTarget.closest('.review-sidebar'))}>남은 입력으로 이동</button>}
    </div>}
    <ul className="review-findings" aria-label={props.current ? "현재 검토 결과" : "이전 검토 결과"}>{ordered.map(finding => {
    if(omissions.length>1 && basicOmission(finding)) {
      return <li key={finding.id} className="member-omission" data-status={props.current?'unknown':'previous'}>
        {finding===omissions[0] && <div className="omission-heading">
          <strong>{!props.current && '이전 검토 · '}회원 정보 {omissions.length}건 확인 필요</strong>
          {omissions.some(item=>['information','health','restrictions'].includes(item.memberField!)) &&
            <p>{omissions.some(item=>item.memberField==='information') && omissions.some(item=>item.memberField==='experience'||item.memberField==='activity')
              ? '운동 경험과 최근 활동을 먼저 입력하면 기본 정보를 한 번만 확인할 수 있습니다.'
              : '기본 정보와 건강·제한은 확인 내용, 출처, 확인일을 함께 기록하세요.'}</p>}
        </div>}
        <div className="omission-row">
          <span>{titleOf(finding)}</span>
          <button type="button" className={props.current && finding===ordered[0]?'primary':undefined}
            aria-label={memberAction(finding)} onClick={()=>onNavigate(finding)}>확인하기</button>
        </div>
      </li>;
    }
    const entry = finding.sessionId ? sessions.get(finding.sessionId) : undefined;
    // Only the general coverage tip is supplementary. Keep clinical scope,
    // date mismatches, member requests and all correction links in view.
    if(props.current && finding.status==='option' && !finding.blocking && !finding.sessionId &&
        !finding.memberField && !finding.planField && finding.title.endsWith('현재 초안에 없음') && finding.detail){
      return <li key={finding.id} data-status="option" data-required="false">
        <details className="plan-option">
          <summary><span className="finding-type">선택 검토</span>{titleOf(finding)}</summary>
          <p>{finding.detail}</p>
        </details>
      </li>;
    }
    const session = entry?.session;
    const index = session?.exercises.findIndex(exercise => exercise.id === finding.exerciseId) ?? -1;
    const exercise = session?.exercises[index];
    const name = exercise?.name.trim() || '이름 미확인 운동';
    const date = session?.date || '날짜 미확인';
    const fieldLabel=(field:ExerciseField)=>{
      const type=exercise && sideOf(exercise);
      if(type && facility(type)){
        if(field==='position') return ranges[type];
        if(field==='motion'||field==='rest'||field==='transition') return timeLabel(type,field);
      }
      if (type && suspension(type)) {
        if (field==='position') return ranges[type];
        if (field==='support') return '서스펜션 전용 고정점';
        if (field==='both') return '세트·반복·유지 시간';
        if (field==='rest'||field==='transition') return timeLabel(type,field);
      }
      if (type && impact(type)) {
        if (field==='position') return ranges[type];
        if (field==='motion' || field==='rest' || field==='transition') return timeLabel(type,field);
        if (field==='both') return '세트·반복·'+pauseLabel(type);
      }
      return EXERCISE_FIELD_LABELS[field];
    };
    const fields = exercise ? (finding.exerciseFields ?? []).filter(field => {
      if (Object.hasOwn(TOOL_LABELS, field)) return toolKeys(exercise.equipment).some(k => k === field);
      if (field === 'sets' || field === 'reps') return exercise.kind === 'resistance';
      return field !== 'minutes' || exercise.kind !== 'resistance';
    }) : [];
    const quickFields=quick.fields(finding);
    const context=date+' '+entry?.round+'회차 '+(index+1)+'번 운동 '+name;
    return <li key={finding.id} data-status={props.current ? finding.status : "previous"} data-required={props.current && finding.blocking}>
      <span className="finding-type">{!props.current && '이전 검토 · '}{findingLabels[finding.status]}{props.current && finding.blocking ? ' · 확정 전 해결' : ''}</span>
      {exercise && <div className="finding-exercise"><strong>{name}</strong><span>{date} · {entry?.round}회차 · {index + 1}번 운동</span></div>}
      <p className="finding-title"><strong>{titleOf(finding)}</strong></p>
      {finding.detail && <p>{finding.detail}</p>}
      {quickFields && exercise?.sourceQuote && <details className="quick-review-quote">
        <summary>해당 줄 원문</summary><p>{exercise.sourceQuote}</p>
      </details>}
      {fields.length > 0 ? <div className={'finding-fields'+(quickFields?' quick-review-fields':'')}>{fields.map(field => {
        const target=quickFields?.get(field);
        const jump=<button key={field} type="button" onClick={() => onNavigate(finding, field)}
          aria-label={(target?'이동 · ':'')+context+' '+fieldLabel(field)+' 수정'}>
          {target?'이동':fieldLabel(field)}
        </button>;
        return target?<div key={field} className="quick-review-pair" onFocus={()=>props.onFocusSession(target.session.id)}>
          <ReviewQuickEdit target={target} context={context} update={quick.update}/>
          {jump}
        </div>:jump;
      })}</div> : (session || (!finding.sessionId && (finding.blocking || finding.memberField==='recentResistanceDays'))) && <button onClick={() => onNavigate(finding)}>
        {finding.planField==='schedule' && session ? date+' 날짜 수정' : finding.planField==='circuit' ? '그룹 순환표 수정' : exercise ? '해당 운동 보기' : session ? '해당 세션 보기' : finding.memberField==='recentResistanceDays'?'근력운동 일수 입력':finding.memberField==='restrictions'?'운동 제한 확인하기':finding.memberField==='activity'?'최근 활동 확인하기':finding.memberField==='experience'?'운동 경험 확인하기': finding.memberField ? <>회원 조건 확인하기<span className="visually-hidden"> · {titleOf(finding)}</span></> : '계획 항목 확인하기'}
      </button>}
      {props.current && finding.blocking && finding.title==='회당 시간 제한 초과' &&
        entry && plan.origin==='generated' && plan.goal!=='rehab' && !props.member.rehab &&
        props.member.goal!=='rehab' && !!props.member.minutes && sessionTimingReady(entry.session,props.member.rehab) &&
        <button type="button" className="shorten-session" onClick={()=>onShorten(entry.session)}>{entry.round}회차 · {props.member.minutes}분 이내 대안 보기</button>}
      {quick.repeat(finding)}
    </li>;
  })}</ul>
    {quick.remaining>0 && recheck}

  </>;
}
