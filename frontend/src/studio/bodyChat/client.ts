import { maySendAnswer, type RequestBody } from '../visit/interview/client';
import { scheduleFirst } from '../visit/interview/policy';
import { fields, remaining } from './interview';
import type { Plan, Session } from './session';
import { canAskLocal, topics, type Topic } from '../bodyAdvice';

export async function askLocal(text: string, signal: AbortSignal): Promise<Topic> {
  const response = await fetch('/api/v1/consultation/body-topic', {
    method:'POST', body:text, signal, redirect:'error', credentials:'omit', cache:'no-store',
    headers:{'Content-Type':'text/plain','X-Studio-Local':'1'},
  });
  if (!response.ok) throw Error();
  const value = await response.json();
  if (!value || !topics.includes(value.topic) || typeof value.model !== 'string' ||
      Object.keys(value).length !== 2) throw Error();
  return value.topic;
}

// The server knows 'purpose' as the interview goal. Only field IDs and
// the latest eligible answer cross the boundary, never the report or history.
export function followupRequest(state:Session, plan:Plan):RequestBody|null {
  const {question,topic,schedule,asked,proposals}=plan;
  if(topic!=='exercise' || schedule || plan.correction || state.pending || state.phase==='held' ||
    !canAskLocal(question,'unknown') || !maySendAnswer(question)) return null;
  const known=fields.filter(k=>state.answers[k] || proposals[k]);
  const deferred=state.skipped.filter(k=>!known.includes(k));
  if(!known.includes('goal') && !deferred.includes('goal')) return null;
  const allowed=remaining({...state,answers:{...state.answers,...proposals},scheduling:state.scheduling || plan.scheduling})
    .filter(k=>k!=='goal');
  const cues:string[]=[];
  if(allowed.includes('availability'))cues.push(scheduleFirst(question)?'scheduleFirst':'scheduleBarrier');
  if(!allowed.length)return null;
  const id=(field:typeof fields[number])=>field==='goal'?'purpose':field;
  return {version:1,latest:{kind:'answer',asked:asked?id(asked):null,text:question},
    context:{purpose:'practice',known:known.map(id),deferred:deferred.map(id),cues},allowed};
}
