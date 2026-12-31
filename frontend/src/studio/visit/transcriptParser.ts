import { privateInterview } from './interviewPrivacy';
import { requestHold, separateQuestion } from './requestHold';
import {
  activity, pastActivity, placeNoun, privateContext, recalledQuestion, reminder,
  reportedLimit, thirdParty, timeCue, uncertain,
} from './transcriptSignals';

// Interview excerpts for comparison with the original. Never return a health
// status, a restriction decision, exercise clearance or an agreed action.
type Field = 'question' | 'age' | 'minutes' | 'activity' | 'experience' | 'place' | 'preference' | 'when' | 'walkMinutes' | 'check';
export type Excerpts = Partial<Record<Field, string>>;

const labels: Record<string, Field> = {
  질문: 'question', 궁금한점: 'question', 현재활동: 'activity', 평소활동: 'activity', 활동: 'activity',
  운동경험: 'experience', 경험: 'experience', 가능한장소: 'place', 장소: 'place', 선호: 'preference',
  여건: 'preference', 선호여건: 'preference', 시작: 'when', 언제: 'when', 시작시점: 'when',
  확인: 'check', 재확인: 'check', 확인사항: 'check', 추가확인: 'check',
};
const agePhrase = /^(?:(?:저는|제가|전|나이(?:는|가)?|연령|올해|만)(?:\s*[:：])?\s*){0,3}([1-9]\d{0,2})\s*(?:살|세)(?:이에요|예요|입니다|이요|이고요?|인데요?|에요|요)?$/;

export function parseTranscript(text: string, ambiguous = new Set<Field>()): Excerpts {
  const question=separateQuestion(text);
  if(question) return {question};
  const result: Excerpts = {};
  const add = (field: Field, value: string) => {
    if (!value || ambiguous.has(field)) return;
    if (['when','place','check'].includes(field) && privateContext.test(value)) return;
    if (result[field] && result[field] !== value) {
      delete result[field];
      ambiguous.add(field);
    } else result[field] = value;
  };
  const withheld: string[] = [];
  // Keep internal notes out of fields used by the visitor guide, including
  // adjacent clauses on the same line. The original remains available for review.
  const publicLines=text.split(/\r?\n/).filter(line=>!privateInterview(line)).join('\n');
  if(privateInterview(publicLines)) return {};
  const parts = publicLines
    .replace(/(\d\s*(?:살|세)(?:이고|인데))\s+/g, '$1\n')
    .split(/(?:[\n;；,，|]+|(?<!\d)[/／]|[/／](?!\d)|(?<=[?!？！。])|(?<=\.)(?!\d))/u)
    .map(part => part.trim().replace(/[.。!！]+$/, '')).filter(Boolean);
  let context = '';
  for (const part of parts) {
    const previous = context;
    context = '';
    if(thirdParty.test(part)) continue;
    const labelled = part.match(/^([가-힣 ·]+)[:：]\s*(.+)$/);
    if (labelled?.[1] && labelled[2]) {
      const key = labels[labelled[1].replace(/[ ·]/g, '')];
      if (key) {
        const value = labelled[2].trim();
        if (key==='check') {
          if (reminder.test(value)) add(key,value);
        } else if (!['place', 'when'].includes(key) || !uncertain.test(value)) add(key,value);
        continue;
      }
      if (!/^(?:가능(?:한)?\s*시간(?:은)?|시간(?:은|이)?|하루에?|한 번에|나이|연령)$/.test(labelled[1].trim())) continue;
    }
    // An age at the start of a short concern is a separate fact. Keep the
    // complete quotation for comparison, including the context before the verb.
    const concern=/(?:걷기|운동)\s*(?:시작|조절)\s*(?:고민|문의|궁금)$/.test(part);
    if(concern && !privateContext.test(part) && !uncertain.test(part)){
      const intro=part.match(/^(?:만\s*)?([1-9]\d{0,2})\s*(?:세|살)\s+/);
      if(intro?.[1] && Number(intro[1])<=120) add('age',intro[1]);
      add('question',part);
      continue;
    }
    const followUp=part.match(/^(.+?)\s*확인(?:하기|필요)?$/);
    if(followUp?.[1] && reminder.test(followUp[1])) { add('check',followUp[1]); continue; }
    if (/[?？]$|(?:까요|나요|되는지|궁금해요|궁금합니다)$/.test(part)) {
      add('question', previous ? previous + '. ' + part : part);
      continue;
    }
    const age = part.match(agePhrase);
    if (age?.[1] && Number(age[1]) <= 120) { add('age', age[1]); continue; }

    if (uncertain.test(part)) {
      withheld.push(part);
      continue;
    }
    const free=part.match(/^(?:(.{1,32}?(?:직후|식후|퇴근 후|출근 전|아침|점심|저녁|한 뒤))\s+)?([1-9]\d{0,2})\s*분\s*(?:여유|남음|비어 있음)$/);
    if(free?.[2] && (!free[1] || timeCue.test(free[1]) && !/과거|작년|어제|지난|예전|전엔|친구|가족|\d|분|시간|했|였/.test(free[1]))){
      add('minutes',free[2]);
      if(free[1] && !parts.some(other=>other!==part && /직후|식후|퇴근 후|출근 전|아침|점심|저녁|오전|오후|[0-9]시|한 뒤/.test(other))) add('when',free[1]);
      continue;
    }
    if (/선호|좋아해|편해요|여건|까지만(?:\s*가능|$)|해야 해요|해야 해$/.test(part)) {
      add('preference', part);
      continue;
    }
    if (part.length<=50 && placeNoun.test(part) && !timeCue.test(part) && !/거나|[와과랑나]\s|에서|\d+\s*분|전용|주소|과거|예전|작년|폐쇄|휴무|지난|이름|개인|연락/.test(part)) {
      add('place',part);
      continue;
    }
    if ((pastActivity.test(part) || /전에|경험|해\s*봤/.test(part)) && activity.test(part)) {
      add('experience', part);
      continue;
    }

    const timing = part.match(/^(.{0,32}(?:직후|바로|식후|퇴근 후|출근 전|아침|점심|저녁|주말|마다|한 뒤))\s+(.+에서.*)$/);
    const location = (timing?.[2] ?? part).match(/^(?:장소(?:는|가)\s*)?(.{1,50}?)에서(?:는|만)?\s*(.*)$/);
    const place = location?.[1]?.trim();
    const clearPlace = place && !/거나|[와과랑나]\s|\d+\s*분|\s(?:말고|대신)\s|에서/.test(place)
        && !timeCue.test(place) && !/했|다녀|다닙|걸어요|다녔/.test(part)
        && /가능|걷고 싶|걸을래|걷기$|할래|운동할|희망$|^$/.test(location?.[2] ?? '');
    if (clearPlace) add('place', place);
    if (location && !clearPlace && /분/.test(part) && !/평소|현재|요즘/.test(part)) continue;
    const line = location?.[2] ?? part;
    const duration = line.match(/^(?:(?:가능(?:한)?\s*시간|시간(?:은|이)?|하루에?|한 번에)\s*[:：]?\s*)?([1-9]\d{0,2})\s*분(?:만|은|이|씩)?\s*(?:가능(?:해요|합니다|하다|하고요?)?|돼요|할 수 있어요|낼 수 있어요)$/)
      ?? line.match(/^가능(?:한)?\s*시간(?:은)?\s*[:：]?\s*([1-9]\d{0,2})\s*분$/);
    if (duration?.[1]) { add('minutes', duration[1]); continue; }

    const wish = line.match(/^(.{0,80}?)걷기\s*([1-9]\d{0,2})\s*분\s*희망$/)
      ?? line.match(/^(.{0,80}?)([1-9]\d{0,2})\s*분\s*걷기\s*희망$/);
    const walk = wish ?? line.match(/^(.{0,80}?)([1-9]\d{0,2})\s*분(?:만|씩|간)?\s*(?:걷고\s*싶(?:어요|습니다|다)|걸을래요?|걷기로 했어요|걸을게요)$/);
    const start = walk?.[1]?.trim();
    if (walk?.[2] && (!start || timeCue.test(start)) && !/평소|현재|과거|작년|예전|경험|어제|지난|가족|아버지|어머니|친구/.test(part) && !/\d$|시$|시간|분|[./／]|다른|엄마|아빠|부모|남편|아내/.test(start ?? '')) {
      add('walkMinutes', walk[2]);
      add('when', timing?.[1] ?? '');
      add('when', start ?? '');
      continue;
    }
    if (activity.test(part) && /평소|요즘|현재|매일|출근|퇴근|주\s*\d|걸어요|다녀요|합니다|해요/.test(part)
        && !/싶|할래|예정|계획|할게|희망|고민|걱정|시작하고/.test(part)) {
      add('activity', part);
      continue;
    }
    if (!/\d|[:：]|[?？]|개인|이름|연락|주소/.test(part) && /부담|번거|걱정|짐이|불편해|힘들|곤란|고민/.test(part)) context = part;
  }
  // A later correction or conflicting limit makes an earlier excerpt unsafe
  // to carry into the walk candidate. Leave it for manual clarification.
  const revisedTime=parts.some(part=>/^(?:결국|그럼|다시|아니|아니요)?\s*\d+(?:\.\d+)?\s*분(?:만|으로|으로만|\s*이내|까지|\s*이하|\s*미만)?(?:요|이요)?$/.test(part));
  if (revisedTime || /정정|번복|철회|시간.{0,12}(?:미정|다시|변경|취소|바꿔|모름)|(?:변경|취소).{0,12}시간/.test(text)) {
    delete result.minutes;
    delete result.walkMinutes;
    ambiguous.add('minutes');
    ambiguous.add('walkMinutes');
  }
  if (/(?:운동|걷기|보행)\s*(?:은|는|이|을|를)?\s*(?:불가|제한\s*(?:이|은)?\s*(?:있|유))/.test(text)) delete result.walkMinutes;
  if (/보류|금지|금물|중단|운동\s*제한\s*(?:있|유)|금기|거절|철회|거부|번복|정정|수정|변경|취소|연기|안\s*됨|안\s*함|안\s*해|금함|하지\s*말|하지\s*않|안\s*할|안\s*하겠|한\s*번만|1\s*회만|오늘만|이번만|이번에만|단\s*한\s*번|\d+\s*분(?:만|으로|으로만)?\s*(?:할게|할래|하겠|줄여|바꿔)/.test(text)) {
    delete result.walkMinutes;
  }
  for (const phrase of withheld) {
    if (result.place && phrase.includes(result.place)) delete result.place;
    if (/\d\s*(?:세|살)/.test(phrase)) delete result.age;
    if (/\d\s*분|걷|걸을|걸어|산책|정정|바꿔/.test(phrase)) {
      delete result.walkMinutes;
      delete result.when;
      if (/\d\s*분/.test(phrase)) delete result.minutes;
    }
  }
  if (/원치|원하지|설명만|결과만|거부|불허|중지|하지\s*말|안\s*돼|안\s*됨|삼가|금합니다|단발|한번만|일회성/.test(text)) {
    delete result.walkMinutes;
    ambiguous.add('walkMinutes');
  }
  if (thirdParty.test(text)) {
    delete result.age;
    delete result.minutes;
    delete result.walkMinutes;
  }
  const normalized=text.normalize('NFKC').replace(/\s/g,'');
  if(recalledQuestion.test(normalized) || requestHold(text) || (publicLines!==text && requestHold(publicLines))){
    delete result.question;
    ambiguous.add('question');
  }
  if(reportedLimit.test(normalized) || recalledQuestion.test(normalized)){
    delete result.walkMinutes;
    ambiguous.add('walkMinutes');
  }
  if (ambiguous.has('minutes')) delete result.walkMinutes;
  if (!result.walkMinutes) delete result.when;
  return result;
}
