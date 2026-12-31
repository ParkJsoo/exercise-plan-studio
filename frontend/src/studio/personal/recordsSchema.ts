import { topics } from '../bodyAdvice';
import { conditional } from '../bodyChat/concerns';
import { fields, planFields } from '../bodyChat/fields';
import { confirmationTime, seoulDate } from '../dates';
import { MAX_WORKSPACE_BYTES, storageSchema as s } from '../storage';
import type { RecordEntry } from './records';

const turn=s.object({
  planField:s.optional(s.enumeration(...planFields)),
  question:s.string(160),method:s.short,answer:s.text,
  topic:s.enumeration(...topics,'check','restriction','safety','exercise','range','finish','overview'),
});
const session=s.object({
  body:s.nullable(s.body),turns:s.array(turn,2000),
  answers:s.object(Object.fromEntries(fields.map(field=>[field,s.optional(s.short)]))),
  skipped:s.array(s.enumeration(...fields),fields.length),
  concerns:s.optional(s.array(s.enumeration(...conditional),conditional.length)),
  phase:s.enumeration('questions','exercise','held'),done:s.boolean,
});
const records=s.array(s.object({id:s.short,savedAt:s.short,session}),100);

export function validate(input:unknown):RecordEntry[] {
  const entries=records(input,{bytes:MAX_WORKSPACE_BYTES}) as RecordEntry[];
  const ids=new Set<string>();
  for(const {id,savedAt,session} of entries){
    const {body,turns,phase,answers,skipped}=session;
    s.confirmedMeasurement(body);
    if(!id.trim() || ids.has(id) || !confirmationTime(savedAt) ||
      (body && (body.confirmedBy!=='본인' || body.measuredOn>seoulDate(new Date(body.confirmedAt)))) ||
      (phase!=='held' && turns.some(t=>t.topic==='safety')) ||
      new Set(skipped).size!==skipped.length || skipped.some(k=>answers[k]) ||
      Object.values(answers).some(answer=>!answer.trim()))
      throw new Error('개인 상담 기록의 확인 정보를 읽을 수 없어요.');
    ids.add(id);
  }
  s.enforceSize(JSON.stringify(entries));
  return entries;
}
