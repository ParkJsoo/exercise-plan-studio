import { PageActions, Button, Choices, FieldError, ValidatedInput } from '../components/Controls';
import { metricName } from './bodyMeasurement';
import { useLayoutEffect, useRef, useState } from 'react';
import type { BodyMeasurement } from './bodyRows';
import { screen, topics, type Interests } from './intent';
import { dependent, goalOptions, prompts, revise, sections, valid,
  type Prompt, type Signal } from './intake';
import './intake.css';
import { emptySettings } from './week';

import { readiness, type State } from './intakeState';

function Field({ q, value = '', update }: { q: Prompt; value?: string; update: (value:string) => void }) {
  function toggle(item: string) {
    if (!q.multiple || item === '해당 없음') return update(item);
    const items = value.split(' · ');
    update(q.choices.filter(c => c !== '해당 없음' && (c === item ? !items.includes(c) : items.includes(c))).join(' · '));
  }
  const error = value==='잘 모르겠어요' ? '이 항목을 확인해야 다음 단계로 넘어갈 수 있어요.' : '';
  const errorId = 'answer-'+q.id;
  return <fieldset data-field={q.id} aria-describedby={error ? errorId : undefined}>
    <legend>{q.title}</legend>
    {q.unit ? <div className="quantity">
      <ValidatedInput inputMode={q.unit === 'kg' ? 'decimal' : 'numeric'} aria-label={q.title}
        value={value} unit={q.unit} onChange={e => update(e.target.value)}
        error={value && !valid(q,value) ? (q.unit === '일' ? '1~7일' :
          q.unit === 'kg' ? '양수, 정수 세 자리와 소수 두 자리 이내' : '1~999 사이 정수')+'로 입력하세요.' : ''}/>
    </div> : <Choices>{q.choices.map(choice => <Button key={choice}
      aria-pressed={q.multiple ? value.split(' · ').includes(choice) : value === choice} onClick={() => toggle(choice)}>{choice}</Button>)}</Choices>}
    <FieldError id={errorId}>{error}</FieldError>
  </fieldset>;
}

const hints = [
  '검사일의 수치로 근력이나 운동량을 정할 수 없어요. 어떤 변화를 원하는지 먼저 정해요.',
  '지금 또는 방금 있었던 일만 답하세요.',
  '본인이 걷거나 운동하는 도중 또는 직후, 쉬면 나아진 일도 포함해요.',
  '검사일의 측정값과 현재 상태를 구분해요. 약 이름이나 진료 기록은 필요 없어요.',
  '쉬었다 다시 시작하는 경우와 미경험을 구분해요. 통근도 포함하세요.',
  '가장 최근에 실제로 해 본 방법과 회복을 확인해요. 지금 따라 하거나 시험하지 마세요.',
  '쓸 수 있는 시간과 장비를 확인해요. 여러 개를 쓸 수 있으면 모두 고르세요.',
];

type Props = {
  plan: () => void;
  report: BodyMeasurement; interests: Interests; state: State; set: (next:State) => void;
  flag: (s:Signal) => void;
  back: () => void; edit: () => void;
};

export function Intake({ plan, report, interests, state, set, flag, back, edit }: Props) {
  const { answers:a, step, corrections } = state;
  const { groups, gaps, missing, problem, ready, review } = readiness(report,interests,state);
  const [editing, setEditing] = useState(false);
  useLayoutEffect(() => setEditing(false), [corrections.length]);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }, [step,ready]);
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
  return <section className="summary intake" aria-label="운동 전 상담">
    <div className="section-heading">
      <h2 tabIndex={-1} ref={heading}>{title}
        {!gaps.length && !review && <small>{step+1} / {groups.length}</small>}
      </h2>
      {!gaps.length && !review && <Button variant="quiet" onClick={() => go(groups.length)}>답변 보기</Button>}
    </div>
    {gaps.length ? <>
      <p role="alert">{gaps.join(' · ')}</p>
      <PageActions><Button onClick={back}>이전</Button>
        <Button variant="primary" onClick={edit}>결과지 입력 수정</Button></PageActions>
    </> : <>
      {(step === 0 || review) && <>
        <div className="report-line">{report.values.filter(r => r.metric !== 'height').map(r =>
          <span key={r.metric}>{metricName(r.metric)} <b>{r.value} {r.unit}</b></span>)}
          <Button variant="quiet" onClick={edit}>결과지 입력 수정</Button>
        </div>
        {context.length > 0 && <div className="context"><strong>앞서 선택한 내용</strong>{context.join(' · ')}
          <Button onClick={back}>관심사·여건 수정</Button></div>}
      </>}
      {review ? <>
        {ready ? <div className="ready" role="status"><b>첫 주 운동을 의논할 정보가 모였어요.</b>
          <p>필수 응답과 결과지 세 값을 확인했어요. 운동 허가나 체력 검사가 아니에요. 외부 전문가 검증 전인 내부 시제품이에요.</p>
          {a.surface === '불안정·미확인' && <p>안정성을 확인하지 못한 도구는 제외하세요.</p>}
          {a.familiar === '시범이 필요해요' && <p>동작을 이해하기 어려우면 대면 시범을 먼저 요청하세요.</p>}
        </div> :
          <p>{first >= 0 ? '아직 답하지 않은 항목이 있어요.' : '검사 당시의 값과 본인이 답한 내용을 구분해 확인하세요.'}</p>}
        {problem && <p role="alert">{problem}</p>}
        {corrections.map(({reason},n) => <p key={n}>재확인 {n+1} · {reason}</p>)}
        {groups.map((group,n) => group.length > 0 && <div className="recap" key={n}>
          <div><h3>{sections[n]}</h3><Button onClick={() => go(n)}>{sections[n]} 수정</Button></div>
          {group.map(q => <div key={q.id}><span>{q.title}</span>
            {valid(q,a[q.id]) ? <b>{a[q.id]}{q.unit}</b> : <b className="pending">미확인</b>}</div>)}
        </div>)}
        <PageActions>
          <Button onClick={()=>go(groups.length-1)}>이전</Button>
          {ready ? <Button variant="primary" onClick={()=>{set({...state,settings:{...(state.settings??emptySettings()),checked:false}});plan();}}>첫 주 후보 확인하기</Button> :
            <Button variant="primary" disabled={first >= 0 || !!problem}
              onClick={() => set({...state,agreed:report.revision})}>이 내용으로 확인</Button>}
        </PageActions>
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
        {step === 6 && context.length > 0 && <p>앞서 선택 · {context.join(' · ')} <Button onClick={back}>앞선 선택 수정</Button></p>}
        {page.map(q => <Field key={q.id} q={q} value={a[q.id]} update={value => update(q,value)} />)}
        {problem && <p role="alert">{problem}</p>}
        {a.inclusive === '시간 다시 정하기' && step === 6 && <p>시간을 수정한 뒤 준비부터 정리까지 포함했는지 확인하세요.</p>}
        <PageActions>
          <Button onClick={()=>{
            if (editing) return go(groups.length);
            if (step===0) return back();
            set({...state,step:step-1});
          }}>이전</Button>
          <Button variant="primary" disabled={!!missing[step].length} onClick={() => set({...state,step:next})}>
            {next === groups.length ? '답변 확인' : '다음'}</Button>
        </PageActions>
      </>}
    </>}
  </section>;
}
