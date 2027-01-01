import { allowedQuote, extract, minutesValue, signals } from '../visit/interview/extract';
import type { Turn } from '../visit/interview/types';
import { scheduleBarrier } from '../visit/interview/policy';
import { concernAnswer, conditional, concerns, type Concern } from './concerns';
import { hasVisitLimit } from '../visit/transcriptSignals';
import { aboutSomeoneElse, historyEvidence, interrupted, nonActivity, pastAction } from './history';
import { pausedAfterExperience } from './timeline';
import { parsePlanAnswers } from './planAnswers';
import { setting } from '../bodyAdvice';

import { core, isPlanField, planFields, type Field } from './fields';
export { fields, labels, type Field } from './fields';
export type Answers = Partial<Record<Field,string>>;
export type Interview = {
  answers: Answers;
  pending?: Answers;
  skipped: Field[];
  editing?: Field;
  suggested?: Field;
  concerns?: Concern[];
  pendingConcerns?: Concern[];
};

// A follow-up linked to a confirmed reason is recalculated on every edit.
export function remaining(s: Interview) {
  const active=new Set([...(s.concerns ?? []), ...concerns(s.answers.barrier ?? '')]);
  if(!active.has('availability') && pausedAfterExperience(s.answers.experience ?? '',s.answers.activity ?? ''))active.add('barrier');
  const priority=conditional.filter(key=>active.has(key));
  return [...priority,...core].filter(key=>!s.answers[key] && !s.skipped.includes(key));
}

// Use the same projected answers for ranking and the eventual confirmation.
export function projected(state:Interview, proposals:Answers, cues:Concern[]):Interview {
  const active=new Set(state.concerns);
  if(!proposals.barrier)for(const cue of cues)active.add(cue);
  return {...state,answers:{...state.answers,...proposals},concerns:[...active]};
}

export function nextField(s: Interview): Field | undefined {
  const open=remaining(s);
  if(s.editing) return s.editing;
  if(s.suggested && !isPlanField(s.suggested) && open.includes(s.suggested)) return s.suggested;
  // Plan inputs follow the interview. They are never ranked by the shared
  // professional interview endpoint or required to finish the conversation.
  return open.at(0) ?? (core.some(k=>s.answers[k])
    ? planFields.find(k=>!s.answers[k] && !s.skipped.includes(k)) : undefined);
}

const goal=/건강(?:관리|을?위해)|체력|근력|근육|감량|다이어트|체지방|살을?빼|지구력|체중관리|유연성|근비대/;
const intention=/키우|기르|늘리|올리|줄이|빼|관리|빼고|싶|목표|향상|증가|감량|개선|강화|증진/;

export function expressesGoal(text:string) {
  const compact=text.replace(/\s/g,'');
  return goal.test(compact) && intention.test(compact) && !/[?？]|인가요|일까요|뭔가요/.test(compact);
}

// In the professional workflow, declining an action and scheduling limits
// also trigger review. Neither is a clinical hold in a personal interview.
export function needsHealthReview(text:string) {
  const contextual=text.replace(/건강/g,'')
    .replace(/한\s*번\s*만|일회|오늘만|단발|거절|거부|원치|원하지|하지\s*않|안\s*할/g,'')
    .replace(/최대\s*(?=\d+\s*분)|(\d+\s*분)\s*(?:이내|이하|미만)/g,'$1');
  return hasVisitLimit(scheduleBarrier(text) ? contextual.replace(/못\s*해/g,'') : contextual);
}

export function negativeHistory(text:string, asked?:Field):Answers|undefined {
  const q=text.replace(/\s/g,'').replace(/[.!]+$/,'');
  if(/^(?:요즘|평소에?는?|현재는?|지금은?)?(?:운동[은을]?)?(?:거의)?(?:하지않아요|하지않습니다|안해요|안합니다)$/.test(q)
      && (asked==='activity' || q.includes('운동')))return {activity:text};
  if(/^(?:운동)?경험[은이]?없(?:어요|습니다)$/.test(q) ||
      (asked==='experience' && /^없(?:어요|습니다)$/.test(q)))return {experience:text};
  return undefined;
}

// Keep the evidence boundary for planning separate from activity history.
// In a mixed answer, every clause must be understood and each field unique.
export function planResponses(text:string,asked?:Field):Answers|undefined {
  const direct=parsePlanAnswers(text,isPlanField(asked)?asked:undefined);
  if(Object.keys(direct).length)return direct;
  if(!/[,，。]|\.\s/.test(text) || signals(text).privateNote || aboutSomeoneElse(text) ||
    /아니|말고|취소|정정|과거|예전|지난|했었|모르|몰라|아마|아직|대신|또는|혹은|거나|[?？~∼～–—-]/.test(text))return;
  const answers:Answers={};
  for(const part of text.trim().replace(/[.!。]+$/,'').split(/[,，。]|\.\s+/)){
    const clause=part.trim();
    const schedule=setting(clause);
    const parsed:Answers=schedule ? {minutes:schedule.time,...(schedule.place?{place:schedule.place}:{})}
      : parsePlanAnswers(clause,asked==='frequency'?'frequency':undefined);
    if(!Object.keys(parsed).length || Object.keys(parsed).some(key=>key in answers))return;
    Object.assign(answers,parsed);
  }
  if(planFields.some(key=>answers[key]))return answers;
}

function answerTurn(text:string, asked?:Field):Turn {
  return {id:1,kind:'answer',text,asked:isPlanField(asked)?null:asked==='goal'?'purpose':asked??null};
}

// Suggestions must be attributable to whole clauses. A proposed field is never
// an accepted answer until the user has checked it against the original text.
export type InterviewQuote = { field: 'activity' | 'experience' | 'barrier'; quote: string };
export function propose(text:string, asked?:Field, quotes:readonly InterviewQuote[]=[]):Answers {
  const result:Answers={};
  const flags=signals(text);
  const absence=negativeHistory(text,asked);
  if(absence)return absence;
  if(flags.privateNote || flags.hold || aboutSomeoneElse(text) || needsHealthReview(text))return result;
  const response=concernAnswer(text,asked);
  if(response && !flags.caution)return {[response]:text};
  if(/않|아니|말고|잘못|없|못|안\s*(?:하|해|가|걸)|모르|몰라|취소|정정|[~∼～–—-]|\d[.,]\d/.test(text) || /[?？]|(?:어떻게|뭔가요|무엇|왜|궁금)|(?:[가-힣]+씨의)/.test(text))return result;
  const paused=interrupted.test(text.replace(/\s/g,''));
  const ambiguous=new Set<Field>();
  function add(field:Field, value:string) {
    if(ambiguous.has(field))return;
    if(result[field] && result[field]!==value) {
      delete result[field];
      ambiguous.add(field);
    } else result[field]=value;
  }
  for(const raw of text.split(/[.!。,]|(?<=싶고)\s+/)) {
    const clause=raw.trim();
    const q=clause.replace(/\s/g,'');
    if(!q)continue;
    if(/^(?:아침|점심식후|퇴근후|저녁|주말오전|주말|오전|오후)(?:에|이요|요|이에요|가능해요|에가능해요)?$/.test(q)){
      add('availability',clause);
      continue;
    }
    const goalStatement=expressesGoal(clause) || (asked==='goal' && /^(체력|근력|감량|다이어트|근비대|체지방관리)$/.test(q));
    if(goalStatement && !/예전|작년|했었|싶었|원했/.test(q)) add('goal',clause);
    if(concerns(clause).length)continue;
    const turn=answerTurn(clause,asked);
    const schedule=setting(clause);
    if(schedule?.time && minutesValue(schedule.time)){
      add('minutes',schedule.time);
      if(schedule.place)add('place',schedule.place);
      continue;
    }
    if(/^(집|공원|거실|헬스장|야외|운동시설)(에서|이요|입니다|이에요|예요|요)?$/.test(q))add('place',clause);
    for(const item of extract(turn)){
      if(item.field==='minutes' && minutesValue(item.quote)) add('minutes',item.quote);
      if(item.field==='place' && /가능|여유/.test(q) && item.quote!==clause)add('place',item.quote);
    }
    if(goalStatement || nonActivity.test(q) ||
      /가능|여유|싶|예정|앞으로|려고|할래|계획|할수있|하면|좋겠|시작하/.test(q))continue;
    if(/운동[은이]?처음|초보|배웠|경험|해봤|해본|다녔/.test(q)){
      add('experience',clause);
    }else if(!paused && !pastAction.test(q) && !/예전|작년|전에|했었|했어요|어제|과거|지난/.test(q)
      && /걸어|걷|산책|달리|러닝|자전거|조깅|요가|수영|헬스|운동/.test(q)
      && (/평소|요즘|매일|출퇴근|걸어요|해요|합니다|다녀|다니/.test(q) || (asked==='activity' && !/시간|야근|근무/.test(q)))){
      add('activity',clause);
    }
  }
  const evidence:ReturnType<typeof historyEvidence>=quotes.length ? historyEvidence(text) : {};
  for(const {field,quote} of quotes) {
    if(field==='barrier'){
      if(asked!=='barrier' || /[.!。].+|[?？]|아마|같아요|혹은|거나|또는/.test(text))continue;
    }else{
      if(!result[field] && evidence[field]===quote && !concerns(quote).length &&
         !Object.values(result).includes(quote))add(field,quote);
      continue;
    }
    if(!result[field] &&
       quote===text && allowedQuote(answerTurn(text,asked),field,quote)) add(field,quote);
  }
  return result;
}
