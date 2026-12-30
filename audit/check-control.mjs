// Recheck current controller directly; original audit observations are in control-results-before.json.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { loadTs } from "../tests/load-ts.mjs";
const { createDmiController } = loadTs("src/core/dmiController.ts");
const tests = spawnSync(
  process.execPath,
  [
    "--test",
    "--test-reporter=tap",
    "tests/control.test.mjs",
    "tests/audio.test.mjs",
    "tests/planning.test.mjs",
  ],
  { encoding: "utf8" },
);
const counts = Object.fromEntries(
  [...tests.stdout.matchAll(/^# (tests|pass|fail) (\d+)$/gm)].map((m) => [
    m[1],
    Number(m[2]),
  ]),
);
function run(scenario, seconds) {
  const c = createDmiController();
  if (scenario) c.simulateScenario(scenario);
  let emergency = false,
    trip = false;
  for (let i = 0; i < seconds * 10; i++) {
    c.step(0.1);
    emergency ||= c.state.brakeStatus === "EB";
    trip ||= c.state.mode === "TR";
  }
  const s = c.state;
  return {
    seconds,
    completedRuns: s.completedRuns,
    position: s.positionMeters,
    speed: s.currentSpeed,
    missionComplete: s.missionComplete,
    emergency,
    trip,
  };
}
const baseline = run(null, 2400),
  approach = run("APPROACH_STOP", 500);
const passed =
  tests.status === 0 &&
  baseline.completedRuns >= 2 &&
  !baseline.emergency &&
  !baseline.trip &&
  approach.missionComplete &&
  approach.position >= 25195 &&
  approach.position <= 25200 &&
  !approach.emergency;
const report = {
  passed,
  unitTests: counts,
  baseline,
  approach,
  notes: [
    "Original unsupported RSM capability removed; no release-speed authority is invented.",
    "These are simulator regression results, not hardware or ATP certification.",
  ],
};
fs.writeFileSync(
  "audit/control-results.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report, null, 2));
if (!passed) {
  console.error(tests.stdout, tests.stderr);
  process.exitCode = 1;
}
