import type { BodyMeasurement } from './bodyRows';
import { topics, type Interests } from './intent';
import { conflict, prompts, reportGaps, valid, type Answers, type Correction } from './intake';
import type { Settings } from './week';

export type State = {
  settings?: Settings; answers: Answers; step: number; agreed?: number; corrections: Correction[];
};
export const fresh = (): State => ({ answers:{}, step:0, corrections:[] });

export function changedInterests(state: State, before: Interests, next: Interests): State {
  const a = { ...state.answers };
  if (before.days.join() !== next.days.join()) { delete a.days; delete a.inclusive; }
  if (before.minutes !== next.minutes) { delete a.minutes; delete a.inclusive; }
  if (before.place !== next.place) { delete a.place; delete a.surface; }
  let settings=state.settings;
  if (settings) {
    settings={...settings,checked:false,picks:{}};
    if (before.minutes!==next.minutes) settings.caps={};
    if (before.days.join()!==next.days.join()) settings.liftDays=settings.liftDays.filter(day=>next.days.includes(day));
    if (before.place!==next.place) settings={...settings,lifts:[],liftDays:[],transfer:undefined,exit:undefined};
  }
  return { ...state, settings, answers:a, step:0, agreed:undefined };
}

export function rescreen(state: State, interests: Interests, correction: Correction): State {
  const answers = { ...state.answers };
  for (const q of prompts(answers,interests).slice(1,4).flat()) if (q.id !== 'intensity') delete answers[q.id];
  return { answers, step:answers.goal ? 1 : 0, corrections:[...state.corrections,correction] };
}

export function readiness(report:BodyMeasurement, interests:Interests, state:State) {
  const { answers:a, step, agreed, corrections } = state;
  const groups = prompts(a,interests, corrections.flatMap(c => c.evaluated ? [c.evaluated] : []));
  const gaps = reportGaps(report);
  const missing = groups.map(group => group.filter(q => !valid(q,a[q.id])));
  const problem = conflict(a) || (a.goal === '근비대' && interests.topics.includes(topics.thigh) &&
    a.area && a.area !== '허벅지' ? '허벅지 관심사와 고른 부위가 달라요. 관심사나 목표를 다시 확인하세요.' : '');
  const ready = !gaps.length && !problem && !missing.flat().length && agreed === report.revision;
  const review = step === groups.length;
  return { groups, gaps, missing, problem, ready, review };
}
