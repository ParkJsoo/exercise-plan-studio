import { useEffect, useRef, useState, type Dispatch, type SetStateAction, type RefObject } from 'react';
import './body-input.css';
import { seoulDate, validDate } from './dates';
import { conflicts, metrics, metricName, validReading, type Metric } from './bodyMeasurement';
import { issueText, manualText, newId, readSheet, ReaderError } from './bodyReader';
import { changeDate, changeRow, checkDate, confirmed, emptyDraft, mergeReading, sourceText,
  type BodyMeasurement, type Draft } from './bodyRows';

function localMacReaderAvailable(): boolean {
  const host = window.location.hostname;
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  const mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // This only controls the offered UI path. The API independently enforces local access.
  return loopback && /Mac/i.test(navigator.platform) && !mobile;
}

type Props = {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  onConfirm: (value: BodyMeasurement) => void;
  finish: () => void;
  stopReading: RefObject<(() => void) | null>;
};
const percent = (n: number) => n * 100 + '%';

export function BodyInput({ draft, setDraft, onConfirm, finish, stopReading }: Props) {
  const [canReadLocally] = useState(localMacReaderAvailable);
  const [comparePane, setComparePane] = useState<'source' | 'values'>('values');
  const [zoom, setZoom] = useState(1);
  const sourcePane = useRef<HTMLDivElement>(null);
  const valuesPane = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Partial<Record<Metric, HTMLFieldSetElement>>>({});
  const [target, setTarget] = useState<Metric | 'date' | null>(null);
  const { rows, date, reading, manualOnly } = draft;
  const graph = !manualOnly && reading?.layout === 'ko-270s' ? reading : null;
  const highlight = target === 'date' ? graph?.region : target ? rows[target].candidate?.region : null;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController | null>(null);
  const fileControl = useRef<HTMLInputElement>(null);
  const fieldStart = useRef<{
    label: string; before: string; index: number; revision: number; initialRows: Draft['rows'];
  } | null>(null);

  function interrupt() {
    const pending = request.current;
    request.current = null;
    pending?.abort();
    setBusy(false);
    if (pending) setMessage('읽기 대기를 중단했어요. 직접 수정하거나 다시 읽을 수 있어요.');
  }
  useEffect(() => {
    stopReading.current = interrupt;
    return () => {
      stopReading.current = null;
      request.current?.abort();
      request.current = null;
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview, stopReading]);

  function edit(next: Draft) {
    if (!request.current) setMessage('');
    interrupt();
    setDraft(next);
  }

  // Group keystrokes in a single edit. A new history row on blur would move
  // touch targets between pointer-down and click near the bottom of the page.
  function correct(id: Metric | 'date', after: string) {
    // The reader can finish while an empty field already has focus.
    const label = id === 'date' ? '측정일' : metricName(id);
    const start = fieldStart.current;
    const { before, index, initialRows } = start?.revision === draft.revision && start.label === label
      ? start : { before: id === 'date' ? date.value : rows[id].value, index: draft.history.length, initialRows: rows };
    // Recheck every keystroke against the rows at the start of this edit.
    // A transient "7" on the way to "72" must not permanently uncheck other rows.
    const next = id === 'date' ? changeDate(draft, after)
      : changeRow({ ...draft, rows: initialRows }, id, { value: after });
    fieldStart.current = { label, before, index, initialRows, revision: next.revision };
    const history = next.history.slice(0, index);
    if (before && before !== after) history.push({ revision: next.revision, label, before, after });
    edit({ ...next, history });
  }

  function selectFile(next: File | null) {
    if (fileControl.current) fileControl.current.value = '';
    if (!next) return;
    if (/\.(heic|heif)$/i.test(next.name) || /image\/(heic|heif)/i.test(next.type)) {
      setMessage('HEIC·HEIF 사진은 현재 지원하지 않습니다. JPEG·PNG로 내보내세요. 기존 입력과 원본은 유지했어요.');
      return;
    }
    if (!next.size || !['image/png', 'image/jpeg', 'application/pdf'].includes(next.type) || next.size > 10 * 1024 * 1024) {
      setMessage('10 MB 이하의 PNG·JPEG 또는 단일 페이지 PDF를 선택하세요. 기존 입력과 원본은 유지했어요.');
      return;
    }
    if ((file || draft.revision) && !window.confirm('이전 입력을 지우고 다른 결과지를 열까요?')) return;
    reset(next);
  }

  function reset(next: File | null) {
    edit(emptyDraft());
    fieldStart.current = null;
    setMessage(''); setFile(next); setZoom(1); setTarget(null);
    setPreview(next ? URL.createObjectURL(next) : '');
    setComparePane(next ? 'source' : 'values');
  }

  function showPane(pane: 'source' | 'values', metric?: Metric | 'date') {
    if (metric) setTarget(metric);
    setComparePane(pane);
    requestAnimationFrame(() => {
      const field = target === 'date' ? valuesPane.current?.querySelector('input') : target && rowRefs.current[target];
      const element = pane === 'source' ? sourcePane.current : field ?? valuesPane.current;
      element?.focus({ preventScroll: true });
      element?.scrollIntoView({ block: 'start' });
      if (pane === 'source') sourcePane.current?.querySelector('.highlight')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  async function read() {
    if (!file || !canReadLocally || request.current) return;
    const controller = new AbortController();
    const pending = { sheet: draft.sheet, revision: draft.revision, request: newId() };
    request.current = controller;
    setBusy(true); setMessage('');
    const timeout = window.setTimeout(() => {
      if (request.current !== controller) return;
      interrupt();
      setMessage('판독 시간이 초과됐어요. 다시 읽거나 직접 입력하세요.');
    }, 65000);
    try {
      const next = await readSheet(file, pending, controller.signal);
      if (request.current !== controller) return;
      setDraft(current => mergeReading(current, pending, next));
      setComparePane('values'); setTarget(null);
    } catch (error) {
      if (request.current === controller) setMessage(error instanceof ReaderError ? error.message :
        '로컬 판독기에 연결하지 못했어요. 연결을 확인하거나 직접 입력하세요.');
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }

  const today = seoulDate();
  const future = validDate(date.value) && date.value > today;
  const unsupported = reading?.layout === 'manual' && reading.reason === 'unsupported';
  const blocked = conflicts(rows);
  const report = confirmed(draft);
  return <section className="body-input" aria-label="결과지 입력">
    <p>상단 검사일과 궁금한 항목만 확인하세요. 그래프 막대 끝의 현재값을 소수점 아래 0까지 옮기세요. 눈금·과거 기록·조절 목표는 제외해요.</p>
    <details><summary>지원 형식과 자료 처리</summary>
      <p>10 MB 이하의 PNG·JPEG 또는 한 쪽 PDF를 열 수 있어요. 기종과 검사일시가 잘리지 않은 한 장을 선택하세요. HEIC·HEIF는 JPEG·PNG로 내보내세요.</p>
      <p>파일 선택은 미리보기만 열어요. Mac에서 읽기를 누를 때만 파일을 이 기기의 Swift/Vision 판독기로 보내요. 중단 후에도 이미 시작한 로컬 판독이 끝날 수 있어요. 별도로 연 PDF 탭은 직접 닫아 주세요.</p>
    </details>
    <p className="body-reader-status">{canReadLocally ? '이 Mac에서 자동으로 읽으려면 로컬 API를 실행하세요. 읽은 값은 모두 미확인 후보예요.' : '이 기기에서는 결과지를 보면서 수치를 직접 입력해 주세요.'}</p>
    <label className="body-file-field">
      <span>{file ? '다른 결과지 선택' : '결과지 선택'}</span>
      {file ? (file.type === 'application/pdf' ? 'PDF 대조 중' : '이미지 대조 중') : '선택 사항 · PNG, JPEG, PDF'}
      <input aria-label="결과지 선택" ref={fileControl} type="file" accept="image/png,image/jpeg,application/pdf,.heic,.heif,image/heic,image/heif" onChange={e => selectFile(e.target.files?.[0] ?? null)} /></label>
    {file && <div className="button-row">
      {canReadLocally && <button onClick={read} disabled={busy || unsupported}>결과지에서 값 읽기</button>}
      <button onClick={() => { if (window.confirm('원본과 입력한 내용을 지울까요?')) reset(null); }}>결과지 제외</button>
    </div>}
    {busy && <p role="status">이 기기에서 결과지를 읽고 있어요… <button onClick={interrupt}>읽기 중단</button></p>}
    {message && <p role="status">{message}</p>}
    {manualOnly && <p role="alert">{reading?.layout === 'manual' ? manualText[reading.reason] :
      '측정일이 변경됐거나 이전에 지면을 구분하지 못했어요.'}
      {!unsupported && ' 자동 입력을 멈췄어요. 원본의 같은 검사일과 수치를 직접 입력하고 다시 확인하세요.'}</p>}
    {graph && !message && !busy && <p role="status">판독 후보를 원본과 대조하세요. 직접 입력한 값이 우선해요.</p>}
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
          <div className="body-image-viewport" tabIndex={0} aria-label="확대한 결과지 스크롤 영역"><div className="sheet-image" style={{ width: `${zoom * 100}%` }}>
              <img src={preview} alt="확인할 체성분 결과지 원본" onError={() => setMessage("미리보기를 열지 못했어요. 종이 원본을 직접 확인하거나 다른 파일을 선택하세요.")} />
              {highlight && <span className="highlight" style={{ left: percent(highlight[0]), top: percent(highlight[1]),
                width: percent(highlight[2]), height: percent(highlight[3]) }} />}
            </div></div>
        </>}
        <button type="button" className="body-return-values" onClick={() => showPane("values")}>확인값으로 돌아가기</button>
      </div>}
      <div ref={valuesPane} tabIndex={-1} className="body-values-pane" role="region" aria-label="체성분 확인값 입력">
        <div className="body-date-fields">
          <label>측정일<input autoComplete="off" type="date" max={today} value={date.value}
            onBlur={() => { fieldStart.current = null; }}
            onChange={e => correct('date', e.target.value)} /></label>
          {file && <button className="body-compare-metric" onClick={() => showPane('source', 'date')}>측정일 원본 대조</button>}
          {graph && <small>상단 검사일시 · 전체 판독 {graph.stamp}</small>}
          {future && <p role="alert">측정일이 미래입니다. 한국시간 오늘({today})까지의 실제 측정일을 확인하세요.</p>}
          <label className="check"><input type="checkbox" autoComplete="off" checked={date.checked}
            disabled={unsupported || future || !validDate(date.value)} onChange={e => edit(checkDate(draft, e.target.checked))} />
            기종과 상단 검사일을 확인했어요</label>
        </div>
        <div className="body-metrics">
          {metrics.map(({ id, label, units, location }) => {
            const row = rows[id], item = graph?.items[id];
            const invalid = !validReading(id, row.value, row.unit);
            const integer = id !== 'height' && /^\d+$/.test(row.value);
            return <fieldset key={id} ref={el => { rowRefs.current[id] = el ?? undefined; }} tabIndex={-1}>
              <legend>{label} {row.checked && <span className="verified">대조 완료</span>}</legend>
              <small>{location}{row.value && ' · ' + sourceText(row.candidate)}</small>
              <div className="body-measurement">
                <input aria-label={label + ' 값'} type="text" autoComplete="off" inputMode="decimal" maxLength={32}
                  placeholder="수치" value={row.value} onBlur={() => { fieldStart.current = null; }}
                  onChange={e => correct(id, e.target.value)} />
                <select aria-label={label + ' 단위'} value={row.unit} onChange={e => {
                  const clear = Boolean(row.candidate);
                  const unit = e.target.value, value = clear ? '' : row.value;
                  const next = changeRow(draft, id, { unit, value });
                  const entry = { revision: next.revision, label, before: (row.value + ' ' + row.unit).trim(),
                    after: (value + ' ' + unit).trim() };
                  edit({ ...next, history: [...next.history, entry] });
                  if (clear) setMessage('단위를 바꿨어요. 원본의 값과 단위를 다시 입력하세요.');
                }}>{units.map(unit => <option key={unit}>{unit}</option>)}</select>
                {file && <button className="body-compare-metric" aria-label={label + ' 원본 대조'} onClick={() => showPane('source', id)}>원본 대조</button>}
              </div>
              {item && (item.status === 'candidate' ?
                <small>판독 후보 · {item.raw} {item.unit}</small> :
                <small className="issue">{issueText[item.status]} · 원본에서 직접 확인하세요.</small>)}
              {row.unit !== units[0] ? <p role="alert">{units[0]}만 지원해요. 단위를 임의로 바꾸지 마세요.</p> :
                row.value && invalid ? <p role="alert">양수로 입력하세요. 소수는 세 자리까지{ id === 'fatPercent' && ', 비율은 100%까지'} 가능해요.</p> :
                integer && <small className="issue">원본에 소수점이나 끝자리 0이 없는지 확인하세요.</small>}
              {blocked.has(id) && <small className="issue">수치가 맞지 않아요. 아래 항목을 함께 확인하세요.</small>}
              <label className="check"><input type="checkbox" autoComplete="off" aria-label={label + ' 대조 완료'}
                disabled={unsupported || invalid || blocked.has(id)} checked={row.checked}
                onChange={e => edit(changeRow(draft, id, { checked: e.target.checked }))} />
                수치·소수점·단위 확인</label>
            </fieldset>;
          })}
        </div>
        {!!blocked.size && <p role="alert">{[...blocked].map(metricName).join(' · ')} 값이 서로 맞지 않아요. 같은 검사의 원본을 다시 확인하세요. 다른 항목은 따로 확인할 수 있어요.</p>}
        {!!draft.history.length && <details><summary>이 결과지의 정정 내역</summary>
          {draft.history.map((entry, index) => <p key={index}>{entry.label} · {entry.before} → {entry.after || '지움'}</p>)}
        </details>}
        <p>검사일과 한 항목 이상을 대조하세요. 체지방량과 체지방률을 비교하려면 체중까지 세 항목을 확인하세요.</p>
        <div className="button-row body-confirm-actions">
          <button disabled={busy || !report} onClick={() => { const current = confirmed(draft); if (!busy && current) onConfirm(current); }}>
            확인하고 설명 보기{report && ' · ' + report.values.length + '개'}
          </button>
        </div>
      </div>
    </div>
    <button className="end" onClick={finish}>마치고 입력 지우기</button>
  </section>;
}
