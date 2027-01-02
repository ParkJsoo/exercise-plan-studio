export type Metric = 'height' | 'weight' | 'skeletalMuscle' | 'fatMass' | 'fatPercent';

export const metrics: ReadonlyArray<{ id: Metric; label: string; units: readonly string[]; location: string }> = [
  { id: 'height', label: '키', units: ['cm', 'in'], location: '상단 신장' },
  { id: 'weight', label: '체중', units: ['kg', 'lb'], location: '골격근·지방분석 체중' },
  { id: 'skeletalMuscle', label: '골격근량', units: ['kg', 'lb'], location: '골격근·지방분석 골격근량' },
  { id: 'fatMass', label: '체지방량', units: ['kg', 'lb'], location: '골격근·지방분석 체지방량' },
  { id: 'fatPercent', label: '체지방률', units: ['%'], location: '비만분석 체지방률' },
];

export function metricName(id: Metric) {
  return metrics.find(item => item.id === id)!.label;
}

export function validReading(id: Metric, raw: string, unit: string) {
  return metrics.find(item => item.id === id)?.units[0] === unit
    && /^\d{1,3}(\.\d{1,3})?$/.test(raw) && Number(raw) > 0 && (id !== 'fatPercent' || Number(raw) <= 100);
}

type Values = Record<Metric, { value: string; unit: string }>;

// Integer intervals in half-thousandths. Products fit exactly for at most 3+3 digits.
function interval(raw: string) {
  const [whole, fraction = ''] = raw.split('.');
  const value = Number(whole + fraction.padEnd(3, '0')) * 2;
  const radius = 10 ** (3 - fraction.length);
  return { low: value - radius, high: value + radius };
}

export function conflicts(rows: Values) {
  const bounds = (id: Metric) => validReading(id, rows[id].value, rows[id].unit) ? interval(rows[id].value) : null;
  const w = bounds('weight'), f = bounds('fatMass'), m = bounds('skeletalMuscle'), p = bounds('fatPercent');
  const blocked = new Set<Metric>();
  const mark = (...keys: Metric[]) => keys.forEach(key => blocked.add(key));
  const hundred = 100 * 2000;
  // Even without a weight, the highest fat mass and lowest percentage
  // bound the available lean mass. Never fill the missing weight from them.
  if (p && m && f && m.low * p.low > f.high * (hundred - p.low)) {
    mark('fatMass', 'fatPercent', 'skeletalMuscle');
  }
  if (!w) return blocked;
  if (f && f.low >= w.high) mark('weight', 'fatMass');
  if (m && m.low >= w.high) mark('weight', 'skeletalMuscle');
  if (f && m && f.low + m.low > w.high) mark('weight', 'fatMass', 'skeletalMuscle');
  if (p && m && m.low * hundred > w.high * (hundred - p.low)) mark('weight', 'skeletalMuscle', 'fatPercent');
  if (p && f && (f.low * hundred > w.high * p.high || f.high * hundred < w.low * p.low)) {
    mark('weight', 'fatMass', 'fatPercent');
  }
  return blocked;
}
