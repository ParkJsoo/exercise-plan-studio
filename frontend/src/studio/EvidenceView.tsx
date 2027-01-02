import { Button, Choices } from '../components/Controls';
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { BodyMeasurement } from './bodyRows';
import { catalog, EvidenceError, holds, retrieve, type Result, type Topic } from './evidence';

function Findings({ result, question }: { result: Result; question: Topic }) {
  const policy = catalog.questions[question];
  const { citations, formula, ranking, status } = result;
  return <>
    {status === 'supported' ? <>
      <h3>근거를 확인한 설명</h3>
      {formula && <div className="calculation">확인한 수치로 계산한 체지방률<strong>{formula}</strong></div>}
      {citations.map(c => <details key={c.id} className="claim">
        <summary>{c.sentence} <span>출처 {c.id}</span></summary>
        <a href={c.url} target="_blank" rel="noopener noreferrer">{c.source} ↗</a>
        <small>{c.version} · {c.location}</small>
        <p>참고한 내용 · {c.scope}<br />적용 제외 · {c.exclude}</p>
      </details>)}
      <h3>이 앱의 해석 범위</h3>
      <p>{policy.limit}</p>
      <small>문장을 누르면 원문 위치가 보여요. 링크는 외부 사이트에서 열려요.</small>
    </> : <div role="status"><h3>{holds[status]}</h3>
      <p>{status === 'outside' ? policy.limit : '이번 검색에서는 어떤 문장도 인용하지 않았어요.'}</p></div>}
    <details className="trace">
      <summary>검색 순위와 채택 이유</summary>
      <p>검색어 · {policy.query}</p>
      {ranking.length ? <ol>{ranking.map(h => <li key={h.id}>
        {h.id} · {catalog.claims.find(c => c.id === h.id)?.scope} · {h.score.toFixed(2)}
        {' · '}{citations.some(c => c.id === h.id) ? '채택' : '제외'}
      </li>)}</ol> : <p>일치하는 자료가 없어요.</p>}
      <small>점수는 검색어와의 관련도예요. 질문에 필요한 근거가 모두 갖춰진 경우에만 해당 문장을 채택해요.</small>
      <small>자료 {catalog.edition} · 내부 원문 대조 · 임상 검토 전</small>
    </details>
  </>;
}

type Props = {
  question: Topic; report: BodyMeasurement; stop: RefObject<(() => void) | null>;
  children?: ReactNode;
};

export function EvidenceView({ question, report, stop, children }: Props) {
  const active = useRef<AbortController | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const previous = useRef(false);
  const [state, set] = useState<'idle' | 'busy' | Result | EvidenceError>('idle');
  function cancel() {
    active.current?.abort();
    active.current = null;
    set('idle');
  }
  useLayoutEffect(() => {
    stop.current = cancel;
    return () => {
      stop.current = null;
      active.current?.abort();
      active.current = null;
    };
  }, [stop]);
  useLayoutEffect(() => {
    if (state !== 'idle' || previous.current) {
      panel.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    previous.current = state !== 'idle';
  }, [state]);

  async function search() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    set('busy');
    const timer = window.setTimeout(() => {
      if (active.current === controller) {
        cancel();
        set(new EvidenceError('검색 시간이 지났어요. 입력은 그대로 남아 있어요.'));
      }
    }, 32000);
    try {
      const result = await retrieve(report, question, controller.signal);
      if (active.current === controller) set(result);
    } catch (error) {
      if (active.current === controller) set(error instanceof EvidenceError ? error :
        new EvidenceError('연결이 끊겼거나 현재 질문과 맞지 않는 응답이에요. 입력은 그대로 남아 있어요.'));
    } finally {
      clearTimeout(timer);
      if (active.current === controller) active.current = null;
    }
  }

  const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const retry = state instanceof EvidenceError || (typeof state === 'object' && !['outside','supported'].includes(state.status));
  return <div className="retrieval" ref={panel} tabIndex={-1}>
    {state === 'idle' ? <>
      {children}
      <div className="lookup">
        <Button variant="soft" disabled={!local} onClick={search}>로컬 근거 검색</Button>
        <small>선택 기능 · 이 기기의 서버가 검사일과 필요한 확인값을 대조해요.
          모델에는 정해진 질문과 공개 요약만 보내요.</small>
      </div>
    </> : state === 'busy' ? <>
      <p role="status">이 기기에서 근거를 찾고 있어요…</p>
      <Button onClick={cancel}>검색 취소</Button>
    </> : <>
      {state instanceof EvidenceError ? <p role="alert">{state.message}</p> :
        <Findings result={state} question={question} />}
      <Choices>
        {retry && <Button onClick={search}>검색 다시 시도</Button>}
        {children && <Button onClick={cancel}>기본 설명 보기</Button>}
      </Choices>
    </>}
  </div>;
}
