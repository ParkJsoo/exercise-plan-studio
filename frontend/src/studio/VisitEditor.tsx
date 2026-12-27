import { VisitActionCheck } from './VisitActionCheck';
import { QuestionEvidence } from './VisitEvidence';
import { generalQuestion } from './visit/questionLookup';
import { commonAnswers } from './visit/answers';
import { onRecordHeading, revealField } from './disclosure';
import { ExerciseChoices } from './ExerciseChoices';
import { choiceProblem } from './exerciseChoicesModel';
import { VisitTranscript, visitReasons } from './VisitTranscript';
import { interviewAnswers } from './visit/memo';
import { Answer } from './Interview';
import { deskWording, guideSummary, guideWording, memoWalk } from './visit/guideDraft';
import { exerciseGate } from './visit/restrictions';
import { metricName } from './bodyMeasurement';
import { excludedDirections } from './visitDirections';
import { actionRestriction } from './visitModel';
import { AssessmentEditor } from './AssessmentEditor';
import { checkExecution } from './sideDose';
import { SideFields } from './SideFields';
import { detachHandTool, handChange, replaceHandTool, updateSetup } from './sideMovement';
import { everyday } from './everyday';
import { AllocationFields, PlaceSelect } from './InventoryEditor';
import { placeAt, spec, perUnit, requirement, loan } from './inventory';
import { visitLoan, visitPlaceId } from './visitEquipment';
import { sessionEnvironment } from './sessionEquipment';
import { seoulDate, validDate } from './model';
import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { ClipboardCheck, HeartPulse, ListChecks, MessageSquare } from 'lucide-react';
import { BodyInput, type BodyMeasurement } from './BodyInput';
import { Field, FactEditor, EquipmentEditor } from './MemberEditor';
import { setupLabel, toolKeys } from './tools';
import { CARDS, type Member } from './model';
import {
  applyVisitAlternative, createVisitAction, editVisit, proposeVisitAlternatives, suggestVisitActions, visitAerobicLimit, visitTimeObstacle,
  setVisitCheckType, VISIT_CHECK_TEMPLATES, type VisitAction, type VisitCheckType, type VisitDraft,
} from './visitModel';
import './visit.css';

type Pane = 'question' | 'facts' | 'actions' | 'review';
const panes = [
  ['question', '오늘 질문', MessageSquare],
  ['facts', '정보·측정', HeartPulse],
  ['actions', '행동 선택', ListChecks],
  ['review', '검토 준비', ClipboardCheck],
] as const;
export type VisitDestination = {pane:Pane; field?:string; action?:number; label:string};
export type VisitNavigation = {go:(target:VisitDestination)=>void};
const statusNames: Record<VisitAction['status'], string> = { candidate: '논의할 후보', selected: '함께 선택', held: '보류', declined: '미선택' };
const statuses = { confirmed: '확인됨', not_applicable: '해당 없음', unknown: '미확인', conflict: '자료 간 상충' };

type Change = (next: (draft: VisitDraft) => void) => void;

function Note({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <label className="studio-field"><span>{label}</span><textarea aria-label={label} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} rows={2} /></label>;
}
function ActionForm({ action, index, onChange: commit, draft, onApply, guided }: {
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
    <label className="studio-field"><span>선택 상태</span><select aria-label="선택 상태" value={action.status} onChange={e => onChange({ status: e.target.value as VisitAction['status'] })}>{Object.entries(statusNames).map(([key, label]) => <option key={key} value={key} disabled={key === 'selected' && !action.checkType}>{label}</option>)}</select></label>
    {action.status === 'held' && <Note label="보류 이유와 필요한 확인" value={action.holdReason} onChange={holdReason => onChange({ holdReason })} />}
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
    <label className="studio-field"><span>선택 상태</span><select aria-label="선택 상태" value={action.status} onChange={e => onChange({ status: e.target.value as VisitAction['status'] })}>{Object.entries(statusNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    {action.status === 'held' && <Note label="보류 이유와 필요한 확인" value={action.holdReason} onChange={holdReason => onChange({ holdReason })} placeholder="어떤 정보가 없어 무엇을 확인할지" />}
    </div>
  </article>;
}

export function VisitEditor({ ref, draft, ageBand,lookupActive, fromGuided, startMemo, onMemoReview, onChange, onBodyDraftChange, onChoicePending, onReview, onGuided, onResume, original,setOriginal,direct }: {
  ref:Ref<VisitNavigation>;fromGuided?:boolean;
  onGuided?:()=>void;
  onResume?:()=>void;
  ageBand:string;lookupActive:boolean;
  original:string;setOriginal:(text:string)=>void;
  direct?:{
    mode:'facts'|'handoff';measurement:boolean;initial?:boolean;excerpt?:string;back:()=>void;handoff:()=>void;
    profile:{alias:string;ageBand:string};setProfile:(profile:{alias:string;ageBand:string})=>void;
  };
  onChoicePending:(pending:boolean)=>void;
  draft: VisitDraft; startMemo:boolean; onMemoReview:(next:VisitDraft)=>void; onChange: (next: VisitDraft) => void; onBodyDraftChange: (dirty: boolean) => void; onReview: () => void;
}) {
  const [hasPublicFacts]=useState(!!draft.publicFacts);
  const [afterInterview]=useState(!!fromGuided && !!draft.question.trim() && !!draft.reason.trim());
  const explanation=afterInterview && !draft.actions.length && (draft.reason==='시설·이용 문의' || generalQuestion(draft.question));
  const desk=explanation && deskWording(draft);
  const [pane, setPane] = useState<Pane>(afterInterview ? explanation?'review':'facts':'question');
  const lookup=lookupActive && draft.reason!=='시설·이용 문의' && !draft.handoff.active &&
    <QuestionEvidence key={draft.revision} question={draft.question} draft={draft} ageBand={ageBand} notes={original?[original]:[]}/>;
  const [candidateMessage, setCandidateMessage] = useState('');
  const sectionRefs = useRef<Partial<Record<Pane, HTMLElement>>>({});
  const update: Change = mutator => onChange(editVisit(draft, mutator));
  const field = (key: 'date' | 'reason' | 'question' | 'summary' | 'nextCheck' | 'teachBack' | 'professional' | 'organization' | 'place' | 'preference' | 'publicFacts', value: string) => update(v => {
    v[key] = value;
    if (key === 'place' || key === 'preference') { if (v.member.information.status !== 'conflict') v.member.information.status = 'unknown'; v.member.revision++; }
  });
  const member = (patch: Partial<Member>, invalidateInfo = false) => update(v => {
    v.member = { ...v.member, ...patch, revision: v.member.revision + 1 };
    if (invalidateInfo && v.member.information.status !== 'conflict') v.member.information = { ...v.member.information, status: 'unknown' };
  });
  const {health,restrictions}=draft.member;
  const {activity,experience,information}=draft.member;
  const request=choiceProblem(draft.member);
  const interviewDate=validDate(draft.date) && draft.date<=seoulDate();
  const emptyFact=(fact:Member['information'])=>fact.status==='unknown' && !fact.value && !fact.source && !fact.confirmedAt;
  const canInterview=interviewDate && [information,health,restrictions].every(emptyFact) && !draft.member.rehab;
  const reviewedAnswers=information.status==='confirmed' && information.source==='회원 면담' &&
    information.confirmedAt===draft.date && information.value===interviewAnswers(draft).join('. ') &&
    interviewDate && !draft.member.rehab && emptyFact(health) && emptyFact(restrictions);
  const [needsAge]=useState(draft.member.age==null);
  const [interview,setInterview]=useState(afterInterview && !explanation && (canInterview || reviewedAnswers));
  // Each answer must remain a separate clause for the movement restriction parser.
  const responses=interviewAnswers(draft);
  const resume=onResume && <div className="visit-resume">
    <button type="button" className="visit-interview" onClick={onResume}>면담 이어가기</button>
    {(!afterInterview || draft.actions.length>0 || !emptyFact(health) || !emptyFact(restrictions)) &&
      <p className="visit-hint">다시 시작하면 건강 상태와 운동 합의를 재확인합니다. 이전 운동 안내문은 이력으로만 남습니다. 저장본에도 바로 적용됩니다.</p>}
  </div>;
  const [memoId,setMemoId]=useState<string>();
  const preview=memoWalk(draft,memoId);
  const source={source:'회원 면담',confirmedAt:draft.date};
  const selected=draft.actions.filter(a=>a.status==='selected' && a.kind==='exercise');
  const fromInterview=(fact:Member['health'])=>fact.source===source.source && fact.confirmedAt===source.confirmedAt;
  const talk=interview && interviewDate && !draft.member.rehab &&
    (emptyFact(health) || (fromInterview(health) && health.status==='confirmed' && health.value==='현재 불편 없음')) &&
    (emptyFact(restrictions) || (fromInterview(restrictions) && restrictions.status==='not_applicable' && !restrictions.value));
  const [editContext,setEditContext]=useState(false);
  const [complete]=useState(!!activity.trim() && !!experience.trim());
  const compact=afterInterview && talk && complete;
  const confirmActivity=<div className="visit-answer-row">
    <p>{responses.join(' · ') || '평소 활동과 운동 경험을 알려 주세요.'}</p>
    <button type="button" disabled={!activity.trim() || !experience.trim() || information.status==='confirmed'}
      onClick={()=>member({information:{...source,status:'confirmed',value:responses.join('. ')}})}>
      {information.status==='confirmed' ? '활동 여건 확인함' : '이 답변으로 활동 여건 확인'} · {draft.date}
    </button>
  </div>;
  function correctAnswer(key:'health'|'restrictions') {
    if (!talk) return;
    member({[key]:{status:'unknown',source:'',confirmedAt:'',value:''}});
    setInterview(false);
    const label=key==='health'?'불편·건강 상태':'담당자 운동 제한';
    requestAnimationFrame(()=>{
      const field=sectionRefs.current.facts?.querySelector<HTMLElement>('select[aria-label="확인 상태 · '+label+'"]');
      field?.focus({preventScroll:true});
      field?.scrollIntoView({block:'center'});
    });
  }
  const canShareSource=validDate(draft.date) && draft.date<=seoulDate() &&
    [health,restrictions].every(f=>!f.source && !f.confirmedAt &&
      (f.status==='confirmed' ? !!f.value.trim() : f.status==='not_applicable' && !f.value.trim()));
  const move = (to: Pane, focus?:string, action?:number) => {
    const trigger=document.activeElement;
    setPane(to);
    requestAnimationFrame(()=>{
      const el=sectionRefs.current[to];
      if (!el?.isConnected || !el.getClientRects().length || (document.activeElement!==trigger && document.activeElement!==document.body)) return;
      if(action!==undefined) return focusAction(action);
      // Keep the shell and navigation in place for short panes. From deep
      // inside a form, return to the start of the next task.
      const field=focus && el.querySelector<HTMLElement>(focus);
      if(field) {
        revealField(field);
        field.focus({preventScroll:true});
        const box=field.getBoundingClientRect();
        if(box.top<72 || box.bottom>window.innerHeight-16) field.scrollIntoView({block:'center'});
        return;
      }
      el.focus({preventScroll:true});
      if(el.getBoundingClientRect().top<72) window.scrollTo(0,0);
    });
  };
  useImperativeHandle(ref,()=>({go:target=>move(target.pane,target.field,target.action)}));
  const prepareReview = (agree=false) => {
    const next=editVisit(draft,v=>{
      if(agree) v.actions[0].status='selected';
      if((memoId!==undefined || (afterInterview && agree)) && !v.summary) v.summary=guideSummary(v);
    });
    if(agree || next.summary!==draft.summary) onChange(next);
    move('review', !next.summary ? '[aria-label="오늘 상담의 요점"]' : undefined);
  };
  const attributes = (key: Pane) => ({
    'data-active': pane === key, tabIndex: -1,
    onFocusCapture:()=>setPane(key),
    ref: (el: HTMLElement | null) => { if (el) sectionRefs.current[key] = el; },
  });
  const changeBody = (body: BodyMeasurement | null) => update(v => { v.body = body; v.bodyRevision += 1; v.selectedMetrics = []; });
  const focusAction = (index:number) => {
    const article=sectionRefs.current.actions?.querySelectorAll<HTMLElement>('.visit-action')[index];
    if (!article || sectionRefs.current.actions?.dataset.active!=='true') return;
    const start=article.querySelector<HTMLInputElement>('#visit-when');
    // Let touch users choose a time without opening the software keyboard.
    const typeFirst=start && !start.value && !window.matchMedia('(pointer: coarse)').matches;
    (typeFirst ? start : article).focus({preventScroll:true});
    article.scrollIntoView({block:'start'});
  };
  // A disclosure or the place picker can disappear when its first action is
  // added. Move focus as the new article mounts, before older frame callbacks.
  const pendingAction=useRef<string | null>(null);
  function showAdded(action:VisitAction) {
    pendingAction.current=action.id;
    setPane('actions');
  }
  useLayoutEffect(()=>{
    const id=pendingAction.current;
    if(id===null)return;
    pendingAction.current=null;
    const index=draft.actions.findIndex(action=>action.id===id);
    if(pane==='actions' && index>=0)focusAction(index);
  });
  const placeCards=!draft.actions.length && draft.place.trim() && !draft.member.inventory && !exerciseGate(draft)
    ? CARDS.filter(c=>!everyday(c.id) && (c.equipment==='맨몸' || draft.member.equipment.includes(c.equipment))) : [];
  const emptyInterview=canInterview && !draft.question && !draft.reason && !draft.place && !draft.preference &&
    !activity && !experience && draft.member.age===null && draft.member.minutes===null && !draft.actions.length &&
    !draft.member.inventory && !draft.handoff.active;
  const addAction = (kind: VisitAction['kind'],cardId?:string) => {
    const action=createVisitAction(kind);
    if(cardId){
      const card=placeCards.find(c=>c.id===cardId);
      if(!card)return;
      Object.assign(action,{cardId,title:card.name,purpose:card.purpose,equipment:card.equipment,where:draft.place});
    }
    showAdded(action);
    update(v => { v.actions.push(action); });
    setCandidateMessage('');
  };
  const propose = () => {
    const newActions = suggestVisitActions(draft).filter(candidate => !draft.actions.some(action => action.kind === candidate.kind && action.title === candidate.title && action.purpose === candidate.purpose));
    if (newActions.length) {
      if(singleExercise)showAdded(newActions[0]);
      update(v => { v.actions.push(...newActions); });
    }
    setCandidateMessage(newActions.length ? `${newActions.length}개 후보를 추가했습니다. 방문자와 논의한 행동만 선택하세요.` : '새로 추가할 후보가 없습니다. 질문·확인 정보와 이미 있는 행동을 살피거나 직접 작성하세요.');
  };
  const age=<Field label="나이 (선택)" type="number" value={draft.member.age} min={0} max={120} onChange={v => member({ age: v === '' ? null : Number(v) }, !(afterInterview && reviewedAnswers))} />;
  const healthFields=<>
    <FactEditor label="불편·건강 상태" fact={draft.member.health} onChange={health => member({ health })} />
    <FactEditor label="담당자 운동 제한" fact={draft.member.restrictions} onChange={restrictions => member({ restrictions })} />
  </>;
  const professional=<Field inputId="visit-professional" label="확인 상담자" value={draft.professional} onChange={v => field('professional', v)} />;
  const handoffFields=<>
    <p>일반 안내문 확정·전달 대신 기관 절차를 따릅니다. 이 도구가 증상이나 질환명으로 응급도를 판단하지 않습니다.</p>
    <Field label="기관 절차·출처" value={draft.handoff.procedure} onChange={procedure => update(v => { v.handoff.procedure = procedure; })} />
    <Note label="중단·인계 기록" value={draft.handoff.record} onChange={record => update(v => { v.handoff.record = record; })} />
  </>;
  const measurement=<BodyInput value={draft.body} onChange={changeBody} onInvalidate={() => { /* onChange(null) runs in the same event. */ }} onDraftChange={onBodyDraftChange} />;
  if(direct)return <section className={direct.measurement && direct.mode==='facts'?'visit-panel visit-basics':'visit-panel'}>
    {direct.measurement && <div hidden={direct.mode==='handoff'}>
      <div className="visit-basics-title">
        <h2 id="visit-basics-heading" tabIndex={-1}>기본 정보</h2>
        {direct.initial && <button type="button" onClick={direct.handoff}>중단·인계</button>}
      </div>
      <p>아는 항목만 입력하세요. 모두 건너뛰어도 됩니다.</p>
      <div className="visit-basics-fields">
        <label>호칭 (저장 안 함)
          <input value={direct.profile.alias} autoComplete="off" placeholder="예) 하늘" maxLength={25}
            onChange={e=>direct.setProfile({...direct.profile,alias:e.target.value})}/>
        </label>
        {age}
        <label>연령대 (참고용)
          <select aria-label="연령대 (참고용)" disabled={draft.member.age!==null} value={draft.member.age===null?direct.profile.ageBand:''}
            onChange={e=>direct.setProfile({...direct.profile,ageBand:e.target.value})}>
            <option value="">{draft.member.age===null?'나이를 모를 때 선택':'나이 입력됨'}</option>
            {['10대 이하','20대','30대','40대','50대','60대','70대 이상'].map(age=><option key={age}>{age}</option>)}
          </select>
        </label>
      </div>
      <details className="visit-body">
        <summary>키·몸무게 및 인바디 입력{draft.body && ' · '+draft.body.measuredOn+' 확인'}</summary>
        {measurement}
      </details>
    </div>}
    {direct.mode==='handoff' ? <>
      <h2>현장 대응·인계</h2>
      {professional}{handoffFields}
      <p>인계를 확정하면 반영 전 면담 기록과 확인 전 측정 자료가 사라집니다.</p>
      <button type="button" onClick={direct.back}>인계 취소</button>
    </> : <>
      {!direct.measurement && <>
        <h2>불편과 운동 제한 대조</h2>
        {direct.excerpt && <p className="transcript-reference">{direct.excerpt}</p>}
        {healthFields}
      </>}
      {direct.initial && <p className="visit-basics-note">이 기기의 AI가 다음 질문을 제안합니다. 실명과 연락처는 빼고 답변을 기록하세요.</p>}
      <button type="button" className="primary" onClick={direct.back}>{direct.initial?'면담 시작':'면담으로 돌아가기'}</button>
    </>}
  </section>;
  const singleExercise=afterInterview && draft.actions.length===1 && draft.actions[0].kind==='exercise';
  const addButtons=<div className="visit-buttons"><button type="button" className="visit-propose" onClick={propose}>현재 정보로 후보 제안</button><button type="button" onClick={() => addAction('check')}>비운동 확인 행동 추가</button><button type="button" onClick={() => addAction('exercise')}>운동 행동 직접 추가</button></div>;
  const publicFacts=<Note label="안내문에 담을 확인 사실·출처 (선택)" value={draft.publicFacts ?? ''} onChange={v => field('publicFacts', v)} placeholder="이번 질문에 필요한 확인 사실과 출처만 적으세요. 전체 병력이나 식별 정보는 옮기지 않습니다." />;
  return <div className="visit-editor" data-guided={afterInterview}>
    <nav className="visit-pane-nav" aria-label="상담 입력 이동">
      {panes.map(([id,label,Icon])=><button type="button" key={id} aria-label={label} aria-pressed={pane===id}
        onClick={()=>id==='review' && memoId!==undefined ? prepareReview() : move(id)}>
        <Icon size={19} aria-hidden="true"/>{label}
      </button>)}
    </nav>
    <div className="visit-editor-panes">
      <div className="visit-intake-column">
      <section className="visit-pane visit-question" aria-label="오늘의 상담" {...attributes('question')}>
        {onGuided && <button type="button" className="visit-interview" onClick={onGuided}>면담으로 이어가기</button>}
        {resume}
        {startMemo && !emptyInterview && <p className="visit-hint">이 회원의 기존 정보를 유지했습니다. 질문과 방문 이유를 입력하고 정보·측정에서 기록을 확인하세요.</p>}
        <label className="visit-opening">
          <span>오늘 어떤 점이 궁금하세요?</span>
          <textarea aria-label="오늘 해결할 질문" rows={3} value={draft.question} onChange={e=>field('question', e.target.value)}
            placeholder="예) 점심시간에 10분 정도 걸을 수 있는데, 어떻게 시작하면 좋을까요?" />
        </label>
        {pane==='question' && lookup}
        {emptyInterview && <VisitTranscript draft={draft} ageBand={ageBand} startMemo={startMemo} apply={(next,raw,review,explanation)=>{
          setMemoId(next.actions[0]?.id ?? '');
          setInterview(true);
          setOriginal(raw);
          if(review) {setPane('review');onMemoReview(next);return;}
          onChange(next);
          sectionRefs.current.facts?.querySelectorAll<HTMLDetailsElement>('.visit-answer').forEach((d,i)=>{
            d.open=i===1 || !next.member.activity || !next.member.experience;
          });
          if(explanation) move('review', !next.summary ? '[aria-label="오늘 상담의 요점"]' : undefined);
          else move(next.actions[0]?.method ? 'actions':'facts');
        }}/>}
        <div className="visit-topic">
          <label htmlFor="visit-reason">방문 이유</label>
          <div className="visit-reasons" role="group" aria-label="방문 이유 예시">
            {visitReasons.map(reason =>
              <button type="button" key={reason} aria-pressed={draft.reason===reason}
                onClick={() => { if (draft.reason!==reason) field('reason',reason); }}>{reason}</button>)}
          </div>
          <input id="visit-reason" value={draft.reason} onChange={e=>field('reason',e.target.value)} placeholder="또는 직접 입력" />
        </div>
        <details className="visit-date">
          <summary>상담일 {draft.date || '입력 필요'} · {draft.organization || '기관 추가'}</summary>
          <div className="visit-pair"><Field label="상담일" type="date" value={draft.date} onChange={v => {setInterview(false);field('date', v);}} /><Field label="기관 이름 (선택)" value={draft.organization} onChange={v => field('organization', v)} /></div>
        </details>
        <div className="visit-decide">
          {!draft.actions.length && <button type="button" onClick={()=>prepareReview()}>설명 안내 바로 작성</button>}
          <button type="button" className="visit-next" onClick={() => move('facts')}>정보·측정 확인 →</button>
        </div>
      </section>
      <section className="visit-pane visit-facts" aria-label="상담 정보와 선택 자료" {...attributes('facts')}>
        <h2>{afterInterview && talk && information.status==='confirmed'
          ? placeCards.length?'함께 할 운동 선택':'건강 상태와 운동 제한 확인'
          : '상담 여건과 제한'}</h2>
        {!afterInterview && <p className="visit-hint">운동을 함께 정할 때는 활동 여건과 건강 상태, 운동 제한을 확인하세요.</p>}
        {onGuided && <button type="button" className="visit-interview" onClick={onGuided}>면담으로 이어가기</button>}
        {!afterInterview && resume}
        {original && <details className="transcript-reference" open>
          <summary>면담 원문 대조 · 옮긴 문장만 저장됩니다</summary>
          <p>{original}</p>
          <strong>빠진 불편·운동 제한·보류 조건은 반드시 별도로 기록하세요.</strong>
          <button type="button" onClick={()=>setOriginal('')}>대조용 원문만 지우기</button>
        </details>}
        <div className={afterInterview?'visit-amend':undefined}>
        {afterInterview && resume}
        {(canInterview || interview) && <button className="visit-interview" type="button" aria-pressed={talk} onClick={()=>{
          setInterview(!interview);
          sectionRefs.current.facts?.querySelectorAll<HTMLDetailsElement>('.visit-answer').forEach(d=>d.open=true);
        }}>{interview ? '항목별 출처와 상세 기록 열기' : '회원 면담으로 바로 기록'}</button>}
        </div>
        <details className="visit-answer" open={afterInterview && (!talk || information.status!=='confirmed' || needsAge)}><summary onClick={onRecordHeading}><span>활동·경험·실천 여건</span>
          <small>{[draft.member.minutes!=null && draft.member.minutes+'분',draft.place, draft.member.activity && '활동 기록 있음'].filter(Boolean).join(' · ')}</small></summary>
          {compact && <div className="visit-confirm-activity">{confirmActivity}</div>}
          <div className="visit-pair">{age}
            <Field label="가능 시간 (분)" type="number" min={1} value={draft.member.minutes} onChange={v => member({ minutes: v === '' ? null : Number(v) }, true)} /></div>
          {compact && <button type="button" className="visit-interview" onClick={()=>setEditContext(!editContext)}>{editContext?'수정 항목 접기':'활동과 장소 수정'}</button>}
          <div hidden={compact && !editContext} className="visit-activity-fields">
          <Field label="회당 유산소 시간 상한 (분, 선택)" type="number" min={0.1} max={240} step="any" value={draft.member.trainingProfile?.maxAerobicMinutes ?? null}
            onChange={v => member({ trainingProfile: {
              ...(draft.member.trainingProfile ?? { familiarResistanceIds: [], aerobicCardId: null, maxResistanceSets: null }),
              maxAerobicMinutes: v === '' ? null : Number(v),
            } }, true)} />
          {talk ? <div className="interview">
            <Answer label="현재 활동" value={activity} options={commonAnswers.activity}
              write={activity=>member({activity},true)}/>
            <Answer label="운동 경험" value={experience} options={commonAnswers.experience}
              linked={draft.member.experienceFromMovements} write={experience=>member({experience,experienceFromMovements:false},true)}/>
            <Answer label="가능한 장소" value={draft.place} options={commonAnswers.place} write={v=>field('place',v)}/>
            <Answer label="선호·여건" value={draft.preference} options={commonAnswers.preference} write={v=>field('preference',v)}/>
          </div> : <>
          <div className="visit-pair"><Field inputId="visit-activity" label="현재 활동" value={draft.member.activity} onChange={activity => member({ activity }, true)} />
          <Field inputId="visit-experience" label="운동 경험·확인한 기능" value={draft.member.experience} onChange={experience => member({ experience,experienceFromMovements:false }, true)} /></div>
          <div className="visit-pair"><Field label="가능한 장소" value={draft.place} onChange={v => field('place', v)} /><Field label="선호·실천이 어려운 점" value={draft.preference} onChange={v => field('preference', v)} /></div>
          </>}
          </div>
          {talk ? !compact && confirmActivity : <FactEditor label="활동·실천 여건" fact={draft.member.information} onChange={information => member({ information })} />}
          {draft.member.information.status==='confirmed' && draft.member.information.value.trim() && !draft.member.information.source && !draft.member.information.confirmedAt && validDate(draft.date) && draft.date<=seoulDate() &&
            <button type="button" onClick={()=>member({information:{...draft.member.information,source:'회원 면담',confirmedAt:draft.date}})}>출처에 회원 면담 · {draft.date} 입력</button>}
        </details>
        {(request || !!draft.member.exerciseChoices?.length) && <ExerciseChoices member={draft.member}
          onPendingChange={onChoicePending} onChange={exerciseChoices=>member({exerciseChoices})}
          onVisitSource={({field},medical)=>{
            setInterview(false);
            move('facts',medical?'[aria-label="확인 상태 · 불편·건강 상태"]':
              field==='information'?'[aria-label="내용 · 활동·실천 여건"]':'#visit-'+field);
          }}/>}
        <details className="visit-answer" open={afterInterview}><summary onClick={onRecordHeading}><span>불편·건강 상태와 운동 제한</span>
          <small>{draft.member.rehab && '재활 기록 · '}{[health,restrictions].some(f=>f.status==='conflict') ? '자료 상충' :
            restrictions.value.trim() ? '제한 기록 대조' : [health,restrictions].some(f=>f.status==='unknown') ? '미확인 항목 있음' : '기록 대조'}</small></summary>
          {talk ? <div className="visit-answer-row">
            <p>회원 면담 · {draft.date}</p>
            <div><strong>지금 불편한 곳이 있나요?</strong>
              <button type="button" aria-pressed={!emptyFact(health)} onClick={()=>member({health:emptyFact(health)
                ? {...source,value:'현재 불편 없음',status:'confirmed'} : {source:'',confirmedAt:'',value:'',status:'unknown'}})}>현재 불편 없음 확인</button>
            </div>
            <div><strong>담당자가 제한한 운동이 있나요?</strong>
              <button type="button" aria-pressed={!emptyFact(restrictions)} onClick={()=>member({restrictions:emptyFact(restrictions)
                ? {...source,value:'',status:'not_applicable'} : {source:'',confirmedAt:'',value:'',status:'unknown'}})}>운동 제한 없음 확인</button>
            </div>
            <div>
              <button type="button" onClick={()=>correctAnswer('health')}>불편 증상 기록·정정</button>
              <button type="button" onClick={()=>correctAnswer('restrictions')}>운동 제한 기록·정정</button>
            </div>
          </div> : <>
          {healthFields}
          {canShareSource && <div>
            <p className="visit-hint">두 항목 모두 {draft.date} 회원 면담에서 확인한 경우에만 출처와 확인일을 함께 입력하세요.</p>
            <button type="button" onClick={()=>member({
              health:{...health,source:'회원 면담',confirmedAt:draft.date},
              restrictions:{...restrictions,source:'회원 면담',confirmedAt:draft.date},
            })}>건강과 제한에 상담일·회원 면담 입력</button>
          </div>}
          </>}
          {draft.member.rehab && <p className="visit-hint">유지한 재활 정보: {draft.member.rehab.protocol || '프로토콜 미확인'} · {statuses[draft.member.rehab.status]} · 단계 {draft.member.rehab.stage || '미확인'} · 허용/금지 {draft.member.rehab.restrictions || '미확인'} · 출처 {draft.member.rehab.source || '미확인'}. 확인되지 않은 허용 범위로 운동을 권하지 않습니다.</p>}
        </details>
        {preview && <section className="memo-guide" aria-label="걷기 안내 초안">
          <h3>걷기 안내 초안</h3>
          <p>{draft.actions[0].when} · {draft.actions[0].where} · <strong>{draft.actions[0].amount}</strong></p>
          <dl>{[['방법',preview.method],['강도',preview.intensity],['휴식',preview.rest],['대안',preview.alternative],['중단',preview.adjustment]]
            .map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p>문구와 분량을 수정할 수 있습니다. 현장 확인과 합의 후에 요점이 작성됩니다.</p>
          <button type="button" className="primary" onClick={()=>{
            update(v=>Object.assign(v.actions[0],preview));
            move('actions','[aria-label="현장 수행 확인"]');
          }}>이 초안으로 현장 확인</button>
        </section>}
        {placeCards.length>0 &&
          <label className="studio-field visit-place-action">
            <span>{draft.place} · 운동 후보 추가</span>
            <select aria-label="이 장소에서 할 운동 추가" value="" onChange={e=>addAction('exercise',e.target.value)}>
              <option value="" disabled>이 장소에서 할 운동 추가</option>
              {placeCards.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>}
        <details className="visit-equipment">
          <summary><span>운동 장비와 장소</span><small>{draft.member.inventory ? draft.member.inventory.places.length+'곳' : draft.member.equipment.join(' · ') || '선택'}</small></summary>
          <p className="visit-hint">장비 설정은 선택한 운동의 안내문에 표시됩니다. 설정을 바꾸면 해당 운동의 현장 확인과 선택을 다시 진행하세요.</p>
          <EquipmentEditor visit member={draft.member} onChange={patch => member(patch, true)} />
        </details>
        <AssessmentEditor throughDate={draft.date} value={draft.member.assessments} onChange={assessments=>member({assessments})}/>
        <details className="visit-body"><summary><span>선택 측정 자료 대조·입력</span>
          {draft.body && <small>{draft.body.measuredOn} · {draft.selectedMetrics.length}개 선택</small>}</summary>{measurement}</details>
        {draft.body && <fieldset><legend>이번 설명에 사용할 확인 지표</legend><p className="visit-hint">{draft.body.measuredOn} 측정 · 확인자 {draft.body.confirmedBy} · 측정 조건 {draft.body.conditions || '미확인'}. 질문에 관련된 지표만 직접 선택하세요.</p>
          {draft.body.values.map(metric => <label className="visit-check" key={metric.metric}><input type="checkbox" checked={draft.selectedMetrics.includes(metric.metric)} onChange={e => update(v => { v.selectedMetrics = e.target.checked ? [...new Set([...v.selectedMetrics, metric.metric])] : v.selectedMetrics.filter(x => x !== metric.metric); })} />{metricName(metric.metric)} {metric.value} {metric.unit}</label>)}
        </fieldset>}
        <div className="visit-decide">
          {!draft.actions.length && <button type="button" onClick={() => prepareReview()}>설명만 정리하기</button>}
          <button type="button" className="visit-next" onClick={() => {
            if(original && draft.actions.length===1){
              const example=sectionRefs.current.actions?.querySelector<HTMLDetailsElement>('.visit-wording');
              if(example) example.open=true;
            }
            move('actions');
          }}>행동 함께 고르기 →</button>
        </div>
      </section>
      </div>
      <section className="visit-pane visit-actions" aria-label="상담 행동 선택" {...attributes('actions')}>
        <div className="visit-action-heading">
          <h2>함께 정할 행동</h2>
          {singleExercise && <details className="visit-more"><summary>다른 행동 추가</summary>{addButtons}</details>}
        </div>
        {!singleExercise && <p className="visit-hint">운동은 시작 시점과 실행량을 합의하고 현장 반응을 확인한 뒤 선택하세요.</p>}
        {request && <button type="button" onClick={()=>move('facts','.exercise-choices')}>운동 선호와 제외 확인</button>}
        {!singleExercise && addButtons}
        {candidateMessage && <p className="visit-hint" role="status">{candidateMessage}</p>}
        {draft.actions.length>1 && <nav className="visit-index" aria-label="행동별 편집">
          {draft.actions.map((action,index)=><button type="button" key={action.id} onClick={()=>focusAction(index)}>
            <span>{index+1}. {action.title || (action.kind==='exercise' ? '운동' : '확인할 행동')}</span>
            <span>{statusNames[action.status]}</span>
          </button>)}
        </nav>}
        <VisitActionCheck draft={draft}/>
        {draft.actions.map((action, index) => <ActionForm guided={singleExercise} key={action.id} action={action} index={index} draft={draft} onApply={onChange} onChange={patch => update(v => { const target = v.actions.find(a => a.id === action.id); if (target) Object.assign(target, patch); })} />)}
        {draft.actions.length===1 && draft.actions[0].kind==='exercise' && draft.actions[0].status==='candidate' &&
          draft.actions[0].fieldCheck.trim() && draft.actions[0].when.trim() && draft.actions[0].where.trim() && !exerciseGate(draft) && !actionRestriction(draft,draft.actions[0]) &&
          <button type="button" className="primary visit-agree" onClick={()=>prepareReview(true)}>합의한 행동으로 선택하고 검토 준비</button>}
        <button type="button" className="visit-next" onClick={() => prepareReview()}>안내문 검토 준비 →</button>
      </section>
      <section className="visit-pane visit-review" aria-label="상담 검토 준비" {...attributes('review')}>
        <h2>방문자에게 전할 내용</h2>
        <p className="visit-hint">{draft.actions.some(a=>a.status==='selected')
          ? '함께 선택 '+draft.actions.filter(a=>a.status==='selected').length+'개 · 실천 안내'
          : '선택한 행동 없음 · 설명과 추가 확인 안내'}{draft.actions.some(a=>a.status==='held') && ' · 보류 '+draft.actions.filter(a=>a.status==='held').length+'개'}</p>
        {original && !draft.actions.length && <details className="transcript-reference"><summary>면담 원문 대조 · 안내문에 옮긴 문장은 전달됩니다</summary><p>{original}</p></details>}
        {draft.question.trim() && <blockquote className="visit-prompt">{draft.question}</blockquote>}
        {pane==='review' && lookup}
        {desk && <div className="visit-answer-row">
          <strong>체육관 안내 데스크를 알려 드렸다면</strong>
          <p>{desk.summary} {desk.nextCheck}</p>
          <button type="button" onClick={()=>update(v=>{
            v.summary=desk.summary;v.nextCheck=desk.nextCheck;
            v.suggestedSummary=true;v.suggestedCheck=true;
          })}>안내 문구 사용</button>
        </div>}
        {excludedDirections(draft).map(message=><p className="studio-notice error" role="alert" key={message}>{message}</p>)}
        {!draft.summary && selected.length>0 && <details className="visit-wording">
          <summary>함께 정한 요점 고르기</summary>
          {['장소를 바꿔 실천할 방법을 정했습니다.','짧은 시간에 나누어 실천할 방법을 정했습니다.','활동 중 쉬어 갈 때와 중단할 때를 구분했습니다.'].map(text=>
            <button key={text} className="visit-use-place" type="button" onClick={e=>{
              const fieldBox=e.currentTarget.closest('section')?.querySelector<HTMLElement>('[aria-label="오늘 상담의 요점"]');
              field('summary',text);
              requestAnimationFrame(()=>fieldBox?.focus());
            }}>{text}</button>)}
        </details>}
        {!!draft.summary && draft.summary===guideSummary(draft) && <p className="visit-hint">합의한 내용으로 작성한 초안입니다. 요점을 확인하세요.</p>}
        <Note label="오늘 상담의 요점" value={draft.summary} onChange={v => field('summary', v)} placeholder="확인한 내용으로 설명할 수 있는 점" />
        <Note label="먼저 확인하거나 다시 상담할 내용" value={draft.nextCheck} onChange={v => field('nextCheck', v)} placeholder="무엇을 어디에서 확인하면 될까요?" />
        {afterInterview && selected.length===1
          ? <details className="visit-more" open={hasPublicFacts}><summary>확인 사실·출처{draft.publicFacts?' 수정':' 추가'}</summary>{publicFacts}</details> : publicFacts}
        {professional}
        <h3>상담 기록 <small>안내문에 미포함</small></h3>
        {draft.previousTeachBack && <details><summary>조건 변경 전 회원 답변 · 전달 제외</summary><p>{draft.previousTeachBack}</p></details>}
        {!draft.fromMemo && !draft.teachBack && draft.question.trim() && <button type="button" className="visit-use-place"
          onClick={()=>field('teachBack','방문자 질문 · '+draft.question)}>처음 질문을 방문자의 말로 기록</button>}
        <Note label="방문자가 말한 내용·질문 기회 기록" value={draft.teachBack} onChange={v => field('teachBack', v)} placeholder="실제로 나눈 내용만 기록하세요. 확인하지 않았다면 그 사실을 적으세요." />
        <fieldset className="visit-handoff"><legend>현장 대응·인계</legend><label className="visit-check"><input type="checkbox" checked={draft.handoff.active} onChange={e => update(v => { v.handoff.active = e.target.checked; })} />담당자가 현장 대응 필요를 확인했습니다</label>
          {draft.handoff.active && handoffFields}
        </fieldset>
        {!draft.handoff.active && <button type="button" className="primary" onClick={onReview}>현재 상담 내용 검토</button>}
      </section>
    </div>
  </div>;
}
