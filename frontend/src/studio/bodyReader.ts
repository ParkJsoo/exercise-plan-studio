import { validReading, type Metric } from './bodyMeasurement';
import { validDate } from './dates';
import { isRecord } from './jsonValue';

export type Candidate = {
  metric: Metric;
  value: number;
  unit: string;
  page: 1;
  region: [] | [number, number, number, number];
  reading: string;
};
export type Reading = {
  layout?: 'line' | 'graph';
  candidates: Candidate[];
  dates: string[];
  confirmed: false;
};

function isCandidate(row: unknown): row is Candidate {
  if (!isRecord(row)) return false;
  const { metric, value, unit, page, region, reading } = row;
  return typeof metric === 'string' && typeof value === 'number' && typeof unit === 'string'
    && validReading(metric, value, unit) && page === 1 && typeof reading === 'string' && !!reading.trim()
    && Array.isArray(region) && (region.length === 0 || region.length === 4)
    && region.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1);
}

// Reject the entire response. Dropping a malformed row could turn conflicting
// candidates into an apparently unique result or hide another measurement date.
export function parseReading(data: unknown): Reading {
  if (!isRecord(data) || data.confirmed !== false ||
      !(data.layout === undefined || data.layout === 'line' || data.layout === 'graph') ||
      !Array.isArray(data.dates) || !data.dates.every(v => typeof v === 'string' && validDate(v)) ||
      !Array.isArray(data.candidates) || !data.candidates.every(isCandidate)) {
    throw new Error('읽은 결과의 형식을 확인할 수 없습니다. 다시 읽거나 직접 입력하세요.');
  }
  return { confirmed: false, layout: data.layout, dates: data.dates, candidates: data.candidates };
}

export async function readSheet(file: File, signal: AbortSignal): Promise<Reading> {
  const response = await fetch('/api/v1/body-input/read', {
    method: 'POST', headers: { 'Content-Type': file.type }, body: file, signal,
    cache: 'no-store', redirect: 'error', credentials: 'omit',
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(isRecord(data) && typeof data.detail === 'string' && data.detail
      ? data.detail : '결과지 읽기에 실패했습니다.');
  }
  return parseReading(data);
}
