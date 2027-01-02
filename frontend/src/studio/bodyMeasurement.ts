export type Metric = "height" | "weight" | "skeletalMuscle" | "fatMass" | "fatPercent";
export type BodyMeasurement = {
  measuredOn: string;
  values: Array<{ metric: Metric; value: number; unit: string; region: string }>;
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

export function measurementWarning(values: BodyMeasurement['values']) {
  if (values.some(row => row.unit === 'lb' || row.unit === 'in')) {
    return '이 양식은 kg, cm, %만 지원해요. 원본의 기종과 단위를 확인하세요.';
  }
  const value = (id: Metric) => values.find(row => row.metric === id)?.value;
  const weight = value('weight'), fat = value('fatMass'), muscle = value('skeletalMuscle');
  const percent = value('fatPercent');
  if (!weight) return;
  // The printed report rounds each measurement independently to one decimal.
  const margin = 0.05;
  const conflict = fat && percent && weight > margin && (
    (fat - margin) * 100 > (weight + margin) * (percent + margin) ||
    (fat + margin) * 100 < (weight - margin) * (percent - margin)
  );
  const exceedsLeanMass = muscle && percent &&
    (muscle - margin) * 100 > (weight + margin) * (100 - percent + margin);
  if (conflict || exceedsLeanMass || (fat && fat >= weight) || (muscle && muscle >= weight) ||
      (fat && muscle && fat + muscle > weight + 3 * margin)) {
    return '체중과 구성 항목이 서로 맞지 않아요. 같은 측정일의 수치와 소수점, 단위를 다시 확인하세요.';
  }
}
