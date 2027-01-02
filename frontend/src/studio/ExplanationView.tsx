import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { catalog, type Topic } from './evidence';
import { EvidenceView } from './EvidenceView';
import { IntentReview } from './IntentReview';
import { topics, type Interests } from './intent';
import { metricName, type Metric } from './bodyMeasurement';
import { sourceText, type BodyMeasurement } from './bodyRows';
import { edition, explain, questions, type Question } from './explanation';
import './explanation.css';

import { carrySchedule, sections, weekdays as days, type Correction, type Signal } from './intake';
import { changedInterests, fresh, Intake, rescreen } from './IntakeView';

const initial = { topics: [] as string[], days: [] as string[], place: '', minutes: '' };

function InterestsForm({ value, change, expanded }: { expanded:boolean; value: Interests; change: (next: Interests) => void }) {
  function choices(key: 'topics' | 'days', items: string[]) {
    const selected = value[key];
    return items.map(item => <button key={item} aria-pressed={selected.includes(item)}
      onClick={() => change({ ...value, [key]: selected.includes(item)
        ? selected.filter(other => other !== item)
        : items.filter(other => other === item || selected.includes(other)) })}>{item}</button>);
  }
  return <details className="interests" open={expanded}>
    <summary>질문에 관심사 덧붙이기 (선택)</summary>
    <p>함께 궁금한 점이나 이미 정한 여건만 표시하세요. 운동 전 상담에서도 이 선택을 이어 써요.</p>
    <div className="options" role="group" aria-label="관심사">{choices('topics', Object.values(topics))}</div>
    <div className="options" role="group" aria-label="생각한 요일">{choices('days', days)}</div>
    <div className="options">
      <label>장소 <select value={value.place} onChange={e => change({ ...value, place: e.target.value })}>
        <option value="">미선택</option>
        {['집','아파트','야외','헬스장'].map(place => <option key={place}>{place}</option>)}
      </select></label>
      <label>한 번에 <select value={value.minutes} onChange={e => change({ ...value, minutes: e.target.value })}>
        <option value="">미선택</option>
        {Array.from(new Set(['10분','12분','15분','20분','30분','45분','60분',value.minutes]))
          .filter(Boolean).map(n => <option key={n}>{n}</option>)}
      </select></label>
    </div>
  </details>;
}

function Values({ rows }: { rows: Readonly<BodyMeasurement['values']> }) {
  return <dl className="facts">{rows.map(row => <div key={row.metric}>
    <dt>{metricName(row.metric)} <strong>{row.value} {row.unit}</strong></dt>
    <dd>{row.location} · {sourceText(row.candidate)}</dd>
  </div>)}</dl>;
}

const labels = {
  missing: '확인값 부족', conflict: '수치 상충', unit: '단위 확인 필요', precision: '표시 정밀도 확인 필요',
  unsupported: '개인별 해석은 지원 밖', single: '항목의 의미', ratio: '무게와 비율의 차이',
};

function Answer({ report, question, stop }: { report: BodyMeasurement; question: Question | Topic; stop: Props['stop'] }) {
  if (question === 'swimming' || question === 'conversion') return <article aria-label="검색 범위 확인">
    <h2>{catalog.questions[question].title}</h2>
    <EvidenceView report={report} question={question} stop={stop} />
  </article>;
  const answer = explain(report, question);
  const fixed = <>
    <h3>{labels[answer.kind]}</h3>
    <p>{answer.text.replaceAll(' kg', '\u00a0kg')}</p>
    {answer.kind === 'ratio' && <div className="calculation">
      <span>표시값으로 계산한 체지방률</span>
      <strong>{answer.calculation.formula}</strong>
      {answer.calculation.matches ?
        '결과지와 같은 자릿수로 계산하면 표시값과 일치해요.' :
        '결과지와 계산값이 달라도 각 숫자가 표시 자릿수에서 반올림됐다고 보면 가능한 범위가 겹쳐요. 원본의 비율을 그대로 유지해요.'}
    </div>}
    {answer.kind === 'single' && answer.limit && <p>{answer.limit}</p>}
    {answer.kind === 'ratio' && <p>이 계산은 숫자 사이의 관계만 보여 줘요. 측정의 정확도나 감량 필요성은 판단할 수 없어요.</p>}
    {!!answer.evidence.length && <details className="evidence">
      <summary>출처와 적용 한계</summary>
      {answer.evidence.map(item => <div key={item.url}>
        <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title} ↗</a>
        <small>{item.location}</small>
        <p>{item.scope}</p>
      </div>)}
      <small>설명 자료 {edition} · 원문은 외부 사이트에서 새 탭으로 열려요.</small>
    </details>}
  </>;
  return <article aria-label="질문에 대한 설명">
    <h2>{questions[question]}</h2>
    {!!answer.rows.length && <Values rows={answer.rows} />}
    {answer.evidence.length && (question === 'ratio' || question === 'skeletalMuscle' || question === 'visceral') ?
      <EvidenceView report={report} question={question} stop={stop}>{fixed}</EvidenceView> : fixed}
  </article>;
}

type Props = {
  correction?: Correction; defer: (s: Signal) => void; checkWarning?: () => void; flag: (s: Signal) => void;
  blocked:boolean; consult:boolean; open:(value:boolean) => void;
  stop: RefObject<(() => void) | null>; recheck: (ids:(Metric|'date')[]) => void;
  report: BodyMeasurement | null; edit: () => void; finish: () => void };

// Mounted once per sheet. Editing keeps the selection only, never a rendered answer.
export function Explanation({ blocked, correction, defer, checkWarning, flag, consult, open, report, edit, finish, stop, recheck }: Props) {
  const [writing, compose] = useState(false);
  const [text, write] = useState('');
  const [question, choose] = useState<Question | Topic | null>(null);
  const [interests, save] = useState(initial);
  const [state, set] = useState(fresh);
  const [pending, mark] = useState(false);
  const [editing, editChoices] = useState(false);
  function change(next: Interests) {
    set(old => changedInterests(old, interests, next));
    save(next);
  }
  useLayoutEffect(() => {
    if (correction) set(old => rescreen(old, interests, correction));
  }, [correction]);
  const date = useRef(report?.measuredOn);
  useLayoutEffect(() => {
    if (!report || date.current === report.measuredOn) return;
    date.current = report.measuredOn;
    set(old => {
      const answers = {...old.answers};
      for (const key of ['change','direction','healthChange']) delete answers[key];
      return {...old, answers, agreed:undefined, step:0};
    });
  }, [report?.measuredOn]);
  function enter() {
    if (checkWarning) return checkWarning();
    stop.current?.();
    set(old => ({...old,agreed:undefined, step:old.agreed !== undefined ? sections.length : old.step}));
    open(true);
  }
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [question, writing, consult]);
  if (!report) return null;

  function leaveIntake() {
    const answers = {...state.answers};
    const next = carrySchedule(interests,answers);
    if (next.minutes) delete answers.minutes;
    delete answers.days;
    delete answers.place;
    set({...state, answers, agreed:undefined});
    save(next);
    open(false);
  }
  if (consult) return <Intake {...{stop,blocked,report,interests,state,set,flag,finish}}
    recheck={id=>{leaveIntake();recheck(id);}}
    edit={() => { leaveIntake(); edit(); }}
    back={() => { choose(null); leaveIntake(); editChoices(true); }} />;
  const context = [...interests.topics, interests.days.join('·'), interests.place, interests.minutes].filter(Boolean);
  return <section className="summary" ref={panel} tabIndex={-1} aria-label="결과지 설명">
    <p className="location">{report.measuredOn} · {report.values.length}개 항목 확인
      <span>상단 검사일시 · {report.stamp ? '전체 판독 ' + report.stamp : '직접 입력'} · 본인 확인</span>
    </p>
    {writing ? <IntentReview onWarning={level => defer({level,reason:'질문에서 지운 표현 · 본인 상태 별도 확인 필요'})} key={report.revision} sheet={report.sheet} revision={report.revision} stop={stop}
      text={text} write={value => { write(value); mark(true); }} interests={interests} accept={(next, q) => {
        change(next);
        choose(q);
        compose(false);
        if (next !== interests) { write(''); mark(false); }
      }} recheck={id => {
        compose(false);
        write('');
        mark(false);
        recheck([id]);
      }} /> : question ? <Answer key={report.revision + question} report={report} question={question} stop={stop} /> : <>
      <h2>어떤 점이 가장 궁금하세요?</h2>
      <button className="compose" onClick={() => compose(true)}>문장으로 질문하기</button>
      <InterestsForm value={interests} change={change} expanded={editing} />
      <div className="questions">
        {(['ratio','skeletalMuscle','visceral'] as const).map(id =>
          <button key={id} onClick={() => choose(id)}>{questions[id]}</button>)}
      </div>
      <h3>확인한 항목 하나씩 보기</h3>
      <div className="options">{report.values.map(row =>
        <button key={row.metric} onClick={() => choose(row.metric)}>
          {metricName(row.metric)} <strong>{row.value} {row.unit}</strong>
        </button>)}
      </div>
      <details>
        <summary>검색 자료의 한계 확인하기</summary>
        <div className="options">
          {(['conversion','swimming'] as const).map(q =>
            <button key={q} onClick={() => choose(q)}>{catalog.questions[q].title}</button>)}
        </div>
      </details>
    </>}
    {question !== 'conversion' && question !== 'swimming' && !!context.length && <div className="context">
      <strong>내가 선택한 내용</strong> {context.join(' · ')}
      {question && interests.topics.includes('허벅지 근육 키우기') &&
        <p>이번 검사 한 장으로는 허벅지 근육이 얼마나 변했는지 알 수 없어요.</p>}
      {question && interests.topics.includes('근육량 늘리기') &&
        <p>근육을 키우려 해도 결과지 수치에 비례해 운동 중량을 정할 수 없어요.</p>}
      {question && interests.topics.includes('체지방 관리') &&
        <p>체지방을 관리할 때 얼마나 감량해야 하는지는 이 수치만으로 정할 수 없어요.</p>}
      {question && interests.topics.includes('근육 유지') &&
        <p>근육이 유지되고 있는지는 한 번의 검사로 알 수 없어요.</p>}
      {question && interests.topics.includes('운동도 하고 싶어요') &&
        <p>운동 상담에서 현재 상태와 원하는 강도를 따로 확인해요.</p>}
    </div>}
    {!writing && checkWarning && <p>지운 문장에 확인할 표현이 남아 있어요. 운동 상담은 보류 중이에요.</p>}
    {!writing && (pending && text.trim() ? <div className="pending-text">
      <p>아직 반영하지 않은 문장이 있어요. 정정이나 취소한 내용이 있다면 먼저 직접 수정하세요.</p>
      <button onClick={() => { mark(false); write(''); }}>직접 선택한 내용만 남기기</button>
    </div> : <button className="primary" onClick={enter}>{checkWarning ? '보류 내용 확인' : '운동 전 상담하기'}</button>)}
    <p className="location">설명만 보고 마쳐도 돼요. 측정값만으로 건강 상태나 운동 가능 여부를 판단할 수 없어요.</p>
    <div className="button-row">
      {question && <button onClick={() => choose(null)}>다른 질문 보기</button>}
      {question && <button onClick={() => { choose(null); compose(true); }}>문장으로 질문하기</button>}
      {!writing && <button onClick={edit}>결과지 입력 수정</button>}
      <button className="primary" onClick={finish}>마치고 입력 지우기</button>
    </div>
  </section>;
}
