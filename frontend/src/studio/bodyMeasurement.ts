export type Metric = "height" | "weight" | "skeletalMuscle" | "fatMass" | "fatPercent";
export type BodyMeasurement = {
  measuredOn: string; device: string; conditions: string; confirmedBy: string; confirmedAt: string;
  source: "manual" | "image" | "pdf";
  values: Array<{ metric: string; value: number; unit: string; page: number | null; region: string }>;
};

export const metrics: ReadonlyArray<{ readonly id: Metric; readonly label: string; readonly units: readonly string[] }> = [
  { id: "height", label: "키", units: ["cm", "in"] },
  { id: "weight", label: "체중", units: ["kg", "lb"] },
  { id: "skeletalMuscle", label: "골격근량", units: ["kg", "lb"] },
  { id: "fatMass", label: "체지방량", units: ["kg", "lb"] },
  { id: "fatPercent", label: "체지방률", units: ["%"] },
];

export function metricName(id: string) {
  return metrics.find(item => item.id === id)?.label ?? id;
}

export function validReading(id: string, value: number, unit: string) {
  return !!metrics.find(item => item.id === id)?.units.includes(unit)
    && Number.isFinite(value) && value > 0 && (id !== 'fatPercent' || value <= 100);
}

export function measurementWarning(body:BodyMeasurement) {
  const reading=(id:Metric)=>body.values.find(row=>row.metric===id);
  const w=reading('weight'), m=reading('fatMass'), r=reading('fatPercent'), muscleMass=reading('skeletalMuscle');
  const comparable=w && m && r && w.unit===m.unit;
  const percent=comparable ? 100*m.value/w.value : undefined;
  if (w &&
      ([m,muscleMass].some(row=>row && row.unit===w.unit && row.value>=w.value) ||
       (m && muscleMass && m.unit===w.unit && muscleMass.unit===w.unit && m.value+muscleMass.value>w.value) ||
       (percent!==undefined && r && Math.abs(percent-r.value)>1))) {
    return '체중과 구성 항목의 수치가 서로 맞지 않을 수 있어요. 결과지 입력에서 같은 날짜의 값인지, 소수점과 단위가 맞는지 다시 확인해 주세요.';
  }
}
