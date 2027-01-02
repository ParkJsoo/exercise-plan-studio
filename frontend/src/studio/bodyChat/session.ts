import { personalGoal } from './goal';
import { answerContext, ambiguousAnswer, clarify, equipmentContext, interviewTopic, quantityDraft } from './answerContext';
import type { BodyMeasurement } from '../bodyMeasurement';
import { classify, correctsMeasurement, explain, setting, type ExplanationTopic, type Topic } from '../bodyAdvice';
import { remaining, projected, nextField, planResponses, propose, expressesGoal, needsHealthReview, negativeHistory, labels, type Field, type InterviewQuote, type Interview } from './interview';
import { isPlanField, type PlanField } from './fields';
import { correctionFor, isEquipmentLoadEdit } from './correction';
import { exerciseTimeline } from './timeline';
import { historyEvidence } from './history';
import { concerns, describesRepeatedStop, endsConversation } from './concerns';
import { minutesValue } from '../interview/extract';

type Turn = { question: string; planField?:PlanField; topic: Topic; method: string; answer: string };
export type Session = Interview & {
  body: BodyMeasurement | null;
  turns: Turn[];
  phase: 'questions' | 'exercise' | 'held';
  done: boolean;
};
export const initial: Session = {body:null, turns:[], answers:{}, skipped:[], phase:'questions', done:false};

export function choose(state: Session, field: Field, value: string): Session {
  if (state.done || state.pending || state.phase !== 'exercise') return state;
  if(!value) return {...state,editing:field,suggested:undefined};
  return {...state, editing:undefined, suggested:undefined, skipped:state.skipped.filter(k=>k!==field),
    answers:{...state.answers, [field]:value}};
}

export function skip(state:Session):Session {
  const field=nextField(state);
  if(state.done || state.pending || state.phase!=='exercise' || !field)return state;
  if(state.editing)return {...state,editing:undefined};
  if(state.answers[field])return state;
  return {...state,skipped:[...state.skipped,field],suggested:undefined};
}

export function resolve(state:Session, accept:boolean, field?:Field):Session {
  if(state.done || state.phase!=='exercise' || !state.pending)return state;
  if(field && !state.pending[field])return state;
  if(field && !accept)return exclude(state,field);
  const {pending,pendingConcerns,...rest}=state;
  if(field && Object.keys(pending).length>1){
    // Keep unreviewed items and their deferred cues pending.
    return {...exclude(state,field),answers:{...state.answers,[field]:pending[field]},
      skipped:state.skipped.filter(k=>k!==field),editing:state.editing===field ? undefined : state.editing};
  }
  if(!accept)return {...rest,suggested:undefined};
  return {...rest, concerns:pendingConcerns ?? state.concerns, answers:{...state.answers,...pending}, skipped:state.skipped.filter(k=>!pending[k]),
    editing:state.editing && !pending[state.editing] ? state.editing : undefined};
}

// Removing a suggestion never erases an earlier confirmed value or skip.
export function exclude(state: Session, field: Field): Session {
  if(state.done || state.phase!=='exercise' || !state.pending?.[field])return state;
  const pending={...state.pending};
  delete pending[field];
  if(!Object.keys(pending).length)return resolve(state,false);
  return {...state,pending,suggested:undefined};
}

export function measurement(state: Session, body: BodyMeasurement | null): Session {
  const turns = state.turns.filter(t=>t.question).map(t=>
    ['mass','fat','ratio','muscle','weight','overview'].includes(t.topic)
      ? {...t,method:'이전 질문',answer:'측정 자료가 바뀌어 이전 설명을 지웠어요.'}
      : t);
  if (body) turns.push({question:'',topic:'overview',method:body.measuredOn+' 확인값',answer:explain('overview',body)});
  return {...state,body,turns};
}

// Only carry an explicit first-day walking preference to the preview. Do
// not strip arbitrary limits from the history used for health checks.
export function firstWalk(text:string){
  return /^(?:(?:일주일|1주일)?(?:운동)?계획(?:을)?(?:짜|만들어)(?:줘|주세요)[.,!。]?)?첫(?:날|회차)(?:에|은|는)?걷기(?:는|를)?([1-9]\d?)분(?:만|으로|로)?(?:할게요|해줘|해주세요|바꿔줘|하고싶어요)?[.!。]?$/.exec(text.normalize('NFKC').replace(/\s/g,''))?.[1];
}

function planHelp(q:string){
  if(!/계획|루틴|운동표/.test(q))return;
  if(/지워|삭제|없애/.test(q))return '여기서는 계획을 삭제할 수 없어요. 저장한 기록은 홈의 ‘상담 기록’에서 열어 삭제할 수 있어요.';
  if(/수정|바꿔|변경|정정/.test(q))return '바꿀 항목과 새 답변을 함께 적어 주세요. ‘장소를 집으로 바꿔 줘’처럼요. 운동 동작은 내 계획에서 바꿀 수 있어요.';
  if(/저장/.test(q))return '여기서는 계획을 저장할 수 없어요. 내 계획을 연 뒤 ‘계획 저장’을 눌러 주세요.';
}

export function asksForWeek(text:string){
  const q=text.normalize('NFKC').replace(/\s/g,'');
  return !/체지방|측정|체성분|결과지|체중|근육량|골격근|%|kg|하지마|싫|원하지|말고|취소|나중|그만|않|안만들|안받|안짜|말아|지마|필요없|못|거절|보류|아니/.test(q) && !planHelp(q) &&
    (/^(?:일주일|이번주)?(?:운동)?(?:계획|루틴|운동표)[.!]*$/.test(q) ||
     /(?:계획|루틴|운동표)(?:을|를|좀)?(?:받|짜|만들|생성|부탁|주세요|줘|추천|보여|열어)|무슨운동|어떤운동|운동.{0,6}(짜|추천|시작하면)|첫날.{0,8}분/.test(q));
}

export function prepare(state: Session, question: string) {
  let topic = classify(question,state.body,state.turns.at(-1)?.topic);
  const active=state.phase==='exercise';
  const asked=active ? nextField(state) : undefined;
  const q=question.normalize('NFKC').replace(/\s/g,'');
  if(topic!=='safety' && endsConversation(q))topic='finish';
  else if(topic==='finish' && describesRepeatedStop(q))topic='unknown';
  const current=state.pending?.minutes || state.answers.minutes;
  const field=state.pending ? undefined : asked;
  const direct=answerContext(field,question);
  const unrelatedTime=field && field!=='minutes' && quantityDraft(question) && !/가능|할수있/.test(q);
  const settingAnswer=unrelatedTime ? undefined :
    direct?.field==='minutes' ? {time:direct.value,place:undefined} : setting(question,current);
  const schedule=settingAnswer && (active || q.includes('운동')) && minutesValue(settingAnswer.time)
    ? settingAnswer : undefined;
  const correctionMarker=/아니라|아니고|정정|수정|바꿔|잘못|틀렸|취소/.test(q);
  const metricPattern=/수치|측정|인바디|체성분|체중|몸무게|골격근|근육|지방|결과지|신장|키(?:를|가|는|값)|%|kg|cm/i;
  const metric=metricPattern.test(q);
  const exerciseTerms=/계획|루틴|운동표|목표|경험|장소|일정|시간|운동|활동|요일|주당|횟수|장비|체력|근력|수영|걷기|야근|근무|기구|자세|집|공원|헬스장|야외|거실|퇴근|아침|저녁|점심|주말|오전|오후|\d+분/;
  const exerciseContext=exerciseTerms.test(q);
  // Preserve the direct, exact "20분이 아니라 10분" shortcut. All other
  // replacements are reviewed independently of the currently asked question.
  const candidate=active && !schedule ? correctionFor(state,question) : undefined;
  // Goal names can include a metric. Keep any *other* measurement
  // reference so a second clause correcting the report still revokes it.
  const outsideGoal=q.replace(/(?:체중|체지방)(?:관리|감량)/g,'');
  const measured=metricPattern.test(outsideGoal);
  const goalEdit=(q.includes('목표') || outsideGoal!==q) && !measured
    && !/\d/.test(outsideGoal.replace(/(?:\d+[~∼～–—-])?\d+분/g,''));
  const edit=active && isEquipmentLoadEdit(question)
    ? {kind:'ask',field:'equipment'} as const
    : !metric || goalEdit ? candidate : undefined;
  const correction=!!edit || correctionMarker;
  const exerciseEdit=active && (correction || !!planHelp(q)) && (!!edit || goalEdit || (!metric && (exerciseContext ||
    !!state.pending && /^(?:취소|틀렸어요|잘못답했어요)[.!]*$/.test(q))));
  // A duration in a separate clause must not mask a report correction.
  // Conversely, an exercise edit cannot invalidate a later glossary question.
  const parts=active && measured
    ? outsideGoal.split(/[,，。!？?]|(?<!\d)\.|\.(?!\d)|(?<=바꾸고|수정하고|정정하고|변경하고)/) : [];
  const metricChange=parts.some(part=>metricPattern.test(part) &&
    (correctsMeasurement(part.replace(/\d+분/g,'')) || /바꾸고|수정하고|정정하고|변경해|변경하고/.test(part)));
  const separateEdit=parts.length>1 && parts.every(part=>!metricPattern.test(part) ||
    /뭐|무엇|뭔지|설명|의미|그대로/.test(part)) &&
    parts.some(part=>!metricPattern.test(part) && exerciseTerms.test(part) && /바꿔|수정해|정정해|변경해/.test(part));
  const revoke=!exerciseEdit && (metricChange || (!separateEdit && correctsMeasurement(question)));
  if(revoke && topic==='exercise')topic='check';
  if(active && !revoke)topic=interviewTopic(topic,metric,q);
  const clarifyField=!revoke && !schedule && !direct && !edit && !metric && (unrelatedTime || ambiguousAnswer(field,question)) ? field : undefined;
  const timeline=active && !edit && !metric ? exerciseTimeline(question) : undefined;
  // A schedule mentioned in a contrast belongs to its proposed barrier.
  // Derive the follow-up only if that item survives review.
  const cues=edit || timeline || (metric && !expressesGoal(question)) ? [] : concerns(question);
  const difficulty=!metric && ((cues.length>0 && (active || q.includes('운동'))) ||
    (asked==='barrier' && q.includes('부담') && !/[?？]|궁금/.test(q)));
  const absence=negativeHistory(question,asked);
  const specific=timeline?.kind==='clear';
  const history=active && !metric && !/[?？]/.test(q) &&
    (/배웠|해봤|다녔|경험/.test(q) || !!historyEvidence(question).experience);
  const confirms=!!state.pending && /^(?:네|예|(?:모두)?맞아요|맞습니다)[.!]*$/.test(q);
  const declines=!!state.pending && (/^(?:아니요|아뇨|아니에요|취소|틀렸어요|다시답하기|다시답할게요|다시답하고싶어요)[.!]*$/.test(q)
    || (!metric && !/[?？]|않|말아|지마/.test(q) && /(?:지워|빼|삭제해|제외해|철회해)(?:줘요?|주세요)[.!]*$|^(?:전부|모두)?(?:삭제|철회|취소)[.!]*$/.test(q)));

  const planning=active && !edit && (!metric || equipmentContext(question)) && !schedule && !revoke
    ? (direct?.field==='frequency' ? {frequency:direct.value} : planResponses(question,asked)) : undefined;
  const ambiguousCount=active && !metric && topic==='check' && /\d+(?:회|번)/.test(q);
  const replacement=edit?.kind==='replace' || (edit?.kind==='batch' && !/그만|마칠|여기까지|설명만/.test(q));
  if(topic!=='restriction' && topic!=='safety' && !revoke && (topic!=='finish' || absence || specific || (replacement && !endsConversation(q)))){
    if((asked==='goal' && personalGoal(question)) || (!metric && asksForWeek(question) && (topic==='unknown' || topic==='check')) || planning || ambiguousCount || timeline || confirms || declines || difficulty || schedule || absence || history || exerciseEdit || expressesGoal(question) ||
      (active && (topic==='unknown' || topic==='check' && /\d+분/.test(q))
        && !/[?？]|궁금/.test(q)))topic='exercise';
  }
  const safety=topic==='safety' || (topic!=='restriction' && (active || topic==='exercise' || topic==='finish')
    && needsHealthReview(question));
  if((safety && topic!=='finish') || (state.phase==='held' && (topic==='restriction' || topic==='exercise')))topic='safety';

  const proposals:Interview['answers']={};
  if(topic==='exercise' && !clarifyField){
    if(edit?.kind==='replace')proposals[edit.field]=edit.value;
    else if(edit?.kind==='batch')Object.assign(proposals,edit.changes);
    else if(planning)Object.assign(proposals,planning);
    else if(specific){
      for(const field of ['activity','experience','barrier','place','minutes','availability'] as const){
        const value=timeline.answers[field];
        if(value && (!state.skipped.includes(field) || state.editing===field))proposals[field]=value;
      }
    }else if(!timeline && !edit && !exerciseEdit)Object.assign(proposals,propose(question,asked));
  }
  return {question,topic,schedule,direct,clarifyField,revoke,asked,proposals,cues,safety,correction,confirms,declines,timeline,edit};
}
export type Plan=ReturnType<typeof prepare>;

type Followup = { kind:'followup'; next?:Field; history:InterviewQuote[] };
export type Assistance = {kind:'explanation'; topic:ExplanationTopic} | Followup;

export type Retry=Field|'review'|'complete';

function exerciseReply(state:Session,plan:Plan,hint?:Followup):[Session,string,Retry?] {
  const {question,schedule,asked,correction,confirms,declines}=plan;
  let next:Session={...state,phase:'exercise'};
  const compact=question.normalize('NFKC').replace(/\s/g,'');
  const help=planHelp(compact);
  if(help && !plan.edit && state.phase==='exercise' && !plan.schedule && !Object.keys(plan.proposals).length)
    return [state,help,state.pending?'review':asked??'complete'];
  if(plan.clarifyField)return [next,clarify(plan.clarifyField,question),plan.clarifyField];
  if(plan.edit?.kind==='review'){
    const {decisions}=plan.edit;
    const missing=decisions.find(({field})=>!state.pending?.[field]);
    if(missing)return [next,labels[missing.field]+' 항목에는 확인할 제안이 없어요.'];
    const messages=decisions.map(({field,accept})=>{
      next=resolve(next,accept,field);
      return labels[field]+(accept ? ' 항목을 반영했어요.' : ' 제안을 제외했어요.');
    });
    if(next.pending)messages.push('남은 제안도 확인해 주세요.');
    return [next,messages.join(' ')];
  }
  if(confirms)return [resolve(next,true),'확인한 내용을 반영했어요.'];
  if(plan.edit?.kind==='unclear')return [next,'확인하거나 바꿀 항목을 하나씩 알려 주세요.'];
  if(declines)return [resolve(next,false),'앞서 제안한 내용을 지웠어요. 다시 알려 주세요.'];
  if(plan.edit?.kind==='ask'){
    const {field}=plan.edit;
    next=exclude(next,field);
    return [{...next,editing:field,suggested:undefined},
      labels[field]+' 항목을 다시 확인할게요. 새 답변을 하나만 알려 주세요.'];
  }
  if(plan.edit?.kind==='batch'){
    const {retry}=plan.edit;
    for(const field of retry)next=exclude(next,field);
    const hasChanges=Object.keys(plan.proposals).length>0;
    const pending=hasChanges ? {...next.pending,...plan.proposals} : next.pending;
    const message=retry.length
      ? retry.map(k=>labels[k]).join(', ')+' 항목은 구분하기 어려워요. 하나씩 다시 알려 주세요.'
      : '바꿀 내용을 항목별로 확인해 주세요.';
    return [{...next,pending,editing:retry[0] ?? next.editing,suggested:undefined},message];
  }
  if(plan.edit?.kind==='replace'){
    return [{...next,pending:{...state.pending,...plan.proposals},suggested:undefined},
      labels[plan.edit.field]+' 항목의 변경 내용을 확인해 주세요.'];
  }
  if(plan.timeline?.kind==='unclear'){
    if(correction || /아니|취소|철회|틀려|잘못/.test(question))next=resolve(next,false);
    else {
      // Do not confirm a stale setting when its replacement was ambiguous.
      for(const field of ['activity','experience','barrier'] as const)next=exclude(next,field);
      if(/분|시간/.test(question))next=exclude(next,'minutes');
      if(/장소|집|공원|거실|헬스장|야외|운동시설|에서/.test(question))next=exclude(next,'place');
      if(/시간대|아침|오전|오후|점심|저녁|퇴근|출근|주말|평일|요일/.test(question))next=exclude(next,'availability');
      if(/목표/.test(question) || expressesGoal(question))next=exclude(next,'goal');
      if(/기구|동작|자세|운동\s*(?:선택|순서)/.test(question))next=exclude(next,'support');
    }
    return [next,'예전 경험과 요즘 활동을 구분하기 어려워요. 각각 한 문장씩 다시 알려 주세요.'];
  }
  const quotes=plan.timeline ? undefined : hint?.history.filter(({field})=>!state.answers[field] && !state.skipped.includes(field));
  const proposed=quotes?.length ? propose(question,asked,quotes) : {...plan.proposals};
  const usedQuote=quotes?.some(({field,quote})=>!plan.proposals[field] && proposed[field]===quote);
  if(schedule){
    const {place,time}=schedule;
    const conflict=(place && state.answers.place && state.answers.place!==place)
      || (state.answers.minutes && state.answers.minutes!==time);
    if(!state.pending && (!conflict || correction || (plan.direct && state.editing==='minutes'))){
      if(place)next=choose(next,'place',place);
      next=choose(next,'minutes',time);
      if(plan.direct?.extra)return [next,'가끔 더 길게 운동할 수 있어도 평소에 맞춰 한 번에 '+time+' 이내로 계획할게요.'];
      if(plan.direct)return [next,'한 번에 최대 '+time+'까지 운동할 수 있다고 기록했어요.'];
      return [next,'말씀하신 운동 여건을 반영했어요. 다르면 해당 항목을 수정해 주세요.'];
    }
    proposed.minutes=time;
    if(place)proposed.place=place;
  }
  const hasProposal=Object.keys(proposed).length>0;
  const inquiry=/[?？]|(?:나요|까요|는지요)[.!]*$/.test(compact);
  if(state.pending && !hasProposal){
    const waiting=/^(?:음+|잠깐|잠시|조금만|생각|확인|기다려|제안)/.test(compact);
    const disputed=/아니|아닌|아뇨|않|말고|취소|틀려|다시답|지워|삭제|철회|(?:안|못)(?:걸|가요|다녀|배워|해봤)|안(?:해|하)/.test(compact);
    if(!inquiry && (correction || disputed))
      return [resolve(state,false),'앞서 제안한 내용은 반영하지 않았어요. 다시 알려 주세요.'];
    if(!waiting && !plan.cues.length)
      return [state,'어떤 제안을 확인하거나 바꿀지 알 수 없어요. 위에서 맞는 내용을 확인하거나 ‘다시 답하기’를 눌러 주세요.','review'];
    if(!plan.cues.length)return [next,'새로 기록한 내용은 없어요. 확인 중인 답변을 살펴봐 주세요.'];
  }
  const pending=hasProposal ? {...state.pending,...proposed} : state.pending;
  const base=pending && state.pendingConcerns ? {...state,concerns:state.pendingConcerns} : state;
  const preview=projected(base,proposed,plan.cues);
  const suggested=remaining({...preview,answers:{...preview.answers,...pending}}).find(k=>k===hint?.next);
  next={...next,pending,suggested,concerns:pending ? state.concerns : preview.concerns,
    pendingConcerns:pending ? preview.concerns : undefined};
  if(pending && !hasProposal)return [next,'말씀하신 여건도 다음 질문에 반영할게요. 앞선 답변을 먼저 확인해 주세요.'];
  if(usedQuote)return [next,'로컬 AI가 답변에서 찾은 내용을 확인해 주세요.'];
  if(pending && plan.direct?.extra)return [next,'평소 횟수인 '+plan.direct.value+'를 기준으로 계획하면 될까요?'];
  if(pending)return [next,'답변에서 운동 상담에 필요한 내용을 찾았어요.'];
  if(plan.cues.length)return [next,'운동을 이어가는 데 어떤 점을 고려하면 좋을지 함께 살펴볼게요.'];
  if(!nextField(next) && !pending){
    if(!Object.keys(next.answers).length)return [next,'운동 여건부터 알려 주세요. 답변할 항목 옆의 ‘수정’을 눌러 주세요.'];
    if(!inquiry && /안만들|말아|지마|필요없|취소|나중|않/.test(compact))return [next,'계획은 만들지 않았어요. 나중에 이어가려면 요약을 저장하세요.'];
    if(state.phase==='exercise' && !asksForWeek(question))
      return [state,'요청을 이해하지 못했어요. ‘장소를 집으로 바꿔 줘’처럼 적거나 입력을 지우고 내 계획을 열어 주세요.','complete'];
    return [next,'운동 여건을 정리했어요. ‘내 계획 만들기’에서 일주일 계획을 받고 원하는 회차를 대화로 바꿀 수 있어요.'];
  }
  if(asked && state.phase==='exercise')return [state,clarify(asked,question),asked];
  return [next,explain('exercise',state.body)];
}

export function reply(state:Session, plan:Plan, assistance?:Assistance):Session {
  return respond(state,plan,assistance).session;
}

export function respond(state:Session,plan:Plan,assistance?:Assistance):{session:Session;retry?:Retry}{
  if(state.done)return {session:state};
  const {question,revoke}=plan;
  const choice = assistance?.kind==='explanation' ? assistance.topic : undefined;
  const accepted = choice && choice!=='unknown' && (plan.topic==='unknown' || plan.topic===choice);
  const topic = accepted ? choice : plan.topic;
  const method = accepted ? '로컬 AI가 고른 설명' : '기본 안내';
  let next=state.body && revoke ? measurement(state,null) : state;
  let answer=explain(topic,topic==='ratio' && /\d/.test(question.normalize('NFKC')) ? null : next.body);
  if(plan.safety || topic==='safety')next={...next,phase:'held',editing:undefined,pending:undefined,pendingConcerns:undefined,suggested:undefined};
  let retry:Retry|undefined;
  if(topic==='exercise') [next,answer,retry]=exerciseReply(next,plan,assistance?.kind==='followup' ? assistance : undefined);
  const turn:Turn={question,topic,method,answer};
  if(isPlanField(plan.asked))turn.planField=plan.asked;
  return {session:{...next,done:topic==='finish',turns:[...next.turns,turn]},retry};
}
