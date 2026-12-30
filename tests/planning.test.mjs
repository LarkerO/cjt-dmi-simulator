import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";
const { planningProfile } = loadTs("src/core/planningGeometry.ts");
const {
  planningDistanceToXRatio,
  targetDistanceToRatio,
  getPlanningDistanceTicks,
  speedToDialAngle,
} = loadTs("src/constants/dmiStandard.ts");
test("planning first target descends as a curve, later targets remain vertical steps", () => {
  const { points, indication } = planningProfile(
    [
      { startMeters: 0, speedLimit: 350 },
      { startMeters: 5200, speedLimit: 300 },
      { startMeters: 11200, speedLimit: 200 },
    ],
    0,
    16000,
    350,
    0.6,
  );
  assert.ok(indication > 0 && indication < 5200);
  assert.ok(
    points.some(
      (p) =>
        p.distance > indication &&
        p.distance < 5200 &&
        p.speed > 300 &&
        p.speed < 350,
    ),
  );
  assert.deepEqual(
    points.filter((p) => p.distance === 11200).map((p) => p.speed),
    [300, 200],
  );
});
test("planning uses the train max speed and does not display a passed start marker", () => {
  const a = planningProfile(
    [
      { startMeters: 0, speedLimit: 350 },
      { startMeters: 5200, speedLimit: 300 },
    ],
    0,
    8000,
    250,
    0.6,
  );
  assert.ok(a.points.every((p) => p.speed <= 250));
  const b = planningProfile(
    [
      { startMeters: 0, speedLimit: 350 },
      { startMeters: 5200, speedLimit: 300 },
    ],
    5000,
    8000,
    350,
    0.6,
  );
  assert.equal(b.indication, null);
  assert.ok(b.points[0].speed < 350);
});
test("distance mappings preserve linear and logarithmic boundaries and C2 scale range", () => {
  assert.equal(planningDistanceToXRatio(1000, 32000), 1 / 3);
  assert.equal(planningDistanceToXRatio(32000, 32000), 1);
  assert.equal(planningDistanceToXRatio(500, 16000), 1 / 6);
  assert.equal(targetDistanceToRatio(1000), 1);
  assert.equal(targetDistanceToRatio(2000), 1);
  assert.deepEqual(
    getPlanningDistanceTicks(16000),
    [0, 1000, 2000, 4000, 8000, 16000],
  );
});
test("dial mapping preserves fitted reference anchors for both ranges", () => {
  for (const maximum of [400, 450]) {
    assert.equal(speedToDialAngle(0, maximum), 130);
    assert.equal(speedToDialAngle(150, maximum), 265);
    assert.equal(speedToDialAngle(maximum, maximum), 410);
  }
});
