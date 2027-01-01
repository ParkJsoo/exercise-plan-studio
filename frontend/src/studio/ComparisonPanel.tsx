import { useLayoutEffect, useState } from 'react';
import { floorLabel } from './repeatConditions';
import { SearchActions } from './SearchActions';
import type { SearchAgain } from './requiredSearch';
import { PriorityDisclosure, RetryDisclosure } from './ComparisonChat';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { AlternativeCard, briefMinutes } from './AlternativeImpact';
import { sessionEnvironment } from './sessionEquipment';
import { Field } from './EquipmentFields';
import { alternativeObstacle, totals, type Alternative, type Member, type Plan, type AlternativeRequest } from './model';
import type { useComparison } from './useComparison';

export function ComparisonPanel({checkPurpose,focused,guided,member,plan,comparison,close,focus,attempt,chooseAlternative}:{
  checkPurpose:(sessionId:string,exerciseId:string)=>void;
  focused:boolean; guided:boolean; member:Member; plan:Plan; comparison:ReturnType<typeof useComparison>;
  close:()=>void; focus:(target:string)=>void; attempt:(action:()=>void)=>void;
  chooseAlternative:(choice:Alternative,goToReview:boolean)=>void;
}) {
  const {alternativeRequest,alternativeSession,alternatives,canCompareStart,confirmation,needsNewEquipment,manual,editedGoal,
    needsSessionTiming,ready,search,searchAgain,required,selectAlternativeObjective,showSpacing,spacing,updateAlternative}=comparison;
  const [chatId,setChatId]=useState<string|AlternativeRequest|Alternative[]>();
  const [pending,setPending]=useState<{options:Alternative[];index:number}>();
  // Follow only a comparison opened by an explicit request in the guided chat.
  // Opening the right panel never submits a question or selects a candidate.
  useLayoutEffect(()=>{
    if(!guided || !alternativeRequest || !alternatives)return;
    setChatId(!alternatives.length ? (required?undefined:alternativeRequest) :
      alternatives.length===1 ? alternatives[0].id : required?undefined:alternatives);
  },[guided,alternativeRequest,alternatives,required]);
  function select(index:number){
    if(alternatives?.[index])setPending({options:alternatives,index});
  }
  if(!alternativeRequest)return null;
  const exercise=alternativeSession?.exercises.find(ex=>ex.id===alternativeRequest.exerciseId);
  const weekly=alternativeRequest.scope==='week';
  const floor=alternativeRequest.objective==='shorten_session' ? alternativeRequest.minAerobicMinutes : undefined;
  const resultConditions=required?.map(rule=>rule.must) ?? [];
  if(floor && floor>0)resultConditions.push(floorLabel(floor));
  const again:SearchAgain=(conditions,change,preferred)=>attempt(()=>{
    searchAgain(conditions,change,preferred);
    setChatId(undefined);
    focus(change?'.alternative-results':weekly?'#comparison-date':'#comparison-time');
  });
  const target=exercise?'[data-exercise-id="'+CSS.escape(exercise.id)+'"]':'.session-plan';
  const editLabel=focused?'계획 대화로 돌아가기':exercise?'해당 운동 확인':weekly?'해당 운동일 확인':'해당 회차 확인';
  function leave(destination=focused?'.plan-reasons .reason-body':target) {
    close();
    focus(destination);
  }
  function edit() {
    if(focused)return leave('.plan-reasons .reason-body');
    leave(exercise ? target+(plan.origin==='generated' && !member.rehab && plan.goal!=='rehab'?' .record-check':' input[id$="-name"]') : weekly ? target+' input[type="date"]' : target);
  }
  return <section className="alternative-panel" tabIndex={-1} aria-label="대안 비교"
    onKeyDown={event=>{
      if(event.key==='Escape' && !event.defaultPrevented && !event.nativeEvent.isComposing &&
        !(event.target as HTMLElement).closest('select,dialog,[role=listbox]')) {
        event.preventDefault();
        leave();
      }
    }}>
    <div className="section-top">
      <div>
        <span className="muted">{alternativeSession?.date} · {alternativeSession?.title}</span>
        <h3>{exercise?.name || (weekly?'주간 구성':'세션')} 대안 비교</h3>
      </div>
      <button type="button" onClick={()=>leave()}>닫기</button>
    </div>
    <label className="studio-field">
      <span>자동 대안 기준</span>
      <select id="comparison-criterion" aria-label="자동 대안 기준" value={manual?'manual':alternativeRequest.objective}
        onChange={e => selectAlternativeObjective(e.target.value as AlternativeRequest['objective'])}>
        {canCompareStart && <option value="use_start">선택한 시작량으로 이번 회차만 변경</option>}
        {alternativeRequest.scope === 'exercise' && <option value="replace_exercise">같은 움직임 목적의 운동으로 교체</option>}
        {alternativeRequest.scope === 'session' && <option value="shorten_session">운동 종류와 휴식 간격을 지키며 단축</option>}
        {alternativeRequest.scope === 'session' && !member.rehab && member.goal !== 'rehab' && <option value="extend_aerobic">기존 유산소로 상한에 가까운 대안</option>}
        {alternativeRequest.scope === 'week' && <option value="reschedule_week">주 안의 간격과 실행량을 유지하며 날짜 이동</option>}
        {alternativeRequest.scope==='week' && !member.rehab && member.goal!=='rehab' && plan.goal!=='rehab' &&
          <option value="redistribute_week">회차 간격 조정 · 순서와 실행량 유지</option>}
        <option value="manual">다른 조건 확인</option>
      </select>
    </label>
    {manual ? <div className="manual-alternative">
      <p>현재 계획은 그대로 유지됩니다. {focused?'계획 대화에서 원하는 변경을 알려 주세요.':<>{exercise?'선택한 운동의 상세에서':weekly?'선택한 회차의 날짜를':'선택한 회차의 운동과 분량을'} 확인한 뒤 전체 계획을 다시 검토하세요.</>}</p>
      <button type="button" className="primary" onClick={edit}>{editLabel}</button>
    </div> : <>
    {required && <div className="required-search" role="group" aria-label="검색에 유지하는 필수 조건">
      <strong>필수 조건 · {required.map(r=>r.must).join(' · ')}</strong>
      <p>조건을 모두 지키는 후보만 표시합니다. {weekly?'주간 이동 방식을 바꿔도 이 한도는 유지됩니다.':'비교 기준을 바꾸면 이 선택은 해제됩니다.'}</p>
      <button type="button" onClick={()=>{searchAgain([]);setChatId(undefined);focus('.alternative-results');}}
        disabled={!alternatives}>{floor && floor>0?floorLabel(floor)+'은 유지하고 대화 조건 해제':'대화 조건 해제하고 전체 후보 보기'}</button>
    </div>}
    {alternativeRequest.objective === 'replace_exercise' && <label className="studio-field">
      <span>바꿀 장비 (선택)</span>
      <select id="comparison-equipment" aria-label="바꿀 장비 (선택)" value={alternativeRequest.targetEquipment ?? ''}
        onChange={e => updateAlternative({ targetEquipment: e.target.value || undefined })}>
        <option value="">확인된 장비 모두</option>
        {[...new Set(['맨몸', ...sessionEnvironment(member,plan.sessions.find(s=>s.id===alternativeRequest.sessionId) ?? {date:''}).equipment])].map(item => <option key={item}>{item}</option>)}
      </select>
      {needsNewEquipment && <strong role="status">현재와 다른 장비를 선택하세요.</strong>}
    </label>}
    {alternativeRequest.objective === 'shorten_session' && <>
      <label className="studio-field"><span>단축할 때 유지할 분량</span>
        <select id="comparison-keep" aria-label="단축할 때 유지할 분량" value={alternativeRequest.keepVolume ?? ''} onChange={e=>updateAlternative({
          keepVolume:e.target.value==='sets'?'sets':e.target.value==='aerobic'?'aerobic':undefined
        })}>
          <option value="">가능한 방식 비교</option>
          <option value="sets">저항운동 세트 유지</option>
          <option value="aerobic">유산소 시간 유지</option>
        </select>
      </label>
      <div className="field-pair">
      <Field inputId="comparison-time" label="단축 후 목표 시간 (분 이하)" type="number" min={1} max={240} value={alternativeRequest.targetMinutes ?? null}
        onChange={value => updateAlternative({ targetMinutes: value === '' ? 0 : Number(value) })} />
      <Field inputId="comparison-floor" label="유지할 유산소 시간 (분 이상, 선택)" type="number" min={1} max={240} value={alternativeRequest.minAerobicMinutes ?? null}
        onChange={value => updateAlternative({ minAerobicMinutes: value === '' ? undefined : Number(value) })} />
      </div>
      <p className="muted">최소 유산소 시간을 입력하면 그 범위에서 세트를 더 남기는 절충안도 찾습니다. 한쪽 유지를 선택하면 그 분량을 줄이지 않습니다. 설명에 분·세트 수가 적힌 운동은 조건을 다시 확인하세요.</p>
      {plan.origin==='imported' && <p className="muted">원문 대조 후 단축할 수 있습니다. 적용 후 변경된 분량을 다시 확인하세요.</p>}
    </>}
    {alternativeRequest.objective === 'extend_aerobic' && <>
      <p className="muted">걷기나 고정식 자전거 한 가지를 30초 단위로 늘립니다. 기본 회차는 상한 이내로 비교합니다. 별도 수행·진행 조건이 있으면 초기 분량을 조정해 목표에 정확히 도달할 수 있는지 대조하세요.</p>
      <div className="field-pair">
        <Field inputId="comparison-time" label="대안 목표 시간 (분 이하)" type="number" min={1} max={member.minutes ?? 240} step="any" value={alternativeRequest.targetMinutes ?? null}
          onChange={value => updateAlternative({ targetMinutes: value === '' ? undefined : Number(value) })} />
        <Field inputId="comparison-added" label="최대 추가 유산소 시간 (분)" type="number" min={0.5} step={0.5} max={240} value={alternativeRequest.maxAddedAerobicMinutes ?? null}
          onChange={value => updateAlternative({ maxAddedAerobicMinutes: value === '' ? undefined : Number(value) })} />
      </div>
    </>}
    {(alternativeRequest.objective === 'reschedule_week' || alternativeRequest.objective === 'redistribute_week') && <>
      <Field inputId="comparison-date" label="옮길 첫 운동일" type="date" value={alternativeRequest.targetFirstDate ?? null}
        onChange={value => updateAlternative({ targetFirstDate: value || undefined })} />
      {alternativeRequest.objective==='redistribute_week'
        ? <p className="muted">선택한 가능 요일 안에서 일부 회차만 옮길 수 있습니다. 첫 운동일을 비우면 같은 7일 안에서 찾습니다. 앞뒤 주를 포함해 새로 이틀 연속 운동하는 배치는 제외합니다.</p>
        : <p className="muted">같은 7일 구간에서 모든 날짜를 함께 옮깁니다. 날짜를 비우면 {member.availableWeekdays?'가능한 요일에 맞는 이동안을':'하루 앞이나 뒤를'} 비교합니다.</p>}
    </>}
    <p className="muted">자동 비교는 선택한 기준에 적용됩니다. 자유롭게 적은 추가 조건과 목표 달성은 전문가가 확인하세요.</p>
    <Field inputId="comparison-reason" label="바꾸려는 이유" value={alternativeRequest.reason} onChange={reason => updateAlternative({ reason })} />
    {!alternativeRequest.reason && <div className="reason-shortcuts" role="group" aria-label="이유 빠른 입력">
      {({replace_exercise:['장비 변경','동작 선호 변경'],shorten_session:['운동 시간 부족'],extend_aerobic:['남는 시간 활용'],
        reschedule_week:['가능한 날짜 변경'],redistribute_week:['가능한 날짜 변경'],use_start:['합의한 시작량 반영'],manual:[]}[alternativeRequest.objective ?? 'manual'] ?? [])
        .map(reason=><button key={reason} onClick={event=>{
          updateAlternative({reason});
          if(reason==='장비 변경') document.getElementById('comparison-equipment')?.focus();
          else if(!event.detail) document.getElementById('comparison-reason')?.focus();
        }}>{reason}</button>)}
    </div>}
    <label className="studio-field"><span>유지할 목표</span>
      <textarea aria-label="유지할 목표" rows={2} value={alternativeRequest.goal} onChange={e=>updateAlternative({goal:e.target.value})}/>
    </label>
    {confirmation && <section tabIndex={-1} className="initial-comparison" aria-label="초기 분량 변경 확인">
      <strong>{alternativeSession?.date} · {confirmation.exercise.name} {briefMinutes(confirmation.exercise.minutes!)} → {briefMinutes(confirmation.minutes)}</strong>
      <p>회차 목표 {briefMinutes(alternativeRequest.targetMinutes!)} · 유산소 상한 {briefMinutes(member.trainingProfile!.maxAerobicMinutes!)}</p>
      <h4>진행 조건 · {plan.checkpoint} 재확인</h4>
      <p>{plan.progression}</p>
      <dl>
        <dt>방법</dt><dd>{confirmation.exercise.instructions}</dd>
        <dt>강도</dt><dd>{confirmation.exercise.intensity}</dd>
        {confirmation.exercise.load!==confirmation.exercise.intensity && <>
          <dt>부하</dt><dd>{confirmation.exercise.load}</dd>
        </>}
        <dt>조절</dt><dd>{confirmation.exercise.adjustment}</dd>
      </dl>
      <p>기존 분량을 유지해야 하거나 변경 허용 여부가 불분명하면 선택하지 마세요.</p>
      <label className="check-line"><input type="checkbox" checked={alternativeRequest.aerobicConfirmationKey===confirmation.key}
        onChange={e=>updateAlternative({aerobicConfirmationKey:e.target.checked ? confirmation.key : undefined})}/>진행 조건을 대조했고 이 회차의 초기 분량 변경이 허용됨을 확인했습니다</label>
    </section>}
    {needsSessionTiming && <div className="studio-notice comparison-blocked">
      <p>이 세션의 운동량과 휴식을 먼저 확인해야 시간을 비교할 수 있습니다.</p>
      <button type="button" onClick={edit}>{editLabel}</button>
    </div>}
    <p className="muted">적용 전까지 현재 계획은 유지됩니다.</p>
    <button onClick={() => attempt(() => {
      search();
      focus('.alternative-results');
    })} disabled={!ready}>대안 찾기</button>
    {comparison.changedDay && <div className="studio-notice">
      <p role="status">대화 후 날짜가 바뀌었어요. {alternativeSession?.date} 회차와 비교 조건을 다시 확인해 주세요.</p>
      <button type="button" onClick={comparison.recheckDate}>날짜와 조건 확인 후 다시 비교</button>
    </div>}
    {!comparison.changedDay && alternatives && <div className="alternative-results" tabIndex={-1}>
      <div className="comparison-header">
        <div>
          <h4 aria-live="polite">{spacing?'기존 간격을 유지하는 후보 없음':'비교 가능한 대안 '+alternatives.length+'개'}</h4>
          <span>{alternativeSession?.date} · 적용 전</span>
        </div>
        <div className="comparison-actions">
          <button type="button" onClick={()=>focus('#comparison-criterion')}><SlidersHorizontal size={16} aria-hidden="true"/>조건 수정</button>
          <button type="button" onClick={()=>leave()}><ArrowLeft size={16} aria-hidden="true"/>계획으로 복귀</button>
        </div>
      </div>
      {guided && <div className="consultation-step no-print">
        <strong>운동계획 상담 · {alternatives.length?'대안 비교':'조건 다시 확인'}</strong>
        {alternatives.length===1 ? <button type="button" onClick={()=>{
          setChatId(alternatives[0].id);
          focus('#comparison-chat-0 input[type="text"]');
        }}>후보의 변경 내용 묻기</button> :
          <p>{!alternatives.length?'조건을 조정하거나 돌아가서 다른 변경을 요청할 수 있어요.':
            required?'필수 조건에 맞는 후보별로 차이를 확인하세요.':'어떤 조건이 중요한지 알려 주거나 후보 번호로 선택해 주세요.'}</p>}
      </div>}
      {resultConditions.length>0 && <p role="status">필수 조건 · {resultConditions.join(' · ')} · {alternatives.length?'충족 후보만 표시':'모두 지키는 후보가 없어요.'}</p>}
      {alternativeRequest.objective==='shorten_session' && alternatives.length>1 && <nav className="compare-jump" aria-label="단축 방식별 결과로 이동">
        {alternatives.map((option,i)=>{
          const target=option.plan.sessions.find(s=>s.id===alternativeRequest.sessionId)!;
          const amount=totals([target]);
          return <button key={option.id} onClick={()=>focus('#choice-'+i)}>
            <strong>{option.title}</strong>
            <span>예상 {briefMinutes(amount.minutes)} · 저항 {amount.sets}세트 · 유산소 {briefMinutes(amount.aerobicMinutes)}</span>
          </button>;
        })}
      </nav>}
    {spacing && <div className="studio-notice">
      <p>회차 순서와 운동량을 유지하고 간격을 바꾸면 일정 {spacing.options.length}개를 비교할 수 있습니다.</p>
      <button type="button" id="comparison-spacing" onClick={()=>{
        showSpacing();
        focus('.alternative-results');
      }}>회차 간격 조정안 보기</button>
    </div>}
    {required && !alternatives.length && <SearchActions member={member} plan={plan} request={alternativeRequest} again={again} required={required}/>}
    {!required && alternatives.length === 0 && !spacing && <div className="studio-notice comparison-blocked">
      <p>현재 조건에서 후보가 없습니다. {alternativeObstacle(member,plan,alternativeRequest) ||
        ((!member.rehab && member.goal!=='rehab' && member.trainingProfile?.familiarOnly && alternativeRequest.scope==='exercise' ? '저항운동은 확인 목록에서 같은 목적의 다른 동작을 찾습니다. ' : '')+'해당 회차의 장비·허용 범위·시간이 서로 맞는지 확인하세요.')}</p>
      {exercise && alternativeSession && !exercise.purpose.trim() && !member.rehab && member.goal!=='rehab'
        ? <button id="comparison-purpose" type="button" onClick={()=>{
            close();
            checkPurpose(alternativeSession.id,exercise.id);
          }}>운동 목적 입력</button>
        : <button type="button" onClick={edit}>{editLabel}</button>}
    </div>}
    {!required && alternatives.length>1 && <PriorityDisclosure confirmConditions={comparison.confirmConditions} select={select} request={alternativeRequest} again={again} plan={plan} member={member} options={alternatives}
      open={chatId===alternatives} toggle={()=>setChatId(id=>id===alternatives?undefined:alternatives)} focus={focus}/>}
    {!required && <RetryDisclosure again={again} plan={plan} member={member} request={alternativeRequest} options={alternatives}
      spacingCount={spacing?.options.length??0} needsConfirmation={!!confirmation && confirmation.key!==alternativeRequest.aerobicConfirmationKey}
      focus={focus} open={chatId===alternativeRequest} toggle={()=>setChatId(id=>id===alternativeRequest?undefined:alternativeRequest)}/>}
    {alternatives.map((option,i) => <AlternativeCard key={option.id} index={i} member={member} plan={plan} option={option}
      search={comparison.note?{note:comparison.note,required:required??[],request:alternativeRequest}:undefined}
      numbered={alternatives.length>1} selecting={pending?.options===alternatives && pending.index===i}
      onSelect={()=>select(i)} onCancel={()=>setPending(undefined)}
      onRecordChange={()=>{setPending(undefined);setChatId(id=>id===alternatives?undefined:id);}}
      chatOpen={chatId===option.id} onChat={()=>setChatId(id=>id===option.id?undefined:option.id)}
      editedGoal={editedGoal} onChoose={(goToReview,choice)=>attempt(()=>chooseAlternative(choice,goToReview))}/>)}
    </div>}
    </>}
  </section>;
}
