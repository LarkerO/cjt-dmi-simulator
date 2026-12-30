import type { SpeedProfileSegment } from "../constants/dmiStandard";
import { staticLimitAt } from "./supervision";

/** 7.5.7.4: first descending target uses a slope; later changes remain steps. */
export function planningProfile(
  segments: SpeedProfileSegment[],
  position: number,
  range: number,
  maxSpeed: number,
  decel: number,
) {
  const current = staticLimitAt(segments, position, maxSpeed);
  const upcoming = segments.filter(
    (s) => s.startMeters > position && s.startMeters <= position + range,
  );
  const first = upcoming.find((s) => s.speedLimit < current);
  const points: Array<{ distance: number; speed: number }> = [];
  const brakeDistance = first
    ? Math.max(
        0,
        ((current / 3.6) ** 2 - (first.speedLimit / 3.6) ** 2) / (2 * decel),
      )
    : 0;
  const startDistance = first
    ? first.startMeters - position - brakeDistance
    : -1;
  const indication =
    startDistance >= 0 && startDistance <= range ? startDistance : null;
  points.push({ distance: 0, speed: current });
  let speed = current;
  for (const s of upcoming) {
    const distance = s.startMeters - position;
    if (s === first) {
      const start = Math.max(0, distance - brakeDistance);
      const atOrigin = Math.min(
        current,
        Math.sqrt((s.speedLimit / 3.6) ** 2 + 2 * decel * distance) * 3.6,
      );
      if (start === 0) points[0].speed = atOrigin;
      points.push({ distance: start, speed: start === 0 ? atOrigin : speed });
      for (let i = 1; i <= 32; i++) {
        const d = start + ((distance - start) * i) / 32;
        points.push({
          distance: d,
          speed: Math.min(
            current,
            Math.sqrt((s.speedLimit / 3.6) ** 2 + 2 * decel * (distance - d)) *
              3.6,
          ),
        });
      }
    } else {
      points.push({ distance, speed });
      points.push({ distance, speed: Math.min(maxSpeed, s.speedLimit) });
    }
    speed = Math.min(maxSpeed, s.speedLimit);
  }
  points.push({ distance: range, speed });
  return { points, indication };
}
