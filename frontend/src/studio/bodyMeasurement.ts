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
