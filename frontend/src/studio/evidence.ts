/// <reference types="vite/client" />
import raw from '../../../shared/claims.json?raw';
import type schema from '../../../shared/claims.json';
import { newId } from './bodyReader';
import type { BodyMeasurement } from './bodyRows';
import { explain } from './explanation';
import { isRecord } from './jsonValue';

export const catalog = JSON.parse(raw) as typeof schema;
export type Topic = keyof typeof catalog.questions;
type Hit = { id: string; score: number };
export const holds = {
  missing: '필요한 근거를 모두 찾지 못했어요.',
  conflict: '자료가 서로 맞지 않아 설명을 보류했어요.',
  abstained: '모델이 근거를 선택하지 못했어요.',
  rejected: '선택한 근거가 질문이나 계산과 맞지 않아 제외했어요.',
  outside: '자료 범위 밖이에요.',
};
export type Result = {
  status: 'supported' | keyof typeof holds;
  ranking: Hit[];
  citations: typeof catalog.claims;
  formula: string | null;
};
export class EvidenceError extends Error {}

// Compare exact fields independent of JSON member order. Only bundled strings
// and links and the browser's independently calculated formula can be rendered.
function same(actual: unknown, expected: unknown): boolean {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length
    && expected.every((value, i) => same(actual[i], value));
  if (isRecord(expected)) return isRecord(actual) && Object.keys(actual).length === Object.keys(expected).length
    && Object.entries(expected).every(([key, value]) => Object.hasOwn(actual, key) && same(actual[key], value));
  return actual === expected;
}

function ranking(value: unknown): Hit[] {
  if (!Array.isArray(value) || value.length > 3) throw Error();
  const seen = new Set<string>();
  let last = Infinity;
  return value.map(hit => {
    if (!isRecord(hit) || Object.keys(hit).length !== 2 || typeof hit.id !== 'string' || seen.has(hit.id)
      || !catalog.claims.some(c => c.id === hit.id) || typeof hit.score !== 'number' || !Number.isFinite(hit.score)
      || hit.score <= 0 || hit.score > last) throw Error();
    seen.add(hit.id);
    last = hit.score;
    return { id: hit.id, score: hit.score };
  });
}

export async function retrieve(report: BodyMeasurement, question: Topic, signal: AbortSignal): Promise<Result> {
  const policy = catalog.questions[question];
  const answer = question === 'conversion' || question === 'swimming' ? null : explain(report, question);
  if (answer && !answer.evidence.length) throw Error();
  // Send only confirmed source measurements. The server computes the ratio independently.
  const inputs = question==='ratio' ? policy.facts.filter(metric=>metric!=='fatPercent') : policy.facts;
  const facts = inputs.map(metric => {
    const row = report.values.find(row => row.metric === metric);
    if (!row?.checked) throw Error();
    return { metric, value: row.value, unit: row.unit, checked: true };
  });
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('');
  const { sheet, revision, measuredOn } = report;
  const identity = { sheet, revision, request: newId(), digest, edition: catalog.edition };
  const response = await fetch('/api/v1/report/evidence', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    cache: 'no-store', redirect: 'error', credentials: 'omit',
    body: JSON.stringify({ identity, measuredOn, question, facts, audience: catalog.audience }),
  });
  if (response.status === 412) throw new EvidenceError('자료 판이 달라요. 다른 질문을 보거나 새로고침해 주세요.');
  if (response.status === 409) throw new EvidenceError('앞선 요청이 끝나면 다시 시도하세요.');
  if (!response.ok) throw new EvidenceError('로컬 근거 검색을 사용할 수 없어요. 설정과 연결을 확인하세요.');
  const text = await response.text();
  if (text.length > 16384) throw Error();
  const result: unknown = JSON.parse(text);
  const members = (s: string) => s.replace(/"(?:[^"\\]|\\.)*"/g, '').split(':').length;
  if (!isRecord(result) || members(text) !== members(JSON.stringify(result))) throw Error();
  const hits = ranking(result.ranking);
  const status = result.status;
  if (typeof status !== 'string' || (status !== 'supported' && !Object.hasOwn(holds, status))
    || (status === 'outside') !== !policy.needs.length) throw Error();
  const supported = status === 'supported';
  const citations = supported ? policy.needs.map(role => {
    const matches = catalog.claims.filter(c => c.supports === role);
    if (matches.length !== 1 || !hits.some(hit => hit.id === matches[0].id)) throw Error();
    return matches[0];
  }) : [];
  const formula = supported && answer?.kind === 'ratio' ? answer.calculation.formula : null;
  if (!same(result, { identity, measuredOn, question, ranking: hits, status, citations,
    facts: supported ? facts : [], formula })) throw Error();
  return { ranking: hits, status: status as Result['status'], citations, formula };
}
