import type { BodyMeasurement } from '../bodyMeasurement';
import { classify, correctsMeasurement, explain, setting, type Topic } from '../bodyAdvice';

export const fields = ['goal', 'activity', 'place', 'minutes'] as const;
export type Field = typeof fields[number];
type Turn = { question: string; topic: Topic; method: string; answer: string };
export type Session = {
  body: BodyMeasurement | null;
  turns: Turn[];
  answers: Partial<Record<Field, string>>;
  phase: 'questions' | 'exercise' | 'held';
  done: boolean;
};
export const initial: Session = {body:null, turns:[], answers:{}, phase:'questions', done:false};

export function choose(state: Session, field: Field, value: string): Session {
  if (state.done || state.phase !== 'exercise') return state;
  return {...state, answers:{...state.answers, [field]:value}};
}

export function measurement(state: Session, body: BodyMeasurement | null): Session {
  // Keep questions and the safety state, retire interpretations of the old report.
  const turns = state.turns.filter(t=>t.question).map(t=>
    ['mass','fat','ratio','muscle','weight','overview'].includes(t.topic)
      ? {...t,method:'이전 질문',answer:'측정 자료가 바뀌어 이전 설명을 지웠어요.'}
      : t);
  if (body) turns.push({question:'',topic:'overview',method:body.measuredOn+' 확인값',answer:explain('overview',body)});
  return {...state,body,turns};
}

export function prepare(state: Session, question: string) {
  let topic = classify(question,state.body,state.turns.at(-1)?.topic);
  const revoke = correctsMeasurement(question);
  const schedule = topic!=='safety' && !revoke && (state.phase==='exercise' || question.includes('운동'))
    && setting(question,state.answers.minutes);
  if (schedule) topic='exercise';
  if ((topic==='restriction' || topic==='exercise') && state.phase==='held') topic='safety';
  return {question,topic,schedule,revoke};
}

export function reply(state: Session, plan: ReturnType<typeof prepare>, choice?: Topic): Session {
  const {question,schedule,revoke} = plan;
  const accepted = choice && choice!=='unknown' && (plan.topic==='unknown' || plan.topic===choice);
  const topic = accepted ? choice : plan.topic;
  const method = accepted ? '로컬 AI가 고른 설명' : '기본 안내';
  const next = state.body && revoke ? measurement(state,null) : state;
  const phase = topic==='safety' ? 'held' : topic==='exercise' ? 'exercise' : next.phase;
  let answers = next.answers;
  let answer = explain(topic,next.body);
  if (topic==='exercise' && schedule) {
    answers = {...answers, minutes:schedule.time};
    if (schedule.place) answers.place=schedule.place;
    answer = schedule.time ? '말씀하신 운동 여건을 아래에 반영했어요. 다르면 해당 항목을 수정해 주세요.'
      : '기존 시간은 제외했어요. 가능한 시간을 다시 알려 주세요.';
  }
  return {...next,phase,answers,done:topic==='finish',turns:[...next.turns,{question,topic,method,answer}]};
}
