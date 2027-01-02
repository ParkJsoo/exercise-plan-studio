import type { BodyMeasurement } from './bodyRows';
import { carrySchedule, weekdays, type Answers } from './intake';
import type { Interests } from './intent';

export const chair = '의자 일어나기', wall = '벽 밀기', squat = '스쿼트', press = '레그프레스';
export const walk = '평지 걷기';
export const techniques = {
  [chair]: ['손 없이 천천히 앉기','같은 높이의 바퀴 없는 고정 의자에서 양발을 바닥에 두고 손을 짚지 않아요. 상체를 살짝 기울여 일어나 천천히 앉아요.','힘이 들면 같은 의자에서 횟수를 줄여요. 손을 짚어야 한다면 이유와 지지 방법부터 다시 확인하세요.'],
  [wall]: ['두 손 대고 팔 굽혔다 펴기','발과 벽의 거리를 평소와 같게 두고 가슴 높이에 양손을 대요. 몸을 곧게 두고 팔꿈치를 굽혔다 펴요.','힘이 들면 같은 거리에서 횟수를 줄여요. 더 가까이 서려면 새 거리를 먼저 확인하세요.'],
  [squat]: ['맨몸 양발','손 지지 없이 양발과 뒤꿈치를 바닥에 두고 엉덩이를 뒤로 보내요. 무릎을 굽혀 익숙한 깊이까지만 내렸다 일어서요.','익숙한 깊이를 유지하기 어렵다면 일찍 마쳐요. 지지나 깊이를 바꾸면 다시 확인하세요.'],
  [press]: ['앉아서 핀 방식 · 양발 동시','같은 기구와 좌석·핀·발 위치에서 등과 골반을 받쳐요. 뒤꿈치를 붙이고 양발로 밀어 무릎을 잠그기 전에 천천히 돌아와요.','부담되면 횟수를 줄이고 마쳐요. 다른 기구나 설정으로 무게를 옮기지 마세요.'],
};
export type Move = keyof typeof techniques;
export const moves = Object.keys(techniques) as Move[];
export type IntakeData = {
  report: BodyMeasurement; interests: Interests; answers: Answers; agreed?:number;
  evaluated: string[]; blocked:boolean;
};
// Only keep the user's selections. Every revision gets a fresh set of options.
export type Settings = {
  lifts: Move[]; walkDays:string[]; commute:string[]; noCommute?:boolean; liftDays:string[];
  caps:Record<string,number>; picks:Record<string,string>;
  confirmedMinutes?:number; checked?:boolean; warm?:number; cool?:number; work?:number; rest?:number; transfer?:number; exit?:number;
  extra?:number; easy?:number; end?:number;
};
export function emptySettings(): Settings {
  return { lifts:[], walkDays:[], commute:[], liftDays:[], caps:{}, picks:{} };
}
export type Block = { move:Move; sets:number; reps:number; kg:string|null; unit:'회'; sides:'양측 동시' };
export type Session = {
  day:string; cap:number; blocks:Block[]; type:'통근'|'걷기'|'저항';
  warm:number; work:number; rest:number; transfer:number; exit:number;
  extra:number; cool:number; moderate:number; total:number;
};
export type Volume = {move:Move; sets:number; reps:number};
export type Week = {
  sheet:string; revision:number; input: IntakeData; settings:Settings;
  sessions:Session[]; total:number; walking:number; moderate:number; volume:Volume[];
};
export const history = (a:Answers, m:string, field:string) => a['move.'+m+'.'+field];
export const once = (a:Answers) => a.frequency === '한 번';
export const maxSets = (a:Answers, m:Move) => once(a) ? 1 : Math.min(2,Number(history(a,m,'sets')));
export const schedule = (d:IntakeData) => carrySchedule(d.interests,d.answers);
export const budget = (d:IntakeData) => parseInt(schedule(d).minutes,10);

export function duration(sec:number) {
  return [sec >= 60 && Math.floor(sec/60)+'분', (sec % 60 || !sec) && sec%60+'초'].filter(Boolean).join(' ');
}

// Product limits for a small demonstrator, not physiological thresholds.
export function exclusion(a:Answers, m:string) {
  const aerobic = m === walk;
  const status = aerobic ? a.aerobic : a.strength;
  if (status !== '최근에 했어요') return status === '하다가 중단' ?
    '중단 전 분량을 가져오지 않아요. 재시작 방법과 회복을 먼저 확인하세요.' :
    '미경험이에요. 처음 하는 방법은 대면 시범과 연습을 먼저 요청하세요.';
  if ((aerobic ? a.walkLast : a.liftLast) !== '지난 7일') return '최근 일주일 수행을 확인할 수 없어요.';
  if (aerobic) {
    if (a.route !== walk || !['노래도 가능','대화만 가능'].includes(a.talk!))
      return '평지와 말하기 강도를 확인해야 해요. 강도 미상은 중강도 0분으로 세지 않아요.';
    if (a.walkRecovery !== '둘 다 평소와 같음') return '직후와 다음 날 평소처럼 회복한 기록이 필요해요.';
    if (Number(a.walkTime)<5 || Number(a.walkTime)>60) return '이 시제품은 준비·정리 포함 5~60분만 비교해요.';
    return '';
  }
  if (!moves.includes(m as Move)) return '방법과 부하를 재현할 수 없어 제외해요. 다른 도구로 환산하지 않아요.';
  if (!a.moves?.split(' · ').includes(m) || history(a,m,'method') !== techniques[m as Move][0])
    return '같은 방법·지지·양측 동시 반복을 확인해야 해요. 다른 동작으로 옮기지 않아요.';
  const tool = m === chair ? '의자' : m === wall ? '벽' : m === press ? '기구' : '';
  if (tool && !a.tools?.split(' · ').includes(tool)) return '이번 주 장비에 '+tool+'가 없어요.';
  if (a.surface === '불안정·미확인' || ((m === chair || m === wall) && a.surface !== '안정적')) return '고정 도구와 바닥의 안정성을 확인하세요.';
  if (history(a,m,'effort') !== '조금 더 가능' || history(a,m,'recovery') !== '평소처럼 회복')
    return '같은 자세로 남긴 여유와 다음 날 회복이 모두 필요해요.';
  if (Number(history(a,m,'reps'))>15 || Number(history(a,m,'sets'))>5 ||
      Number(history(a,m,'rest'))>300 || (m === press && Number(history(a,m,'pin'))>150))
    return '최근 수행 수치가 시제품 비교 범위를 벗어나요. 단위를 확인하고 현장 지도를 요청하세요.';
  return '';
}

export function priority(a:Answers) {
  if (a.goal === '근비대') return a.area === '상체' ? wall : '하체';
  if (a.task === '의자에서 일어나기' || a.keep === '일어나기 횟수') return chair;
  return '';
}

export function ordered(a:Answers, s:Settings) {
  return moves.filter(m => s.lifts.includes(m)).sort((x,y) =>
    priority(a) === wall ? Number(y===wall)-Number(x===wall) : Number(x===wall)-Number(y===wall));
}
export const code = (blocks:Block[]) => blocks.map(b => b.move+b.sets).join('/');
export function combinations(d:IntakeData, s:Settings, day:string):Session[] {
  const a = d.answers;
  const selected = ordered(a,s);
  let groups:Block[][] = [[]];
  for (const m of selected) {
    const block = { move:m, kg:m===press ? history(a,m,'pin')! : null, unit:'회', sides:'양측 동시',
      reps:Number(history(a,m,'reps')) } as const;
    groups = groups.flatMap(g => [g,...Array.from({length:maxSets(a,m)},(_,i) => [...g,{...block,sets:i+1}])]);
  }
  const cap = (s.caps[day] ?? budget(d))*60;
  const options:Session[] = [];
  for (const blocks of groups.filter(g => g.length)) {
    const n = blocks.reduce((v,b) => v+b.sets,0);
    const warm = s.warm!*60, cool = s.cool!*60, work = s.work!*n;
    const rest = n>1 ? s.rest!*(n-1) : 0;
    const transfer = blocks.length>1 ? s.transfer! : 0;
    const exit = s.exit!;
    const base = warm+cool+work+rest+transfer+exit;
    if (!(base<=cap)) continue;
    const extra = base+s.extra!*60<=cap ? s.extra!*60 : 0;
    options.push({day,cap,blocks,type:'저항',warm,work,rest,transfer,exit,extra,cool,moderate:0,total:base+extra});
  }
  return options.sort((x,y) => y.blocks.length-x.blocks.length || y.work-x.work ||
    selected.indexOf(x.blocks[0].move)-selected.indexOf(y.blocks[0].move) || y.blocks[0].sets-x.blocks[0].sets);
}

export function propose(d:IntakeData, s:Settings):Week | null {
  const a = d.answers, sessions:Session[] = [];
  for (const day of weekdays) {
    if (s.liftDays.includes(day)) {
      const option = combinations(d,s,day).find(o => code(o.blocks) === s.picks[day]);
      if (!option) return null;
      sessions.push(option);
    }
    if (s.walkDays.includes(day)) {
      const total = Number(a.walkTime)*60, warm = s.easy!*60, cool = s.end!*60;
      const work = total-warm-cool;
      const moderate = a.talk==='대화만 가능' && a.intensity==='중강도 이내 · 여유 있게' ? work : 0;
      sessions.push({day,cap:total,blocks:[],type:s.commute.includes(day)?'통근':'걷기',
        warm,work,rest:0,transfer:0,exit:0,extra:0,cool,moderate,total});
    }
  }
  const volume = moves.map<Volume>(move => {
    const blocks = sessions.flatMap(x => x.blocks).filter(b => b.move===move);
    return {move,sets:blocks.reduce((v,b) => v+b.sets,0),reps:blocks.reduce((v,b) => v+b.sets*b.reps,0)};
  }).filter(v => v.sets);
  return {sheet:d.report.sheet,revision:d.report.revision,input:d,settings:s,sessions,volume,
    total:sessions.reduce((v,x) => v+x.total,0),
    walking:sessions.reduce((v,x) => v+(x.type==='저항'?0:x.total),0),
    moderate:sessions.reduce((v,x) => v+x.moderate,0)};
}
