import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import './style.css';
import { BodyInput } from './studio/BodyInput';
import { changeRow, checkDate, emptyDraft } from './studio/bodyRows';
import { currentReport, edition, type Review } from './studio/explanation';
import type { Correction, Signal } from './studio/intake';
import { Resolution, SymptomNotice } from './studio/Safety';
import { DeliverySession } from './studio/Delivery';
import { Explanation } from './studio/ExplanationView';

function Start({ start }: { start: () => void }) {
  const [owner, setOwner] = useState(false);
  const [consent, setConsent] = useState(false);
  return <section className="welcome">
    <p>검사일과 수치를 원본과 대조하고, 궁금한 질문을 골라 설명과 근거를 확인하세요. 원하면 목표와 운동 전 상태, 실제 운동 경험을 확인하고 첫 주 제안을 조율해 PDF로 받을 수 있어요.</p>
    <div className="guide">
      <strong>한국어 InBody270S 한 장을 준비하세요</strong>
      <p>상단의 기종·검사일시와 골격근·지방분석, 비만분석이 보여야 해요. 종이를 보며 직접 입력하거나 파일을 열 수 있어요.</p>
      <details><summary>결과지가 없거나 양식이 달라요</summary>
        <p>검사한 곳에 전체 결과지를 요청하세요. 다른 기종, 써멀 영수증, 앱 화면은 지원하지 않아요. 원본을 확인할 수 없다면 여기서 창을 닫아 주세요.</p>
      </details>
    </div>
    <p>Mac에서 읽기를 누르면 파일을, 문장 분석은 질문을, 근거 검색은 검사일과 필요한 확인값을 이 기기에서 처리해요. 상담을 종료하거나 새로고침하면 임시 입력은 사라져요. 직접 내려받은 PDF는 기기에 남아요.</p>
    <label className="check"><input autoComplete="off" type="checkbox" checked={owner} onChange={e => setOwner(e.target.checked)} />만 19–64세이며 본인의 한국어 InBody270S 결과지가 있어요.</label>
    <label className="check"><input autoComplete="off" type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />이 기기에서 결과지와 선택한 상담 응답을 임시로 처리하는 데 동의해요.</label>
    <button disabled={!owner || !consent} className="primary" onClick={start}>내 결과지 확인하기</button>
  </section>;
}

function Report() {
  const [draft, setDraft] = useState(emptyDraft);
  const [review, setReview] = useState<Review | null>(null);
  const report = currentReport(draft, review);
  const delivery=useRef({edition:0,retry:false});
  const [started, setStarted] = useState(false);
  const [session, setSession] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const emergency = useRef<HTMLDialogElement>(null);
  const stopIntent = useRef<(() => void) | null>(null);
  const stopReading = useRef<(() => void) | null>(null);

  const [notice, showNotice] = useState(false);
  const [signals, setSignals] = useState<Signal[]>([]);
  const signal = signals[0];
  const [correction, record] = useState<Correction & { sheet:string }>();
  const [warnings, queue] = useState<Signal[]>([]);
  const [consult, open] = useState(false);
  function flag(s: Signal) {
    // Stopping a draft and reporting a new symptom can each need a correction.
    const priority = {urgent: 3, hold: 2, outside: 1, check: 0};
    setSignals(old => [...old, s].sort((a,b) => priority[b.level] - priority[a.level]));
  }
  function checkWarning() {
    if (warnings.length) {
      flag(warnings[0]);
      queue(old => old.slice(1));
    }
  }
  function stop() {
    stopReading.current?.();
    stopIntent.current?.();
  }
  function finish() {
    stop();
    showNotice(false);
    setSignals([]);
    record(undefined);
    queue([]);
    open(false);
    emergency.current?.close();
    setReview(null);
    setDraft(emptyDraft());
    setStarted(false);
    delivery.current={edition:0,retry:false};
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
  }, [started, review, session]);

  return <main className="studio">
    <header>
      <div className="brand"><span aria-hidden="true">▥</span> InBody270S</div>
      <div className="help">
      {!signal && <button onClick={() => { stop(); showNotice(true); }}>증상 알리기</button>}
      <button className="emergency" onClick={() => {
        stop();
        emergency.current?.showModal();
      }}>119 긴급 안내</button></div>
    </header>
    {notice && signal?.level !== 'urgent' && <SymptomNotice flag={flag} close={() => showNotice(false)} finish={finish} />}
    <dialog ref={emergency} aria-labelledby="urgent">
      <h2 id="urgent">응급 증상이 의심되면 즉시 119</h2>
      <p>활동과 입력을 멈추고 한국에서는 바로 119에 도움을 요청하세요. 직접 운전하지 마세요.</p>
      <ul>
        <li>갑작스러운 가슴 압박감이나 흉통, 호흡곤란</li>
        <li>갑자기 한쪽 팔이나 다리에 힘이 빠지거나 말이 어눌해짐. 갑작스러운 시야 이상·심한 두통·어지럼도 포함해요. 하나만 나타나거나 방금 사라져도 즉시 도움을 요청하세요.</li>
        <li>방금 운동 중 실신했거나 의식이 완전히 돌아오지 않음</li>
      </ul>
      <a href="tel:119">119 전화 걸기</a>
      <div className="button-row">
        <button onClick={finish}>종료하고 입력 지우기</button>
        <button onClick={() => emergency.current?.close()}>안내 닫기</button>
      </div>
    </dialog>
    {signal && <section className="summary intake">
      <Resolution key={signals.length} signal={signal} resolve={change => {
        record({sheet:draft.sheet,...change});
        showNotice(false);
        setSignals(old => old.slice(1));
      }} />
      <button onClick={finish}>마치고 입력 지우기</button>
    </section>}
    <div hidden={!!signal || notice}>
    <h1 ref={title} tabIndex={-1}>{report ? consult ? '운동 전 상담' : '확인한 수치의 의미' : started ? '원본과 대조하기' : '인바디 결과지 확인'}</h1>
    {!started ? <Start key={session} start={() => setStarted(true)} /> :
      <>
        <div hidden={!!report}>
          <BodyInput draft={draft} setDraft={setDraft} finish={finish} stopReading={stopReading}
            onConfirm={({ sheet, revision }) => { open(false); setReview({ sheet, revision, edition }); }} />
        </div>
        <DeliverySession.Provider value={delivery.current}>
        <Explanation blocked={notice || !!signal || !!warnings.length} key={draft.sheet} flag={flag} consult={consult} open={open}
          defer={s => queue(old => s.level === 'urgent' ? [s,...old] : [...old,s])}
          checkWarning={warnings.length ? checkWarning : undefined}
          correction={correction?.sheet === draft.sheet ? correction : undefined} report={report} stop={stopIntent}
          recheck={ids => {
            setDraft(d => ids.reduce((value,id) => id === 'date' ? checkDate(value, false) :
              changeRow(value, id, { checked: false }), d));
            setReview(null);
          }} edit={() => setReview(null)} finish={finish} />
        </DeliverySession.Provider>
      </>}
    </div>
    <footer>결과는 저장하지 않아요. 창을 닫거나 새로고침하면 입력이 사라져요.</footer>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Report />);
