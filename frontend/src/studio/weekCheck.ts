import { validReading } from './bodyMeasurement';
import { conflict, prompts, reportGaps, valid, weekdays } from './intake';
import { budget, code, exclusion, history, moves, once, ordered, press, schedule, walk, wall,
  type IntakeData, type Move, type Settings, type Week } from './week';

const within = (n:number|undefined,min:number,max:number) =>
  n!==undefined && Number.isInteger(n) && n>=min && n<=max;
const unique = (list:string[]) => new Set(list).size===list.length;

export function readyForWeek(d:IntakeData) {
  const {answers:a,report:r,interests:i} = d;
  return !d.blocked && d.agreed===r.revision && !reportGaps(r).length && !conflict(a) &&
    r.values.every(row => row.checked && validReading(row.metric,row.value,row.unit)) &&
    unique(r.values.map(row => row.metric)) &&
    prompts(a,i,d.evaluated).flat().every(q => valid(q,a[q.id])) &&
    !(a.goal==='근비대' && i.topics.includes('허벅지 근육 키우기') && a.area && a.area!=='허벅지') &&
    !!schedule(d).place && within(budget(d),1,999);
}

export function needsRest(d:IntakeData,s:Settings) {
  return s.lifts.length>1 || (!once(d.answers) && s.lifts.some(m => Number(history(d.answers,m,'sets'))>1));
}
export function minRest(d:IntakeData,s:Settings) {
  return Math.max(60,...s.lifts.map(m => Number(history(d.answers,m,'rest') || 0)));
}

export function missing(d:IntakeData,s:Settings) {
  const a = d.answers, days = [...s.walkDays,...s.liftDays];
  if (!readyForWeek(d)) return '결과지와 상담 응답을 다시 확인하세요.';
  if (!days.length) return '이번 주에 가능한 활동과 요일을 골라 주세요.';
  if (!unique(days) || days.some(day => !weekdays.includes(day))) return '걷기와 저항운동은 다른 날로 골라 주세요.';
  if (s.walkDays.length) {
    if (exclusion(a,walk) || s.walkDays.length>Number(a.walkDays)) return '최근에 걸은 방법과 주당 일수를 확인하세요.';
    if (!within(s.easy,2,10) || !within(s.end,2,10) || s.easy!+s.end!>=Number(a.walkTime))
      return '걷기 준비와 정리를 고르고 중간 구간을 1분 이상 남겨 주세요.';
    if (a.intensity==='중강도 이내 · 여유 있게' && a.talk==='대화만 가능' &&
        s.confirmedMinutes!==Number(a.walkTime)-s.easy!-s.end!)
      return '중강도 구간을 이전에 걸었던 시간과 대조하세요.';
    if (a.commute==='포함' && !s.commute.length && !s.noCommute) return '통근이 포함된 걷기 요일을 표시하세요.';
  }
  if ((s.noCommute && s.commute.length) || !unique(s.commute) || s.commute.some(day => a.commute!=='포함' || !s.walkDays.includes(day)))
    return '통근과 별도 걷기가 겹치는지 확인하세요.';
  if (!!s.lifts.length !== !!s.liftDays.length) return '저항 동작과 요일을 함께 선택하거나 둘 다 빼 주세요.';
  if (s.lifts.length) {
    if (!unique(s.lifts) || s.lifts.filter(m => m!==wall).length>1 || s.lifts.some(m => !moves.includes(m) || exclusion(a,m)))
      return '같은 조건으로 할 수 있는 하체 한 동작과 벽 밀기까지 비교해요.';
    if (s.liftDays.length>Math.min(2,once(a)?2:Number(a.liftDays)) ||
        s.liftDays.some(day => !schedule(d).days.includes(day) ||
          s.liftDays.includes(weekdays[weekdays.indexOf(day)+1])))
      return '저항운동은 하루 이상 띄우고, 최근 빈도 이내로 최대 이틀을 골라 주세요. 한 번 경험했다면 둘째 날은 회복 후에만 시도해요.';
    if (s.liftDays.some(day => !within(s.caps[day]??budget(d),1,budget(d)))) return '요일별 시간 상한을 확인하세요.';
    if (!within(s.warm,3,10) || !within(s.cool,2,10) || !within(s.work,60,180) ||
        !within(s.exit,s.lifts.includes(press)?15:0,180) || !within(s.extra,0,2) ||
        (needsRest(d,s) && !within(s.rest,minRest(d,s),300)) ||
        (s.lifts.length>1 && !within(s.transfer,30,180))) return '준비·세트·휴식·전환·정리 예산을 빠짐없이 골라 주세요.';
  }
  return '';
}

// Recalculate from answers, selected days and actual block counts. Never ask
// the proposer for a second copy of the expected plan or trust its subtotals.
export function verified(d:IntakeData,s:Settings,w:Week|null):w is Week {
  if (!w || !s.checked || missing(d,s) || w.input!==d || w.settings!==s ||
      w.sheet!==d.report.sheet || w.revision!==d.report.revision) return false;
  const a = d.answers;
  const days = weekdays.filter(day => s.liftDays.includes(day) || s.walkDays.includes(day));
  if (days.length!==w.sessions.length) return false;
  let seconds=0, walking=0, moderate=0;
  const totals = new Map<Move,number>();
  for (const [i,x] of w.sessions.entries()) {
    if (x.day!==days[i] || x.total>x.cap || x.total!==x.warm+x.work+x.rest+x.transfer+x.exit+x.extra+x.cool)
      return false;
    seconds+=x.total;
    if (s.walkDays.includes(x.day)) {
      const segment = (Number(a.walkTime)-s.easy!-s.end!)*60;
      const target = a.intensity==='중강도 이내 · 여유 있게' && a.talk==='대화만 가능' ? segment : 0;
      if (x.type!==(s.commute.includes(x.day)?'통근':'걷기') || x.blocks.length ||
          x.cap!==Number(a.walkTime)*60 || x.warm!==s.easy!*60 || x.cool!==s.end!*60 ||
          x.work!==segment || x.moderate!==target || [x.rest,x.transfer,x.exit,x.extra].some(t=>t!==0)) return false;
      walking+=Number(a.walkTime)*60;
      moderate+=target;
      continue;
    }
    if (x.type!=='저항' || x.cap!==(s.caps[x.day]??budget(d))*60 || !x.blocks.length ||
        code(x.blocks)!==s.picks[x.day] || x.moderate!==0) return false;
    let n=0, last=-1;
    for (const b of x.blocks) {
      const m = b.move, index=ordered(a,s).indexOf(m);
      if (index<=last || b.sides!=='양측 동시' || b.unit!=='회' ||
          b.kg!==(m===press ? history(a,m,'pin') : null) ||
          b.reps!==Number(history(a,m,'reps')) || !within(b.reps,1,15) ||
          !within(b.sets,1,once(a)?1:2) || b.sets>Number(history(a,m,'sets'))) return false;
      n+=b.sets;
      totals.set(m,(totals.get(m)??0)+b.sets);
      last=index;
    }
    if (x.warm!==s.warm!*60 || x.cool!==s.cool!*60 || x.exit!==s.exit ||
        x.work!==s.work!*n || x.transfer!==(x.blocks.length===2?s.transfer:0) ||
        x.rest!==(n===1?0:(n-1)*s.rest!) ||
        x.extra!==(x.total-x.extra+s.extra!*60<=x.cap?s.extra!*60:0)) return false;
  }
  return w.total===seconds && w.walking===walking && w.moderate===moderate &&
    w.volume.length===totals.size && unique(w.volume.map(v=>v.move)) &&
    w.volume.every(v=>totals.get(v.move)===v.sets && v.reps===v.sets*Number(history(a,v.move,'reps')));
}
