import { useId, useState } from 'react';
import {
  addDays, confirmedRecentSessions, confirmedTraining, daysBetween, executionSets, GOAL_LABELS, sessionMinutes,
  sessionTimingReady, totals, validDate, type Member, type Plan, type Session,
} from './model';
import { normalizedExerciseName } from './sessionEquipment';
import { secondsLabel } from './sideDose';
import { unresolved } from './tools';
import { validWeekdays } from './weekdays';
import './periodComparison.css';

type Props = {member:Member; plan:Plan; onSelect:(session:Session)=>void};

// Compare the order and actual prescriptions. Dates and row IDs differ across
// weeks even when the same session was copied without changing its exercises.
function composition(sessions:Session[]) {
  return JSON.stringify(sessions.map(s => [s.placeId, s.exercises.map(ex => [
    ex.cardId, ex.orderId, ex.name, ex.kind, ex.purpose, ex.equipment, ex.tools,
    ex.allocation?.primary, ex.allocation?.support, ex.allocation?.other, ex.allocation?.conditions?.grip,
    ex.sideDose, ex.sets, ex.reps, ex.minutes, ex.restSeconds, ex.blockMinutes,
    ex.intensity, ex.load, ex.instructions, ex.adjustment,
  ])]));
}

function duration(minutes:number) {
  const decimal = Number(minutes.toFixed(2));
  if (Math.abs(minutes - decimal) < 1e-9 && (minutes === 0 || decimal > 0)) return decimal + '분';
  const seconds = minutes * 60;
  const nearest = Math.round(seconds);
  return nearest > 0 && Math.abs(seconds - nearest) < 1e-5
    ? secondsLabel(nearest) : '약 ' + secondsLabel(Math.ceil(seconds));
}

function difference(value:number, prior?:number) {
  if (prior === undefined) return '';
  const delta = Number((value - prior).toFixed(9));
  return delta === 0 ? ' 유지' : delta > 0 ? ' 증가' : ' 감소';
}

function weeklyBasis(member:Member, plan:Plan) {
  if (member.rehab || member.goal === 'rehab' || plan.goal === 'rehab') return;
  const limit = member.minutes != null && Number.isFinite(member.minutes) && member.minutes > 0 ? member.minutes : null;
  const preferred = member.preferredMinutes;
  return {
    recent: confirmedRecentSessions(member),
    limit,
    preferred: limit != null && preferred != null && preferred >= 1 && preferred <= limit ? preferred : null,
  };
}
type Basis = NonNullable<ReturnType<typeof weeklyBasis>>;

function Frequency({member, recent, count}: {member:Member; recent?:number; count:number}) {
  const { daysPerWeek:cap, preferredDaysPerWeek:wanted, availableWeekdays } = member;
  const validCap = cap != null && Number.isInteger(cap) && cap >= 1 && cap <= 7;
  const days = validWeekdays(availableWeekdays) ? availableWeekdays.length : undefined;
  return <div className="period-frequency">
    <span>{recent != null ? '최근 7일 '+recent+'회' : '최근 7일 미확인'} · {wanted == null ? '희망 미지정' : '희망 '+wanted+'회'} · {validCap ? '가능 '+cap+'회' : '가능 횟수 확인 필요'}
      {days != null && ' · 가능 요일 '+days+'일'}</span>
    {recent != null && count !== recent && <strong>최근보다 {Math.abs(count-recent)}회 {count > recent ? '많음' : '적음'}</strong>}
    {validCap && count > cap && <strong className="period-over">주당 상한 {count-cap}회 초과</strong>}
  </div>;
}

type Movement = {
  name:string; positions:number[]; sets:number; first:string; previous?:string;
};

// Follow each movement across intervening sessions and empty weeks. Two entries
// in one session count once for frequency but both contribute their sets.
function movements(sessions:Session[], offset:number, lastDates:Map<string,string>) {
  const rows = new Map<string,Movement>();
  for (const [index,session] of sessions.entries()) {
    const position = offset+index+1;
    for (const ex of session.exercises) {
      if (ex.kind !== 'resistance' || unresolved(ex.name)) continue;
      const name = normalizedExerciseName(ex.name);
      const row:Movement = rows.get(name) ?? {name, positions:[], sets:0, first:session.date, previous:lastDates.get(name)};
      if (row.positions.at(-1) !== position) row.positions.push(position);
      row.sets += executionSets(ex) ?? 0;
      rows.set(name,row);
      lastDates.set(name,session.date);
    }
  }
  return [...rows.values()].sort((a,b) => b.positions.length-a.positions.length || b.sets-a.sets);
}

function Movements({rows, count, ready}: {rows:Movement[]; count:number; ready:boolean}) {
  const [expanded, setExpanded] = useState(false);
  if (!rows.length) return null;
  return <div className="period-movements">
    <strong>저항운동별 배치</strong> · 동작명 기준
    {(expanded ? rows : rows.slice(0,3)).map(row => <div key={row.name} className="period-movement">
      <span>{row.name} · {count}회 중 {row.positions.length}회{ready && ' · '+row.sets+'세트'}
        {row.positions.length < count && ' ('+row.positions.join('·')+'회차)'}</span>
      {row.previous && <span className="period-week-gap">이전 배치 {row.previous} → {row.first} · 날짜 간격 {daysBetween(row.previous,row.first)}일</span>}
    </div>)}
    {rows.length > 3 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? '동작 목록 접기' : '나머지 '+(rows.length-3)+'개 동작 보기'}
    </button>}
  </div>;
}

function goalFocus(member:Member, goal:Plan['goal'], sessions:Session[], rows:Movement[]) {
  if (member.goal !== goal) return '회원 목표가 바뀌었습니다. 현재 계획과 다시 대조하세요.';
  const resistance = sessions.flatMap(s => s.exercises.filter(ex => ex.kind === 'resistance'));
  if (goal === 'strength' || goal === 'hypertrophy') {
    if (!resistance.length) return '저항운동이 없습니다. 계획 목표와 대조하세요.';
    if (resistance.some(ex => unresolved(ex.name))) return '저항운동 이름을 확인한 뒤 배치를 비교하세요.';
    const profile = member.trainingProfile;
    if (rows.length === 1 && rows[0].positions.length > 1 && profile?.familiarOnly &&
        profile.familiarResistanceIds.length === 1 && confirmedTraining(member) &&
        resistance.every(ex => ex.cardId === profile.familiarResistanceIds[0]))
      return '확인한 저항운동 한 가지만 사용합니다. 반복 횟수와 회차 간격을 확인하세요.';
    if (goal === 'strength') {
      const repeated = rows.filter(r => r.positions.length > 1);
      return repeated.length ? '여러 회차에 반복한 동작 '+repeated.length+'개 · 같은 동작의 실행량을 비교하세요.' :
        '저항운동 '+rows.length+'개를 각각 한 회차에 배치했습니다.';
    }
    if (resistance.some(ex => unresolved(ex.purpose))) return '운동 목적을 확인한 뒤 동작 분산을 비교하세요.';
    const purposes = new Map<string,Set<string>>();
    for (const ex of resistance) {
      const purpose = ex.purpose.trim();
      purposes.set(purpose, (purposes.get(purpose) ?? new Set<string>()).add(normalizedExerciseName(ex.name)));
    }
    const [purpose,names] = [...purposes].sort((a,b) => b[1].size-a[1].size)[0];
    return names.size > 1 ? purpose+'에 '+names.size+'개 동작을 배치했습니다. 동작별 세트 배분을 확인하세요.' :
      '목적별로 한 동작씩 배치했습니다. 각 동작의 주간 세트를 확인하세요.';
  }
  const focus = goal === 'fitness' ? 'resistance' : 'aerobic';
  const label = focus === 'resistance' ? '저항운동' : '유산소';
  const included = sessions.filter(s => s.exercises.some(e => e.kind === focus));
  const mixed = included.filter(s => s.exercises.some(e => e.kind !== focus && e.kind !== 'mobility'));
  const first = mixed.filter(s => s.exercises.find(e => e.kind !== 'mobility')?.kind === focus);
  if (!mixed.length) return label+' 포함 '+included.length+'회';
  const order = first.length ? first.length+'회는 '+label+' 먼저' :
    (focus === 'resistance' ? '모두 유산소 먼저' : '모두 저항운동 먼저');
  return label+' 포함 '+included.length+'회 · 저항·유산소를 함께 하는 '+mixed.length+'회 중 '+order;
}

function elapsed(minutes:number) {
  const seconds = minutes*60;
  const nearest = Math.round(seconds);
  return nearest > 0 && Math.abs(seconds-nearest) < 1e-5 ? secondsLabel(nearest) : duration(minutes);
}

function budget(session:Session, basis:Basis) {
  if (!sessionTimingReady(session)) return '시간 확인 필요';
  const minutes = sessionMinutes(session);
  if (!Number.isFinite(minutes)) return '시간 확인 필요';
  const {limit,preferred} = basis;
  const estimate = '예상 '+elapsed(minutes);
  if (limit == null) return estimate+' · 상한 확인 필요';
  const usePreferred = preferred != null && minutes <= limit;
  const delta = Number(((usePreferred ? preferred : limit) - minutes).toFixed(9));
  return <>{estimate} · <span className={delta < 0 ? 'period-over' : undefined}>
    {usePreferred ? '희망' : '상한'} 기준 {delta === 0 ? '일치' : elapsed(Math.abs(delta))+(delta > 0 ? ' 여유' : ' 초과')}
  </span></>;
}

function Weeks({member, plan, onSelect, basis}: Props & {basis?:Basis}) {
  const id = useId();
  const sorted = [...plan.sessions].sort((a,b) => a.date.localeCompare(b.date));
  if (!validDate(plan.startDate) || !Number.isInteger(plan.weeks) || plan.weeks < 1 || plan.weeks > 8 ||
      sorted.some(s => !validDate(s.date) || daysBetween(plan.startDate,s.date) < 0 ||
        daysBetween(plan.startDate,s.date) >= plan.weeks * 7)) {
    return <div>주차 비교 대기 · 계획 기간과 각 회차의 날짜를 확인하세요.</div>;
  }
  const lastDates = new Map<string,string>();
  const weeks = Array.from({length:plan.weeks}, (_,index) => {
    const start = addDays(plan.startDate, 7 * index);
    const sessions = sorted.filter(s => Math.floor(daysBetween(plan.startDate,s.date)/7) === index);
    const offset = sorted.indexOf(sessions[0]);
    const ready = sessions.every(s => sessionTimingReady(s, member.rehab));
    return {
      start, sessions, offset, sum:ready ? totals(sessions) : undefined,
      rows:basis ? movements(sessions,offset,lastDates) : [],
      composition:ready && sessions.every(s => s.exercises.every(e =>
        ![e.name,e.purpose,e.equipment,e.intensity,e.load,e.instructions,e.adjustment].some(unresolved)))
        ? composition(sessions) : undefined,
      dates:sessions.map(s => daysBetween(start,s.date)).join(','),
    };
  });
  return weeks.map(({start,sessions,offset,sum,composition,dates,rows},i) => {
    const previous = weeks[i-1];
    const first = sessions[0];
    const last = sorted[offset-1];
    const days = new Set(sessions.map(s => s.date)).size;
    return <div key={i} className="period-week">
      <div className="period-week-title">
        <strong>{i+1}주차</strong>
        <span>{start} ~ {addDays(start,6)}</span>
        <b>{days}일 · {sessions.length}회{difference(sessions.length,previous?.sessions.length)}</b>
      </div>
      {basis && <Frequency member={member} recent={basis.recent} count={sessions.length} />}
      {sessions.length === 0 ? <div>계획된 운동 없음</div> : <>
        {sum ? <div className="period-week-dose">
          <span>저항 {sum.sets}세트{difference(sum.sets,previous?.sum?.sets)}</span>
          <span>유산소 {duration(sum.aerobicMinutes)}{difference(sum.aerobicMinutes,previous?.sum?.aerobicMinutes)}</span>
        </div> : <div>실행량·휴식 또는 지시 확인 후 합계 비교</div>}
        {previous && <div>
          {!composition || !previous.composition ? '운동 구성 비교 대기' : composition === previous.composition ? '운동 구성 유지' : '운동 구성 변경'}
          {dates !== previous.dates && ' · 운동일 변경'}
        </div>}
        {last && <div className="period-week-gap">
          {last.date} → {first.date} · 날짜 간격 {daysBetween(last.date,first.date)}일
        </div>}
        {basis && <div className="period-goal"><strong>{GOAL_LABELS[plan.goal]}</strong> · {goalFocus(member,plan.goal,sessions,rows)}</div>}
        <div className="period-week-links">
          {sessions.map((session,index) => <button key={session.id} type="button"
            aria-label={session.date+' · '+(offset+index+1)+'회차 · '+(session.title || '운동')+' 열기'}
            aria-describedby={basis ? id+'-'+(offset+index) : undefined}
            onClick={() => onSelect(session)}>
            {offset+index+1}회차 · {session.date.slice(5)} ({'일월화수목금토'[new Date(session.date+'T00:00:00Z').getUTCDay()]})
            {basis && <span className="period-budget" id={id+'-'+(offset+index)}>{budget(session,basis)}</span>}
          </button>)}
        </div>
        {basis && <Movements rows={rows} count={sessions.length} ready={!!sum} />}
      </>}
    </div>;
  });
}

export function PeriodComparison(props: Props) {
  const {plan} = props;
  const basis = weeklyBasis(props.member, plan);
  return <details className="period-comparison">
    <summary>주차별 구성 비교 · {plan.weeks}주</summary>
    <div className="period-comparison-note">
      계획 시작일부터 7일씩 나눠 직전 주와 비교합니다. 날짜 간격은 앞 회차와의 날짜 차이입니다. 회차를 눌러 수정하세요.
      {basis && <div>
        {basis.recent != null && '최근 7일 기준일 '+props.member.recentWeekEnd+' · '}
        회당 {basis.preferred != null && '희망 '+duration(basis.preferred)+' · '}상한 {basis.limit == null ? '확인 필요' : duration(basis.limit)}
        <br/>예상 시간은 휴식·전환을 포함합니다. 여유 시간을 채우려고 분량을 늘릴 필요는 없습니다.
      </div>}
    </div>
    <Weeks {...props} basis={basis}/>
    <div className="period-comparison-review">
      <strong>다음 확인일 · {validDate(plan.checkpoint) ? plan.checkpoint : '입력 필요'}</strong>
      <div>{unresolved(plan.progression) ? '진행 조건을 확인하세요.' : plan.progression}</div>
      {props.member.rehab && props.member.rehab.progression !== plan.progression &&
        <strong>담당자가 확인한 진행 조건과 다릅니다. 기간 목표에서 대조하세요.</strong>}
      <div>실제 수행과 회복 상태에 따라 유지·조정 여부를 다시 확인하세요.</div>
    </div>
  </details>;
}
