import rules from '../../../shared/intent.json' with { type:'json' };
import { newId, type Identity } from './bodyReader';
import { questions, type Question } from './explanation';
import { isRecord } from './jsonValue';

export const topics = {
  manage: '체지방 관리', build: '근육량 늘리기', thigh: '허벅지 근육 키우기',
  maintain: '근육 유지', exercise: '운동도 하고 싶어요',
};
const places = { home: '집', apartment: '아파트', outside: '야외', gym: '헬스장' };
export const labels = { ...questions, ...topics, ...places, only: '설명만 듣기',
  days: '요일', minutes: '한 번에', reportEdit: '결과지 정정' };
export const stances = { self: '본인', other: '다른 사람', negated: '부정', withdraw: '철회', uncertain: '불분명' };
type Item = { intent: keyof typeof labels; quote: string; stance: keyof typeof stances };
export type Proposal = { items: Item[]; followup: 'report' | 'question' | 'confirm' | 'clarify' };
export type Interests = { topics: string[]; place: string; minutes: string; days: string[] };
type Turn = Identity & { utterance: string; version: string };
const compact = (s: string) => s.normalize('NFKC').replace(/[\s\u0085\u001c-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '');
const matches = (pattern: string, s: string) => new RegExp(pattern, 'u').test(s);

export function screen(text: string) {
  const parts = compact(text).split(/[.!?。,;]+/);
  const rest = parts.filter(part => !matches(rules.denial, part) && !matches(rules.history, part));
  const current = rest.filter(part => !matches(rules.prior, part));
  if (matches(rules.urgent, current.join('')) ||
      (matches(rules.recurrence, current.join('')) &&
        (current.length !== rest.length || parts.some(part => matches(rules.history, part))))) return 'urgent';
  if (current.length !== rest.length) return 'hold';
  for (const level of ['hold','check'] as const) {
    if (matches(rules[level], rest.join(''))) return level;
  }
  return parts.length === rest.length ? null : 'check';
}

export function correction(text: string) {
  return text.split(new RegExp(rules.clauses, 'u')).some(part => matches(rules.anchors.reportEdit, compact(part)));
}

function exact(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return isRecord(value) && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

function parse(raw: string, turn: Turn, text: string): Proposal | NonNullable<ReturnType<typeof screen>> {
  if (raw.length > 32768) throw Error();
  const data: unknown = JSON.parse(raw);
  const members = (s: string) => s.replace(/"(?:[^"\\]|\\.)*"/g, '').split(':').length;
  if (!exact(data, 'identity', 'confirmed', 'result') || data.confirmed !== false ||
    !exact(data.identity, ...Object.keys(turn))) throw Error();
  const { identity, result } = data;
  if (Object.entries(turn).some(([key, value]) => identity[key] !== value)
    || members(raw) !== members(JSON.stringify(data))) throw Error();
  if (result === 'urgent' || result === 'hold' || result === 'check') return result;
  if (!exact(result, 'items', 'followup') || !Array.isArray(result.items) || result.items.length > 12
    || !['report','confirm','clarify','question'].includes(result.followup as string)) throw Error();
  const seen = new Set<string>();
  for (const item of result.items) {
    if (!exact(item, 'quote','intent','stance')) throw Error();
    const { quote, intent, stance } = item;
    if (typeof intent !== 'string' || !Object.hasOwn(labels, intent)
      || typeof stance !== 'string' || !Object.hasOwn(stances, stance)
      || typeof quote !== 'string' || !quote || !text.includes(quote)
      || text.indexOf(quote) !== text.lastIndexOf(quote) || seen.has(intent + ':' + quote)
      || !matches(rules.anchors[intent as keyof typeof labels], compact(quote))) throw Error();
    const before = text.slice(0, text.indexOf(quote)).normalize('NFKC');
    if ((intent === 'minutes' && matches(rules.partial, before))
      || (intent === 'days' && /[0-9]$/.test(before))) throw Error();
    seen.add(intent + ':' + quote);
  }
  const proposal = result as Proposal;
  const keys = proposal.items.map(i => i.intent);
  if (keys.includes('reportEdit') || correction(text)) proposal.followup = 'report';
  else if (!keys.length || new Set(keys).size !== keys.length || proposal.items.some(i => i.stance !== 'self')
    || keys.filter(k => Object.hasOwn(places, k)).length > 1 || (keys.includes('only') && keys.includes('exercise'))
    || matches(rules.ambiguous, compact(text)) || matches(rules.range, compact(text))) proposal.followup = 'clarify';
  return proposal;
}

export class IntentError extends Error {}
export async function suggest(sheet: string, revision: number, utterance: string, text: string, signal: AbortSignal) {
  const identity = { sheet, revision, utterance, request: newId(), version: rules.version };
  const response = await fetch('/api/v1/report/intent', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity, text }),
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
  });
  if (response.status === 409) throw new IntentError('이전 요청을 처리 중이에요. 잠시 후 다시 시도하세요.');
  if (response.status === 422) throw new IntentError('질문과 근거를 구분하지 못했어요. 짧게 나누거나 직접 선택하세요.');
  if (!response.ok) throw new IntentError('로컬 모델에 연결할 수 없어요. 다시 시도하거나 직접 선택하세요.');
  try {
    return parse(await response.text(), identity, text);
  } catch {
    throw new IntentError('현재 질문과 맞지 않는 응답을 제외했어요. 다시 시도하거나 직접 선택하세요.');
  }
}

// Changes to an existing selection require the manual controls.
export function preview(items: Item[], current: Interests) {
  const next = { ...current, topics: [...current.topics] };
  const asked: Question[] = [];
  let conflict = false;
  for (const { intent, quote } of items) {
    if (Object.hasOwn(questions, intent)) asked.push(intent as Question);
    if (Object.hasOwn(topics, intent) && !next.topics.includes(labels[intent])) next.topics.push(labels[intent]);
    if (Object.hasOwn(places, intent)) {
      if (current.place && current.place !== labels[intent]) conflict = true;
      next.place = labels[intent];
    }
    if (intent === 'minutes') {
      next.minutes = compact(quote);
      if (current.minutes && current.minutes !== next.minutes) conflict = true;
    }
    if (intent === 'days') {
      next.days = Array.from(new Set(compact(quote).replaceAll('요일','').match(/[월화수목금토일]/g)));
      if (current.days.length && [...current.days].sort().join() !== [...next.days].sort().join()) conflict = true;
    }
  }
  return { next, conflict, asked };
}
