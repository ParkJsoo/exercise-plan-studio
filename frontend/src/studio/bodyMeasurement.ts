export type Metric = 'height' | 'weight' | 'skeletalMuscle' | 'fatMass' | 'fatPercent';

export const metrics: ReadonlyArray<{ id: Metric; label: string; units: readonly string[]; location: string }> = [
  { id: 'height', label: '키', units: ['cm', 'in'], location: '상단 신장' },
  { id: 'weight', label: '체중', units: ['kg', 'lb'], location: '골격근·지방분석 체중' },
  { id: 'skeletalMuscle', label: '골격근량', units: ['kg', 'lb'], location: '골격근·지방분석 골격근량' },
  { id: 'fatMass', label: '체지방량', units: ['kg', 'lb'], location: '골격근·지방분석 체지방량' },
  { id: 'fatPercent', label: '체지방률', units: ['%'], location: '비만분석 체지방률' },
];

export const inputMetrics = metrics.filter(({id})=>id!=='fatPercent');

// Round once, half up. All operands fit exactly in integer thousandths.
export function fatRatio(weight:string,mass:string,digits=1) {
  if (!validReading('weight',weight,'kg') || !validReading('fatMass',mass,'kg')) return null;
  const scale = 10**digits;
  const numerator = Math.round(Number(mass)*1000)*100*scale;
  const denominator = Math.round(Number(weight)*1000);
  const rounded = Math.floor((2*numerator+denominator)/(2*denominator));
  if (rounded<=0 || rounded>=100*scale) return null;
  const value = (rounded/scale).toFixed(digits);
  const sign = numerator===rounded*denominator ? '=' : '≈';
  return {value,formula:mass+' ÷ '+weight+' × 100 '+sign+' '+value+'%'};
}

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

export function ratioConflict(weight:string,mass:string,percent:string) {
  const w=interval(weight), f=interval(mass), p=interval(percent);
  return f.low*200000 > w.high*p.high || f.high*200000 < w.low*p.low;
}

function checkRelations(rows: Values) {
  const bounds = (id: Metric) => validReading(id, rows[id].value, rows[id].unit) ? interval(rows[id].value) : null;
  const w = bounds('weight'), f = bounds('fatMass'), m = bounds('skeletalMuscle'), p = bounds('fatPercent');
  const blocked = new Set<Metric>();
  const errors: Partial<Record<Metric,string>> = {};
  function mark(field: Metric, message: string, ...others: Metric[]) {
    others.forEach(key => blocked.add(key));
    blocked.add(field);
    errors[field] ??= message;
  }
  const hundred = 100 * 2000;
  const ratioMismatch = w && f && p && ratioConflict(rows.weight.value,rows.fatMass.value,rows.fatPercent.value);
  if (w && f && f.low >= w.high) {
    mark('fatMass','체지방량은 체중보다 작아야 해요.','weight');
  } else if (ratioMismatch) {
    mark('fatPercent','원본의 비율과 질량을 확인해 주세요.','weight','fatMass');
  }
  if (w && m && m.low >= w.high) mark('skeletalMuscle','골격근량은 체중보다 작아야 해요.','weight');
  if (w && f && m && !errors.fatMass && f.low + m.low > w.high)
    mark('skeletalMuscle','골격근량과 체지방량의 합이 체중보다 커요.','weight','fatMass');
  if (p && m) {
    if (w && m.low * hundred > w.high * (hundred - p.low))
      mark('skeletalMuscle','체중과 체지방률로 계산한 제지방량보다 커요.','weight','fatPercent');
    if (f && m.low * p.low > f.high * (hundred - p.low))
      mark('skeletalMuscle','체지방량과 체지방률로 계산한 제지방량보다 커요.','fatMass','fatPercent');
  }
  return {blocked,errors};
}

export function conflicts(rows: Values) {
  return checkRelations(rows).blocked;
}

function formatError(id:Metric, value:string, unit:string) {
  const expected = metrics.find(item => item.id===id)!.units[0];
  if (unit !== expected) return '원본에서 '+expected+' 단위의 값을 확인해 주세요.';
  if (!value || validReading(id,value,unit)) return '';
  if (/^-?\d+(\.\d+)?$/.test(value) && Number(value)<=0) return '0보다 큰 값을 입력해 주세요.';
  if (id==='fatPercent' && Number(value)>100) return '체지방률은 100% 이하여야 해요.';
  if (/^\d+\.\d{4,}$/.test(value)) return '소수점 아래 세 자리까지 입력해 주세요.';
  if (/^\d{4}/.test(value)) return '정수 부분은 세 자리까지 입력해 주세요.';
  return '숫자와 소수점만 사용해 주세요. 예) 25.3';
}

export function measurementErrors(rows: Values) {
  const {errors} = checkRelations(rows);
  for (const {id} of metrics) {
    const error = formatError(id,rows[id].value,rows[id].unit);
    if (error) errors[id] = error;
  }
  if (!errors.weight && !errors.fatMass && rows.weight.value && rows.fatMass.value &&
    !fatRatio(rows.weight.value,rows.fatMass.value)) {
    errors.fatMass = Number(rows.fatMass.value)>=Number(rows.weight.value)
      ? '체지방량은 체중보다 작아야 해요.' : '비율을 계산할 수 없어요. 두 값의 소수점을 확인해 주세요.';
  }
  return errors;
}
