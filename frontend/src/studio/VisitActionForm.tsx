import { guideWording } from './visit/guideDraft';
import { checkExecution } from './sideDose';
import { SideFields } from './SideFields';
import { detachHandTool, handChange, replaceHandTool, updateSetup } from './sideMovement';
import { everyday } from './everyday';
import { AllocationFields, PlaceSelect } from './InventoryEditor';
import { placeAt, spec, perUnit, requirement, loan } from './inventory';
import { visitLoan, visitPlaceId } from './visitEquipment';
import { sessionEnvironment } from './sessionEquipment';
import { useState } from 'react';
import { Field } from './EquipmentFields';
import { setupLabel, toolKeys } from './tools';
import { CARDS, seoulDate } from './model';
import {
  actionRestriction, applyVisitAlternative, createVisitAction, proposeVisitAlternatives, visitAerobicLimit,
  visitTimeObstacle, setVisitCheckType, VISIT_CHECK_TEMPLATES, type VisitAction, type VisitCheckType, type VisitDraft,
} from './visitModel';
import { ActionDisposition, Note } from './VisitFields';

export function VisitActionForm({ action, index, onChange: commit, draft, onApply, guided }: {
  guided:boolean;
  action: VisitAction; index: number; onChange: (change: Partial<VisitAction>) => void; draft: VisitDraft; onApply: (next: VisitDraft) => void;
}) {
  const [objective, setObjective] = useState<'time' | 'equipment' | 'preference'>('time');
  const [targetMinutes, setTargetMinutes] = useState('');
  const [targetEquipment, setTargetEquipment] = useState('');
  const [targetCard, setTargetCard] = useState('');
  const [options, setOptions] = useState<ReturnType<typeof proposeVisitAlternatives> | null>(null);
  const [notice, setNotice] = useState('');
  const [comparedRevision, setComparedRevision] = useState(-1);
  const [showHeldDetails,setShowHeldDetails]=useState(false);
  const held=action.status==='held';
  const compact=held && !showHeldDetails;
  const reset = () => { setOptions(null); setNotice(''); };
  const exercise = action.kind === 'exercise';
  const blocked=exercise && actionRestriction(draft,action);
  const book = draft.member.inventory;
  const location = visitPlaceId(draft,action);
  const site = book && placeAt(book,location);
  const [from,setFrom]=useState(''), [until,setUntil]=useState('');
  const env = sessionEnvironment(draft.member,{date:from || action.useFrom || seoulDate(),placeId:location});
  const movement = everyday(action.cardId,action.title);
  const choices = CARDS.filter(c=>!everyday(c.id) || (!draft.member.rehab && draft.member.goal!=='rehab'));
  const [directEdit,setDirectEdit]=useState(!action.cardId);
  const timedCard = exercise && CARDS.find(card => card.id === action.cardId)?.kind === 'aerobic';
  const aerobic = visitAerobicLimit(draft, action);
  const onChange = (patch: Partial<VisitAction>) => {
    if(patch.status && patch.status!==action.status) setShowHeldDetails(false);
    if ('cardId' in patch || 'title' in patch && movement?.sideType) patch.sideDose=undefined;
    if ('equipment' in patch || 'cardId' in patch) patch.allocation=undefined;
    if ('cardId' in patch && patch.cardId!==action.cardId && (action.cardId || movement || everyday(patch.cardId ?? ''))) {
      Object.assign(patch,{alternative:'',backup:undefined,adjustment:'',holdReason:'',useFrom:undefined,useUntil:undefined,rationale:''});
    }
    const change=handChange(movement?.sideType,action,patch);
    if (change && !patch.cardId) {
      if (change==='detach') {
        if (!window.confirm(detachHandTool)) return;
        patch.allocation=undefined;
      }
      if (change==='equipment' && !window.confirm(replaceHandTool)) return;
      const mode=change==='side' ? patch.sideDose?.mode : action.sideDose?.mode;
      Object.assign(patch,{sideDose:change==='detach' ? undefined : {mode},method:'',intensity:'',adjustment:'',alternative:'',backup:undefined});
    }
    if (book && 'alternative' in patch) patch.backup=undefined;
    if (book && 'allocation' in patch && !('placeId' in patch) && location) patch.placeId=location;
    if (('allocation' in patch || 'backup' in patch) && !visitLoan(draft,{...action,...patch})) {
      patch.useFrom=undefined; patch.useUntil=undefined;
    }
    const fields = Object.keys(patch);
    if (action.status === 'selected' && !patch.status && fields.some(key => !['fieldCheck', 'holdReason', 'rationale'].includes(key))) patch.status = 'candidate';
    if (exercise && fields.some(key => ['title', 'cardId', 'sideDose', 'when', 'where', 'allocation','backup','placeId','useFrom','useUntil','recurrence','alternative', 'method', 'amount', 'minutes', 'equipment', 'intensity', 'rest', 'adjustment'].includes(key))) patch.fieldCheck = '';
    if ('cardId' in patch && patch.cardId!==action.cardId && !(change==='detach' && !patch.cardId)) {
      const overwritten=(Object.keys(patch) as (keyof VisitAction)[]).some(key=>{
        if (key==='cardId' || key==='status' || (key==='title' && !patch.cardId)) return false;
        const old=action[key];
        return old!=null && old!=='' && old!==patch[key];
      });
      if(overwritten && !window.confirm('기존 행동의 기록 일부가 지워집니다. 실행 조건, 상담 이유, 대안, 조절 조건과 현장 확인을 다시 확인해야 합니다. 변경할까요?')) return;
    }
    // A card chosen in the full editor must not collapse the active control.
    if('cardId' in patch && patch.cardId!==action.cardId)setDirectEdit(true);
    commit(patch);
  };
  // The counselor chooses the card and checks the example first. Never populate agreement or observations.
  const wording=guideWording(draft,action);
  const obstacle = objective === 'time' && Number(targetMinutes)>0 && action.minutes!=null && Number(targetMinutes)<action.minutes
    ? visitTimeObstacle(draft,action,Number(targetMinutes)) : undefined;
  const compare = () => {
    reset();
    try {
      const request = objective === 'time' ? { objective, targetMinutes: Number(targetMinutes) } :
        objective === 'equipment' ? { objective, equipment: targetEquipment } : { objective, cardId: targetCard };
      setOptions(proposeVisitAlternatives(draft, action.id, {...request,useFrom:from,useUntil:until})); setComparedRevision(draft.revision);
    } catch (error) { setNotice(error instanceof Error ? error.message : '입력한 조건을 확인하세요.'); }
  };
  if (!exercise) return <article className="visit-action" tabIndex={-1} aria-label={`행동 ${index + 1} 편집`}>
    <header><span className="visit-action-tag">비운동 확인 행동</span><strong>{index + 1}. {action.title || '확인할 행동'}</strong></header>
    <p className="visit-hint">운동 실행 지시가 아닌 한 번의 확인입니다. 안내 유형을 고르면 아래의 문구가 사용됩니다. 자유 기록은 후보·보류로만 남습니다.</p>
    <label className="studio-field"><span>안내 유형</span><select aria-label="안내 유형" value={action.checkType ?? ''} onChange={e => commit(e.target.value ? setVisitCheckType(action, e.target.value as VisitCheckType) : { ...createVisitAction('check'), id: action.id, checkType: undefined, rationale: action.rationale })}><option value="">자유 기록 · 선정 불가</option>{Object.entries(VISIT_CHECK_TEMPLATES).map(([type, t]) => <option key={type} value={type}>{t.title}</option>)}</select></label>
    {action.checkType ? <div><p><b>목적</b> {action.purpose}</p><p>{action.when} · {action.where}</p><p>{action.method}</p><p><b>어려울 때</b> {action.alternative}</p><p><b>재확인</b> {action.adjustment}</p></div> : <Field label="행동 이름" value={action.title} onChange={title => onChange({ title })} />}

    <Note label="이 행동을 논의하는 이유" value={action.rationale} onChange={rationale => onChange({ rationale })} />
    <ActionDisposition action={action} onChange={onChange}/>
  </article>;
  const intensityField=<Field label="강도와 척도" value={action.intensity} onChange={intensity => onChange({ intensity })} />;
  const simple=guided && !directEdit && timedCard && !held && !book && !movement && ['walk','cycle'].includes(action.cardId);
  const schedule=<>
    <div className="visit-pair"><Field inputId={simple?'visit-when':undefined} label="언제 시작할지" value={action.when} onChange={when => onChange({ when })} /><Field inputId={simple?'visit-where':undefined} label={book?'장소 안의 세부 위치 (선택)':'어디서 할지'} value={action.where} onChange={where => onChange({ where })} /></div>
    {!book && draft.place.trim() && !action.where && <button type="button" className="visit-use-place" onClick={()=>onChange({where:draft.place})}>가능한 장소에서 가져오기 · {draft.place}</button>}
  </>;
  const duration=!movement?.sideType && <Field inputId={simple?'visit-total':undefined} label="행동에 드는 시간 (분)" type="number" min={0.1} step="any" value={action.minutes} onChange={v => onChange({ minutes: v === '' ? null : Number(v), ...(timedCard ? { amount: v === '' ? '' : `휴식 포함 총 ${v}분` } : {}) })} />;
  const restriction=blocked && <p className="studio-notice error" role="alert">{blocked.detail}</p>;
  const limit=aerobic && <p className="visit-hint" role="status">{aerobic.problem?.detail ?? aerobic.hint}</p>;
  const example=wording && <details className="visit-wording" open={simple}>
      <summary>{action.title} 안내 문구 선택</summary>
      <dl>{[['방법',wording.method],['강도',wording.intensity],['휴식',wording.rest],['대안',wording.alternative],['중단',wording.adjustment]]
        .map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      <button type="button" onClick={e=>{
        const next=simple ? (!action.when.trim()?'#visit-when':!action.where.trim()?'#visit-where':
          !action.minutes?'#visit-total':'[aria-label="현장 수행 확인"]') : '[aria-label="구체적인 시작 방법"]';
        const field=e.currentTarget.closest('article')?.querySelector<HTMLElement>(next);
        const {method,intensity,rest,alternative,adjustment}=wording;
        onChange({method,intensity,rest,alternative,adjustment});
        // Focus now so a later keystroke cannot be redirected.
        field?.focus();
      }}>이 문구로 작성하기</button>
    </details>;
  const fields=<>
      {!compact && <label className="studio-field"><span>비교할 운동 카드</span><select aria-label="비교할 운동 카드" value={action.cardId} onChange={e => { const card = CARDS.find(c => c.id === e.target.value); onChange({ cardId: card?.id ?? '', title: card?.name ?? action.title, purpose: card?.purpose ?? action.purpose, equipment: card?.equipment ?? '', amount: '', minutes: null, intensity: '', rest: '', method: card && everyday(card.id) ? card.instructions : '', fieldCheck: '', status: 'candidate' }); }}><option value="">직접 작성 / 카드 미지정</option>{choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
    <div className={compact?'':'visit-pair'}>
    <Field label="행동 이름" value={action.title} onChange={title => onChange({ title, ...(exercise && action.cardId ? { cardId: '', fieldCheck: '', status: 'candidate' as const } : {}) })} />
    {!compact && <Field label="행동 목적" value={action.purpose} onChange={purpose => onChange({ purpose })} />}
    </div>
    <div className="visit-execution" hidden={compact}>
    <Note label="이 행동을 논의하는 이유" value={action.rationale} onChange={rationale => onChange({ rationale })} placeholder="오늘의 질문·방문자가 확인한 여건과 연결" />
    {exercise ? <label className="studio-field"><span>실행 방식</span><select aria-label="실행 방식" value={action.recurrence} onChange={e => onChange({ recurrence: e.target.value as VisitAction['recurrence'] })}><option value="once">한 번 확인·실행</option><option value="repeat">반복 실천</option></select></label> : <p className="visit-hint">실행 방식: 한 번 확인</p>}
    {exercise && draft.preference.trim() && <p className="visit-hint"><strong>현재 선호·여건</strong> “{draft.preference}”</p>}
    {!simple && <>{schedule}{example}</>}
    <Note label="구체적인 시작 방법" value={action.method} onChange={method => onChange({ method })} />
    {!simple && restriction}
    {exercise && <fieldset><legend>운동 실행 조건</legend>
      <div className="visit-pair"><Field label="필요 장비" value={action.equipment} onChange={equipment => onChange({ equipment })} />{!simple && duration}</div>
      {!simple && limit}
      {movement && !book && <p className="visit-hint">정보·측정에서 장소별 장비 관리를 시작하고 장소를 확인하세요. 도구를 쓰면 규격과 수량도 등록하세요.</p>}
      {book && <PlaceSelect book={book} label="실천 장비 장소" value={location} onChange={placeId=>onChange({placeId,where:'',allocation:undefined,backup:undefined})}/>}
      {movement?.sideType && <SideFields type={movement.sideType} dose={action.sideDose} onChange={sideDose=>onChange({
        sideDose,amount:'',minutes:null,rest:'',
        ...(movement.sideType==='ankle' && action.sideDose?.mode && action.sideDose.mode!==sideDose.mode ? {method:''} : {}),
        allocation:updateSetup(movement.sideType!,action.sideDose,sideDose,action.allocation),
      })}/>}
      {checkExecution(movement?.sideType) && intensityField}
      {site && <AllocationFields sideDose={action.sideDose} place={site} date={action.useFrom || seoulDate()} until={action.recurrence==='repeat'?action.useUntil:undefined}
        equipment={action.equipment} cardId={movement?.id ?? action.cardId} value={action.allocation} onChange={allocation=>onChange({allocation})}/>}
      {visitLoan(draft,action) && <>
        <div className="visit-pair">
          <Field label="실천 시작일" type="date" value={action.useFrom ?? ''} onChange={useFrom=>onChange({useFrom})}/>
          {action.recurrence==='repeat' && <Field label="마지막 실천일" type="date" value={action.useUntil ?? ''} onChange={useUntil=>onChange({useUntil})}/>}
        </div>
        <p className="visit-hint">대여 기한 안에서만 정하세요. 여건이 안 될 때의 대안에 반납 후 확인 방법도 기록하세요.</p>
      </>}
      {!book && toolKeys(action.equipment).length > 0 && <p className="visit-hint">{setupLabel(action.equipment, draft.member.tools) || '정보·측정에서 장비 설정을 확인하세요.'}</p>}
      {movement?.sideType ? null : timedCard ? <p className="visit-hint" aria-live="polite">확인한 실행량: {action.amount || '소요 시간 확인 필요'}. 유산소 카드에는 직접 입력한 분량을 휴식 포함 총시간으로 기록합니다.</p> : <Field label="확인한 실행량" value={action.amount} onChange={amount => onChange({ amount })} />}
      {!checkExecution(movement?.sideType) && intensityField}
      {!movement?.sideType && <Field label="휴식 방법" value={action.rest} onChange={rest => onChange({ rest })} />}
    </fieldset>}
    <h3>실천이 어려울 때</h3>
    <Note label="여건이 어려울 때의 대안" value={action.alternative} onChange={alternative => onChange({ alternative })} />
    {site && <>
      <label className="studio-field"><span>여건별 대안에 필요한 장비</span>
        <select aria-label="여건별 대안에 필요한 장비" value={action.backup===null?'none':action.backup?.itemId ?? ''}
          onChange={e=>{const item=site.items.find(i=>i.id===e.target.value);onChange({backup:item?requirement(item):e.target.value==='none'?null:undefined});}}>
          <option value="">대안 장비 확인…</option><option value="none">장비 필요 없음</option>
          {site.items.map((i,n)=><option value={i.id} key={i.id}>{n+1}. {i.equipment} {spec(i)}</option>)}
        </select>
      </label>
      {action.backup && <>
        <button type="button" onClick={()=>onChange({backup:undefined})}>대안 장비 다시 선택</button>
        {perUnit(action.backup.equipment) && <Field type="number" min={1} label="대안 사용 수량 (개)" value={action.backup.quantity}
          onChange={v=>onChange({backup:{...action.backup!,quantity:v===''?null:Number(v)}})} />}
      </>}
    </>}
    <Note label={exercise ? '조절·중단·재확인 조건' : '다시 확인할 조건'} value={action.adjustment} onChange={adjustment => onChange({ adjustment })} />
    </div>
  </>;
  return <article className="visit-action" data-simple={simple} tabIndex={-1} aria-label={`행동 ${index + 1} 편집`}>
    <header>
      <span className="visit-action-tag">{held?'운동 보류':'운동'}</span>
      <strong>{index + 1}. {action.title || '직접 작성할 행동'}</strong>
      <button type="button" aria-expanded={held?showHeldDetails:undefined}
        onClick={()=>held?setShowHeldDetails(!showHeldDetails):onChange({status:'held'})}>
        {held?(compact?'실행 조건 펼치기':'실행 조건 접기'):'이 행동 보류'}
      </button>
    </header>
    {simple && <>
      {restriction}
      <div className="visit-schedule">
        {schedule}
        <div className="visit-starts" role="group" aria-label="시작 시점 선택">
          {['아침 식사 후','점심 식사 후','저녁 식사 후','퇴근 후'].map(when=>
            <button key={when} type="button" aria-pressed={action.when===when}
              onClick={()=>{if(action.when!==when)onChange({when});}}>{when}</button>)}
        </div>
        {duration}
      </div>
      {limit}
      {example}
    </>}
    {guided ? <details className="visit-customize" open={!simple}>
        <summary hidden={!simple}>{wording?'운동과 안내 문구 직접 작성':'운동과 안내 문구 수정'}</summary>
        {fields}
      </details> : fields}
    {simple && !wording && <dl className="visit-steps">
        {[['실행',action.recurrence==='repeat'?'반복 실천':'한 번 확인·실행'],['장비',action.equipment],['방법',action.method],['강도',action.intensity],['휴식',action.rest],['대안',action.alternative],['중단',action.adjustment]].map(([label,value])=>
          <div key={label}><dt>{label}</dt><dd>{value || '입력 필요'}</dd></div>)}
      </dl>}
    <div hidden={compact}>
    {exercise && <details className="visit-alternatives"><summary>여건을 바꿔 대안 비교</summary>
      <label className="studio-field"><span>변경 이유</span><select aria-label="변경 이유" value={objective} onChange={e => { setObjective(e.target.value as typeof objective); reset(); }}><option value="time">시간 줄이기</option><option value="equipment">사용할 장비 바꾸기</option><option value="preference">선호하는 운동으로 바꾸기</option></select></label>
      {objective === 'time' && <Field label="목표 시간 (분)" value={targetMinutes} type="number" min={0.1} step="any" onChange={v => { setTargetMinutes(v); reset(); }} />}
      {objective!=='time' && site?.items.some(loan) && <div className="visit-pair">
        <Field type="date" label="대여 대안 시작일" value={from || action.useFrom || ''} onChange={v=>{setFrom(v);reset();}} />
        {action.recurrence==='repeat' && <Field type="date" label="대여 대안 마지막 실천일" value={until || action.useUntil || ''} onChange={v=>{setUntil(v);reset();}} />}
      </div>}
      {objective === 'equipment' && <label className="studio-field"><span>대안에서 사용할 장비</span><select aria-label="대안에서 사용할 장비" value={targetEquipment} onChange={e => { setTargetEquipment(e.target.value); reset(); }}><option value="">선택하세요</option>{['맨몸', ...env.equipment.filter(x => x !== '맨몸')].map(v => <option key={v}>{v}</option>)}</select></label>}
      {objective === 'preference' && <label className="studio-field"><span>선호하는 운동</span><select aria-label="선호하는 운동" value={targetCard} onChange={e => { setTargetCard(e.target.value); reset(); }}><option value="">선택하세요</option>{choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      <button type="button" onClick={compare} disabled={objective === 'time' ? !(Number(targetMinutes) > 0) : objective === 'equipment' ? !targetEquipment : !targetCard}>조건에 맞는 대안 찾기</button>
      {notice && <p role="alert">{notice}</p>}
      {options !== null && comparedRevision !== draft.revision ? <p role="status">상담 내용이 바뀌었습니다. 현재 조건으로 대안을 다시 찾으세요.</p> : options?.length === 0 ? <p role="status">{obstacle ?? '현재 조건을 충족하는 대안이 없습니다. 조건을 다시 확인하거나 행동을 직접 수정·보류하세요.'}</p> : options?.map(alt => <div className="visit-alternative" key={`${alt.actionId}-${alt.action.cardId}-${alt.title}`}>
        <strong>{alt.title}</strong><p>바뀌는 점: {alt.changed}</p><p>유지하는 점: {alt.preserved}</p><p>추가 확인: {alt.check}</p><button type="button" onClick={() => { try { onApply(applyVisitAlternative(draft, alt)); reset(); } catch (error) { setNotice(error instanceof Error ? error.message : '현재 조건으로 다시 비교하세요.'); } }}>이 대안 적용</button>
      </div>)}
    </details>}
    </div>
    <div className="visit-disposition">
      {!compact && <>
      {!simple && <h3>현장에서 확인하고 합의하기</h3>}
      <Note label="현장 수행 확인" value={action.fieldCheck} onChange={fieldCheck => onChange({ fieldCheck })} placeholder="직접 확인한 동작·방법·반응" />

      <p className="visit-hint">실행 조건을 바꾸면 현장 확인을 다시 기록하고 선택해야 합니다.</p>
      </>}
    <ActionDisposition action={action} onChange={onChange}/>
    </div>
  </article>;
}
