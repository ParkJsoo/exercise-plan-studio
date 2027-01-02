import { Actions, Button, PageActions, FilePicker, ValidatedInput } from '../components/Controls';
import { MeasurementField } from './MeasurementField';
import { useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import './body-input.css';
import { seoulDate, validDate } from './dates';
import { fatRatio, measurementErrors, inputMetrics, type Metric } from './bodyMeasurement';
import { manualText, newId, readSheet, ReaderError } from './bodyReader';
import { changeDate, changeRow, confirmEntries, confirmed, inconsistentReading, mergeReading,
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
  file: File | null; replaceFile: (next: File | null) => void;
};
const percent = (n: number) => n * 100 + '%';

export function BodyInput({ draft, setDraft, onConfirm, file, replaceFile }: Props) {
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
  const [preview, setPreview] = useState('');
  const [dateTouched, touchDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const request = useRef<AbortController | null>(null);
  const fieldStart = useRef<{
    id: Metric; revision: number; initialRows: Draft['rows'];
  } | null>(null);

  function interrupt() {
    const pending = request.current;
    request.current = null;
    pending?.abort();
    setBusy(false);
    if (pending) setMessage('읽기 대기를 중단했어요. 직접 수정하거나 다시 읽을 수 있어요.');
  }
  useLayoutEffect(() => {
    const url = file ? URL.createObjectURL(file) : '';
    setPreview(url);
    return () => {
      request.current?.abort();
      request.current = null;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  function edit(next: Draft) {
    if (!request.current) setMessage('');
    interrupt();
    setDraft(next);
  }

  function correct(id: Metric, value: string) {
    if (value === rows[id].value) return;
    // Intermediate digits must not permanently invalidate other confirmed rows.
    const start = fieldStart.current;
    const initialRows = start?.revision === draft.revision && start.id === id ? start.initialRows : rows;
    const next = changeRow({ ...draft, rows: initialRows }, id, { value });
    fieldStart.current = { id, initialRows, revision: next.revision };
    edit(next);
  }

  function selectFile(next:File) {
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
    interrupt();
    fieldStart.current = null;
    setMessage(''); replaceFile(next); touchDate(false); setZoom(1); setTarget(null);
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
  const dateError = future ? '오늘 또는 이전 날짜를 선택해 주세요.' :
    (dateTouched || date.value) && !validDate(date.value) ? '결과지에 적힌 측정일을 입력해 주세요.' : '';
  const errors = measurementErrors(rows);
  if (inconsistentReading(graph)) {
    for (const id of ['weight','fatMass'] as const) {
      if (!rows[id].typed) errors[id]='판독값이 서로 달라요. 원본을 보고 직접 입력해 주세요.';
    }
  }
  const invalid = Object.keys(errors).length > 0;
  const unsupported = reading?.layout === 'manual' && reading.reason === 'unsupported';
  const review = confirmEntries(draft);
  const report = confirmed(review);
  const reportRatio = errors.weight || errors.fatMass ? null : fatRatio(rows.weight.value,rows.fatMass.value);
  return <section className="body-input" aria-label="결과지 입력">
    <FilePicker name="결과지 선택" label={file ? '다른 결과지 선택' : '결과지 선택'}
      hint={file ? (file.type === 'application/pdf' ? 'PDF 대조 중' : '이미지 대조 중') : '선택 사항 · PNG, JPEG, PDF 한 쪽 · 10MB 이하'}
      accept="image/png,image/jpeg,application/pdf,.heic,.heif,image/heic,image/heif" onPick={selectFile}/>
    {file && canReadLocally && <small>이 Mac에서 한국어 InBody270S 결과지만 자동으로 읽을 수 있어요. 다른 기종은 직접 입력하세요.</small>}
    {file && <Actions>
      {canReadLocally && <Button onClick={read} disabled={busy || unsupported}>결과지에서 값 읽기</Button>}
    </Actions>}
    {busy && <p role="status">이 기기에서 결과지를 읽고 있어요… <Button onClick={interrupt}>읽기 중단</Button></p>}
    {message && <p role="status">{message}</p>}
    {manualOnly && <p role="alert">{reading?.layout === 'manual' ? manualText[reading.reason] :
      '측정일이 변경됐거나 이전에 지면을 구분하지 못했어요.'}
      {!unsupported && ' 자동 입력을 멈췄어요. 원본의 같은 검사일과 수치를 직접 입력하고 다시 확인하세요.'}</p>}
    {graph && !message && !busy && <p role="status">판독 후보를 원본과 대조하세요. 직접 입력한 값이 우선해요.</p>}
    {preview && <div className="body-pane-nav" role="group" aria-label="결과지 대조 화면">
      <Button aria-pressed={comparePane === "source"} onClick={() => showPane("source")}>원본 보기</Button>
      <Button aria-pressed={comparePane === "values"} onClick={() => showPane("values")}>확인값 입력</Button>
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
            <Button aria-label="원본 축소" disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, z - 0.5))}>−</Button>
            <output aria-live="polite">{Math.round(zoom * 100)}%</output>
            <Button aria-label="원본 확대" disabled={zoom >= 4} onClick={() => setZoom(z => Math.min(4, z + 0.5))}>＋</Button>
            <Button onClick={() => setZoom(1)}>화면에 맞춤</Button>
          </div>
          <p className="body-source-help">확대한 사진 안을 좌우·위아래로 스크롤해 날짜와 수치를 확인하세요.</p>
          <div className="body-image-viewport" tabIndex={0} aria-label="확대한 결과지 스크롤 영역"><div className="sheet-image" style={{ width: `${zoom * 100}%` }}>
              <img src={preview} alt="확인할 체성분 결과지 원본" onError={() => setMessage("미리보기를 열지 못했어요. 종이 원본을 직접 확인하거나 다른 파일을 선택하세요.")} />
              {highlight && <span className="highlight" style={{ left: percent(highlight[0]), top: percent(highlight[1]),
                width: percent(highlight[2]), height: percent(highlight[3]) }} />}
            </div></div>
        </>}
        <Button className="body-return-values" onClick={() => showPane("values")}>확인값으로 돌아가기</Button>
      </div>}
      <div ref={valuesPane} tabIndex={-1} className="body-values-pane" role="region" aria-label="체성분 확인값 입력">
        <div className="body-metrics">
          <div className="body-date-fields">
            <label htmlFor="measured-on">측정일</label>
            <div className="body-measurement">
              <ValidatedInput id="measured-on" type="date" max={today} value={date.value} error={dateError}
                onBlur={() => { fieldStart.current = null; touchDate(true); }}
                onChange={e => edit(changeDate(draft,e.target.value))} />
              {file && <Button className="body-compare-metric" onClick={() => showPane('source', 'date')}>측정일 원본 대조</Button>}
            </div>
            {graph && <small>상단 검사일시 · 전체 판독 {graph.stamp}</small>}
          </div>
          {inputMetrics.map(metric => <MeasurementField key={metric.id} metric={metric} error={errors[metric.id]}
            row={rows[metric.id]} item={graph?.items[metric.id]}
            fieldRef={el => {rowRefs.current[metric.id]=el ?? undefined;}}
            change={value=>correct(metric.id,value)} blur={()=>{fieldStart.current=null;}}
            compare={file ? ()=>showPane('source',metric.id) : undefined}/>)}
          <div className="body-ratio">
            <label htmlFor="fat-ratio">체지방률 <span>자동 계산</span></label>
            <output id="fat-ratio" aria-label="체지방률">{reportRatio ? reportRatio.value+'%' : '—'}</output>
            {graph?.items.fatPercent.status==='candidate' && <small>원본 판독 후보 {graph.items.fatPercent.raw}%</small>}
          </div>
        </div>
        <PageActions>
          {(file || !!draft.revision) && <Button variant="quiet" onClick={() => {
            if (window.confirm('원본과 입력한 내용을 지울까요?')) reset(null);
          }}>입력 초기화</Button>}
          <Button variant="primary" disabled={busy || invalid || !report} onClick={() => {
            const current = confirmed(review);
            if (!busy && !invalid && current) {
              setDraft(review);
              onConfirm(current);
            }
          }}>
            결과 해석 보기
          </Button>
        </PageActions>
      </div>
    </div>
  </section>;
}
