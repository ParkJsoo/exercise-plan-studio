import { createEntryId } from '../entryId';
import { everyday, manualCards } from '../everyday';
import { directed, keyOf } from '../rehabOrders';
import { differentSettings, missingSettings, settingsFor, toolKeys, type ToolSettings } from '../tools';
import type { AllowedExercise, Card, Exercise, Kind, Member } from './types';

export const machineCards = {
  legPress: { id: "machine-leg-press", name: "머신 레그 프레스", purpose: "하체 밀기", kind: "resistance",
    equipment: "레그 프레스 머신", instructions: "좌석과 발판 위치를 맞추고 등을 지지한 상태에서 확인한 범위로 발판을 밀어냅니다." },
  hipThrust: { id: "machine-hip-thrust", name: "머신 힙 쓰러스트", purpose: "엉덩관절 펴기", kind: "resistance",
    equipment: "힙 쓰러스트 머신", instructions: "기구에 맞게 골반 패드와 발 위치를 조절하고 확인한 범위에서 엉덩관절을 펴는 동작을 연습합니다." },
  chestPress: { id: "machine-chest-press", name: "머신 체스트 프레스", purpose: "상체 밀기", kind: "resistance",
    equipment: "체스트 프레스 머신", instructions: "좌석과 손잡이 위치를 맞추고 등을 지지한 상태에서 확인한 범위로 손잡이를 밀어냅니다." },
  seatedRow: { id: "machine-seated-row", name: "머신 시티드 로우", purpose: "상체 당기기", kind: "resistance",
    equipment: "시티드 로우 머신", instructions: "좌석과 몸통 지지 위치를 맞추고 몸통을 유지한 채 확인한 범위로 손잡이를 당깁니다." },
} satisfies Record<string, Card>;
export const MACHINE_EQUIPMENT = Object.values(machineCards).map(card => card.equipment);
export const CARDS: Card[] = [
  { id: "squat", name: "맨몸 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "맨몸", instructions: "발을 안정적으로 딛고 앉았다 일어납니다. 처음에는 발이 들리지 않고 반복할 수 있는 깊이로 움직입니다." },
  { id: "chair-squat", name: "의자 앉았다 일어나기", purpose: "하체 밀기", kind: "resistance", equipment: "의자", instructions: "움직이지 않는 의자를 사용해 앉았다 일어납니다. 처음에 의자 높이와 손으로 짚을 곳을 정한 후 같은 조건으로 반복합니다." },
  { id: "goblet-squat", name: "덤벨 고블릿 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "덤벨", instructions: "덤벨을 몸 가까이 유지하고 확인한 가동 범위에서 앉았다 일어납니다." },
  { id: "bridge", name: "힙 브리지", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "맨몸", instructions: "발로 밀어 엉덩이 들기. 허리를 젖히지 않을 높이를 함께 정하세요." },
  { id: "dumbbell-hinge", name: "덤벨 힙 힌지", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "덤벨", instructions: "중립을 유지할 수 있는 범위에서 엉덩이를 뒤로 보내고 일어납니다. 동작을 먼저 지도받습니다." },
  { id: "wall-push", name: "벽 밀기", purpose: "상체 밀기", kind: "resistance", equipment: "맨몸", instructions: "튼튼한 벽 짚고 팔 굽혀 펴기. 몸통은 곧게, 발 위치로 강도 조절." },
  { id: "push-up", name: "지지 높이 조절 푸시업", purpose: "상체 밀기", kind: "resistance", equipment: "맨몸", instructions: "안정적인 지지면과 높이를 확인하고 몸통을 유지하며 팔을 굽혔다 폅니다." },
  { id: "band-row", name: "밴드 로우", purpose: "상체 당기기", kind: "resistance", equipment: "밴드", instructions: "밴드와 고정점의 안전을 확인한 뒤 팔꿈치를 몸 뒤쪽으로 당깁니다." },
  { id: "dumbbell-row", name: "덤벨 로우", purpose: "상체 당기기", kind: "resistance", equipment: "덤벨", instructions: "몸을 안정적으로 지지하고 몸통을 돌리지 않습니다. 한 팔로 덤벨을 당겼다 내리면 하나로 셉니다. 좌우를 번갈아 합산합니다." },
  { id: "bird-dog", name: "버드독", purpose: "몸통 조절", kind: "resistance", equipment: "맨몸", instructions: "네발 기기에서 몸통을 안정적으로 유지합니다. 한쪽 팔 또는 다리를 뻗었다 돌아오면 하나로 셉니다. 좌우를 번갈아 합산합니다." },
  { id: "dead-bug", name: "데드버그", purpose: "몸통 조절", kind: "resistance", equipment: "맨몸", instructions: "누워서 몸통을 안정적으로 유지합니다. 한쪽 팔 또는 다리를 천천히 뻗었다 돌아오면 하나로 셉니다. 좌우를 번갈아 합산합니다." },
  { id: "walk", name: "걷기", purpose: "유산소 활동", kind: "aerobic", equipment: "맨몸", instructions: "평탄하고 안전한 공간에서 대화 가능한 속도로 시작하고 반응을 확인합니다." },
  { id: "cycle", name: "고정식 자전거", purpose: "유산소 활동", kind: "aerobic", equipment: "자전거", instructions: "안장 위치를 맞추고 가벼운 저항으로 시작하여 호흡과 불편 여부를 확인합니다." },
  { id: "warm-up", name: "준비 움직임", purpose: "준비", kind: "mobility", equipment: "맨몸", instructions: "본운동 동작을 편안한 범위와 낮은 노력으로 연습합니다." },
  { id: "cool-down", name: "정리 움직임", purpose: "정리", kind: "mobility", equipment: "맨몸", instructions: "활동 속도를 낮추고 호흡과 불편 여부를 확인합니다." },
  { id: "step-up", name: "스텝박스 스텝업", purpose: "하체 밀기", kind: "resistance", equipment: "스텝박스",
    instructions: "앞을 보고 발 전체를 디딘 뒤 올라갔다 돌아오면 1회입니다. 앞발을 번갈아 디디며 좌우를 합산합니다. 점프하지 않습니다." },
  { id: "ball-squat", name: "메디슨볼 스쿼트", purpose: "하체 밀기", kind: "resistance", equipment: "메디슨볼",
    instructions: "공을 두 손으로 가슴 앞에 고정하고 확인한 범위에서 앉았다 일어납니다. 공을 던지지 않습니다." },
  { id: "barbell-rdl", name: "바벨 루마니안 데드리프트", purpose: "엉덩관절 펴기", kind: "resistance", equipment: "바벨",
    instructions: "무릎을 약간 굽히고 바를 몸 가까이 둡니다. 허리 자세를 유지하며 엉덩이를 뒤로 보냈다가 확인한 범위에서 일어납니다." },
  ...Object.values(machineCards),
  ...manualCards,
];
const defaultAerobicIntensity = "대화가 가능한 노력으로 시작하고 첫 운동에서 호흡을 확인하세요.";
const defaultMobilityIntensity = "편안한 범위에서 호흡이 가쁘지 않은 낮은 노력으로 수행";
export const defaultLoads: Record<Kind, string> = {
  resistance: "가벼운 부하로 동작을 확인하세요. 알맞은 부하가 불분명하면 전문가와 먼저 상의하세요.",
  aerobic: defaultAerobicIntensity,
  mobility: defaultMobilityIntensity,
};
export const defaultExerciseLoad = (kind: Kind): string => defaultLoads[kind];
export const defaultAdjustment = "새롭거나 악화되는 불편, 예상과 다른 반응이 있으면 해당 운동을 중단하고 전문가와 수행 범위를 재확인합니다.";

export function makeExercise(cardId = "squat", tools?: ToolSettings): Exercise {
  const card = CARDS.find((candidate) => candidate.id === cardId);
  const kind = card?.kind ?? "resistance";
  return { id: createEntryId(), cardId, tools: settingsFor(card?.equipment ?? "", tools), name: card?.name ?? "직접 입력 운동", purpose: card?.purpose ?? "", kind,
    equipment: card?.equipment ?? "맨몸", sets: kind === "resistance" ? 2 : null,
    reps: kind === "resistance" ? 8 : null, minutes: kind === "resistance" ? null : 5,
    restSeconds: kind === "resistance" ? 60 : 0,
    intensity: kind === "aerobic" ? defaultAerobicIntensity : kind === "mobility" ? defaultMobilityIntensity : "시작 강도는 자각적 노력 0~10 중 4~6입니다. 처음에는 체감 강도를 확인하세요.",
    load: card && toolKeys(card.equipment).length ? "확인한 장비 설정을 유지하고 바꾸기 전에는 안전한 설정을 다시 확인하세요." : defaultLoads[kind],
    instructions: card?.instructions ?? "", adjustment: defaultAdjustment, sourceQuote: "",
    ...(everyday(cardId) ? {sets:null, reps:null, minutes:null, restSeconds:null, intensity:"", load:"", blockMinutes:null} : {}) };
}

export function canExtendAerobicExercise(exercise: Exercise): boolean {
  if (exercise.kind !== "aerobic" || !["walk", "cycle"].includes(exercise.cardId) || exercise.sourceQuote.trim()) return false;
  const card = CARDS.find(item => item.id === exercise.cardId);
  // Individual instructions can prescribe a maximum duration which the numeric checks do not interpret.
  // Older personal plans carry the original wording. Match the entire set
  // so a different instruction or an individual limit still blocks extension.
  const prior="대화가 가능한 노력으로 시작, 첫 수행에서 전문가 확인";
  const original=exercise.intensity===prior && exercise.load===prior &&
    exercise.adjustment==="새롭거나 악화되는 불편, 예상과 다른 반응이 있으면 해당 운동을 중단하고 담당자와 수행 범위를 재확인합니다.";
  return !!card && exercise.name === card.name && exercise.purpose === card.purpose && exercise.equipment === card.equipment &&
    exercise.instructions === card.instructions && (original || (exercise.intensity === defaultAerobicIntensity &&
    exercise.load === defaultLoads.aerobic && exercise.adjustment === defaultAdjustment));
}

export function equipmentAvailable(member: Member, equipment: string): boolean {
  return equipment === "맨몸" || member.equipment.includes(equipment);
}

export function setupMatches(member: Member, ex: Exercise): boolean {
  return !missingSettings(ex.equipment, ex.tools).length && !differentSettings(ex.equipment, ex.tools, member.tools).length;
}

export function allowedExercise(allowed: AllowedExercise): Exercise {
  const task=directed(allowed.exerciseId);
  const exercise = makeExercise(allowed.exerciseId, allowed.tools);
  exercise.orderId=keyOf(allowed);
  if (task) return {...exercise, name:task.name, purpose:task.purpose, equipment:task.equipment,
    kind:task.id==='r1-slide'||task.id==='r1-stick'?'mobility':'resistance',
    sets:null,reps:null,minutes:null,restSeconds:null,tools:settingsFor(task.equipment,allowed.tools),
    sideDose:structuredClone(allowed.sideDose??{}),intensity:allowed.intensity,instructions:allowed.instructions,
    load:allowed.load??'',adjustment:allowed.adjustment??''};
  return { ...exercise, name: allowed.name || exercise.name, purpose: allowed.purpose || exercise.purpose, kind: allowed.kind || exercise.kind,
    equipment: allowed.equipment || exercise.equipment, sets: allowed.sets ?? null, reps: allowed.reps ?? null, minutes: allowed.minutes ?? null,
    restSeconds: allowed.restSeconds ?? null, intensity: allowed.intensity, instructions: allowed.instructions,
    load: allowed.load ?? "",
    adjustment: allowed.adjustment ?? "" };
}
