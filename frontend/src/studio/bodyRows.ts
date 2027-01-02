import { ratioConflict, fatRatio, conflicts, metricName, metrics, validReading, type Metric } from './bodyMeasurement';
import { newId, type Candidate, type Identity, type Reading } from './bodyReader';
import { seoulDate, validDate } from './dates';

type Row = {
  value: string; unit: string; checked: boolean; typed: boolean;
  candidate?: Candidate;
};
type Rows = Record<Metric, Row>;
export type Draft = {
  sheet: string; revision: number;
  date: { value: string; checked: boolean; typed: boolean };
  rows: Rows;
  reading?: Reading;
  // Date uncertainty survives intermediate retries, including a later exact match.
  manualOnly: boolean;
};

export function emptyDraft(): Draft {
  const rows = Object.fromEntries(metrics.map(({ id, units }) =>
    [id, { value: '', unit: units[0], typed: false, checked: false }])) as Rows;
  return { sheet: newId(), revision: 0, date: { value: '', checked: false, typed: false },
    rows, manualOnly: false };
}

function update(draft: Draft, change: Partial<Draft>) {
  const next = { ...draft, ...change, revision: draft.revision + 1 };
  const rows = { ...next.rows };
  for (const id of conflicts(rows)) rows[id] = { ...rows[id], checked: false };
  return { ...next, rows };
}

export function changeRow(draft: Draft, id: Metric, change: Partial<Row>) {
  const row = { ...draft.rows[id], ...change };
  if ('value' in change || 'unit' in change) {
    row.checked = false;
    row.typed = true;
    row.candidate = undefined;
  }
  return update(draft, { rows: { ...draft.rows, [id]: row } });
}

function manualRows(current: Rows) {
  const rows = { ...current };
  for (const { id } of metrics) {
    const row = rows[id];
    rows[id] = { ...row, value: row.typed ? row.value : '', checked: false, candidate: undefined };
  }
  return rows;
}

export function changeDate(draft: Draft, value: string) {
  return update(draft, { date: { value, checked: false, typed: true }, rows: manualRows(draft.rows),
    manualOnly: draft.manualOnly || Boolean(draft.reading) });
}

export function checkDate(draft: Draft, checked: boolean) {
  return update(draft, { date: { ...draft.date, checked } });
}

export function inconsistentReading(reading: Reading | null) {
  if (reading?.layout!=='ko-270s') return false;
  const {weight,fatMass,fatPercent}=reading.items;
  return weight.status==='candidate' && fatMass.status==='candidate' &&
    fatPercent.status==='candidate' && ratioConflict(weight.raw,fatMass.raw,fatPercent.raw);
}

export function mergeReading(draft: Draft, pending: Identity, reading: Reading): Draft {
  if (draft.sheet !== pending.sheet || draft.revision !== pending.revision) return draft;
  const previous = draft.reading;
  const mismatch = reading.layout === 'ko-270s' && (
    (previous?.layout === 'ko-270s' && previous.stamp.replaceAll(' ', '') !== reading.stamp.replaceAll(' ', '')) ||
    (draft.date.value && draft.date.value !== reading.stamp.slice(0, 10).replaceAll('.', '-')) ||
    (draft.date.typed && !draft.date.value));
  if (draft.manualOnly || reading.layout === 'manual' || mismatch) {
    return update(draft, { reading, manualOnly: true, rows: manualRows(draft.rows),
      date: { ...draft.date, value: draft.date.typed ? draft.date.value : '', checked: false } });
  }
  const rows = { ...draft.rows };
  // A mismatch cannot identify which source field was misread.
  const mismatchRatio = inconsistentReading(reading);
  for (const { id } of metrics) {
    // Keep the printed percentage as an OCR candidate, never a manual input.
    if (id==='fatPercent') continue;
    const row = rows[id], item = reading.items[id];
    // An explicit deletion counts as an edit. Never refill it on retry.
    if (row.typed) continue;
    if (mismatchRatio && (id==='weight' || id==='fatMass')) {
      rows[id]={...row,checked:false,value:'',candidate:undefined};
      continue;
    }
    if (row.checked) {
      if (item.status !== 'missing' && (item.status !== 'candidate' || item.raw !== row.value)) {
        rows[id] = { ...row, checked: false, value: '', candidate: undefined };
      }
      continue;
    }
    rows[id] = item.status === 'candidate'
      ? { ...row, value: item.raw, candidate: item }
      : { ...row, value: '', candidate: undefined };
  }
  const value = reading.stamp.slice(0, 10).replaceAll('.', '-');
  return update(draft, { reading, rows, date: { ...draft.date, value } });
}

// One explicit confirmation covers the visible, valid fields on this sheet.
export function confirmEntries(draft: Draft): Draft {
  const blocked = conflicts(draft.rows);
  const rows = {...draft.rows};
  for (const { id } of metrics) {
    const row = rows[id];
    rows[id] = {...row, checked: !blocked.has(id) && validReading(id,row.value,row.unit)};
  }
  return {...draft, rows, date:{...draft.date,checked:true}};
}

export function confirmed(draft: Draft) {
  const { sheet, revision, rows, date, reading } = draft;
  if (!date.checked || !validDate(date.value) || date.value > seoulDate()) return null;
  const blocked = conflicts(rows);
  const values = metrics.filter(({ id }) => rows[id].checked && !blocked.has(id) &&
    validReading(id, rows[id].value, rows[id].unit)).map(({ id, location }) =>
    ({ metric: id, location: rows[id].candidate ? location : metricName(id), ...rows[id] }));
  if (!values.length) return null;
  const stamp = !draft.manualOnly && !date.typed && reading?.layout === 'ko-270s' ? reading.stamp : undefined;
  const wrongUnit = metrics.filter(({ id, units }) => rows[id].unit !== units[0]).map(({ id }) => id);
  const value = (id:Metric)=>values.find(row=>row.metric===id)?.value ?? '';
  const ratio = fatRatio(value('weight'),value('fatMass'));
  return { sheet, revision, ratio, layout: !draft.manualOnly && reading?.layout === 'ko-270s' ? 'ko-270s' : 'manual', measuredOn: date.value, stamp, values, blocked, wrongUnit };
}

export type BodyMeasurement = NonNullable<ReturnType<typeof confirmed>>;
export function sourceText(candidate?: Candidate) {
  return candidate ? candidate.source === 'full' ? '전체 판독' : '확대 판독' : '직접 입력';
}
