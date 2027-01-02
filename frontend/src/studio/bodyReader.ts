import { metrics, validReading, type Metric } from './bodyMeasurement';
import { seoulDate, validDate } from './dates';
import { isRecord } from './jsonValue';

export type Identity = { sheet: string; revision: number; request: string };
type Region = [number, number, number, number];
export type Candidate = {
  status: 'candidate'; raw: string; unit: string; source: 'full' | 'focused'; region: Region;
};
export const issueText = {
  missing: '미검출', duplicate: '같은 값이 중복됨', conflict: '판독값 상충',
  unreadable: '판독 불가', unit: '단위 확인 필요', invalid: '범위 오류',
};
export const manualText = {
  layout: '상단 또는 분석 영역의 위치를 구분하지 못했어요. 지면 전체를 다시 촬영하거나 원본에서 기종과 위치를 직접 확인하세요.',
  unsupported: '이 양식은 자동으로 읽을 수 없어요. 인바디 원본에서 같은 항목과 단위를 확인해 직접 입력하세요.',
  date_missing: '검사일시가 보이지 않아요. 잘리지 않은 원본에서 확인하세요.',
  date_invalid: '검사일시를 정확하게 읽을 수 없어요. 원본 날짜를 확인하세요.',
  date_future: '미래 날짜가 읽혔어요. 원본 날짜를 확인하세요.',
  date_conflict: '검사일시가 여러 개이거나 서로 달라요. 과거 기록을 제외하고 한 번의 검사만 대조하세요.',
};
export type Outcome = Candidate | { status: keyof typeof issueText };
export type Reading =
  | { layout: 'manual'; confirmed: false; reason: keyof typeof manualText }
  | { layout: 'ko-270s'; confirmed: false; stamp: string; region: Region; items: Record<Metric, Outcome> };

export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}

function exact(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return isRecord(value) && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}
function region(box: unknown): box is Region {
  if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) return false;
  const [x,y,w,h] = box;
  return x >= 0 && y >= 0 && w > 0 && h > 0 && x+w <= 1 && y+h <= 1;
}
function item(value: unknown, id: Metric): value is Outcome {
  if (exact(value, 'status') && typeof value.status === 'string' && Object.hasOwn(issueText, value.status)) return true;
  if (!exact(value, 'status', 'raw', 'unit', 'region', 'source')) return false;
  const { status, raw, unit, source } = value;
  return status === 'candidate' && (source === 'full' || source === 'focused') && region(value.region)
    && typeof raw === 'string' && typeof unit === 'string' && validReading(id, raw, unit)
    && (id === 'height' ? /^\d{2,3}(\.\d)?$/ : /^\d{1,3}\.\d$/).test(raw);
}
function reading(value: unknown): value is Reading {
  if (!isRecord(value) || value.confirmed !== false) return false;
  if (value.layout === 'manual') return exact(value, 'layout', 'reason', 'confirmed')
    && typeof value.reason === 'string' && Object.hasOwn(manualText, value.reason);
  if (value.layout !== 'ko-270s' || !exact(value, 'layout', 'stamp', 'region', 'items', 'confirmed')) return false;
  const { stamp, items } = value;
  if (typeof stamp !== 'string' || !/^20\d{2}\.\d{2}\.\d{2}\. *(?:[01]\d|2[0-3]):[0-5]\d$/.test(stamp)) return false;
  const day = stamp.slice(0, 10).replaceAll('.', '-');
  return validDate(day) && day <= seoulDate() && region(value.region)
    && exact(items, ...metrics.map(m => m.id)) && metrics.every(({ id }) => item(items[id], id));
}

export class ReaderError extends Error {}

// Reject an incomplete set as a whole. Only a named issue can stand in for a candidate.
export function parseReading(data: unknown, pending: Identity): Reading {
  if (!exact(data, 'identity', 'result') || !exact(data.identity, 'sheet', 'revision', 'request') || !reading(data.result)) {
    throw new ReaderError('읽은 결과의 형식이 잘못되어 적용하지 않았어요. 다시 읽거나 직접 입력하세요.');
  }
  const { sheet, revision, request } = data.identity;
  if (sheet !== pending.sheet || revision !== pending.revision || request !== pending.request) {
    throw new ReaderError('현재 요청과 다른 판독 결과를 제외했어요. 다시 읽거나 직접 입력하세요.');
  }
  return data.result;
}

export async function readSheet(file: File, pending: Identity, signal: AbortSignal) {
  const response = await fetch('/api/v1/body-input/read', {
    method: 'POST', body: file, signal, cache: 'no-store', redirect: 'error', credentials: 'omit',
    headers: { 'Content-Type': file.type, 'X-Sheet': pending.sheet,
      'X-Revision': String(pending.revision), 'X-Request': pending.request },
  });
  if (!response.ok) {
    if (response.status === 409) throw new ReaderError('이전 판독이 끝나면 다시 읽거나 직접 입력하세요.');
    if (response.status === 422) throw new ReaderError('판독에 실패했어요. 한 장인지, 선명한지 확인하거나 직접 입력하세요.');
    throw new ReaderError('로컬 판독 서비스를 사용할 수 없어요. 다시 시도하거나 직접 입력하세요.');
  }
  const text = await response.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ReaderError('읽은 결과의 형식이 잘못되어 적용하지 않았어요. 다시 읽거나 직접 입력하세요.');
  }
  const result = parseReading(data, pending);
  // JSON.parse keeps the last duplicate key. Count member separators outside
  // string literals before and after decoding the validated, bounded structure.
  const members = (json: string) => json.replace(/"(?:[^"\\]|\\.)*"/g, '').split(':').length;
  if (members(text) !== members(JSON.stringify(data))) {
    throw new ReaderError('판독 응답에 중복 항목이 있어 적용하지 않았어요. 직접 대조하세요.');
  }
  return result;
}
