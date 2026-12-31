import { generalQuestion } from '../questionLookup';
import { commonAnswers } from '../answers';
import { modelReasons, type InterviewSession, type ModelTopic, type Next, type Proposal, type Topic } from './types';
import { signals, suggestedMinutes } from './extract';

export const questions:Record<Topic,[string,string,string[]]>={
  purpose:['오늘 어떤 도움을 받고 싶으세요?','오늘 해결할 일을 먼저 정해요.',
    ['운동 시작','운동 조절','체력 향상','걷기는 어떻게 시작할까요?','운동을 매번 그만둬요']],
  priority:['오늘 먼저 이야기하고 싶은 건 무엇인가요?','궁금한 점이 여러 가지라 우선순위를 확인해요.',[]],
  currentDiscomfort:['그때 불편했던 곳은 지금 어떠세요?','예전 불편과 현재 상태를 구분해요.',[]],
  restriction:['담당자에게 들은 운동 제한이 있나요?','허용 범위를 전문가와 직접 확인해요.',[]],
  barrier:['지난번에 운동을 이어가기 어려웠던 이유가 있었나요?','반복해서 중단한 이유에 따라 실천 방법이 달라져요.',['잦은 야근','교대 근무','기구 사용이 막막했어요','시간이 부족했어요']],
  support:['어떤 부분에서 가장 막히셨어요?','어디에 도움이 필요한지 구체적으로 알아봐요.',['기구 사용법','운동 선택','자세 익히기']],
  availability:['바쁜 날에도 시간을 내기 쉬운 때가 있나요?','일정이 달라져도 가능한 때를 찾아요.',['아침','점심 식후','퇴근 후','저녁','주말 오전']],
  place:['어디에서 운동하기 편하세요?','장소에 맞는 방법을 찾을 수 있어요.',[...commonAnswers.place,'헬스장','체육관','산책로']],
  minutes:['한 번에 얼마나 시간을 낼 수 있나요?','가능한 시간과 실제 운동할 분량을 구분해요.',['10분','15분','20분','30분','45분','60분']],
  preference:['해 보고 싶거나 피하고 싶은 운동이 있나요?','이미 들은 여건에 맞춰 선호를 확인해요.',[...commonAnswers.preference,'근력 운동 선호']],
  equipment:['사용할 수 있는 운동 도구가 있나요?','사용 가능한 장비를 확인해요.',['의자','밴드','맨몸','덤벨','매트']],
  activity:['요즘 평소에 하는 활동이 있나요?','평소 활동과 과거 운동 경험을 구분해요.',[...commonAnswers.activity,'가끔 산책']],
  experience:['해 본 운동이나 편하게 할 수 있는 동작이 있나요?','익숙한 동작부터 살펴볼 수 있어요.',[...commonAnswers.experience,'걷기','요가','근력 운동']],
};

export function has(s:InterviewSession,topic:Topic) {
  return !!s.known[topic] || s.candidates.some(c=>c.field===topic && c.state!=='superseded');
}

export function availableTopics(s:InterviewSession):ModelTopic[] {
  return (Object.keys(modelReasons) as ModelTopic[]).filter(t=>!has(s,t) && !s.skipped[t] && !s.shown.includes(t));
}

export function currentTurns(s:InterviewSession) {
  const replaced=new Set(s.turns.filter(t=>t.correction?.field==='whole').map(t=>t.correction!.targetTurnId));
  return s.turns.filter(t=>!replaced.has(t.id));
}
// "모르겠어요" about a time or place does not imply trouble using equipment.
export function questionContext(s:InterviewSession){
  return currentTurns(s).filter(t=>!t.asked || t.asked==='purpose' || t.asked==='barrier' ||
    !/^(?:잘\s*)?(?:모르겠어요|모르겠습니다|몰라요)[.!]?$/.test(t.text)).map(t=>t.text).join(' ');
}

export function scheduleBarrier(text:string){
  return /야근|교대|근무|바빠|바쁜|시간.*부족/.test(text);
}

export function scheduleFirst(text:string){
  return /(?:^|[.!?。]\s*)(?:이번엔\s*|오늘은\s*)?(?:일정|시간대)\s*(?:을|를)?\s*(?:부터|먼저)\s*정하고\s*싶(?:어요|습니다)[.!。]?$/.test(text.trim());
}

export function ranked(s:InterviewSession):ModelTopic[][] {
  const text=questionContext(s);
  const priority:ModelTopic[]=[];
  const setting:ModelTopic[]=[];
  const history:ModelTopic[]=[];
  if(/꾸준|그만|한 달|번.*등록|지속|매번|포기/.test(text))priority.push('barrier');
  const first=currentTurns(s).some(t=>scheduleFirst(t.text));
  if(first)priority.push('availability');
  if(/막막|몰랐|모르겠|낯설|사용법/.test(text))priority.push('support');
  if(!first && scheduleBarrier(text))priority.push('availability');
  // After a concrete technique question, check familiarity before scheduling.
  const technique=currentTurns(s).some(t=>t.asked==='support' &&
    /사용법|자세|높이|조절법|조작법|사용 방법/.test(t.text));
  if(technique)priority.push('experience');
  setting.push('place','minutes','preference');
  if(/장비|기구|도구|근력/.test(text))setting.push('equipment');
  history.push('activity');
  if(!technique)history.push('experience');
  const allowed=availableTopics(s);
  return [priority,setting,history].map(g=>g.filter(t=>allowed.includes(t)));
}

// Close the question loop only. An excerpt never confirms health, consent or a dose.
function enough(s:InterviewSession) {
  if(s.previous || s.extended || s.purpose!=='practice')return false;
  const facts=s.candidates.filter(c=>c.state==='proposed' && c.source!=='model');
  const value=(field:typeof facts[number]['field'])=>facts.find(c=>c.field===field)?.quote;
  if(!value('request') || !value('place'))return false;
  if(value('minutes') && value('activity') && value('experience') &&
      !/장비|기구|도구|근력/.test(questionContext(s)))return true;
  // A scheduling conversation can end without an exercise prescription.
  // Do not treat "sometime" or an unanswered question as an available time.
  const barrier=facts.find(c=>c.field==='barrier');
  const cause=s.turns.find(t=>t.id===barrier?.turnId)?.text.trim()??'';
  return !has(s,'minutes') && !s.skipped.minutes &&
    /^(?:집|헬스장|공원|체육관|거실|사무실|학교|산책로|복도|실내|야외|회사\s*복도)$/.test(value('place')??'') &&
    /^(?:[월화수목금토일]요일|평일|주말|퇴근|출근|아침|저녁|점심|오전|오후)(?:\s*(?:오전|오후|아침|저녁|식후|직후|이후|전|후))?$/.test(value('availability')??'') &&
    /^(?:잦은\s*야근|야근|교대\s*근무|시간이?\s*부족)(?:이?\s*잦(?:아요|았어요)|\s*때문(?:에|이에요)?|해요|했어요)?[.!。]?$/.test(cause) &&
    /꾸준|그만|매번|지속|포기|일정부터|시간대부터/.test(value('request')??'') &&
    !/방법|몇\s*분|강도|근력|기구|계획|배우|어떻게|추천/.test(questionContext(s)) &&
    !currentTurns(s).some(t=>/(?:\d|한|두|세|반)\s*(?:분|시간)|모르|몰라|미정|아직|없|아닌|아니|않|불확실/.test(t.text));
}

export function decideNext(s:InterviewSession,proposal?:Proposal):Next {
  const ask=(topic:Topic):Next=>({kind:'ask',topic,why:questions[topic][1]});
  if(s.handoff)return {kind:'handoff',why:'현장 대응과 인계를 먼저 기록하세요.'};
  if(s.stopped)return {kind:'review',why:'기록한 내용과 남은 확인 사항을 대조하세요.'};
  if(s.privateNote)return {kind:'clarify',why:'개인정보나 내부 기록이 있는지 직접 대조하세요.'};
  if(!s.known.priority && !s.hold && !s.safety && currentTurns(s).some(t=>/[?？].+[?？]/s.test(t.text)))
    return s.skipped.priority || s.shown.includes('priority') ?
      {kind:'clarify',why:'여러 요청을 원문에서 직접 대조하세요.'}:ask('priority');
  if(s.purpose==='facility' || s.purpose==='explanation' || s.hold)
    return {kind:'review',ready:true,why:'운동 질문은 여기까지예요. 필요한 설명과 확인 방법을 정리하세요.'};
  if(s.safety){
    const concerns=s.turns.filter(t=>signals(t.text).safety);
    if(concerns.length && concerns.every(t=>signals(t.text).pastOnly) &&
        !s.skipped.currentDiscomfort && !s.turns.some(t=>t.asked==='currentDiscomfort') && !s.shown.includes('currentDiscomfort'))
      return ask('currentDiscomfort');
    return {kind:'hold',why:'현재 불편과 운동 제한을 직접 확인하기 전에는 운동을 보류하세요.'};
  }
  if(s.clarify || s.candidates.some(c=>c.state==='conflict'))
    return {kind:'clarify',why:'정정하거나 서로 다른 답이 있어요. 원문과 대조해 주세요.'};
  const [opening] = s.turns;
  if(s.turns.length===1 && opening?.asked==='purpose' && generalQuestion(opening.text))
    return {kind:'review',why:'일반 지침에 관한 질문이에요. 근거를 확인하거나 설명을 정리하세요.'};
  if(!s.turns.length && !s.known.purpose && !s.skipped.purpose && !s.shown.includes('purpose'))return ask('purpose');
  if(!has(s,'minutes') && !s.skipped.minutes && !s.shown.includes('minutes') && suggestedMinutes(s.turns.at(-1)))
    return ask('minutes');
  const groups=ranked(s);
  const group=groups.find(g=>g.length);
  const first=group?.at(0);
  if(!group || !first || (!groups[0]?.length && enough(s)))
    return {kind:'review',ready:true,why:'필요한 답변이 모였어요. 상담에 반영할 내용을 확인하세요.'};
  const id=proposal?.questionId;
  if(id && group.includes(id) && modelReasons[id]===proposal.reasonCode &&
     (id!=='preference' || has(s,'place') || has(s,'availability')))
    return {kind:'ask',topic:id,why:questions[id][1],model:true};
  return ask(first);
}
