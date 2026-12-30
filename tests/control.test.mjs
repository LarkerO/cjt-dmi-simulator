import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";
const { createDmiController } = loadTs("src/core/dmiController.ts");
const { TRAIN_PRESETS } = loadTs("src/constants/dmiStandard.ts");
const {
  validateTrainData,
  routeEnvelope,
  speedPresentation,
  warningSquareRatio,
  brakingDeceleration,
} = loadTs("src/core/supervision.ts");
const advance = (c, seconds) => {
  for (let i = 0; i < Math.round(seconds * 10); i++) c.step(0.1);
};
function parked() {
  const c = createDmiController();
  c.simulateScenario("STANDBY");
  c.saveTrainData({ ...TRAIN_PRESETS[0] });
  c.runBrakeTest();
  advance(c, 2);
  return c;
}

test("zero permission beyond stop target trips and locks emergency brake", () => {
  const c = createDmiController();
  Object.assign(c.state, {
    positionMeters: 25300,
    currentSpeed: 80,
    autoDrive: false,
    controlMethod: "人控",
  });
  c.step(0.1);
  assert.equal(c.state.mode, "TR");
  assert.equal(c.state.brakeStatus, "EB");
  assert.equal(c.state.pendingAck, "ACK_TR");
  assert.equal(c.releaseBrake(), false);
});
test("red cab signal at nonzero speed triggers intervention for zero permission", () => {
  const c = createDmiController();
  Object.assign(c.state, {
    level: "CTCS 0",
    mode: "CS",
    cabSignal: "H",
    autoDrive: false,
    controlMethod: "人控",
    currentSpeed: 20,
  });
  c.step(0.1);
  assert.equal(c.state.permittedSpeed, 0);
  assert.equal(c.state.brakeStatus, "EB");
});
test("F7, C1 and FS cannot clear moving emergency brake", () => {
  const c = createDmiController();
  c.triggerEmergencyBrake();
  c.handleSoftkey(7);
  c.handleSoftkey(6);
  c.triggerFlashAck();
  c.requestModeChange("FS");
  assert.equal(c.state.brakeStatus, "EB");
  assert.equal(c.state.pendingAck, "ACK_RELEASE");
});
test("trip cannot acknowledge while moving; at standstill PT still requires separate release", () => {
  const c = createDmiController();
  c.requestModeChange("TR");
  assert.equal(c.triggerFlashAck(), false);
  assert.equal(c.state.mode, "TR");
  advance(c, 150);
  assert.equal(c.state.currentSpeed, 0);
  assert.equal(c.triggerFlashAck(), true);
  assert.equal(c.state.mode, "PT");
  assert.equal(c.state.brakeStatus, "EB");
  assert.equal(c.releaseBrake(), true);
  assert.equal(c.state.brakeStatus, "NONE");
});
test("pending trip cannot be overwritten by mode or level requests or escape", () => {
  const c = createDmiController();
  c.requestModeChange("TR");
  c.requestModeChange("OS");
  c.requestLevelChange("CTCS 2");
  c.handleHardKey("ESC");
  assert.equal(c.state.pendingAck, "ACK_TR");
  assert.equal(c.state.mode, "TR");
});
test("standby rejects manual traction, auto-drive, and data-less FS", () => {
  const c = createDmiController();
  c.simulateScenario("STANDBY");
  c.setThrottle(100);
  advance(c, 10);
  assert.equal(c.state.currentSpeed, 0);
  assert.equal(c.setAutoDrive(true), false);
  assert.equal(c.requestModeChange("FS"), false);
});
test("all driver mode changes are checked again at acknowledgement", () => {
  const c = parked();
  assert.equal(c.requestModeChange("OS"), true);
  c.state.currentSpeed = 1;
  c.triggerFlashAck();
  assert.equal(c.state.mode, "SB");
});
test("low priority acknowledgement expires, critical brake acknowledgement remains", () => {
  const c = parked();
  c.requestModeChange("OS");
  advance(c, 31);
  assert.equal(c.state.pendingAck, null);
  c.triggerEmergencyBrake();
  advance(c, 31);
  assert.equal(c.state.pendingAck, "ACK_RELEASE");
});
test("stale mode confirmation is invalidated after level change", () => {
  const c = parked();
  c.requestModeChange("OS");
  c.requestLevelChange("CTCS 2");
  assert.equal(c.state.pendingAck, "ACK_LEVEL_C2");
  c.triggerFlashAck();
  assert.equal(c.state.level, "CTCS 2");
  assert.equal(c.state.pendingAck, null);
  assert.equal(c.state.mode, "SB");
});
test("RBC outage commands service brake and times out to EB without fabricating recovery", () => {
  const c = createDmiController();
  c.setRbcStatus("ERR");
  assert.equal(c.state.brakeStatus, "SB");
  advance(c, 6);
  assert.equal(c.state.brakeStatus, "EB");
  assert.equal(c.releaseBrake(), false);
  c.state.currentSpeed = 0;
  c.setRbcStatus("OK");
  assert.equal(c.releaseBrake(), true);
});
test("ATP failure locks EB until fault clears and train stops", () => {
  const c = createDmiController();
  c.setAtpStatus("FAULT");
  assert.equal(c.state.brakeStatus, "EB");
  c.state.currentSpeed = 0;
  assert.equal(c.releaseBrake(), false);
  c.setAtpStatus("OK");
  assert.equal(c.releaseBrake(), true);
});
test("C3 transition cannot fabricate RBC connectivity", () => {
  const c = parked();
  c.requestLevelChange("CTCS 2");
  c.triggerFlashAck();
  c.setRbcStatus("ERR");
  assert.equal(c.requestLevelChange("CTCS 3"), false);
  assert.equal(c.state.rbcStatus, "ERR");
});
test("CTCS0 is explicitly non-continuous and cannot enter FS", () => {
  const c = parked();
  c.requestLevelChange("CTCS 0");
  c.triggerFlashAck();
  assert.equal(c.state.mode, "SB");
  c.startMission();
  assert.equal(c.state.mode, "CS");
  assert.equal(c.state.continuousSupervision, false);
  assert.equal(c.requestModeChange("FS"), false);
});
test("brake self test observes SB EB release feedback and valid startup", () => {
  const c = parked();
  assert.equal(c.state.brakeTestState, "PASSED");
  assert.equal(c.state.brakeStatus, "NONE");
  assert.equal(c.startMission(), true);
  assert.equal(c.state.mode, "FS");
});
test("missing brake feedback fails test instead of passing on timer", () => {
  const c = createDmiController();
  c.simulateScenario("STANDBY");
  c.saveTrainData({ ...TRAIN_PRESETS[0] });
  c.runBrakeTest();
  c.state.brakeTestFeedbackHealthy = false;
  advance(c, 2);
  assert.equal(c.state.brakeTestState, "FAILED");
  assert.equal(c.state.brakeStatus, "EB");
  assert.equal(c.releaseBrake(), false);
  c.state.brakeTestFeedbackHealthy = true;
  assert.equal(c.releaseBrake(), true);
});
test("cannot run brake test in motion or overwrite existing EB", () => {
  const c = createDmiController();
  assert.equal(c.runBrakeTest(), false);
  c.triggerEmergencyBrake();
  assert.equal(c.runBrakeTest(), false);
  assert.equal(c.state.brakeStatus, "EB");
});
test("dispose prevents delayed self-test completion and simulation steps", () => {
  const c = createDmiController();
  c.simulateScenario("STANDBY");
  c.saveTrainData({ ...TRAIN_PRESETS[0] });
  c.runBrakeTest();
  c.dispose();
  advance(c, 3);
  assert.equal(c.state.brakeTestState, "TESTING");
  assert.equal(c.state.elapsedSeconds, 0);
});
for (const [key, value] of [
  ["length", -1],
  ["length", Infinity],
  ["brakePercentage", 0],
  ["maxSpeed", NaN],
  ["maxSpeed", 500],
  ["axleLoad", -1],
])
  test(`reject invalid train ${key}=${value}`, () => {
    assert.ok(validateTrainData({ ...TRAIN_PRESETS[0], [key]: value }));
    const c = parked();
    const before = c.state[key === "length" ? "trainLength" : key];
    assert.equal(c.saveTrainData({ ...TRAIN_PRESETS[0], [key]: value }), false);
    assert.equal(c.state[key === "length" ? "trainLength" : key], before);
  });
test("data save is blocked in motion; successful save invalidates previous brake test", () => {
  const c = createDmiController();
  assert.equal(c.saveTrainData({ ...TRAIN_PRESETS[1] }), false);
  const p = parked();
  assert.equal(p.saveTrainData({ ...TRAIN_PRESETS[1] }), true);
  assert.equal(p.state.brakeTestState, "IDLE");
  assert.equal(p.startMission(), false);
});
test("train rear must clear speed increase", () => {
  const segments = [
    { startMeters: 0, speedLimit: 80 },
    { startMeters: 1000, speedLimit: 160 },
  ];
  assert.equal(
    routeEnvelope(segments, 1100, TRAIN_PRESETS[0], 0.5).ceiling,
    80,
  );
  assert.equal(
    routeEnvelope(segments, 1210, TRAIN_PRESETS[0], 0.5).ceiling,
    160,
  );
});
test("brake model responds to train data and downgrade", () => {
  const base = brakingDeceleration(
    TRAIN_PRESETS[0],
    [{ startMeters: 0, permille: 0 }],
    0,
  );
  assert.ok(
    brakingDeceleration({ ...TRAIN_PRESETS[0], brakePercentage: 100 }, [], 0) <
      base,
  );
  assert.ok(
    brakingDeceleration(
      TRAIN_PRESETS[0],
      [{ startMeters: 0, permille: -10 }],
      0,
    ) < base,
  );
});
test("approach scene clears stale state and stops near target without EB", () => {
  const c = createDmiController();
  c.requestModeChange("TR");
  c.simulateScenario("APPROACH_STOP");
  assert.equal(c.state.pendingAck, null);
  assert.equal(c.state.brakeStatus, "NONE");
  advance(c, 500);
  assert.equal(c.state.brakeStatus, "NONE");
  assert.equal(c.state.missionComplete, true);
  assert.ok(
    c.state.positionMeters >= 25195 && c.state.positionMeters <= 25200,
    JSON.stringify(c.state),
  );
  assert.equal(c.state.currentSpeed, 0);
});
test("baseline automated drive completes loops without emergency brake or trip", () => {
  const c = createDmiController();
  let eb = false;
  for (let i = 0; i < 24000; i++) {
    c.step(0.1);
    eb ||= c.state.brakeStatus === "EB" || c.state.mode === "TR";
  }
  assert.equal(eb, false);
  assert.ok(
    c.state.completedRuns >= 2,
    `completed ${c.state.completedRuns}, pos ${c.state.positionMeters}`,
  );
});
test("human control disables auto manipulation and preserves manual throttle", () => {
  const c = createDmiController();
  c.setAutoDrive(false);
  c.setThrottle(35);
  advance(c, 1);
  assert.equal(c.state.autoDrive, false);
  assert.equal(c.state.controlMethod, "人控");
  assert.equal(c.state.throttlePercent, 35);
});
test("pause freezes physics but fault and permission remain refreshed", () => {
  const c = createDmiController();
  c.state.paused = true;
  const pos = c.state.positionMeters;
  c.setAtpStatus("FAULT");
  advance(c, 1);
  assert.equal(c.state.positionMeters, pos);
  assert.equal(c.state.brakeStatus, "EB");
});
test("vigilance acknowledgement precedes release so emergency recovery cannot deadlock", () => {
  const c = createDmiController();
  Object.assign(c.state, {
    level: "CTCS 0",
    mode: "CS",
    cabSignal: "U",
    currentSpeed: 10,
    autoDrive: false,
    controlMethod: "人控",
  });
  advance(c, 61);
  c.triggerEmergencyBrake();
  advance(c, 20);
  assert.equal(c.state.pendingAck, "ACK_VIGILANCE");
  c.triggerFlashAck();
  assert.equal(c.state.pendingAck, "ACK_RELEASE");
  assert.equal(c.releaseBrake(), true);
});
test("post-trip travel has a bounded authority and trips again when it runs out", () => {
  const c = parked();
  c.requestModeChange("TR");
  c.triggerFlashAck();
  c.releaseBrake();
  c.state.positionMeters += 201;
  c.step(0.1);
  assert.equal(c.state.mode, "TR");
  assert.equal(c.state.brakeStatus, "EB");
});
test("C2 partial mode shows a fixed cap without a continuous planning curve", () => {
  const c = parked();
  c.requestLevelChange("CTCS 2");
  c.triggerFlashAck();
  assert.equal(c.requestModeChange("PS"), true);
  assert.equal(c.state.permittedSpeed, 45);
  assert.equal(c.state.continuousSupervision, false);
});
test("changing an uninitialised standby to CTCS0 does not bypass task startup", () => {
  const c = createDmiController();
  c.simulateScenario("STANDBY");
  c.requestLevelChange("CTCS 0");
  c.triggerFlashAck();
  assert.equal(c.state.mode, "SB");
  assert.equal(c.startMission(), false);
});
test("absolute stop holds emergency brake until the input clears", () => {
  const c = parked();
  c.state.absoluteStop = true;
  c.step(0.1);
  assert.equal(c.state.brakeStatus, "EB");
  assert.equal(c.releaseBrake(), false);
  c.state.absoluteStop = false;
  assert.equal(c.releaseBrake(), true);
});
test("shunting forbidden blocks new SH request and brakes an existing SH run", () => {
  const c = parked();
  c.state.shuntingForbidden = true;
  assert.equal(c.requestModeChange("SH"), false);
  c.state.shuntingForbidden = false;
  c.requestModeChange("SH");
  c.triggerFlashAck();
  c.state.shuntingForbidden = true;
  c.step(0.1);
  assert.equal(c.state.brakeStatus, "SB");
  assert.equal(c.releaseBrake(), false);
});
test("manual signal injection persists until automatic route signalling is restored", () => {
  const c = createDmiController();
  c.setCabSignal("L5");
  c.step(0.1);
  assert.equal(c.state.cabSignal, "L5");
  c.state.cabSignalAutomatic = true;
  c.step(0.1);
  assert.equal(c.state.cabSignal, "L4");
});
test("modal F keys cannot run original menu actions", () => {
  const c = createDmiController();
  c.handleSoftkey(1);
  c.handleSoftkey(1);
  assert.equal(c.state.activeModal, "DRIVER_ID");
  c.handleSoftkey(2);
  assert.equal(c.state.activeModal, "DRIVER_ID");
  c.handleSoftkey(8);
  assert.equal(c.state.activeModal, null);
});
test("F6 start and F7 release require confirmation and can be cancelled", () => {
  const c = parked();
  c.handleSoftkey(6);
  assert.equal(c.state.mode, "SB");
  c.handleSoftkey(8);
  assert.equal(c.state.mode, "SB");
  c.handleSoftkey(6);
  c.handleSoftkey(6);
  assert.equal(c.state.mode, "FS");
});
test("C2 and C3 OTHER menus follow separate reference layouts", () => {
  const c = parked();
  c.handleSoftkey(5);
  assert.deepEqual(c.softkeyLabels.value.slice(0, 4), [
    "制动测试",
    "音量",
    "亮度",
    "软件版本",
  ]);
  c.handleSoftkey(8);
  c.requestLevelChange("CTCS 2");
  c.triggerFlashAck();
  c.handleSoftkey(5);
  assert.deepEqual(c.softkeyLabels.value.slice(0, 3), [
    "音量",
    "亮度",
    "软件版本",
  ]);
});
test("DATA up/down keys scroll messages without changing carrier frequency", () => {
  const c = parked();
  for (let i = 0; i < 8; i++) c.pushMessage(`消息${i}`);
  const carrier = c.state.carrierFreq;
  c.handleSoftkey(1);
  c.handleSoftkey(5);
  assert.equal(c.state.messageScrollOffset, 1);
  assert.equal(c.state.carrierFreq, carrier);
  assert.equal(c.state.activeModal, null);
  c.handleSoftkey(4);
  assert.equal(c.state.messageScrollOffset, 0);
});
test("selecting SH again exits to FS through the same guards", () => {
  const c = parked();
  c.requestModeChange("SH");
  c.triggerFlashAck();
  assert.equal(c.state.mode, "SH");
  assert.equal(c.requestModeChange("SH"), true);
  assert.equal(c.state.mode, "FS");
});
test("A1 warning uses four discrete time bands", () => {
  assert.equal(warningSquareRatio(Infinity), 0);
  assert.equal(warningSquareRatio(11), 0);
  assert.equal(warningSquareRatio(10), 0.1);
  assert.equal(warningSquareRatio(8), 0.5);
  assert.equal(warningSquareRatio(5), 0.75);
  assert.equal(warningSquareRatio(0), 1);
  assert.equal(warningSquareRatio(11, 10, true), 0.1);
});
test("needle and digits depend on boundary speed, not latched brake status", () => {
  assert.equal(speedPresentation(100.01, 100, 112, false).needle, "#ea9100");
  assert.equal(speedPresentation(112, 100, 112, true).digits, "#000000");
  assert.equal(speedPresentation(112.01, 100, 112, true).digits, "#ffffff");
  assert.equal(speedPresentation(0, 0, 0, false, true).needle, "#c3c3c3");
  assert.equal(
    speedPresentation(41, 40, 45, false, false, false).needle,
    "#dfdf00",
  );
});

test("deterministic interleaved commands preserve emergency and numeric invariants", () => {
  const c = createDmiController();
  let seed = 20261230;
  const modes = [
    "FS",
    "PS",
    "OS",
    "SH",
    "CO",
    "SB",
    "IS",
    "SL",
    "CS",
    "TR",
    "PT",
    "NL",
  ];
  const levels = ["CTCS 0", "CTCS 2", "CTCS 3"];
  for (let i = 0; i < 1500; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const previousBrake = c.state.brakeStatus,
      previousSpeed = c.state.currentSpeed;
    const op = seed % 10;
    if (op === 0) c.requestModeChange(modes[(seed >>> 8) % modes.length]);
    else if (op === 1)
      c.requestLevelChange(levels[(seed >>> 8) % levels.length]);
    else if (op === 2) c.triggerFlashAck();
    else if (op === 3) c.releaseBrake();
    else if (op === 4) c.triggerEmergencyBrake();
    else if (op === 5) c.setThrottle(((seed >>> 8) % 201) - 100);
    else if (op === 6) c.setAutoDrive(Boolean(seed & 256));
    else if (op === 7) c.setRbcStatus(seed & 256 ? "OK" : "ERR");
    else if (op === 8) c.setAtpStatus(seed & 256 ? "OK" : "FAULT");
    else c.handleHardKey("ESC");
    c.step(0.1);
    if (previousBrake === "EB" && previousSpeed > 0.1)
      assert.equal(c.state.brakeStatus, "EB", `command ${i}/${op}`);
    if (c.state.mode === "TR") assert.equal(c.state.brakeStatus, "EB");
    assert.ok(
      Number.isFinite(c.state.positionMeters) &&
        Number.isFinite(c.state.currentSpeed) &&
        Number.isFinite(c.state.permittedSpeed),
    );
    assert.ok(c.state.currentSpeed >= 0 && c.state.permittedSpeed >= 0);
    assert.ok(!(c.state.level === "CTCS 0" && c.state.mode === "FS"));
  }
});
