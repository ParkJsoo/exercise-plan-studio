import { seoulDate, validDate } from './dates';
import { useEffect, useRef, useState } from "react";
import "./body-input.css";

import { metrics, measurementWarning, validReading, type Metric, type BodyMeasurement } from './bodyMeasurement';
import { readSheet, type Reading } from './bodyReader';
import { candidateDateConflict, candidateLocation, candidateRow, emptyRows, keepTypedRows,
  mergeReading, readingSummary, type Row } from './bodyRows';

function localMacReaderAvailable(): boolean {
  const host = window.location.hostname;
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // This only controls the offered UI path. The API independently enforces local access.
  return loopback && /Mac/i.test(navigator.platform) && !mobile;
}

export function BodyInput({ onConfirm }: { onConfirm: (value: BodyMeasurement) => void }) {
  const [canReadLocally] = useState(localMacReaderAvailable);
  const [comparePane, setComparePane] = useState<"source" | "values">("values");
  const [zoom, setZoom] = useState(1);
  const sourcePane = useRef<HTMLDivElement>(null);
  const valuesPane = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Partial<Record<Metric, HTMLFieldSetElement>>>({});
  const returnMetric = useRef<Metric | null>(null);
  const [rows, setRows] = useState(() => emptyRows());
  const [dateInput, setDateInput] = useState({ value: "", edited: false });
  const measuredOn = dateInput.value;
  const [checked, setChecked] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [reading, setReading] = useState<Reading | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef<AbortController | null>(null);
  const currentPreview = useRef("");
  const fileControl = useRef<HTMLInputElement>(null);
  useEffect(() => () => {
    request.current?.abort();
    if (currentPreview.current) URL.revokeObjectURL(currentPreview.current);
  }, []);
  function clearPreview(clearInput = true) {
    if (currentPreview.current) URL.revokeObjectURL(currentPreview.current);
    currentPreview.current = "";
    setPreview(""); setFile(null); setZoom(1); setComparePane("values"); returnMetric.current = null;
    if (clearInput && fileControl.current) fileControl.current.value = "";
  }
  function interrupt() {
    request.current?.abort(); request.current = null; setBusy(false);
  }
  function edit() {
    interrupt(); setChecked(false);
  }
  function editRow(id: Metric, change: Partial<Row>) {
    edit();
    setRows(current => ({ ...current, [id]: { ...current[id], ...change } }));
  }
  function editDate(date: string) {
    edit();
    setDateInput({ value: date, edited: true });
    if (reading && (!date || candidateDateConflict(reading, date))) setRows(keepTypedRows);
  }
  function changeUnit(id: Metric, unit: string) {
    const previous = rows[id];
    if (previous.value && !previous.typedValue) {
      editRow(id, { unit, value: "", typedUnit: true, typedValue: true });
      setMessage("단위를 바꿨습니다. 원본에서 값과 단위를 대조하고 수치를 다시 입력하세요.");
    } else editRow(id, { unit, typedUnit: true });
  }
  function selectFile(next: File | null) {
    if (!next) return;
    if (/\.(heic|heif)$/i.test(next.name) || /image\/(heic|heif)/i.test(next.type)) {
      setMessage("HEIC·HEIF 사진은 현재 지원하지 않습니다. 사진을 JPEG·PNG로 내보내거나 화면 캡처/PDF를 선택하세요. 기존 입력과 원본은 유지했습니다. 외부 변환 서비스로 자동 전송하지 않습니다.");
      if (fileControl.current) fileControl.current.value = "";
      return;
    }
    if (!["image/png", "image/jpeg", "application/pdf"].includes(next.type) || next.size > 10 * 1024 * 1024) {
      setMessage("10 MB 이하의 PNG·JPEG 또는 단일 페이지 PDF를 선택하세요. 기존 입력과 원본은 유지했습니다. 직접 입력으로 계속할 수 있습니다.");
      if (fileControl.current) fileControl.current.value = "";
      return;
    }
    if ((file || measuredOn || metrics.some(({id}) => rows[id].value)) && !window.confirm("이전 입력을 지우고 다른 결과지를 열까요?")) {
      if (fileControl.current) fileControl.current.value = "";
      return;
    }
    edit(); clearPreview(false); setReading(null); setMessage("");
    // Values from different documents are never automatically combined.
    setRows(emptyRows()); setDateInput({ value: "", edited: false });
    const url = URL.createObjectURL(next); currentPreview.current = url; setPreview(url); setFile(next); setComparePane("source");
  }
  function discardFile() {
    if (!window.confirm("원본과 입력한 내용을 지울까요?")) return;
    edit();
    clearPreview();
    setReading(null);
    setRows(emptyRows());
    setDateInput({ value: "", edited: false });
    setMessage("결과지를 제외했습니다. 직접 확인한 값은 수기로 입력하세요.");
  }
  function showPane(pane: "source" | "values", metric?: Metric) {
    if (metric) returnMetric.current = metric;
    setComparePane(pane);
    requestAnimationFrame(() => {
      const target = pane === "source" ? sourcePane.current :
        (returnMetric.current ? rowRefs.current[returnMetric.current] : null) ?? valuesPane.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  }
  async function read() {
    if (!file || !canReadLocally) return;
    edit(); setMessage("");
    const controller = new AbortController(); request.current = controller; setBusy(true);
    try {
      const next = await readSheet(file, controller.signal);
      if (request.current !== controller) return;
      const lostDate = !dateInput.edited && next.dates.length !== 1 &&
        (Boolean(measuredOn) || next.dates.length > 1);
      const blocked = lostDate || (dateInput.edited && !measuredOn) || candidateDateConflict(next, measuredOn);
      setReading(next); setComparePane("values");
      setRows(current => mergeReading(current, next, blocked));
      // A retry must not silently move selected or corrected values to a new date.
      if (lostDate) {
        // An ambiguous intermediate read must not erase the date boundary.
        setDateInput({ value: "", edited: true });
      } else if (!dateInput.edited && !blocked) {
        setDateInput({ value: next.dates.length === 1 ? next.dates[0] : "", edited: false });
      }
      setMessage(readingSummary(next));
    } catch (error) {
      if (request.current === controller) setMessage(error instanceof Error ? error.message : "읽기에 실패했습니다. 직접 입력으로 계속하세요.");
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }
  const blockedCandidates = Boolean(reading && ((dateInput.edited && !measuredOn) || candidateDateConflict(reading, measuredOn)));
  const filled = metrics.filter(({ id }) => rows[id].value !== "");
  const validValues = filled.length > 0 && filled.every(({ id }) => {
    const number = Number(rows[id].value);
    return validReading(id, number, rows[id].unit) &&
      (!file || Boolean(rows[id].region.trim()));
  });
  const today=seoulDate();
  const future=validDate(measuredOn) && measuredOn>today;
  const values = filled.map(({ id }) => ({
    metric: id, value: Number(rows[id].value), unit: rows[id].unit,
    region: file ? rows[id].region.trim() : "",
  }));
  const warning = measurementWarning(values);
  const canConfirm = checked && !future && validDate(measuredOn) && validValues && !busy && !warning;
  function confirm() {
    if (!canConfirm || measuredOn > seoulDate()) return;
    onConfirm({ measuredOn, values });
    setChecked(false);
  }
  return <section className="body-input" aria-label="결과지 입력">
    <p>한국어 InBody270S 체성분결과지를 보며 측정일과 궁금한 항목을 입력하세요. 파일 첨부는 선택입니다.</p>
    <details><summary>지원 형식과 자료 처리</summary>
      <p>확인한 항목의 기본 의미만 안내합니다. 근력·통증 원인·재활 단계·운동 허가를 추정하지 않습니다.</p>
      <p>10 MB 이하 PNG·JPEG 사진/스크린샷과 단일 페이지 PDF를 원본 대조용으로 엽니다. HEIC·HEIF는 지원하지 않으며 JPEG·PNG로 내보내거나 화면 캡처/PDF를 사용하세요.</p>
      <p>자동 읽기는 Swift/Vision과 로컬 API가 실행되는 macOS 컴퓨터에서만 시도할 수 있습니다. 휴대폰·태블릿·Windows에서는 원본을 대조해 직접 입력합니다. 화면을 휴대폰에서 연다고 PC 읽기 서비스에 연결되거나 휴대폰 안에서 OCR이 실행되는 것은 아닙니다.</p>
      <p>자동 읽기를 요청한 경우에만 파일을 같은 컴퓨터의 로컬 API에 보냅니다. 수기 대조는 브라우저 안에서 처리하며 외부 AI 전송·결과지 원본 저장은 하지 않습니다. 앱의 원본 미리보기는 종료·제외 시 해제됩니다. 별도로 연 원본 탭은 직접 닫아 주세요.</p>
      <p>지표명·수치·단위가 한 줄에 적힌 자료와 InBody270S 한국어 전체 지면의 일부 그래프를 읽습니다. 검사일시와 상단 키, 골격근·지방분석과 비만분석의 현재 측정값을 대조하세요. 잘리거나 흐린 부분은 원본에서 확인한 뒤 직접 입력하세요. 자동 단위 변환·소수점 보정은 하지 않습니다.</p>
    </details>
    <p className="body-reader-status">{canReadLocally ? "이 Mac에서 자동으로 읽으려면 로컬 API를 실행하세요. 읽은 값은 원본과 대조해 주세요." : "이 기기에서는 결과지를 보면서 수치를 직접 입력해 주세요."}</p>
    <label className="body-file-field">결과지 선택<input ref={fileControl} type="file" accept="image/png,image/jpeg,application/pdf,.heic,.heif,image/heic,image/heif" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} /></label>
    {file && <p className="body-source-kind">대조 중인 원본: {file.type === "application/pdf" ? "PDF" : file.type === "image/png" ? "PNG 이미지" : "JPEG 이미지"} · 확인 전 임시 열람</p>}
    {file && <div className="button-row">{canReadLocally && <button type="button" onClick={read} disabled={busy}>결과지에서 값 읽기</button>}
      <button type="button" onClick={discardFile}>결과지 제외</button></div>}
    {busy && <p role="status">이 기기에서 결과지를 읽고 있어요…<button type="button" onClick={() => { interrupt(); setMessage("읽기 대기를 중단했습니다. 직접 수정하거나 다시 읽을 수 있습니다."); }}>읽기 중단</button></p>}
    {message && <p role="status">{message}</p>}
    {preview && <div className="body-pane-nav" role="group" aria-label="결과지 대조 화면">
      <button type="button" aria-pressed={comparePane === "source"} onClick={() => showPane("source")}>원본 보기</button>
      <button type="button" aria-pressed={comparePane === "values"} onClick={() => showPane("values")}>확인값 입력</button>
    </div>}
    <div className={`body-compare${preview ? " has-preview" : ""}`} data-pane={comparePane}>
      {preview && <div ref={sourcePane} tabIndex={-1} className="body-source-pane" role="region" aria-label="결과지 원본 대조">
        <h4>원본 대조</h4>
        {file?.type === "application/pdf" ? <>
          <p>PDF 표시·확대는 브라우저의 PDF 뷰어를 사용합니다. 표시되지 않으면 원본을 별도 탭에서 연 뒤 이 입력 화면으로 돌아오세요. 대조 후 원본 탭을 직접 닫아 주세요.</p>
          <a className="body-original-link" href={preview} target="_blank" rel="noreferrer">원본 PDF 크게 보기 (새 탭)</a>
          <object data={preview} type="application/pdf" aria-label="체성분 PDF 원본" width="100%" height="520"><p>내장 PDF 표시를 지원하지 않습니다. 위의 원본 PDF 크게 보기를 사용하세요.</p></object>
        </> : <>
          <div className="body-zoom-controls" role="group" aria-label="결과지 이미지 확대">
            <button type="button" aria-label="원본 축소" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - 0.5))}>−</button>
            <output aria-live="polite">{Math.round(zoom * 100)}%</output>
            <button type="button" aria-label="원본 확대" disabled={zoom >= 4} onClick={() => setZoom(z => Math.min(4, z + 0.5))}>＋</button>
            <button type="button" onClick={() => setZoom(1)}>화면에 맞춤</button>
          </div>
          <p className="body-source-help">확대한 사진 안을 좌우·위아래로 스크롤해 날짜와 수치를 확인하세요.</p>
          <div className="body-image-viewport" tabIndex={0} aria-label="확대한 결과지 스크롤 영역"><img src={preview} alt="확인할 체성분 결과지 원본" style={{ width: `${zoom * 100}%` }} /></div>
        </>}
        <button type="button" className="body-return-values" onClick={() => showPane("values")}>확인값으로 돌아가기</button>
      </div>}
      <div ref={valuesPane} tabIndex={-1} className="body-values-pane" role="region" aria-label="체성분 확인값 입력">
        <div className="body-date-fields">
          <label>측정일<input autoComplete="off" type="date" max={today} value={measuredOn} onChange={(event) => editDate(event.target.value)} /></label>
          {future && <p role="alert">측정일이 미래입니다. 한국시간 오늘({today})까지의 실제 측정일을 확인하세요.</p>}
          {reading && blockedCandidates && <p role="alert">{reading.dates.length > 1
            ? `날짜가 여러 개 읽혔습니다 (${reading.dates.join(", ")}).`
            : !measuredOn ? "측정일을 직접 확인해 주세요."
            : `${dateInput.edited ? "직접 입력한" : "이전"} 측정일과 읽은 날짜(${reading.dates[0]})가 다릅니다.`} 읽은 수치는 후보로만 표시합니다. 하루치 자료를 다시 첨부하거나 원본에서 같은 날짜의 값과 단위를 확인해 직접 입력하세요.</p>}
        </div>
        <div className="body-metrics">
          {metrics.map(({ id, label, units }) => {
            const candidates = reading?.candidates.filter((item) => item.metric === id) ?? [];
            return <fieldset key={id} ref={element => { if (element) rowRefs.current[id] = element; else delete rowRefs.current[id]; }} tabIndex={-1}><legend>{label}</legend>
              <div className="body-measurement">
                <input aria-label={`${label} 값`} type="number" autoComplete="off" inputMode="decimal" min="0" step="any" value={rows[id].value} onChange={(event) => editRow(id, { value: event.target.value, typedValue: true })} />
                <select aria-label={`${label} 단위`} value={rows[id].unit} onChange={(event) => changeUnit(id, event.target.value)}>{units.map((unit) => <option key={unit}>{unit}</option>)}</select>
                {file && <button type="button" className="body-compare-metric" aria-label={`${label} 원본 대조`} onClick={() => showPane("source", id)}>원본 대조</button>}
              </div>
              {file && <label>원본 위치<input autoComplete="off" aria-label={`${label} 원본 위치`} value={rows[id].region} placeholder="예: 1페이지 체성분 분석의 체중 행" onChange={(event) => editRow(id, { region: event.target.value, typedRegion: true })} /></label>}
              {candidates.length > 1 && !blockedCandidates && <p>자료 간 상충 또는 반복 값입니다. 사용할 항목을 원본과 대조해 선택하세요.</p>}
              {candidates.map((item, index) => <div key={index}><small>읽힌 후보: {item.reading} · {item.page}페이지 · {candidateLocation(item)}</small>{candidates.length > 1 && !blockedCandidates && <button type="button" onClick={() => editRow(id, { ...candidateRow(item), selected: true })}>이 후보 선택 ({item.value} {item.unit})</button>}</div>)}
            </fieldset>;
          })}
        </div>
        {warning && <p role="alert">{warning}</p>}
        <label><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} disabled={!filled.length || busy} />한 측정일의 지표명·수치·소수점·단위를 본인의 한국어 InBody270S 체성분결과지와 대조했습니다.</label>
        <div className="button-row body-confirm-actions"><button type="button" disabled={!canConfirm} onClick={confirm}>확인하고 설명 보기</button></div>

      </div>
    </div>
  </section>;
}
