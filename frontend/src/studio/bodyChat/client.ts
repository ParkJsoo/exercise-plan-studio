import { postConsultation } from '../consultationHttp';
import { isRecord } from '../jsonValue';
import type { Proposal } from '../visit/interview/types';
import { askNext, maySendAnswer, type RequestBody } from '../visit/interview/client';
import { scheduleFirst } from '../visit/interview/policy';
import { aboutSomeoneElse, historyEvidence } from './history';
import { isConcern } from './concerns';
import { interviewFields, isPlanField, planFields } from './fields';
import { projected, remaining } from './interview';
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
  if(plan.invalidDuration || isPlanField(asked) || planFields.some(k=>proposals[k]))return null;
  if(state.done || plan.timeline?.kind==='unclear' || aboutSomeoneElse(question) || plan.revoke || topic!=='exercise' || schedule || plan.correction || state.pending || state.phase==='held' ||
    !canAskLocal(question,'unknown') || !maySendAnswer(question)) return null;
  if(/^(?:네|예|아뇨|아니요|맞아요|잠시만요|잠깐만요|음+|글쎄요|모르겠어요)[.!]*$/.test(question.replace(/\s/g,'')))return null;
  const known=interviewFields.filter(k=>state.answers[k] || proposals[k]);
  const deferred=interviewFields.filter(k=>state.skipped.includes(k) && !known.includes(k));
  const open=remaining(projected(state,proposals,plan.cues));
  const priority=open.filter(isConcern);
  const allowed=priority.length ? priority : open.includes('goal') ? [] : open.filter(k=>k!=='goal');
  const evidence=historyEvidence(question);
  const history=!plan.timeline && open.some(field=>(field==='activity' || field==='experience') && evidence[field]);
  const barrier=asked==='barrier' && open.includes('barrier') && /야근|교대|시간.*부족|바빠|막막|부담/.test(question);
  // One choice cannot be re-ranked. Still ask when an answer can fill a field.
  if(allowed.length<2 && !history && !barrier)return null;
  const cues:string[]=[];
  if(history)cues.push('personalHistory');
  if(priority.includes('barrier'))cues.push('repeatStop');
  if(priority.includes('support'))cues.push('unfamiliar');
  if(priority.includes('availability'))cues.push(scheduleFirst(question)?'scheduleFirst':'scheduleBarrier');
  const id=(field:typeof interviewFields[number])=>field==='goal'?'purpose':field;
  return {version:1,latest:{kind:'answer',asked:asked?id(asked):null,text:question},
    context:{purpose:'practice',known:known.map(id),deferred:deferred.map(id),cues},allowed};
}

// Translate the shared interview protocol into suggestions supported
// by personal counselling. The session still checks every quote against the turn.
export function followupHint(proposal: Proposal): Assistance {
  const next = interviewFields.find(field => field === proposal.questionId);
  const history = proposal.quotes.flatMap(({field, quote}) =>
    field === 'barrier' || field === 'activity' || field === 'experience' ? [{field, quote}] : []);
  return {kind:'followup', next, history};
}

export function assistanceRequest(state: Session, plan: Plan) {
  if (state.done || aboutSomeoneElse(plan.question)) return null;
  const body = followupRequest(state, plan);
  if (body) return {
    kind: 'followup' as const,
    run: async (signal: AbortSignal) => followupHint(await askNext(body, signal)),
  };
  // A known glossary topic cannot be changed by an AI response.
  if (plan.topic!=='unknown' || !canAskLocal(plan.question, plan.topic)) return null;
  return {
    kind: 'explanation' as const,
    run: async (signal: AbortSignal): Promise<Assistance> =>
      ({kind:'explanation', topic:await askLocal(plan.question, signal)}),
  };
}
