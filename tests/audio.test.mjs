import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";
const { DmiAudioEngine, voicePriority, soundPriority } = loadTs(
  "src/utils/audioEngine.ts",
);
test("Annex F voice priority precedes every sound and A0 precedes A1..A12", () => {
  for (let i = 0; i < 12; i++)
    assert.ok(voicePriority(`A${i}`) > voicePriority(`A${i + 1}`));
  for (const priority of Object.values(soundPriority))
    assert.ok(voicePriority("A12") > priority);
  for (const [a, b] of [
    ["S5", "S7"],
    ["S7", "S3"],
    ["S3", "S9"],
    ["S9", "S4"],
    ["S4", "S2"],
    ["S2", "S6"],
    ["S6", "S8"],
  ])
    assert.ok(soundPriority[a] > soundPriority[b]);
});
test("low-priority speech waits; higher-priority speech preempts; repeated voice completes before next cue", () => {
  const oldWindow = globalThis.window,
    oldUtter = globalThis.SpeechSynthesisUtterance;
  const utterances = [];
  let cancelled = 0;
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  globalThis.window = {
    speechSynthesis: {
      speak(u) {
        utterances.push(u);
      },
      cancel() {
        cancelled++;
      },
    },
  };
  try {
    const audio = new DmiAudioEngine();
    audio.speak("目视确认", "A4");
    audio.speak("前方过分相", "A7", 2);
    assert.equal(cancelled, 0);
    assert.equal(audio.activeKey, "A4:目视确认");
    assert.deepEqual(audio.pendingKeys, ["A7:前方过分相"]);
    audio.speak("允许缓解", "A0");
    assert.equal(cancelled, 1);
    assert.equal(audio.activeKey, "A0:允许缓解");
    utterances.at(-1).onend();
    assert.equal(audio.activeKey, "A7:前方过分相");
    assert.equal(utterances.at(-1).text, "前方过分相");
    utterances.at(-1).onend();
    assert.equal(audio.activeKey, "A7:前方过分相");
    utterances.at(-1).onend();
    assert.equal(audio.activeKey, null);
    audio.speak("级间切换", "A1", 2);
    audio.clear();
    assert.equal(audio.activeKey, null);
    assert.deepEqual(audio.pendingKeys, []);
  } finally {
    globalThis.window = oldWindow;
    globalThis.SpeechSynthesisUtterance = oldUtter;
  }
});
test("mute and voice-disabled settings suppress new output", () => {
  const audio = new DmiAudioEngine();
  audio.volume = 0;
  audio.playSound("S7");
  assert.equal(audio.activeKey, null);
  audio.voiceEnabled = false;
  audio.speak("目视确认", "A4");
  assert.equal(audio.activeKey, null);
});
