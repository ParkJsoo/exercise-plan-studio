import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { BodyInput } from './studio/BodyInput';
import { metricName, type BodyMeasurement, type Metric } from './studio/bodyMeasurement';

const meaning: Record<Metric, string> = {
  height: '검사에 사용한 신장이에요.',
  weight: '지방과 근육, 뼈, 수분 등을 모두 포함한 몸의 무게예요.',
  skeletalMuscle: '몸을 움직이는 골격근의 추정 무게예요. 근력이나 들 수 있는 무게를 나타내지는 않아요.',
  fatMass: '몸속 지방의 추정 무게예요.',
  fatPercent: '체중에서 지방이 차지하는 비율이에요. 체지방량을 체중으로 나누고 100을 곱한 값이에요.',
};

function Report() {
  const [report, setReport] = useState<BodyMeasurement | null>(null);
  const [revision, setRevision] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);

  function finish() {
    setReport(null);
    setRevision(n => n + 1);
  }
  useEffect(() => {
    const clear = () => finish();
    window.addEventListener('pagehide', clear);
    return () => window.removeEventListener('pagehide', clear);
  }, []);
  useEffect(() => {
    if (report || revision) title.current?.focus();
  }, [report, revision]);

  return <main className="studio">
    <header>
      <div className="brand"><span aria-hidden="true">▥</span> 체성분 분석</div>
      <span>InBody270S</span>
    </header>
    <h1 ref={title} tabIndex={-1}>{report ? '확인한 수치의 의미' : '인바디 결과지 확인'}</h1>
    <div hidden={!!report}>
      <BodyInput key={revision} onConfirm={setReport} />
    </div>
    {report && <section className="summary">
      <p>{report.measuredOn} · {report.values.length}개 항목 확인</p>
      <dl>{report.values.map(row => <div key={row.metric}>
        <dt>{metricName(row.metric)} <strong>{row.value} {row.unit}</strong></dt>
        <dd>{meaning[row.metric]}</dd>
        {row.region && <dd className="location">원본 위치 · {row.region}</dd>}
      </div>)}</dl>
      <p>측정값만으로 건강 상태나 운동 가능 여부를 판단할 수 없어요.</p>
      <div className="button-row">
        <button onClick={() => { setReport(null); requestAnimationFrame(() => title.current?.focus()); }}>결과지 입력 수정</button>
        <button className="primary" onClick={finish}>마치고 입력 지우기</button>
      </div>
    </section>}
    <footer>결과는 저장하지 않아요. 창을 닫거나 새로고침하면 입력이 사라져요.</footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Report />);
