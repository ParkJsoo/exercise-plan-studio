import { useMemo, useState } from 'react';
import { Field } from '../MemberEditor';
import { PlanReviewContext } from '../ReviewContext';
import { doseText as observedDoseText } from '../resistanceDose';
import { finalizePlan, repeatedObservations, seoulDate, type Member, type Plan, type Review } from '../model';
import type { BodyMeasurement } from '../bodyMeasurement';

// Review acknowledgements are ephemeral. They never travel with saved editions.
export function usePlanApproval(member: Member, plan: Plan | null, review: Review | null,
  current: boolean, body: BodyMeasurement | null, bodyRevision: number) {
  const [confirmedBy, setConfirmedBy] = useState('');
  const [professionalChecked, setProfessionalChecked] = useState(false);
  const [repeatedReview,acceptRepeated]=useState<Review|null>(null);
  const repeated=useMemo(()=>current && plan ? repeatedObservations(member,plan) : [],[current,member,plan]);
  const needsRepeat=repeated.length>0 && repeatedReview!==review;
  const invalidMeasurement=body && (body.measuredOn>seoulDate() || body.measuredOn>seoulDate(new Date(body.confirmedAt)));
  const measurementWarning='체성분 측정일이 오늘 또는 자료 확인일보다 늦습니다. 선택 자료에서 정정하거나 제외하세요.';

  function changeReviewer(value: string) {
    setConfirmedBy(value);
    setProfessionalChecked(false);
    acceptRepeated(null);
  }

  function finalize() {
    if (!plan || !professionalChecked) throw new Error('실행량·부하 결정·제한과 다음 확인 시점을 검토하세요.');
    if(invalidMeasurement) throw new Error(measurementWarning);
    return finalizePlan(member, plan, review, confirmedBy, bodyRevision,repeatedReview);
  }

  return {
    confirmedBy, changeReviewer, professionalChecked, setProfessionalChecked,
    repeated, needsRepeat, confirmRepeat: (checked: boolean) => acceptRepeated(checked ? review : null),
    invalidMeasurement, measurementWarning, finalize,
    invalidate: () => setProfessionalChecked(false),
    reset: () => changeReviewer(''),
  };
}

type Props = {
  state: ReturnType<typeof usePlanApproval>;
  active: boolean;
  canSign: boolean;
  member: Member;
  plan: Plan;
  openMember: (target: string, trigger?: HTMLElement) => void;
  openSession: (sessionId: string) => void;
  finish: () => void;
};

export function PlanApproval({state, active, canSign, member, plan, openMember, openSession, finish}: Props) {
  const {confirmedBy, changeReviewer, professionalChecked, setProfessionalChecked, repeated,
    needsRepeat, confirmRepeat, invalidMeasurement, measurementWarning} = state;
  return <div className="confirmation-form" data-ready={canSign} hidden={!canSign && !invalidMeasurement && !repeated.length}>
    {canSign && <h3 id="plan-approval" tabIndex={-1}>전문가 확정</h3>}
    {active && canSign && <PlanReviewContext member={member} plan={plan}
      onMember={(field,button)=>openMember(field==='rehab'
        ? '#work-member .rehab-editor' : '#work-member select[aria-label="확인 상태 · 현재 증상·건강 확인"]',button)}
      onSession={session=>openSession(session.id)}/>}
    <div hidden={!canSign}>
    <Field label="계획 확인자" value={confirmedBy} onChange={changeReviewer}/>
    <p className="muted">확인자를 바꾸면 아래 항목을 다시 확인해야 합니다.</p>
    </div>
    {canSign && repeated.length>0 && <section className="repeat-review" aria-label="여러 주의 수행량 대조">
      <strong>{repeated.some(r=>r.selected)?'여러 주의 분량 · 변경한 시작량 대조':'여러 주의 분량 · 시작량 합의 없음'}</strong>
      {repeated.map(r=><div key={JSON.stringify(r.ref)}>
        <p><b>{r.name}</b><br/>{r.row?r.row.performedOn+' 수행 · '+observedDoseText(r.row.observed):'처음 참고한 기록이 현재 기준에서 빠졌습니다. 기존 계획의 분량을 유지할지 검토하거나 새로 구성하세요.'}</p>
        {r.selected && <p className="resistance-warning">선택한 시작량 {observedDoseText(r.selected)}과 다른 회차가 남아 있습니다. 회차별 분량을 대조하세요.</p>}
        <p>계획 · {r.amounts.join(' / ')}<br/>{r.first}주차 운동 {r.initialCount}번 · 총 {r.initialTotal}회 반복<br/>전체 운동 {r.count}번 · 총 {r.total}회 반복</p>
      </div>)}
      <p>1세트는 세트 간 휴식이 없습니다. 첫 수행 후 노력도·반복 여유·통증·피로·회복을 확인하고 다음 분량을 정하세요.</p>
      <button type="button" onClick={()=>openMember('#work-member .resistance-settings')}>기록 사용과 시작량 수정</button>
      <label className="check-line"><input type="checkbox" checked={!needsRepeat} onChange={e=>confirmRepeat(e.target.checked)}/>여러 주의 분량과 첫 수행 후 확인 계획을 검토했습니다</label>
    </section>}
    {invalidMeasurement && <p role="alert">{measurementWarning}</p>}
    {canSign && <label className="check-line"><input type="checkbox" checked={professionalChecked} onChange={e => setProfessionalChecked(e.target.checked)} />실행량·제한·부하 결정 방법과 다음 확인 시점을 검토했습니다</label>}
    {canSign && <button className="primary" disabled={needsRepeat || !!invalidMeasurement || !professionalChecked || !confirmedBy.trim()} onClick={finish}>회원용 계획 확정</button>}
    {canSign && <p className="muted">확정하면 이 버전이 별도로 남습니다.</p>}
  </div>;
}
