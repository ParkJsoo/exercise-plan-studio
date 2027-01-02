import { metricName, type Metric } from './bodyMeasurement';
import type { BodyMeasurement } from './bodyRows';
import { explain } from './explanation';
import { topics, type Interests } from './intent';

export type Level = 'urgent' | 'hold' | 'check' | 'outside';
export type Signal = { level: Level; reason: string; field?: string; step?: number };
export type Correction = { reason:string; evaluated?:string };
export type Answers = Partial<Record<string, string>>;
export type Prompt = {
  id: string; title: string; choices: string[];
  unit?: string; risk?: Record<string, Level>; multiple?: boolean;
};
export const weekdays = ['월','화','수','목','금','토','일'];
export const sections = ['목표','지금 상태','활동 중·직후','건강과 변화','최근 활동','실제 수행','운동 여건'];
const unknown = '잘 모르겠어요';
const none = '해당 없음';
const risk = '증상·제한이 있었어요';
const build = '근비대';
const maintain = '근육 유지';
const manage = '체지방 관리';
const life = '일상 체력';

function ask(id: string, title: string, ...choices: string[]): Prompt {
  return { id, title, choices };
}
function amount(id: string, title: string, unit: string): Prompt {
  return { ...ask(id, title), unit };
}
function health(id: string, title: string, positive: Level = 'hold', yes = '있어요'): Prompt {
  return { ...ask(id, title, '없어요', yes, unknown), risk: { [yes]:positive, [unknown]:'check' } };
}
const signals: Record<string, Level> = { [risk]:'hold' };
const symptomLabels = ['가슴 통증·압박감·불편', '평소와 다른 숨참', '어지럼·눈앞이 캄캄함·쓰러질 듯함', '불편한 두근거림'];
const noTraining = '해 본 적 없음';
const stopped = '하다가 중단';
const regular = '최근에 했어요';
const once = '한 번';
const load = '중량 도구';
const changed = '활동이 달라졌어요';

export function reportGaps(report: BodyMeasurement) {
  const required: Metric[] = ['weight','skeletalMuscle','fatMass','fatPercent'];
  const gaps = required.filter(id => !report.values.some(row => row.metric === id)).map(id =>
    metricName(id) + (report.blocked.has(id) ? ' 상충' : report.wrongUnit.includes(id) ? ' 단위 확인' : ' 미확인'));
  if (!gaps.length && explain(report, 'ratio').kind !== 'ratio') gaps.push('체지방률 표시 정밀도 확인');
  return gaps;
}

export function goalOptions(i: Interests) {
  const has = (s: string) => i.topics.includes(s);
  return [has(topics.manage) && manage, (has(topics.thigh) || has(topics.build)) && build,
    has(topics.maintain) && maintain].filter((s): s is string => !!s);
}

function goalQuestions(a: Answers, i: Interests) {
  const list: Prompt[] = [ask('goal', '이번 주 가장 중요한 목표는요?', manage, build, maintain, life, '재활·치료 또는 경기력')];
  if (!a.goal || a.goal === '재활·치료 또는 경기력') return list;
  if (a.goal === build) {
    if (!i.topics.includes(topics.thigh) || a.area) list.push(ask('area','어디를 키우고 싶나요?', '허벅지','상체','전신'));
    list.push(ask('resistance','어떤 저항을 반복해서 쓸 수 있나요?', '맨몸','밴드','덤벨','기구','아직 정하지 않음'));
  } else if (a.goal === life) {
    list.push(ask('task','편해지고 싶은 일은요?', '통근 걷기','계단 오르기','의자에서 일어나기'),
      ask('limit','어떤 부담이 있거나 무엇 때문에 멈추나요?', '쉬지 않고 마침', '시간 부족','근육 피로','평소 수준의 숨참',risk));
  } else {
    list.push(ask('keep','지키고 싶은 수행은요?', '걷는 시간','일어나기 횟수','익숙한 저항과 횟수','아직 기준 없음'));
    if (a.goal === manage) list.push(ask('sustain','꾸준히 이어 갈 활동은요?', '걷기','자전거','저항운동','처음부터 탐색'));
  }
  if (a.secondary || goalOptions(i).every(g => g === a.goal))
    list.push(ask('secondary','함께 고려할 다른 목표가 있나요?', none, ...[manage, build, maintain, life].filter(g => g !== a.goal)));
  return list;
}

function performance(a: Answers) {
  const list: Prompt[] = [];
  if (a.aerobic === regular) {
    list.push(ask('walkLast','마지막 유산소 활동은 언제였나요?', '지난 7일','8~30일 전','1~3개월 전'),
      ask('route','최근 실제 유산소 방법', '평지 걷기','경사 걷기','실내 자전거'),
      amount('walkDays','보통 일주일에 며칠 했나요?', '일'),
      amount('walkTime','한 번에 움직인 시간은요?', '분'),
      ask('talk','그때 말하기는 어땠나요?', '노래도 가능','대화만 가능','몇 단어만 가능','강도 미상'),
      ask('commute','이 활동에 통근이 포함됐나요?', '포함','별도',none),
      ask('walkRecovery','직후와 다음 날은요?', '둘 다 평소와 같음','당일 피로 후 회복','다음 날에도 피로',risk,unknown));
  }
  if (a.strength === regular) {
    list.push(ask('liftLast','마지막 저항운동은 언제였나요?', '지난 7일','8~30일 전','1~3개월 전'),
      ask('frequency','최근 저항운동 경험', once,'여러 차례'),
      ...(a.frequency === '여러 차례' ? [amount('liftDays','보통 일주일에 며칠 저항운동을 했나요?', '일')] : []),
      { ...ask('moves','실제로 한 동작을 모두 고르세요', '의자 일어나기','벽 밀기','스쿼트','레그프레스','덤벨 들기'), multiple:true });
    for (const move of a.moves ? a.moves.split(' · ') : []) {
      const key = 'move.' + move + '.';
      const methods: Record<string,string[]> = {
        '의자 일어나기':['손 없이 천천히 앉기','손 짚고 앉기'],
        '벽 밀기':['두 손 대고 팔 굽혔다 펴기','고정된 벽 밀어 버티기'],
        '스쿼트':['맨몸 양발','손으로 지지',load],
        '레그프레스':['앉아서 핀 방식 · 양발 동시','한쪽씩·다른 기구·설정 미상'],
        '덤벨 들기':['양손 동시에','한쪽씩 번갈아'],
      };
      list.push(ask(key+'method',move+' · 방법과 지지',...methods[move]));
      if (move === '레그프레스' && a[key+'method'] === methods[move][0])
        list.push(amount(key+'pin','레그프레스 · 핀 표시 무게','kg'));
      if (move === '덤벨 들기' || a[key+'method'] === load)
        list.push(amount(key+'kg',move+' · 한 손당 무게','kg'));
      list.push(amount(key+'sets',move+' · 최근 실제 세트 수','세트'),
        amount(key+'reps',move+' · 마지막 세트'+(move === '덤벨 들기' ? ' 한쪽당' : ''),
          a[key+'method'] === '고정된 벽 밀어 버티기' ? '초' : '회'),
        ...(Number(a[key+'sets']) > 1 ? [amount(key+'rest',move+' · 마지막 세트 전 휴식','초')] : []),
        ask(key+'effort',move+' · 마쳤을 때', '조금 더 가능','여유 없음','여유 미상',risk),
        ask(key+'recovery',move+' · 다음 날', '평소처럼 회복','피로가 남음',risk,unknown));
    }
  }
  if (a.strength && a.strength !== regular) {
    list.push(ask('daily','최근 일상에서 의자에서 일어나고 이동할 때는요?', '혼자 안정적으로','손으로 지지하면 안정적',risk,unknown),
      ask('familiar','벽에 손을 대고 팔을 굽혔다 펴는 방법을 아나요?', '알아요','시범이 필요해요'));
  }
  return list;
}

export function prompts(a: Answers, i: Interests, evaluated: string[] = []): Prompt[][] {
  const goals = goalQuestions(a, i);
  const now = [
    health('acute','갑작스러운 한쪽 힘 빠짐·말 이상·시야 장애·심한 두통·어지럼 또는 방금 운동 중 실신·의식 미회복 (방금 호전된 경우 포함)', 'urgent'),
    ...symptomLabels.map((label,n) => health('now'+n, label, n < 2 ? 'urgent' : 'hold')),
    health('pain','현재 통증이나 부상, 움직임 제한'),
  ];
  const past = [...symptomLabels, '실제로 의식을 잃음'].map((label,n) =>
    health('past'+n, label, 'hold', '있었어요'));
  const care = [
    health('disease','알고 있는 심혈관·대사(당뇨 등)·신장 질환', 'outside'),
    health('special','임신 등 별도 관리가 필요한 상황', 'outside'),
    health('restriction','의료진이 정한 운동 제한'),
    health('treatment','치료나 약의 변화가 운동에 미치는 영향'),
    health('healthChange','검사 이후 큰 건강 변화'),
    ask('change','검사 후 평소 활동이 크게 바뀌었나요?', '변화 없음', changed, unknown),
    ask('intensity','원하는 운동 강도는요?', '가볍게 · 여유 있게','중강도 이내 · 여유 있게','고강도·최대 중량',unknown),
  ];
  const history = [ask('period','최근 3개월 걷기·운동을 얼마나 이어 갔나요?', '3개월 내내','1~2개월','1개월 미만','활동 없음')];
  if (a.change === changed) history.push(ask('direction','검사 후 달라진 점은요?', '늘었어요','줄었어요','방법이 바뀌었어요'));
  for (const [id,label] of [['aerobic','걷기 등 유산소'],['strength','저항운동']]) {
    history.push(ask(id, label+' · 최근 상태', regular, stopped, noTraining));
    if (a[id] === stopped) history.push(ask(id+'break',label+' · 쉰 기간','한 달 미만','1~3개월','3개월 초과'),
      ask(id+'why',label+' · 중단 이유','시간·장소','흥미·피로',risk,unknown));
  }
  const logistics: Prompt[] = [];
  if (!i.days.length) logistics.push({ ...ask('days','이번 주 가능한 요일',...weekdays), multiple:true });
  if (!i.place) logistics.push(ask('place','운동할 장소','집','아파트','야외','헬스장'));
  if (!i.minutes) logistics.push(amount('minutes','한 번에 가능한 최대 시간','분'));
  logistics.push(ask('inclusive','준비·휴식·이동·정리까지 포함한 상한인가요?', '모두 포함','시간 다시 정하기'),
    { ...ask('tools','사용 가능한 장비', none, '의자','벽','밴드','덤벨','기구','자전거'), multiple:true },
    ask('prefer','선호하는 방식', none, '걷기','저항운동','자전거'),
    ask('avoid','피하고 싶은 동작', none,'뛰기','바닥 동작','머리 위로 들기'),
    ask('barrier','가장 큰 장벽', none,'층간 소음','시간 부족','장소가 좁음','일정 변동'));
  if (a.tools?.includes('의자') || a.tools?.includes('벽'))
    logistics.push(ask('surface','도구와 바닥이 밀리지 않고 안정적인가요?', '안정적','불안정·미확인'));
  const groups = [goals,now,past,care,history,performance(a),logistics];
  for (const group of groups) for (const q of group) {
    if (evaluated.includes(q.id) && q.choices.includes(risk))
      q.choices.push('앞서 평가받은 당시 증상 · 이후 재발 없음');
    q.risk ??= signals;
    if (q.id === 'goal') q.risk = { '재활·치료 또는 경기력':'outside' };
    if (q.id === 'intensity') q.risk = { '고강도·최대 중량':'outside' };
    if (q.id === 'daily' || q.id.endsWith('why')) q.risk = { ...signals,[unknown]:'check' };
  }
  return groups;
}

export function valid(q: Prompt, value = '') {
  if (q.unit === 'kg') return /^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) > 0;
  if (q.unit) return /^[1-9]\d{0,2}$/.test(value) && (q.unit !== '일' || Number(value) <= 7);
  const items = q.multiple ? value.split(' · ') : [value];
  return items.every(item => q.choices.includes(item) && !q.risk?.[item]) && value !== '시간 다시 정하기' && value !== unknown;
}

export function conflict(a: Answers) {
  const inactive = (id: string) => a[id] === noTraining || (a[id] === stopped && a[id+'break'] === '3개월 초과');
  if (a.period === '3개월 내내' && a.aerobic === noTraining && a.frequency === once)
    return '3개월 내내 활동했다는 응답과 한 번의 저항운동 경험이 달라요. 최근 활동을 다시 확인하세요.';
  if (a.period && a.period !== '활동 없음' && inactive('aerobic') && inactive('strength'))
    return '활동 기간과 최근 3개월의 운동 경험이 서로 달라요. 최근 활동을 다시 확인하세요.';
  if (a.period === '활동 없음' && ([a.aerobic,a.strength].includes(regular) ||
    ['aerobicbreak','strengthbreak'].some(id => a[id] && a[id] !== '3개월 초과'))) return '활동 없음과 최근 운동이 함께 있어요. 최근 활동을 다시 확인하세요.';
  if (a.resistance && ['밴드','덤벨','기구'].includes(a.resistance) && a.tools && !a.tools.includes(a.resistance))
    return '목표에서 정한 저항 도구가 사용 가능한 장비에 없어요. 도구나 목표를 다시 확인하세요.';
  return '';
}

export function carrySchedule(i: Interests, a: Answers): Interests {
  return {
    ...i,
    days:a.days ? a.days.split(' · ') : i.days,
    place:a.place || i.place,
    minutes:a.minutes && /^[1-9]\d{0,2}$/.test(a.minutes) ? a.minutes+'분' : i.minutes,
  };
}

// Changing one activity must never transfer its response or a prior medical
// evaluation to a different load, method or point in time.
export function dependent(key: string, edited: string) {
  if (key === 'limit') return edited === 'task' || edited === 'goal';
  if (key.endsWith('why')) return [key.slice(0,-3),key.slice(0,-3)+'break'].includes(edited);
  if (key === 'walkRecovery') return ['aerobic','walkLast','route','walkDays','walkTime','talk','commute'].includes(edited);
  if (key === 'daily') return edited === 'strength';
  if (!key.startsWith('move.')) return false;
  if (['strength','liftLast','frequency','liftDays'].includes(edited)) return true;
  const prefix = key.slice(0,key.lastIndexOf('.')+1);
  return edited.startsWith(prefix) && ['method','kg','pin','sets','reps','rest'].includes(edited.slice(prefix.length));
}

export function revise(a: Answers, q: Prompt, value: string, i: Interests): Answers {
  if (a[q.id] === value) return a;
  const next: Answers = { ...a, [q.id]:value };
  if (q.id === 'goal') for (const key of ['area','resistance','task','limit','keep','sustain','secondary']) delete next[key];
  if (q.id === 'liftLast') for (const key of ['frequency','moves']) delete next[key];
  if (q.id === 'route') for (const key of ['walkDays','walkTime','talk','commute','walkRecovery']) delete next[key];
  if (q.id === 'walkLast' || q.id === 'aerobic') for (const key of ['route','walkDays','walkTime','talk','commute','walkRecovery']) delete next[key];
  if (q.id === 'strength') for (const key of ['liftLast','frequency','moves','daily','familiar']) delete next[key];
  if (q.id.endsWith('.method')) for (const key of Object.keys(next))
    if (key !== q.id && key.startsWith(q.id.slice(0,-6))) delete next[key];
  if (q.id === 'minutes' || q.id === 'days') delete next.inclusive;
  if (q.id === 'tools' || q.id === 'place') delete next.surface;
  for (const key of Object.keys(next)) {
    if (dependent(key,q.id) && (!key.startsWith('move.') || /\.(effort|recovery)$/.test(key))) delete next[key];
  }
  const active = new Set(prompts(next,i).flat().map(p => p.id));
  for (const key of Object.keys(next)) if (!active.has(key)) delete next[key];
  return next;
}
