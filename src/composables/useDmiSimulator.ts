import { onMounted, onUnmounted, watch } from "vue";
import { createDmiController } from "../core/dmiController";
import { dmiAudio } from "../utils/dmiAudio";
export type {
  DmiState,
  BrakeStatus,
  ModalType,
  BgTheme,
  SoftkeyMode,
} from "../core/dmiController";

export function useDmiSimulator() {
  const controller = createDmiController(dmiAudio);
  const { state } = controller;
  let raf = 0,
    previous = 0;
  function tick(now: number) {
    const dt = previous ? Math.min(0.1, (now - previous) / 1000) : 0;
    previous = now;
    controller.step(dt);
    raf = requestAnimationFrame(tick);
  }
  const stop = watch(
    () => [state.volume, state.voiceEnabled] as const,
    ([volume, voice]) => {
      dmiAudio.volume = volume;
      dmiAudio.voiceEnabled = voice;
      if (!voice || volume === 0) dmiAudio.clear();
    },
    { immediate: true },
  );
  const stopRefresh = watch(
    () =>
      [
        state.mode,
        state.level,
        state.rbcStatus,
        state.atpStatus,
        state.cabSignal,
        state.maxSpeed,
        state.autoDrive,
      ] as const,
    () => controller.refresh(),
  );
  onMounted(() => {
    raf = requestAnimationFrame(tick);
  });
  onUnmounted(() => {
    cancelAnimationFrame(raf);
    stop();
    stopRefresh();
    controller.dispose();
  });
  return controller;
}
