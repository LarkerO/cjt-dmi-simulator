import type {
  ControlMode,
  GradientSegment,
  SpeedProfileSegment,
  TrainPreset,
} from "../constants/dmiStandard";

export const STOP_EPSILON = 0.1;
export const hasContinuousCurve = (mode: ControlMode) => mode === "FS";
export const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));

// These bounds and decelerations are simulator assumptions, not certified train data.
export function validateTrainData(data: TrainPreset): string | null {
  const bounds: Array<[keyof TrainPreset, number, number]> = [
    ["length", 50, 500],
    ["brakePercentage", 50, 200],
    ["maxSpeed", 40, 350],
    ["axleLoad", 10, 25],
  ];
  for (const [key, lo, hi] of bounds) {
    const n = data[key];
    const labels: Partial<Record<keyof TrainPreset, string>> = {
      length: "列车长度",
      brakePercentage: "制动百分比",
      maxSpeed: "最高速度",
      axleLoad: "轴重",
    };
    if (typeof n !== "number" || !Number.isFinite(n) || n < lo || n > hi)
      return `${labels[key]}必须在 ${lo}～${hi} 范围内`;
  }
  return typeof data.model === "string" && data.model.trim()
    ? null
    : "请选择列车型号";
}

export function gradientAt(gradients: GradientSegment[], pos: number): number {
  let value = 0;
  for (const g of gradients) if (g.startMeters <= pos) value = g.permille;
  return value;
}

export function brakingDeceleration(
  train: TrainPreset,
  gradients: GradientSegment[],
  pos: number,
): number {
  const mechanical =
    ((0.68 * train.brakePercentage) / 145) *
    Math.pow(17 / train.axleLoad, 0.2) *
    (train.length > 300 ? 0.96 : 1);
  const ahead = [
    gradientAt(gradients, pos),
    ...gradients
      .filter((g) => g.startMeters > pos && g.startMeters < pos + 8000)
      .map((g) => g.permille),
  ];
  return clamp(mechanical + Math.min(0, ...ahead) * 0.0098 - 0.06, 0.25, 0.9);
}

export function staticLimitAt(
  segments: SpeedProfileSegment[],
  pos: number,
  max: number,
): number {
  let value = max;
  for (const s of segments)
    if (s.startMeters <= pos) value = Math.min(max, s.speedLimit);
  return value;
}

export function routeEnvelope(
  segments: SpeedProfileSegment[],
  pos: number,
  train: TrainPreset,
  decel: number,
) {
  // An increase takes effect only once the rear of the train has cleared it.
  const tail = pos - train.length;
  let ceiling = staticLimitAt(segments, tail, train.maxSpeed);
  for (const s of segments)
    if (s.startMeters > tail && s.startMeters <= pos)
      ceiling = Math.min(ceiling, s.speedLimit);
  let permitted = ceiling;
  const targets = segments.filter(
    (s) => s.startMeters > pos && s.speedLimit < ceiling,
  );
  let target = targets[0];
  for (const s of targets) {
    const curve =
      Math.sqrt((s.speedLimit / 3.6) ** 2 + 2 * decel * (s.startMeters - pos)) *
      3.6;
    if (curve < permitted) {
      permitted = curve;
      target = s;
    }
  }
  const distance = target ? target.startMeters - pos : 0;
  const targetSpeed = target ? target.speedLimit : ceiling;
  const brakeDistance = Math.max(
    0,
    ((ceiling / 3.6) ** 2 - (targetSpeed / 3.6) ** 2) / (2 * decel),
  );
  return {
    ceiling,
    permitted,
    targetSpeed,
    distance,
    indicationDistance: Math.max(0, distance - brakeDistance),
  };
}

export function speedPresentation(
  speed: number,
  permitted: number,
  intervention: number,
  tsm: boolean,
  inactive = false,
  continuous = true,
) {
  const interventionExceeded = !inactive && speed > intervention;
  const overspeed = !inactive && speed > permitted;
  return {
    needle: interventionExceeded
      ? "#bf0002"
      : overspeed
        ? continuous
          ? "#ea9100"
          : "#dfdf00"
        : tsm && !inactive
          ? "#dfdf00"
          : "#c3c3c3",
    digits: interventionExceeded ? "#ffffff" : "#000000",
  };
}

// Table 1 uses four discrete side lengths against the configured T_square.
export function warningSquareRatio(
  time: number,
  threshold = 10,
  tsm = false,
): number {
  if (!Number.isFinite(time) || time > threshold) return tsm ? 0.1 : 0;
  if (time <= 0) return 1;
  if (time <= threshold / 2) return 0.75;
  if (time < threshold) return 0.5;
  return 0.1;
}
