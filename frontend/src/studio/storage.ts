import { isCircuit } from './circuit';
import { metrics, validReading, type BodyMeasurement } from "./bodyMeasurement";
import { validDate } from './dates';

export const MAX_RECORD_BYTES = 2 * 1024 * 1024;
type Budget = { bytes: number };
type Rule = (value: unknown, budget: Budget) => unknown;
const tooLarge = () => new Error("저장 자료가 2 MB 한도를 넘었습니다. 현재 작업과 이전 저장 자료는 유지됩니다.");
function consume(budget: Budget, bytes: number): void {
  budget.bytes -= bytes;
  if (budget.bytes < 0) throw tooLarge();
}
const malformed = () => new Error("저장 자료의 형식이 올바르지 않습니다. 현재 작업은 그대로 유지됩니다.");
const string = (limit = 32768): Rule => (value, budget) => {
  if (typeof value !== "string" || value.length > limit) throw malformed();
  consume(budget, new TextEncoder().encode(value).byteLength + 2);
  return value;
};
const number: Rule = (value, budget) => {
  if (typeof value !== "number" || !Number.isFinite(value)) throw malformed();
  consume(budget, String(value).length);
  return value;
};
const counter: Rule = (value, budget) => {
  number(value, budget);
  if (!Number.isSafeInteger(value) || (value as number) < 0) throw malformed();
  return value;
};
const boolean: Rule = (value, budget) => {
  if (typeof value !== "boolean") throw malformed();
  consume(budget, 5);
  return value;
};
const enumeration = (...choices: unknown[]): Rule => (value, budget) => {
  if (!choices.includes(value)) throw malformed();
  consume(budget, String(value).length + 2);
  return value;
};
const nullable = (rule: Rule): Rule => (value, budget) => { if (value === null) { consume(budget, 4); return null; } return rule(value, budget); };
const optional = (rule: Rule): Rule => (value, budget) => value === undefined ? undefined : rule(value, budget);
const array = (rule: Rule, limit: number): Rule => (value, budget) => {
  if (!Array.isArray(value) || value.length > limit) throw malformed();
  consume(budget, value.length + 2);
  return Array.from(value, (item) => rule(item, budget));
};
const object = (fields: Record<string, Rule>): Rule => (value, budget) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw malformed();
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw malformed();
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !Object.hasOwn(fields, key))) throw malformed();
  consume(budget, 2);
  const decoded: Record<string, unknown> = {};
  for (const [key, rule] of Object.entries(fields)) {
    const result = rule(Object.hasOwn(record, key) ? record[key] : undefined, budget);
    if (result !== undefined) { consume(budget, key.length + 4); decoded[key] = result; }
  }
  return decoded;
};
const text = string();
const short = string(4096);
const amount = nullable(number);
const goal = enumeration("fitness", "body_composition", "strength", "hypertrophy", "rehab");
const kind = enumeration("resistance", "aerobic", "mobility");
const toolSettings = optional(object({
  caneMark:optional(short),caneHand:optional(short),handleCm:optional(amount),
  poolLane:optional(short),depthCm:optional(amount),
  domeModel:optional(short),surface:optional(short),
  trainerModel:optional(short),anchorSite:optional(short),anchorMount:optional(short),anchorRecord:optional(short),
  padWidth: optional(amount), padDepth: optional(amount), padThickness: optional(amount),
  gripSpan: optional(short), gripGrade: optional(short), fingerSize: optional(short), fingerGrade: optional(short),
  sliderSurface: optional(short),
  blockCm: optional(amount), strapCm: optional(amount),
  rollerCm: optional(amount), miniBallCm: optional(amount),
  puttyGrade: optional(short), loopGrade: optional(short), flatGrade: optional(short), tubeGrade: optional(short),
  bandGrade: optional(short), bandAnchor: optional(short), stepCm: optional(amount),
  stepSupport: optional(short), ballKg: optional(amount), barKg: optional(amount),
}));
const sideRow = optional(object({sets:amount,reps:amount,hold:amount}));
const sideDose = optional(object({
  mode:optional(enumeration('left','right','leftFirst','rightFirst','together')), left:sideRow,right:sideRow,both:sideRow,
  gait:optional(short),companion:optional(short),
  minDepth:optional(amount),maxDepth:optional(amount),accessPlan:optional(short),segmentM:optional(amount),
  strapMark:optional(short),lean:optional(short),angle:optional(amount),reach:optional(short),
  gapM:optional(amount), courseM:optional(amount),
  motion:optional(amount), rest:optional(amount), transition:optional(amount), assistance:optional(amount), position:optional(short),
}));
const specification = { equipment: short, tools: toolSettings, kg: optional(amount), detail: optional(short) };
const requirement = object({ ...specification, itemId: short, quantity: amount });
const conditions = optional(object({cardId:short,
  site:optional(object({id:short,name:short,date:short})), checks:array(enumeration('unknown','yes','no'), 10), grip:optional(short)}));
const allocation = optional(object({conditions, other:optional(requirement), primary: optional(requirement), support: optional(requirement)}));
const exercise = object({
  startBinding:optional(object({cardId:short,equipmentKey:text,observed:optional(object({performedOn:short,sessionDate:short,sessionId:short,memberRevision:counter}))})),
  orderId:optional(short), sideDose,
  blockMinutes: optional(amount), allocation,
  tools: toolSettings,
  id: short, cardId: short, name: short, purpose: text, kind, equipment: short,
  sets: amount, reps: amount, minutes: amount, restSeconds: amount,
  intensity: text, load: text, instructions: text, adjustment: text, sourceQuote: text,
});
function structuredField(valid:(v:unknown)=>boolean):Rule {
  return (value,budget)=>{
    if(!valid(value)) throw malformed();
    consume(budget,new TextEncoder().encode(JSON.stringify(value)).byteLength);
    return structuredClone(value);
  };
}
const session = object({ circuit:optional(structuredField(isCircuit)), placeId: optional(short), id: short, date: short, title: text, exercises: array(exercise, 200) });
const plan = object({
  draftReferences:optional(array(object({cardId:short,equipmentKey:text}),100)),
  id: short, revision: counter, startDate: short, weeks: number, timezone: short, goal,
  sessions: array(session, 1000), checkpoint: short, progression: text, sourceText: text,
  sourceComparedWithOrders: optional(boolean), sourceConfirmed: boolean, origin: enumeration("generated", "imported", "manual"),
});
const metric = object({
  metric: enumeration(...metrics.map(item => item.id)),
  value: number, unit: enumeration(...new Set(metrics.flatMap(item => item.units))), page: nullable(counter), region: text,
});
const body = object({
  measuredOn: short, device: text, conditions: text, confirmedBy: short, confirmedAt: short,
  source: enumeration("manual", "image", "pdf"), values: array(metric, metrics.length),
});
function confirmedMeasurement(value: BodyMeasurement | null): void {
  if (value === null) return;
  const timestamp = value.confirmedAt;
  const validTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(timestamp) &&
    Number.isFinite(Date.parse(timestamp)) && new Date(timestamp).toISOString().slice(0, 19) === timestamp.slice(0, 19);
  if (!validDate(value.measuredOn) || !value.confirmedBy.trim() || !validTimestamp || !value.values.length) throw malformed();
  const seen = new Set<string>();
  for (const metric of value.values) {
    if (seen.has(metric.metric) || !validReading(metric.metric, metric.value, metric.unit)) throw malformed();
    // Side-by-side manual comparison can verify a location without identifying a page number.
    if (value.source !== "manual" && (!metric.region.trim() || (metric.page !== null && metric.page < 1))) throw malformed();
    if (value.source === "manual" && metric.page !== null) throw malformed();
    seen.add(metric.metric);
  }
}
function enforceSize(serialized: string): void {
  if (serialized.length > MAX_RECORD_BYTES || new TextEncoder().encode(serialized).byteLength > MAX_RECORD_BYTES) {
    throw tooLarge();
  }
}
export const storageSchema = { plan, object, array, optional, nullable, enumeration, counter, number, boolean, text, short, string, body, confirmedMeasurement, enforceSize };
