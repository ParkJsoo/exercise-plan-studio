import { useRef, useState } from 'react';
import { Field } from './EquipmentFields';
import { CARDS, confirmedTraining, seoulDate, type Member } from './model';
import { doseOptions, doseText, recordProblem, type Dose, type ResistanceRecord } from './resistanceDose';
import './resistance.css';

const fields = [['sets', '세트'], ['reps', '반복 (회)'], ['restSeconds', '휴식 (초)']] as const;

function DoseFields({ prefix, value, onChange }: {
  prefix: '실제' | '시작'; value: Dose; onChange: (next: Dose) => void;
}) {
  return <div className="resistance-amount">
    {fields.map(([key, label]) => <label key={key} className="studio-field">
      <span>{prefix} {label}</span>
      <input type="number" inputMode="numeric" min={key === 'restSeconds' ? 0 : 1} step={1}
        value={value[key] ?? ''} onChange={e => onChange({
          ...value, [key]: e.target.value === '' ? null : Number(e.target.value),
        })} />
    </label>)}
  </div>;
}

function RecordEditor({ member, row, onChange, onRemove }: {
  member: Member; row: ResistanceRecord; onChange: (next: ResistanceRecord) => void; onRemove: () => void;
}) {
  const [reselect, setReselect] = useState(false);
  const name = CARDS.find(card => card.id === row.cardId)?.name ?? '동작 미확인';
  const options = doseOptions(member, row.cardId);
  const equipment = options.find(option => option.key === row.equipmentKey);
  const problem = recordProblem(member, row);
  const stale = !member.trainingProfile?.familiarResistanceIds.includes(row.cardId) || (!!row.equipmentKey && !equipment);
  const correct = (patch: Partial<ResistanceRecord>) => {
    if (row.start) setReselect(true);
    onChange({ ...row, ...patch, start: null });
  };
  return <fieldset className="resistance-record">
    <legend>{name} 수행 기록</legend>
    {options.length === 1 && equipment ? <p>수행 장비 · {equipment.label}</p> : <label className="studio-field"><span>수행 장비</span>
      <select aria-label="수행 장비" value={equipment?.key ?? ''} disabled={!options.length}
        onChange={e => correct({ equipmentKey: e.target.value })}>
        <option value="" disabled>{row.equipmentKey && !equipment ? '기존 장비와 불일치' : '장비 선택…'}</option>
        {options.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
      </select>
    </label>}
    {options.length > 1 && equipment && <p className="muted">수행 조건 · {equipment.label}</p>}
    {stale && <p className="resistance-warning" role="status">{problem} {row.start && '기존 시작량은 보류됩니다. 재확인하거나 시작량 선택을 해제하세요.'}</p>}
    {!options.length && <p className="muted">위에서 사용 가능한 장비와 설정을 확인하세요.</p>}
    <div className="resistance-source">
      <label className="studio-field"><span>수행일</span>
        <input type="date" max={seoulDate()} value={row.performedOn} onChange={e => correct({ performedOn: e.target.value })} />
      </label>
      <Field label="기록 출처" value={row.source} onChange={source => correct({ source })} />
    </div>
    <p className="muted">반복은 한 세트당 횟수, 휴식은 세트 사이 시간입니다.</p>
    <DoseFields prefix="실제" value={row.observed} onChange={observed => correct({ observed })} />
    <div className="resistance-start">
      <strong>이번 계획 시작량</strong>
      {row.start ? <>
        <DoseFields prefix="시작" value={row.start} onChange={start => onChange({ ...row, start })} />
        {!problem && <p>선택한 시작량 · {doseText(row.start)}</p>}
        <p className="muted">합의한 값으로 조정하세요. 위 수행 기록을 정정하면 시작량을 다시 선택해야 합니다.</p>
        <button type="button" onClick={() => onChange({ ...row, start: null })}>시작량 선택 해제</button>
      </> : <>
        <p role="status">{reselect ? '수행 기록을 정정해 이전 선택을 해제했습니다. 시작량을 다시 선택하세요.' :
          '기록만 남깁니다. 시작량을 선택한 뒤 조정할 수 있습니다.'}</p>
        <button type="button" disabled={!!problem} onClick={() => {
          setReselect(false);
          onChange({ ...row, start: { ...row.observed } });
        }}>실제 수행량을 시작량으로 선택</button>
      </>}
      {problem && !stale && <p className={row.start ? 'resistance-warning' : 'muted'} role="status">{problem}</p>}
    </div>
    <button type="button" className="danger-quiet" onClick={() => {
      if (window.confirm(name + ' 수행 기록과 시작량 선택을 삭제할까요?')) onRemove();
    }}>기록 삭제</button>
  </fieldset>;
}

export function ResistanceEditor({ member, onChange }: {
  member: Member; onChange: (records: ResistanceRecord[]) => void;
}) {
  const editor = useRef<HTMLElement>(null);
  const rows = member.trainingProfile?.resistanceRecords ?? [];
  const available = CARDS.filter(card => card.kind === 'resistance' && member.trainingProfile?.familiarResistanceIds.includes(card.id)
    && !rows.some(row => row.cardId === card.id));
  function add(cardId: string) {
    const options = doseOptions(member, cardId);
    onChange([...rows, {
      cardId, equipmentKey: options.length === 1 ? options[0].key : '', performedOn: '', source: '',
      observed: { sets: null, reps: null, restSeconds: null }, start: null,
    }]);
    requestAnimationFrame(() => {
      const record = editor.current?.querySelectorAll('fieldset')[rows.length];
      if (!editor.current?.contains(document.activeElement) || document.activeElement?.tagName==='BUTTON')
        record?.querySelector<HTMLElement>('select:enabled, input')?.focus({ preventScroll: true });
      record?.scrollIntoView({ block: 'start' });
    });
  }
  return <section className="resistance-editor" ref={editor} aria-label="저항운동 수행 기록과 시작량">
    <strong>최근 실제 수행 기록 (선택)</strong>
    {!rows.length && !available.length
      ? <p className="muted">위에서 수행을 확인한 저항운동을 고르면 동작별로 기록과 시작량을 정할 수 있습니다.</p>
      : <p className="muted">실제 기록만으로 시작량을 정하지 않습니다. 직접 선택한 시작량은 새 일반 계획에서 같은 동작과 장비를 쓰는 모든 회차에 적용합니다.</p>}
    {rows.map((row, index) => <RecordEditor key={row.cardId + ':' + index} member={member} row={row}
      onChange={next => onChange(rows.map((item, i) => i === index ? next : item))}
      onRemove={() => onChange(rows.filter((_, i) => i !== index))} />)}
    {rows.some(row => row.start) && !confirmedTraining(member) &&
      <p className="resistance-warning">아래 ‘기본 정보·환경’에서 내용과 출처, 확인일을 대조하고 확인 상태를 바꾸세요.</p>}
    <div className="button-row">{available.map(card =>
      <button type="button" key={card.id} onClick={() => add(card.id)}>{card.name} 기록 추가</button>)}</div>
  </section>;
}
