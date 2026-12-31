import { metrics, type BodyMeasurement, type Metric } from './bodyMeasurement';
import type { Candidate, Reading } from './bodyReader';

export type Row = {
  value: string; unit: string; page: number | null; region: string;
  selected?: boolean; typedValue?: boolean; typedUnit?: boolean; typedRegion?: boolean;
};
export function emptyRows(value?: BodyMeasurement | null): Record<Metric, Row> {
  return Object.fromEntries(metrics.map(({ id, units }) => {
    const old = value?.values.find((item) => item.metric === id);
    return [id, old ? { ...old, value: String(old.value), typedValue: true, typedUnit: true, typedRegion: true } :
      { value: "", unit: units[0], page: null, region: "" }];
  })) as Record<Metric, Row>;
}
export function candidateRow(candidate: Candidate): Row {
  return { value: String(candidate.value), unit: candidate.unit, page: candidate.page, region: candidateLocation(candidate),
    typedValue: false, typedUnit: false, typedRegion: false };
}
export function readingSummary(reading: Reading): string {
  if (reading.layout === "graph" && !reading.candidates.length) {
    return "현재 검사 수치를 구분하지 못했습니다. 검사일시와 그래프의 측정값을 원본에서 확인해 직접 입력하세요.";
  }
  if (!reading.candidates.length) return "명시된 지표·값·단위를 읽지 못했습니다. 원본을 보며 직접 입력하세요.";
  const found = new Set(reading.candidates.map(candidate => candidate.metric));
  const missing = metrics.filter(metric => !found.has(metric.id)).map(metric => metric.label);
  const parts = ["읽은 값은 아직 미확인입니다. 원본과 대조해 사용할 값만 확인하세요."];
  if (reading.layout === "graph") parts.push("키는 상단에서, 나머지 값은 그래프 막대 끝에서 확인하세요. 눈금과 과거 기록에 주의하세요.");
  if (!reading.dates.length) parts.push("측정일을 읽지 못했습니다. 원본에서 날짜를 확인하세요.");
  if (missing.length) parts.push("자동 읽기로 찾지 못한 지표 · " + missing.join(", ") + ". 원본에 있는 항목 중 필요한 값만 직접 입력하세요.");
  return parts.join(" ");
}
export function candidateDateConflict(reading: Reading, enteredDate: string): boolean {
  return reading.dates.length > 1 ||
    Boolean(enteredDate && reading.dates.length === 1 && enteredDate !== reading.dates[0]);
}
export function keepTypedRows(rows: Record<Metric, Row>): Record<Metric, Row> {
  const result = emptyRows();
  for (const { id } of metrics) {
    const previous = rows[id];
    if (previous.typedValue) result[id].value = previous.value;
    if (previous.typedValue || previous.typedUnit) result[id].unit = previous.unit;
    if (previous.typedRegion) result[id].region = previous.region;
    if (previous.typedValue || previous.typedUnit || previous.typedRegion) {
      Object.assign(result[id], {
        typedValue: previous.typedValue, typedUnit: previous.typedUnit, typedRegion: previous.typedRegion,
      });
    }
  }
  return result;
}
export function candidateLocation(candidate: Candidate): string {
  if (!candidate.region.length) return "지표가 표시된 행";
  const [x, y, w, h] = candidate.region;
  return `왼쪽 ${Math.round(x * 100)}%, 위 ${Math.round(y * 100)}%, 너비 ${Math.round(w * 100)}%, 높이 ${Math.round(h * 100)}%`;
}

export function mergeReading(current: Record<Metric, Row>, next: Reading, blocked: boolean): Record<Metric, Row> {
  if (blocked) return keepTypedRows(current);
  const refreshed = emptyRows();
  for (const { id } of metrics) {
    // Restore operator input, including explicitly discarded fields.
    const previous = current[id];
    if (previous.typedValue || previous.typedUnit || previous.selected) {
      refreshed[id] = previous;
      continue;
    }
    const matches = next.candidates.filter(item => item.metric === id);
    const [match] = matches;
    if (match && matches.length === 1) refreshed[id] = candidateRow(match);
    // Editing the source description alone does not confirm the old OCR value.
    if (previous.typedRegion) {
      refreshed[id].region = previous.region;
      refreshed[id].typedRegion = true;
    }
  }
  return refreshed;
}
