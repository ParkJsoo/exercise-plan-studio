import { TrainingResponseEditor, type ResponsePeriod } from './TrainingResponseEditor';
import { hasResponse } from './trainingResponse';
import { useRef, useState } from 'react';
import { Field } from './EquipmentFields';
import { CARDS, confirmedTraining, seoulDate, type Member } from './model';
import { doseOptions, doseText, recordProblem, type Dose, type ResistanceRecord } from './resistanceDose';
import './resistance.css';

const fields = [['sets', '세트'], ['reps', '반복 (회)'], ['restSeconds', '휴식 (초)']] as const;
const emptyDose = ():Dose => ({ sets:null, reps:null, restSeconds:null });

function DoseFields({ prefix, value, onChange, disabled }: {
  prefix: '실제' | '시작'; value: Dose; onChange: (next: Dose) => void; disabled?: boolean;
}) {
  return <div className="resistance-amount">
    {fields.map(([key, label]) => <label key={key} className="studio-field">
      <span>{prefix} {label}</span>
      <input type="number" inputMode="numeric" min={key === 'restSeconds' ? 0 : 1} step={1} disabled={disabled}
        value={value[key] ?? ''} onChange={e => onChange({
          ...value, [key]: e.target.value === '' ? null : Number(e.target.value),
        })} />
    </label>)}
  </div>;
}

function RecordEditor({ member, row, period, onChange, onRemove, onConfirm }: {
  member: Member; row: ResistanceRecord; period?: ResponsePeriod; onChange: (next: ResistanceRecord, selection?:boolean, responseId?:string) => void; onRemove: () => void; onConfirm?:()=>void;
}) {
  const [reselect, setReselect] = useState(false);
  const direct = row.agreementOnly;
  const name = CARDS.find(card => card.id === row.cardId)?.name ?? '동작 미확인';
  const options = doseOptions(member, row.cardId);
  const equipment = options.find(option => option.key === row.equipmentKey);
  const problem = recordProblem(member, row, period?.startDate);
  const stale = !member.trainingProfile?.familiarResistanceIds.includes(row.cardId) || (!!row.equipmentKey && !equipment);
  const correct = (patch: Partial<ResistanceRecord>) => {
    if (row.start && Object.values(row.start).some(value => value != null)) setReselect(true);
    const r=row.response;
    const response=r && {...r,priorOn:'',priorCheckedOn:undefined,priorMatch:undefined,sameLoad:false,completed:false,rpe:null,rir:null,checkedOn:''};
    if (response && (patch.performedOn!==undefined || patch.equipmentKey!==undefined)) {
      if (response.pain==='none' || response.pain==='better') response.pain='unknown';
      if (response.fatigue==='usual') response.fatigue='unknown';
      if (response.recovery==='ready') response.recovery='unknown';
      response.targetRpe=null;
      response.targetRir=null;
    }
    onChange({ ...row, ...patch, response, start: direct ? emptyDose() : null });
  };
  return <fieldset className="resistance-record" tabIndex={-1}>
    <legend>{name} {direct ? '시작량 직접 합의' : '수행 기록'}</legend>
    {options.length === 1 && equipment ? <p>수행 장비 · {equipment.label}</p> : <label className="studio-field"><span>수행 장비</span>
      <select aria-label="수행 장비" value={equipment?.key ?? ''} disabled={!options.length}
        onChange={e => correct({ equipmentKey: e.target.value })}>
        <option value="" disabled>{row.equipmentKey && !equipment ? '기존 장비와 불일치' : '장비 선택…'}</option>
        {options.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
      </select>
    </label>}
    {options.length > 1 && equipment && <p className="muted">수행 조건 · {equipment.label}</p>}
    {stale && <p className="resistance-warning" role="status">{problem} {direct
      ? '입력한 시작량은 보류됩니다. 원래 동작과 장비를 다시 확인하거나 직접 합의를 삭제하세요.'
      : row.start && '기존 시작량은 보류됩니다. 재확인하거나 시작량 선택을 해제하세요.'}</p>}
    {!options.length && <p className="muted">위에서 사용 가능한 장비와 설정을 확인하세요.</p>}
    {direct ? <p className="muted">
      {confirmedTraining(member) ? '기본 정보·환경 · '+member.information.source+' · '+member.information.confirmedAt :
        '기본 정보·환경의 출처와 확인일을 사용합니다.'}
      {(options.length > 1 || stale) && ' 여기서 다른 장비를 선택하면 시작량이 비워집니다.'}
    </p> :
    <div className="resistance-source">
      <label className="studio-field"><span>수행일</span>
        <input type="date" max={seoulDate()} value={row.performedOn} onChange={e => correct({ performedOn: e.target.value })} />
      </label>
      <Field label="기록 출처" value={row.source} onChange={source => correct({ source })} />
    </div>}
    <p className="muted">반복은 한 세트당 횟수, 휴식은 세트 사이 시간입니다.</p>
    {!direct && <DoseFields prefix="실제" value={row.observed} onChange={observed => correct({ observed })} />}
    {!direct && !row.start && !row.response && <div className="record-use" role="group" aria-label={name+' 기록 사용'}>
      <button type="button" aria-pressed={!row.historyOnly} onClick={()=>{if(row.historyOnly)onChange({...row,historyOnly:false});}}>초안에 참고</button>
      <button type="button" aria-pressed={!!row.historyOnly} onClick={()=>{if(!row.historyOnly)onChange({...row,historyOnly:true});}}>기록만 보관</button>
    </div>}
    {!direct && !row.historyOnly && <TrainingResponseEditor member={member} row={row} period={period} onConfirm={onConfirm} onChange={(next,selection)=>onChange(next,selection,row.cardId)} />}
    <div className="resistance-start">
      <strong>이번 계획 시작량</strong>
      {row.historyOnly && !row.start ? <p role="status">기록의 날짜·수치를 새 초안과 교체 대안에 쓰지 않습니다. 수행 확인 목록과 기존 계획은 그대로입니다. 반응이나 합의를 입력하려면 초안에 참고를 선택하세요.</p> : direct || row.start ? <>
        {direct && reselect && <p role="status">장비가 바뀌어 시작량을 비웠습니다. 새 조건에서 합의한 값을 입력하세요.</p>}
        <DoseFields prefix="시작" value={row.start ?? emptyDose()} disabled={direct && (!equipment || stale)}
          onChange={start => { setReselect(false); onChange({ ...row, start }); }} />
        {row.start && !problem && <p>{direct ? '직접 합의' : '선택한 시작량'} · {doseText(row.start)}</p>}
        {!direct && <>
          <p className="muted">합의한 값으로 조정하세요. 위 수행 기록을 정정하면 시작량을 다시 선택해야 합니다.</p>
          <button type="button" onClick={() => onChange({ ...row, start: null })}>시작량 선택 해제</button>
        </>}
      </> : hasResponse(row) ? <p>위에서 수행 반응을 대조하고 시작량을 선택하세요.</p> : <>
        <p role="status">{reselect ? '수행 기록을 정정해 이전 선택을 해제했습니다. 시작량을 다시 선택하세요.' :
          '합의 전입니다. 기본 정보 확인일과 계획 시작일 모두 수행 후 28일 이내면 같은 장비·설정의 기록을 참고합니다. 근력·근비대는 동점일 때 먼저 배치하고 세트·반복은 기록 이하, 휴식은 기록 이상으로 제안합니다.'}</p>
        <button type="button" disabled={!!problem} onClick={() => {
          setReselect(false);
          onChange({ ...row, start: { ...row.observed } });
        }}>실제 수행량을 시작량으로 선택</button>
      </>}
      {problem && !stale && <p className={row.start ? 'resistance-warning' : 'muted'} role="status">{problem}</p>}
    </div>
    <button type="button" className="danger-quiet" onClick={() => {
      if (window.confirm(name + (direct ? ' 직접 합의한 시작량을 삭제할까요?' : ' 수행 기록과 시작량 선택을 삭제할까요?'))) onRemove();
    }}>{direct ? '직접 합의 삭제' : '기록 삭제'}</button>
  </fieldset>;
}

export function ResistanceEditor({ member, period, onChange, reconfirm }: {
  member: Member; period?: ResponsePeriod; onChange: (records: ResistanceRecord[], selection?:boolean, responseId?:string) => void;
  reconfirm?:{cardId:string;confirm:()=>void};
}) {
  const editor = useRef<HTMLElement>(null);
  const rows = member.trainingProfile?.resistanceRecords ?? [];
  const available = CARDS.filter(card => card.kind === 'resistance' && member.trainingProfile?.familiarResistanceIds.includes(card.id)
    && !rows.some(row => row.cardId === card.id));
  function add(cardId: string, direct: boolean) {
    const options = doseOptions(member, cardId);
    onChange([...rows, {
      cardId, equipmentKey: options.length === 1 ? options[0].key : '', performedOn: '', source: '',
      observed: emptyDose(), start: direct ? emptyDose() : null, ...(direct && {agreementOnly:true}),
    }]);
    requestAnimationFrame(() => {
      const record = editor.current?.querySelectorAll('.resistance-record')[rows.length];
      if (!editor.current?.contains(document.activeElement) || document.activeElement?.tagName==='BUTTON')
        record?.querySelector<HTMLElement>('select:enabled, input:enabled')?.focus({ preventScroll: true });
      record?.scrollIntoView({ block: 'start' });
    });
  }
  return <section className="resistance-editor" ref={editor} aria-label="저항운동 수행 기록과 시작량">
    <strong>저항운동 시작량과 수행 기록 (선택)</strong>
    {!rows.length && !available.length
      ? <p className="muted">위에서 수행을 확인한 저항운동을 고르면 동작별로 기록과 시작량을 정할 수 있습니다.</p>
      : <p className="muted">과거 측정값이 없어도 합의한 시작량을 직접 입력할 수 있습니다. 수행 기록·출처·메모만으로 시작량을 정하지 않습니다.
        새 일반 계획에서는 같은 동작과 장비를 쓰는 모든 회차에 합의한 시작량을 적용합니다.</p>}
    {available.map(card => <div key={card.id} className="resistance-actions">
      <button type="button" onClick={() => add(card.id,true)}>{card.name} 시작량 직접 입력</button>
      <button type="button" onClick={() => add(card.id,false)}>{card.name} 기록 추가</button>
    </div>)}
    {rows.map((row, index) => <RecordEditor key={row.cardId + ':' + index} member={member} row={row} period={period}
      onConfirm={reconfirm?.cardId===row.cardId ? reconfirm.confirm : undefined}
      onChange={(next,selection,responseId) => onChange(rows.map((item, i) => i === index ? next : item),selection,responseId)}
      onRemove={() => onChange(rows.filter((_, i) => i !== index))} />)}
    {rows.some(row => row.start) && !confirmedTraining(member) &&
      <p className="resistance-warning">아래 ‘기본 정보·환경’에서 내용과 출처, 확인일을 대조하고 확인 상태를 바꾸세요.</p>}
  </section>;
}
