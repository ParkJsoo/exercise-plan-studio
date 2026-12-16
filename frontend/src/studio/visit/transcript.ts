// Interview excerpts for comparison with the original. Never return a health
// status, a restriction decision, exercise clearance or an agreed action.
type Field = 'question' | 'age' | 'minutes' | 'activity' | 'experience' | 'place' | 'preference' | 'when' | 'walkMinutes' | 'check';
type Excerpts = Partial<Record<Field, string>>;

const labels: Record<string, Field> = {
  질문: 'question', 궁금한점: 'question', 현재활동: 'activity', 평소활동: 'activity', 활동: 'activity',
  운동경험: 'experience', 경험: 'experience', 가능한장소: 'place', 장소: 'place', 선호: 'preference',
  여건: 'preference', 선호여건: 'preference', 시작: 'when', 언제: 'when', 시작시점: 'when',
  확인: 'check', 재확인: 'check', 확인사항: 'check', 추가확인: 'check',
};
const uncertain = /아니|아닌|아뇨|아님|안\s|않|못|말고|없|금지|금물|무리|제한|주의|상한|통증|아파|불편|증상|진단|의사|중단|불가|어렵|미정|모르|이상|이하|미만|초과|최대|최소|정도|가량|[~∼～–—-]|또는|혹은|바꿔|정정|대신|거나|보류|싫/;
const agePhrase = /^(?:(?:저는|제가|전|나이(?:는|가)?|연령|올해|만)(?:\s*[:：])?\s*){0,3}([1-9]\d{0,2})\s*(?:살|세)(?:이에요|예요|입니다|이요|이고요?|인데요?|에요|요)?$/;
const activity = /걷|걸어|걸음|산책|뛰|달리|운동|수영|자전거|등산|요가|헬스|조깅|계단|탁구|배드민턴|축구|필라테스|러닝/;
const timeCue = /근무\s*후|환복|아침|점심|저녁|출근|퇴근|매일|직후|바로|식후|주말|오전|오후|[0-9]시|끝나|마치|한 뒤/;

// A noun phrase is a possible reminder, never an instruction, observation or clearance.
const reminder = /^(?:(?:첫차|막차|버스|열차|출발|도착|개방|운영|이용|입장|예약|휴무|휴관|통로|체육관|헬스장|수영장|시설|강당|공원|운동장|복도|근무|퇴근|출근|준비물|대여|장비|교통|이동|가능|시간|요일|날씨|기상|주말|평일|위치|장소|일정|여부|과|와|및)\s*){0,12}(?:시간|시각|일정|운영일|요일|장소|위치|날씨|준비물|여부|경로|거리|시간표|개방|일자|날짜)$/;
const privateContext = /메모|환자|병력|질환|진단|의료|상담센터|수술|처방|치료|복약|약물|혈압|혈당|투약|복용|검사결과|의무기록/;
const placeNoun = /(?:집|거실|빈방|실내|야외|복도|통로|계단|공원|산책로|운동장|체육관|센터|회사|직장|헬스장|수영장|학교|마당|근처|체육실|강당|사무실|광장|트랙)$/;
const sensitive = /비공개|내부\s*(?:용|기록|메모)|상담자\s*(?:기록|메모)|개인\s*(?:정보|메모)|연락처|전화번호|이름\s*[:：]|성명|주소\s*[:：]|\d{2,3}[-. ]?\d{3,4}[-. ]?\d{4}|\d{6}-\d{7}|@/;

export function parseTranscript(text: string): Excerpts {
  const result: Excerpts = {};
  const ambiguous = new Set<Field>();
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
  const parts = text.split(/\r?\n/)
    .filter(line=>!sensitive.test(line))
    .join('\n')
    .replace(/(\d\s*(?:살|세)(?:이고|인데))\s+/g, '$1\n')
    .split(/(?:[\n;；,，|]+|(?<!\d)[/／]|[/／](?!\d)|(?<=[?!？！。])|(?<=\.)(?!\d))/u)
    .map(part => part.trim().replace(/[.。!！]+$/, '')).filter(Boolean);
  let context = '';
  for (const part of parts) {
    const previous = context;
    context = '';
    const labelled = part.match(/^([가-힣 ·]+)[:：]\s*(.+)$/);
    if (labelled) {
      const key = labels[labelled[1].replace(/[ ·]/g, '')];
      if (key) {
        const value = labelled[2].trim();
        if (key==='check') {
          if (reminder.test(value)) add(key,value);
        } else if (!['place', 'when'].includes(key) || !uncertain.test(value)) add(key,value);
        continue;
      }
    }
    if (labelled && !/^(?:가능(?:한)?\s*시간(?:은)?|시간(?:은|이)?|하루에?|한 번에|나이|연령)$/.test(labelled[1].trim())) continue;
    if (/[?？]$|(?:까요|나요|되는지|궁금해요|궁금합니다)$/.test(part)) {
      add('question', previous ? previous + '. ' + part : part);
      continue;
    }
    const age = part.match(agePhrase);
    if (age && Number(age[1]) <= 120) { add('age', age[1]); continue; }

    if (uncertain.test(part)) {
      withheld.push(part);
      continue;
    }
    if (/선호|좋아해|편해요|여건|까지만\s*가능|해야 해요|해야 해$/.test(part)) {
      add('preference', part);
      continue;
    }
    if (part.length<=50 && placeNoun.test(part) && !timeCue.test(part) && !/거나|[와과랑나]\s|에서|\d+\s*분|전용|주소|과거|예전|작년|폐쇄|휴무|지난|이름|개인|연락/.test(part)) {
      add('place',part);
      continue;
    }
    if (/작년|예전|과거|전에|경험|해\s*봤|배웠|했었|다녔/.test(part) && activity.test(part)) {
      add('experience', part);
      continue;
    }

    const timing = part.match(/^(.{0,32}(?:직후|바로|식후|퇴근 후|출근 전|아침|점심|저녁|주말|마다|한 뒤))\s+(.+에서.*)$/);
    const location = (timing?.[2] ?? part).match(/^(?:장소(?:는|가)\s*)?(.{1,50}?)에서(?:는|만)?\s*(.*)$/);
    const place = location?.[1].trim();
    const clearPlace = place && !/거나|[와과랑나]\s|\d+\s*분|\s(?:말고|대신)\s|에서/.test(place)
        && !timeCue.test(place) && !/했|다녀|다닙|걸어요|다녔/.test(part)
        && /가능|걷고 싶|걸을래|걷기$|할래|운동할|희망$|^$/.test(location?.[2] ?? '');
    if (clearPlace) add('place', place);
    if (location && !clearPlace && /분/.test(part) && !/평소|현재|요즘/.test(part)) continue;
    const line = location ? location[2] : part;
    const duration = line.match(/^(?:(?:가능(?:한)?\s*시간|시간(?:은|이)?|하루에?|한 번에)\s*[:：]?\s*)?([1-9]\d{0,2})\s*분(?:만|은|이|씩)?\s*(?:가능(?:해요|합니다|하다|하고요?)?|돼요|할 수 있어요|낼 수 있어요)$/)
      ?? line.match(/^가능(?:한)?\s*시간(?:은)?\s*[:：]?\s*([1-9]\d{0,2})\s*분$/);
    if (duration) { add('minutes', duration[1]); continue; }

    const wish = line.match(/^(.{0,80}?)걷기\s*([1-9]\d{0,2})\s*분\s*희망$/)
      ?? line.match(/^(.{0,80}?)([1-9]\d{0,2})\s*분\s*걷기\s*희망$/);
    const walk = wish ?? line.match(/^(.{0,80}?)([1-9]\d{0,2})\s*분(?:만|씩|간)?\s*(?:걷고\s*싶(?:어요|습니다|다)|걸을래요?|걷기로 했어요|걸을게요)$/);
    const start = walk?.[1].trim();
    if (walk && (!start || timeCue.test(start)) && !/평소|현재|과거|작년|예전|경험|어제|지난|가족|아버지|어머니|친구/.test(part) && !/\d$|시$|시간|분|[./／]|다른|엄마|아빠|부모|남편|아내/.test(start ?? '')) {
      add('walkMinutes', walk[2]);
      add('when', timing?.[1] ?? '');
      add('when', start ?? '');
      continue;
    }
    if (activity.test(part) && /평소|요즘|현재|매일|출근|퇴근|주\s*\d|걸어요|다녀요|합니다|해요/.test(part)
        && !/싶|할래|예정|계획|할게|희망/.test(part)) {
      add('activity', part);
      continue;
    }
    if (!/\d|[:：]|[?？]|개인|이름|연락|주소/.test(part) && /부담|번거|걱정|짐이|불편해|힘들|곤란|고민/.test(part)) context = part;
  }
  // A later correction or conflicting limit makes an earlier excerpt unsafe
  // to carry into the walk candidate. Leave it for manual clarification.
  const revisedTime=parts.some(part=>/^(?:결국|그럼|다시|아니|아니요)?\s*\d+(?:\.\d+)?\s*분(?:만|으로|으로만|\s*이내|까지|\s*이하|\s*미만)?(?:요|이요)?$/.test(part));
  if (revisedTime || /(?:운동|걷기|보행)\s*(?:은|는|이|을|를)?\s*(?:불가|제한\s*(?:이|은)?\s*(?:있|유))/.test(text)) delete result.walkMinutes;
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
  if (!result.walkMinutes) delete result.when;
  return result;
}
