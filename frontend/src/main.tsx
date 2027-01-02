import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import './style.css';
import { BodyInput } from './studio/BodyInput';
import { metricName, type Metric } from './studio/bodyMeasurement';
import { sourceText, type BodyMeasurement } from './studio/bodyRows';

const meaning: Record<Metric, string> = {
  height: '검사에 사용한 신장이에요.',
  weight: '지방과 근육, 뼈, 수분 등을 모두 포함한 몸의 무게예요.',
  skeletalMuscle: '몸을 움직이는 골격근의 추정 무게예요. 근력이나 들 수 있는 무게를 나타내지는 않아요.',
  fatMass: '몸속 지방의 추정 무게예요.',
  fatPercent: '체중에서 지방이 차지하는 비율이에요. 체지방량을 체중으로 나누고 100을 곱한 값이에요.',
};

function Start({ start }: { start: () => void }) {
  const [owner, setOwner] = useState(false);
  const [consent, setConsent] = useState(false);
  return <section className="welcome">
    <p>검사일과 궁금한 수치를 원본과 대조하고 항목의 의미를 확인하세요.</p>
    <div className="guide">
      <strong>한국어 InBody270S 한 장을 준비하세요</strong>
      <p>상단의 기종·검사일시와 골격근·지방분석, 비만분석이 보여야 해요. 종이를 보며 직접 입력하거나 파일을 열 수 있어요.</p>
      <details><summary>결과지가 없거나 양식이 달라요</summary>
        <p>검사한 곳에 전체 결과지를 요청하세요. 다른 기종, 써멀 영수증, 앱 화면은 지원하지 않아요. 원본을 확인할 수 없다면 여기서 창을 닫아 주세요.</p>
      </details>
    </div>
    <p>입력은 이 브라우저에서만 사용해요. Mac에서 읽기를 누르면 같은 기기의 판독기로 파일을 보내요. 외부로 보내거나 저장하지 않으며 종료·새로고침하면 사라져요.</p>
    <label className="check"><input autoComplete="off" type="checkbox" checked={owner} onChange={e => setOwner(e.target.checked)} />만 19–64세이며 본인의 한국어 InBody270S 결과지가 있어요.</label>
    <label className="check"><input autoComplete="off" type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />이 기기에서 결과지를 임시로 처리하는 데 동의해요.</label>
    <button disabled={!owner || !consent} className="primary" onClick={start}>내 결과지 확인하기</button>
  </section>;
}

function Report() {
  const [report, setReport] = useState<BodyMeasurement | null>(null);
  const [started, setStarted] = useState(false);
  const [session, setSession] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const emergency = useRef<HTMLDialogElement>(null);
  const stopReading = useRef<(() => void) | null>(null);

  function finish() {
    stopReading.current?.();
    emergency.current?.close();
    setReport(null);
    setStarted(false);
    setSession(n => n + 1);
  }
  useEffect(() => {
    const clear = () => flushSync(finish);
    window.addEventListener('pagehide', clear);
    return () => window.removeEventListener('pagehide', clear);
  }, []);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [started, report, session]);

  return <main className="studio">
    <header>
      <div className="brand"><span aria-hidden="true">▥</span> InBody270S</div>
      <button className="emergency" onClick={() => {
        stopReading.current?.();
        emergency.current?.showModal();
      }}>119 긴급 안내</button>
    </header>
    <dialog ref={emergency} aria-labelledby="urgent">
      <h2 id="urgent">응급 증상이 의심되면 즉시 119</h2>
      <p>활동과 입력을 멈추고 한국에서는 바로 119에 도움을 요청하세요. 직접 운전하지 마세요.</p>
      <ul>
        <li>갑작스러운 가슴 압박감이나 흉통, 호흡곤란</li>
        <li>갑자기 한쪽 팔이나 다리에 힘이 빠지거나 말이 어눌해짐. 하나만 나타나거나 방금 사라져도 즉시 도움을 요청하세요.</li>
        <li>방금 운동 중 실신했거나 의식이 완전히 돌아오지 않음</li>
      </ul>
      <a href="tel:119">119 전화 걸기</a>
      <div className="button-row">
        <button onClick={finish}>종료하고 입력 지우기</button>
        <button onClick={() => emergency.current?.close()}>안내 닫기</button>
      </div>
    </dialog>
    <h1 ref={title} tabIndex={-1}>{report ? '확인한 수치의 의미' : started ? '원본과 대조하기' : '인바디 결과지 확인'}</h1>
    {!started ? <Start key={session} start={() => setStarted(true)} /> :
      <div hidden={!!report}><BodyInput onConfirm={setReport} finish={finish} stopReading={stopReading} /></div>}
    {report && <section className="summary">
      <p>{report.measuredOn} · {report.values.length}개 항목 확인</p>
      <p className="location">상단 검사일시 · {report.stamp ? '전체 판독 ' + report.stamp : '직접 입력'}</p>
      <dl>{report.values.map(row => <div key={row.metric}>
        <dt>{metricName(row.metric)} <strong>{row.value} {row.unit}</strong></dt>
        <dd>{meaning[row.metric]}</dd>
        <dd className="location">{row.location} · {sourceText(row.candidate)} · 본인 확인</dd>
      </div>)}</dl>
      <p>측정값만으로 건강 상태나 운동 가능 여부를 판단할 수 없어요.</p>
      <div className="button-row">
        <button onClick={() => setReport(null)}>결과지 입력 수정</button>
        <button className="primary" onClick={finish}>마치고 입력 지우기</button>
      </div>
    </section>}
    <footer>결과는 저장하지 않아요. 창을 닫거나 새로고침하면 입력이 사라져요.</footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Report />);
