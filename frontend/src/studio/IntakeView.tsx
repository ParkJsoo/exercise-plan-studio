import { useLayoutEffect, useRef, useState } from 'react';
import type { BodyMeasurement } from './bodyRows';
import type { Comparison } from './Adjustment';
import { metricName, type Metric } from './bodyMeasurement';
import { screen, topics, type Interests } from './intent';
import { conflict, dependent, goalOptions, prompts, reportGaps, revise, sections, valid,
  type Answers, type Correction, type Prompt, type Signal } from './intake';
import './intake.css';
import { emptySettings, type Settings } from './week';
import { WeekView } from './WeekView';

type State = {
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

function Field({ q, value = '', update }: { q: Prompt; value?: string; update: (value:string) => void }) {
  function toggle(item: string) {
    if (!q.multiple || item === '해당 없음') return update(item);
    const items = value.split(' · ');
    update(q.choices.filter(c => c !== '해당 없음' && (c === item ? !items.includes(c) : items.includes(c))).join(' · '));
  }
  return <fieldset data-field={q.id}>
    <legend>{q.title}</legend>
    {q.unit ? <label className="quantity">
      <input inputMode={q.unit === 'kg' ? 'decimal' : 'numeric'} autoComplete="off" aria-label={q.title}
        value={value} onChange={e => update(e.target.value)} />{q.unit}
      {value && !valid(q,value) && <small role="alert">{q.unit === '일' ? '1~7일' :
        q.unit === 'kg' ? '양수, 정수 세 자리와 소수 두 자리 이내' : '1~999 사이 정수'}로 입력하세요.</small>}
    </label> : <div className="options">{q.choices.map(choice => <button key={choice}
      aria-pressed={q.multiple ? value.split(' · ').includes(choice) : value === choice} onClick={() => toggle(choice)}>{choice}</button>)}</div>}
  </fieldset>;
}

const hints = [
  '검사일의 수치로 근력이나 운동량을 정할 수 없어요. 어떤 변화를 원하는지 먼저 정해요.',
  '지금 또는 방금 있었던 일만 답하세요. 응급 상황이면 설문을 멈추고 즉시 119에 연락하세요.',
  '본인이 걷거나 운동하는 도중 또는 직후, 쉬면 나아진 일도 포함해요.',
  '검사일의 측정값과 현재 상태를 구분해요. 약 이름이나 진료 기록은 필요 없어요.',
  '쉬었다 다시 시작하는 경우와 미경험을 구분해요. 통근도 포함하세요.',
  '가장 최근에 실제로 해 본 방법과 회복을 확인해요. 지금 따라 하거나 시험하지 마세요.',
  '쓸 수 있는 시간과 장비를 확인해요. 여러 개를 쓸 수 있으면 모두 고르세요.',
];

type Props = {
  recheck:(ids:(Metric|'date')[])=>void;
  report: BodyMeasurement; interests: Interests; state: State; set: (next:State) => void;
  stop:React.RefObject<(()=>void)|null>; blocked:boolean; flag: (s:Signal) => void;
  back: () => void; edit: () => void; finish: () => void;
};

export function Intake({ recheck, stop, blocked, report, interests, state, set, flag, back, edit, finish }: Props) {
  const { answers:a, step, agreed, corrections } = state;
  const groups = prompts(a,interests, corrections.flatMap(c => c.evaluated ? [c.evaluated] : []));
  const gaps = reportGaps(report);
  const missing = groups.map(group => group.filter(q => !valid(q,a[q.id])));
  const problem = conflict(a) || (a.goal === '근비대' && interests.topics.includes(topics.thigh) &&
    a.area && a.area !== '허벅지' ? '허벅지 관심사와 고른 부위가 달라요. 관심사나 목표를 다시 확인하세요.' : '');
  const ready = !blocked && !gaps.length && !problem && !missing.flat().length && agreed === report.revision;
  const review = step === groups.length;
  const [baseline,remember]=useState<Comparison>();
  useLayoutEffect(()=>{if(blocked) remember(undefined);},[blocked]);
  const [planning, plan] = useState(false);
  const [editing, setEditing] = useState(false);
  useLayoutEffect(() => setEditing(false), [corrections.length]);
  useLayoutEffect(()=>{ if (!ready) plan(false); },[ready]);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }, [step,ready,planning]);
  const context = [...interests.topics.filter(t => t !== topics.exercise),interests.days.join('·'),interests.place,interests.minutes].filter(Boolean);
  function update(q: Prompt, value: string) {
    const level = q.unit ? screen(value) : q.risk?.[value];
    if (level) {
      // Never restore a superseded normal answer after evaluating a new concern.
      set({ ...state, answers:revise(a,q,'',interests), agreed:undefined });
      flag({level, field:q.id, step, reason:sections[step]+' · '+q.title+(q.unit ? ' · 숫자 외 표현' : ' · '+value)});
      return;
    }
    const answers = revise(a,q,value,interests);
    if (answers === a) return;
    const active = new Set(prompts(answers,interests).flat().map(p => p.id));
    const retained = corrections.map(c => c.evaluated && (!active.has(c.evaluated) || dependent(c.evaluated,q.id))
      ? {reason:c.reason} : c);
    let settings=state.settings;
    if (settings) {
      const empty=emptySettings();
      if (step===4 || step===5) {
        const walkEdit=/^(aerobic|route|walk|talk|commute)/.test(q.id);
        settings=walkEdit ? {...settings,walkDays:[],commute:[],noCommute:false,easy:undefined,end:undefined,confirmedMinutes:undefined} :
          {...empty,walkDays:settings.walkDays,commute:settings.commute,noCommute:settings.noCommute,easy:settings.easy,end:settings.end,confirmedMinutes:settings.confirmedMinutes};
      }
      if (step===6 && ['tools','surface','place'].includes(q.id)) settings={...settings,lifts:[],liftDays:[]};
      if (q.id==='minutes'||q.id==='days') settings={...settings,caps:{},liftDays:[]};
      if (q.id==='intensity') settings={...settings,confirmedMinutes:undefined};
      settings={...settings,checked:false,picks:{}};
    }
    set({ ...state, answers, settings, corrections:retained, agreed:undefined });
  }
  function go(index: number) {
    setEditing(true);
    set({ ...state, step:index, agreed:undefined });
  }
  const target = missing.findIndex((items,n) => items.length && n > step);
  const first = missing.findIndex(items => items.length);
  const next = editing || target === -1 ? groups.length : target;
  const page = groups[step] ?? [];
  const selected = goalOptions(interests);
  const title = gaps.length ? '결과지 확인 필요' : ready ? '다음 단계 준비 완료' :
    review ? '답변을 대조해 주세요' : sections[step];
  if (planning && ready) return <WeekView {...{stop,flag,recheck,baseline,remember}}
    d={{report,interests,answers:a,agreed,blocked,evaluated:corrections.flatMap(c=>c.evaluated?[c.evaluated]:[])}}
    s={state.settings??emptySettings()} save={settings=>set({...state,settings})}
    back={()=>{set({...state,agreed:undefined,settings:{...(state.settings??emptySettings()),checked:false}});plan(false);}} finish={finish}/>;
  return <section className="summary intake" aria-label="운동 전 상담">
    <div className="location">본인 응답 · {report.measuredOn} 검사
      <span>{!gaps.length && !review ? (step+1)+' / '+groups.length : ''}</span></div>
    <h2 tabIndex={-1} ref={heading}>{title}</h2>
    {gaps.length ? <>
      <p role="alert">{gaps.join(' · ')}</p>
      <p>운동 상담에는 검사일과 체중·골격근량·체지방량·체지방률 네 값이 필요해요. 원본에서 소수점과 단위를 확인하세요.</p>
    </> : <>
      {(step === 0 || review) && <>
        <div className="report-line">{report.values.filter(r => r.metric !== 'height').map(r =>
          <span key={r.metric}>{metricName(r.metric)} <b>{r.value} {r.unit}</b></span>)}</div>
        {context.length > 0 && <div className="context"><strong>앞서 선택한 내용</strong>{context.join(' · ')}
          <button onClick={back}>관심사·여건 수정</button></div>}
      </>}
      {review ? <>
        {ready ? <div className="ready" role="status"><b>첫 주 운동을 의논할 정보가 모였어요.</b>
          <p>필수 응답과 결과지 네 값을 확인했어요. 운동 허가나 체력 검사가 아니에요. 외부 전문가 검증 전인 내부 시제품이에요.</p>
          {a.surface === '불안정·미확인' && <p>안정성을 확인하지 못한 도구는 제외하세요.</p>}
          {a.familiar === '시범이 필요해요' && <p>동작을 이해하기 어려우면 대면 시범을 먼저 요청하세요.</p>}
          <p>증상이나 제한이 생기면 운동을 멈추고 위의 ‘증상 알리기’를 눌러 주세요.</p>
          <button className="primary" onClick={()=>{set({...state,settings:{...(state.settings??emptySettings()),checked:false}});plan(true);}}>첫 주 후보 확인하기</button></div> :
          <p>{first >= 0 ? '아직 답하지 않은 항목이 있어요.' : '검사 당시의 값과 본인이 답한 내용을 구분해 확인하세요.'}</p>}
        {problem && <p role="alert">{problem}</p>}
        {corrections.map(({reason},n) => <p key={n}>재확인 {n+1} · {reason}</p>)}
        {groups.map((group,n) => group.length > 0 && <div className="recap" key={n}>
          <div><h3>{sections[n]}</h3><button onClick={() => go(n)}>{sections[n]} 수정</button></div>
          {group.map(q => <div key={q.id}><span>{q.title}</span>
            {valid(q,a[q.id]) ? <b>{a[q.id]}{q.unit}</b> : <b className="pending">미확인</b>}</div>)}
        </div>)}
        {!ready && <button className="primary" disabled={first >= 0 || !!problem}
          onClick={() => set({...state,agreed:report.revision})}>이 내용으로 확인</button>}
      </> : <>
        <p>{hints[step]}</p>
        {step === 2 && corrections.some(c => c.reason.startsWith('과거 본인 증상')) &&
          <div className="context">평가와 재개 범위를 확인한 아래 경험만 제외하고, 다른 경험과 평가 이후에 대해 답하세요.
            {corrections.filter(c => c.reason.startsWith('과거 본인 증상')).map((c,n) => <p key={n}>{c.reason}</p>)}</div>}
        {step === 0 && selected.length > 1 &&
          <p>앞서 고른 관심사 중 주목표 외의 항목은 함께 고려해요. 근육량 수치와 근육 크기, 실제 수행은 구분해요.</p>}
        {step === 0 && interests.topics.includes(topics.thigh) && a.goal === '근비대' &&
          <p>허벅지를 키우고 싶다고 하셨어요. 골격근량은 전신 추정치라 하체 운동 경험과 도구를 따로 확인해요.</p>}
        {step === 0 && a.goal === '체지방 관리' &&
          <p>검사일의 체지방률만으로 감량 필요성이나 운동량을 정할 수 없어요. 이어 갈 활동과 유지할 수행을 골라 주세요.</p>}
        {step === 6 && context.length > 0 && <p>앞서 선택 · {context.join(' · ')} <button onClick={back}>앞선 선택 수정</button></p>}
        {page.map(q => <Field key={q.id} q={q} value={a[q.id]} update={value => update(q,value)} />)}
        {problem && <p role="alert">{problem}</p>}
        {missing[step].some(q => a[q.id] === '잘 모르겠어요') && <p>확실해지면 이 항목을 다시 선택하세요. 그전까지 미확인으로 남아요.</p>}
        {a.inclusive === '시간 다시 정하기' && step === 6 && <p>시간을 수정한 뒤 준비부터 정리까지 포함했는지 확인하세요.</p>}
        <div className="progress">
          <small aria-live="polite">{missing[step].length ? '미확인 '+missing[step].length+'개' : '이 항목을 모두 확인했어요.'}</small>
          <button className="primary" disabled={!!missing[step].length} onClick={() => set({...state,step:next})}>
            {next === groups.length ? '답변 대조하기' : '다음 · '+sections[next]}</button>
        </div>
        <button onClick={() => go(groups.length)}>답변과 남은 질문 보기</button>
      </>}
    </>}
    <div className="button-row">
      <button onClick={back}>설명으로 돌아가기</button><button onClick={edit}>결과지 입력 수정</button>
      <button onClick={finish}>마치고 입력 지우기</button>
    </div>
  </section>;
}
