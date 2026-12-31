import { postConsultation } from '../consultationHttp';
import { isRecord } from '../jsonValue';
import type { Proposal } from '../visit/interview/types';
import { askNext, maySendAnswer, type RequestBody } from '../visit/interview/client';
import { scheduleFirst } from '../visit/interview/policy';
import { thirdParty } from '../visit/transcriptSignals';
import { isConcern } from './concerns';
import { fields, projected, remaining } from './interview';
import type { Assistance, Plan, Session } from './session';
import { canAskLocal, topics, type ExplanationTopic } from '../bodyAdvice';

async function askLocal(text: string, signal: AbortSignal): Promise<ExplanationTopic> {
  const response = await postConsultation({ task: 'body-topic', text }, signal);
  if (!response.ok) throw Error();
  const value = await response.json();
  if (!isRecord(value) || typeof value.model !== 'string' || Object.keys(value).length !== 2) throw Error();
  const topic = topics.find(item => item === value.topic);
  if (!topic) throw Error();
  return topic;
}

// The server knows 'purpose' as the interview goal. Only field IDs and
// the latest eligible answer cross the boundary, never the report or history.
export function followupRequest(state:Session, plan:Plan):RequestBody|null {
  const {question,topic,schedule,asked,proposals}=plan;
  if(topic!=='exercise' || schedule || plan.correction || state.pending || state.phase==='held' ||
    !canAskLocal(question,'unknown') || !maySendAnswer(question)) return null;
  const known=fields.filter(k=>state.answers[k] || proposals[k]);
  const deferred=state.skipped.filter(k=>!known.includes(k));
  const open=remaining(projected(state,proposals,plan.cues));
  const priority=open.filter(isConcern);
  if(!priority.length && open.includes('goal'))return null;
  const allowed=priority.length ? priority : open.filter(k=>k!=='goal');
  const cues:string[]=[];
  if(priority.includes('barrier'))cues.push('repeatStop');
  if(priority.includes('support'))cues.push('unfamiliar');
  if(priority.includes('availability'))cues.push(scheduleFirst(question)?'scheduleFirst':'scheduleBarrier');
  if(!allowed.length)return null;
  const id=(field:typeof fields[number])=>field==='goal'?'purpose':field;
  return {version:1,latest:{kind:'answer',asked:asked?id(asked):null,text:question},
    context:{purpose:'practice',known:known.map(id),deferred:deferred.map(id),cues},allowed};
}

// Translate the shared interview protocol into suggestions supported
// by personal counselling. The session still checks every quote against the turn.
export function followupHint(proposal: Proposal): Assistance {
  const next = fields.find(field => field === proposal.questionId);
  const history = proposal.quotes.flatMap(({field, quote}) =>
    field === 'barrier' || field === 'activity' || field === 'experience' ? [{field, quote}] : []);
  return {kind:'followup', next, history};
}

export function assistanceRequest(state: Session, plan: Plan) {
  if (thirdParty.test(plan.question.replace(/\s/g,''))) return null;
  const body = followupRequest(state, plan);
  if (body) return {
    kind: 'followup' as const,
    run: async (signal: AbortSignal) => followupHint(await askNext(body, signal)),
  };
  if (!canAskLocal(plan.question, plan.topic)) return null;
  return {
    kind: 'explanation' as const,
    run: async (signal: AbortSignal): Promise<Assistance> =>
      ({kind:'explanation', topic:await askLocal(plan.question, signal)}),
  };
}
