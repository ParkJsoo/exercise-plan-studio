import { adjustments, results, validCheckIns } from './weekReview';
import { QUESTION_LIMIT } from '../chat/question';
import { topics } from '../bodyAdvice';
import { conditional } from '../bodyChat/concerns';
import { fields, planFields } from '../bodyChat/fields';
import { confirmationTime, seoulDate, validDate } from '../dates';
import { MAX_RECORD_BYTES, storageSchema as s } from '../storage';
import type { RecordEntry } from './records';

const turn=s.object({
  planField:s.optional(s.enumeration(...planFields)),
  question:s.string(QUESTION_LIMIT),method:s.short,answer:s.text,
  topic:s.enumeration(...topics,'check','restriction','safety','exercise','range','finish','overview'),
});
const session=s.object({
  body:s.nullable(s.body),turns:s.array(turn,2000),
  answers:s.object(Object.fromEntries(fields.map(field=>[field,s.optional(s.short)]))),
  skipped:s.array(s.enumeration(...fields),fields.length),
  concerns:s.optional(s.array(s.enumeration(...conditional),conditional.length)),
  phase:s.enumeration('questions','exercise','held'),done:s.boolean,
});
const checkIn=s.object({sessionId:s.short,date:s.short,result:s.enumeration(...Object.keys(results)),
  adjustment:s.optional(s.enumeration(...Object.keys(adjustments)))});
const week=s.object({age:s.number,checkedOn:s.short,plan:s.plan,checkIns:s.optional(s.array(checkIn,7))});
const records=s.array(s.object({id:s.short,savedAt:s.short,session,week:s.optional(week)}),100);

export function validate(input:unknown):RecordEntry[] {
  const entries=records(input,{bytes:MAX_RECORD_BYTES}) as RecordEntry[];
  const ids=new Set<string>();
  for(const {id,savedAt,session,week} of entries){
    const {body,turns,phase,answers,skipped}=session;
    s.confirmedMeasurement(body);
    if(!id.trim() || ids.has(id) || !confirmationTime(savedAt) ||
      (body && (body.confirmedBy!=='본인' || body.measuredOn>seoulDate(new Date(body.confirmedAt)))) ||
      (phase!=='held' && turns.some(t=>t.topic==='safety')) ||
      new Set(skipped).size!==skipped.length || skipped.some(k=>answers[k]) ||
      Object.values(answers).some(answer=>!answer.trim()))
      throw new Error('개인 상담 기록의 확인 정보를 읽을 수 없어요.');
    if(week){
      const {age,checkedOn,plan}=week;
      if(!validCheckIns(week) || phase!=='exercise' || !Number.isInteger(age) || age<18 || age>120 ||
          !validDate(checkedOn) || checkedOn>seoulDate(new Date(savedAt)) ||
          plan.origin!=='generated' || plan.goal==='rehab' || plan.weeks!==1 || !validDate(plan.startDate) ||
          !plan.sessions.length || plan.sessions.length>7 || new Set(plan.sessions.map(row=>row.id)).size!==plan.sessions.length ||
          plan.sessions.some(row=>!validDate(row.date) || !row.exercises.length))
        throw Error('개인 계획의 날짜와 상담 조건을 확인할 수 없어요.');
    }
    ids.add(id);
  }
  s.enforceSize(JSON.stringify(entries));
  return entries;
}
