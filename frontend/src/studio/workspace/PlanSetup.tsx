import { ArrowRight } from 'lucide-react';
import { BodyInput, type BodyMeasurement } from '../BodyInput';
import { MemberEditor } from '../MemberEditor';
import { factComplete, MemberReviewPrompt, StrengthHistory } from '../Intake';
import { PlanSchedule } from '../PlanSchedule';
import { PreviousPlans } from '../ResponseHistoryPanel';
import { needsResistanceDays, resistanceDayQuestion, type Member } from '../model';
import type { PlanInputError } from '../plan/edit';
import type { usePlanSetup } from './usePlanSetup';
import type { SavedWorkspace } from '../storage';

type Props = {
  active: boolean;
  workspaceEpoch: number;
  workspace: Pick<SavedWorkspace, 'member' | 'body' | 'plan' | 'finals'>;
  setupPanel: string;
  movePanel: (next: string, target?: string) => void;
  setup: ReturnType<typeof usePlanSetup>;
  inputError: PlanInputError | null;
  clearError: () => void;
  clearMessages: () => void;
  compose: (kind: 'generate' | 'read' | 'manual', previewOnly?: boolean) => void;
  modifyMember: (member: Member) => void;
  modifyBody: (body: BodyMeasurement | null) => void;
  onInvalidate: () => void;
};

export function PlanSetup({
  active, workspaceEpoch, workspace, setupPanel, movePanel, setup, inputError, clearError,
  clearMessages, compose, modifyMember, modifyBody, onInvalidate,
}: Props) {
  const {member, body, plan, finals} = workspace;
  const {fields: {mode, source, startDate, weeks}, choicePending, setChoicePending,
    bodyDraftDirty, setBodyDraftDirty, requirements, update} = setup;
  const {required, underage, draftError} = requirements;
  const sourceError = inputError?.field === 'source' ? inputError : null;
  const periodError = inputError && !sourceError ? inputError : null;
  const nextHint=choicePending?'작성 중인 운동 조건을 적용하거나 취소하세요.':
    underage?'자동 초안은 만 18세 이상부터 가능합니다. 다른 작성 방법에서 회차별 기록 입력을 선택하세요.':
    required.length?'입력 필요 · '+required.map(field=>field.name).join(', '):
    plan?null:
    '다음 화면에서 운동과 분량을 수정할 수 있습니다.';
  const memberForm = (
      <section key="member" id="setup-member" aria-labelledby="member-heading" tabIndex={-1} data-active={setupPanel === 'member'} className="setup-task">
        {mode==='new' ? <div className="plan-intake-title">
          <h1 id="member-heading" tabIndex={-1}>운동 목표와 일정</h1>
          {!draftError && !plan && <span aria-live="polite">
            {underage?'자동 초안은 만 18세부터':member.minutes!=null && member.minutes>240?'회당 시간은 240분 이내로 입력하세요':
              required.length?'먼저 '+required.map(field=>field.name).join(' · ')+' 입력':
              member.information.status==='unknown'?'다음은 운동 여건 확인':''}
          </span>}
        </div>
          : <h2 id="member-heading" tabIndex={-1}>회원 조건</h2>}
        <button className="panel-skip no-print" onClick={()=>movePanel('prepare')}>계획 준비로 건너뛰기</button>
        {active && <PreviousPlans.Provider value={mode==='new'?finals:[]}>
          <MemberEditor compact draftError={draftError} key={workspaceEpoch} onPendingChange={setChoicePending} period={{startDate,weeks}} member={member} onChange={modifyMember} />
        </PreviousPlans.Provider>}
        {mode==='new' ? <div className="compact-only member-next">
          <button className="primary" onClick={()=>movePanel('prepare')}>
            다음 · 계획 기간 설정<ArrowRight size={19} aria-hidden="true"/>
          </button>
        </div> : <button className="compact-only primary" onClick={()=>movePanel('prepare')}>계획 준비로 이동</button>}
      </section>
  );
  const prepare = (
      <div key="prepare" className="setup-secondary">
        <section id="setup-prepare" aria-label="계획 준비" tabIndex={-1} data-active={setupPanel === 'prepare'} className="setup-task">
        {mode==='import' && <div className="import-writing">
          <h1>운동계획 붙여넣기</h1>
          <label className="studio-field"><span>기존 계획 원문</span><textarea
          id="setup-source" aria-label="기존 계획 원문" value={source} maxLength={12000}
          aria-invalid={sourceError ? true : undefined} aria-describedby={sourceError ? 'source-error' : 'source-format'}
          onChange={e => { update({source:e.target.value}); if(sourceError) clearError(); }} placeholder={startDate+'\n맨몸 스쿼트 2세트 8회; 휴식 60초\n걷기 15분; 휴식 0초'} /></label>
          {sourceError && <p id="source-error" role="alert" className="studio-notice error">{sourceError.message}</p>}
          <p className="muted" id="source-format">날짜는 YYYY-MM-DD로, 운동은 한 줄에 하나씩 적어 주세요.</p>
        </div>}
        <div className="plan-actions">
        <PlanSchedule start={startDate} weeks={weeks} source={mode==='import'?source:undefined} error={periodError}
          changeStart={v=>{update({startDate:v}); if(periodError?.field==='startDate')clearError();}}
          changeWeeks={v=>{update({weeks:v}); if(periodError?.field==='weeks')clearError();}}/>
        {mode==='new' ? <StrengthHistory member={member} startDate={startDate}
          change={patch=>{
            clearMessages();
            modifyMember({...member,...patch,revision:member.revision+1});
          }}
          openHistory={()=>movePanel('member','#setup-member .recent-sessions .quick-number input')}/>
        : needsResistanceDays(member) && <div className="studio-notice strength-question">
          <strong>{resistanceDayQuestion(member)}</strong>
          <p>걷기만 했다면 0일입니다. 모르면 미확인으로 두고 초안을 검토하세요.</p>
          <button type="button" onClick={()=>movePanel('member','#setup-member .recent-sessions .quick-number input')}>근력운동 일수 입력</button>
        </div>}
        {!choicePending && (!required.length || (mode==='import' && !!source.trim() && !underage)) &&
          <MemberReviewPrompt member={member} required={required} open={target=>movePanel('member',target)}/>}
        {mode==='new' ? <>
          <div className="draft-next">
            <div id="draft-hint" aria-live="polite">
              {nextHint && <p>{nextHint}</p>}
              {plan && <p>다시 생성하거나 기록을 입력하면 현재 초안을 교체합니다. 확정본은 유지됩니다.</p>}
            </div>
            <button type="button" className="primary" aria-describedby="draft-hint" disabled={underage} onClick={()=>compose('generate')}>
              운동계획 초안 만들기<ArrowRight size={19} aria-hidden="true"/>
            </button>
          </div>
          <details className="draft-options" key={workspaceEpoch}>
            <summary>다른 작성 방법</summary>
            <button type="button" onClick={()=>compose('generate',true)}>초안과 근거 미리보기</button>
            <button type="button" id="setup-manual" aria-describedby={plan?'draft-hint':undefined}
              onClick={()=>compose('manual')}>회차별 기록 입력</button>
          </details>
          {(!factComplete(member,'health') || !factComplete(member,'restrictions')) &&
            <button className="edit-conditions" onClick={()=>movePanel('member','#intake-check')}>건강 상태·운동 제한 확인</button>}
        </> : <>
          <div className="setup-footer">
            <button className="primary" onClick={()=>compose('read')}>원문 읽고 확인하기</button>
            <button onClick={()=>compose('manual')}>회차별 기록 입력</button>
          </div>
          {plan && <p className="muted">새로 구성하면 현재 초안을 교체합니다. 이전 확정본은 유지됩니다.</p>}
          <button className="edit-conditions" onClick={()=>movePanel('member','#member-heading')}>회원 조건 입력</button>
        </>}
        </div></section>
        <section id="setup-body" aria-label="체성분 자료" tabIndex={-1} data-active={setupPanel === 'body'} className="setup-task body-panel"><div className="body-heading">
          <h2>체성분 자료 <small>{bodyDraftDirty?'확인 전 입력':body?'확인값 있음':'선택'}</small></h2>
          <button aria-expanded={setupPanel==='body'} aria-label="선택 자료"
            onClick={()=>movePanel(setupPanel==='body'?'prepare':'body')}>{setupPanel==='body'?'접기':'열기'}</button>
        </div><BodyInput onReturn={()=>movePanel('prepare')} key={workspaceEpoch} value={body} onChange={modifyBody} onDraftChange={setBodyDraftDirty} onInvalidate={onInvalidate} /></section></div>
  );
  return <div hidden={!active} className="setup-grid">
    {mode==='import' ? [prepare,memberForm] : [memberForm,prepare]}
  </div>;
}
