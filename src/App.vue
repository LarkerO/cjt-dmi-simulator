<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useDmiSimulator } from "./composables/useDmiSimulator";
import TargetDistanceBar from "./components/TargetDistanceBar.vue";
import SpeedGauge from "./components/SpeedGauge.vue";
import PlanningArea from "./components/PlanningArea.vue";
import DmiIcon from "./components/DmiIcon.vue";
import DmiModal from "./components/DmiModal.vue";
import SimControlPanel from "./components/SimControlPanel.vue";
import BrakeStatusIcon from "./components/BrakeStatusIcon.vue";
import RbcStatusIcon from "./components/RbcStatusIcon.vue";
const controller = useDmiSimulator();
const {
  state,
  softkeyLabels,
  softkeyEnabled,
  visibleMessages,
  currentKilometerText,
  clockText,
  dateText,
  nextTrackCondition,
} = controller;
const stage = ref<HTMLElement | null>(null),
  screenWidth = ref(640);
let observer: ResizeObserver | null = null;
function resize() {
  if (!stage.value) return;
  screenWidth.value = Math.max(
    640,
    Math.floor(
      Math.min(
        stage.value.clientWidth - (state.showBezel ? 130 : 32),
        ((stage.value.clientHeight - (state.showBezel ? 120 : 32)) * 4) / 3,
      ),
    ),
  );
}
const screenHeight = computed(() => (screenWidth.value * 3) / 4);
const screenStyle = computed(() => ({
  width: `${screenWidth.value}px`,
  height: `${screenHeight.value}px`,
  "--dmi-w": `${screenWidth.value}px`,
  filter: `brightness(${state.brightness / 100})`,
}));
const cell = (x: number, y: number, w: number, h: number) => ({
  position: "absolute" as const,
  left: `calc(${x} * var(--u))`,
  top: `calc(${y} * var(--u))`,
  width: `calc(${w} * var(--u))`,
  height: `calc(${h} * var(--u))`,
});
const blackedOut = computed(
  () => state.level === "CTCS 3" && state.mode === "IS",
);
function hard(key: string) {
  controller.handleHardKey(key);
}
function keydown(e: KeyboardEvent) {
  if (/^F[1-8]$/.test(e.key)) {
    e.preventDefault();
    controller.handleSoftkey(Number(e.key.slice(1)));
  } else if (e.key === "Escape") {
    e.preventDefault();
    hard("ESC");
  } else if (e.key === "Enter" && state.activeModal) {
    e.preventDefault();
    controller.handleSoftkey(6);
  }
}
onMounted(() => {
  resize();
  observer = new ResizeObserver(resize);
  if (stage.value) observer.observe(stage.value);
  window.addEventListener("keydown", keydown);
});
onUnmounted(() => {
  observer?.disconnect();
  window.removeEventListener("keydown", keydown);
});
const hardKeys = [
  ["MENU", "主菜单"],
  ["BRIGHT-", "亮度-"],
  ["BRIGHT+", "亮度+"],
  ["VOL-", "音量-"],
  ["VOL+", "音量+"],
  ["REL", "缓解"],
  ["ALRT", "警惕/确认"],
  ["ESC", "取消"],
];
const toggleBezel = () => {
  state.showBezel = !state.showBezel;
  requestAnimationFrame(resize);
};
</script>
<template>
  <div
    class="w-full h-full flex overflow-hidden"
    :class="`cab-bg-${state.bgTheme}`"
  >
    <main ref="stage" class="flex-1 min-w-0 h-full overflow-auto relative">
      <div
        class="flex flex-col items-center justify-center p-4"
        :style="{
          minWidth: `${screenWidth + (state.showBezel ? 130 : 32)}px`,
          minHeight: `max(100%, ${screenHeight + 120}px)`,
        }"
      >
        <div class="flex gap-2 mb-3 text-xs text-slate-300 self-end">
          <span class="py-1">{{ screenWidth }}×{{ screenHeight }} · 4:3</span>
          <button class="px-2 py-1 bg-slate-800 rounded" @click="toggleBezel">
            {{ state.showBezel ? "纯屏" : "硬件框" }}
          </button>
          <button
            class="px-2 py-1 bg-slate-800 rounded"
            @click="state.showControlPanel = !state.showControlPanel"
          >
            {{ state.showControlPanel ? "收起控制台" : "显示控制台" }}
          </button>
        </div>
        <div
          :class="
            state.showBezel
              ? 'p-3 rounded-xl border border-slate-600 bg-[#242a33] shadow-2xl'
              : ''
          "
        >
          <div
            v-if="state.showBezel"
            class="flex justify-between text-[10px] text-slate-300 pb-2"
          >
            <span>CTCS DMI · 教学仿真</span><span>TB/T 3569—2021 显示参考</span>
          </div>
          <div class="flex gap-2">
            <div
              class="dmi-screen"
              :style="screenStyle"
              data-testid="dmi-screen"
            >
              <div
                v-if="blackedOut"
                class="absolute inset-0 bg-black z-50"
                data-testid="isolated-blackout"
                aria-label="CTCS 3 隔离黑屏"
              />
              <template v-else>
                <div :style="cell(0, 0, 54, 300)" data-region="A">
                  <TargetDistanceBar
                    :target-distance="state.targetDistance"
                    :supervision-zone="state.supervisionZone"
                    :mode="state.mode"
                    :overspeed-warn="state.overspeedWarn"
                    :brake-status="state.brakeStatus"
                    :brake-warning-intensity="state.brakeWarningIntensity"
                    :time-to-intervention="state.timeToIntervention"
                    :current-speed="state.currentSpeed"
                    :permitted-speed="state.permittedSpeed"
                    :intervention-speed="state.interventionSpeed"
                    :continuous-supervision="state.continuousSupervision"
                  />
                </div>
                <div :style="cell(54, 0, 280, 300)" data-region="B">
                  <SpeedGauge
                    :current-speed="state.currentSpeed"
                    :permitted-speed="state.permittedSpeed"
                    :target-speed="state.targetSpeed"
                    :warning-speed="state.warningSpeed"
                    :intervention-speed="state.interventionSpeed"
                    :level="state.level"
                    :mode="state.mode"
                    :supervision-zone="state.supervisionZone"
                    :overspeed-warn="state.overspeedWarn"
                    :brake-status="state.brakeStatus"
                    :upcoming-events="nextTrackCondition"
                    :position-meters="state.positionMeters"
                    :lang="state.lang"
                  />
                </div>
                <div :style="cell(334, 0, 244, 300)">
                  <PlanningArea
                    :level="state.level"
                    :cab-signal="state.cabSignal"
                    :carrier-freq="state.carrierFreq"
                    :position-meters="state.positionMeters"
                    :scale-meters="state.scaleMeters"
                    :current-speed="state.currentSpeed"
                    :permitted-speed="state.permittedSpeed"
                    :target-speed="state.targetSpeed"
                    :target-distance="state.targetDistance"
                    :speed-segments="state.speedSegments"
                    :gradients="state.gradients"
                    :track-events="state.trackEvents"
                    :continuous-supervision="state.continuousSupervision"
                    :max-speed="state.maxSpeed"
                    :service-deceleration="state.serviceDeceleration"
                  />
                </div>
                <div
                  class="dmi-cell dmi-region u-text-12 dmi-num"
                  :style="cell(0, 300, 54, 27)"
                  data-region="C8"
                >
                  {{ state.level }}
                </div>
                <div
                  class="dmi-cell dmi-region"
                  :style="cell(0, 327, 54, 27)"
                  data-region="C9"
                >
                  <BrakeStatusIcon
                    :status="state.brakeStatus"
                    :release-allowed="state.brakeReleaseAllowed"
                  />
                </div>
                <div
                  v-for="(name, i) in ['C5', 'C6', 'C7']"
                  :key="name"
                  class="dmi-cell"
                  :style="cell(54 + i * 35, 300, 35, 54)"
                  :data-region="name"
                />
                <button
                  class="dmi-cell dmi-region u-text-13 text-white text-center"
                  :class="{ 'dmi-ack-flash': state.pendingAck }"
                  :style="cell(159, 300, 70, 54)"
                  data-region="C1"
                  :disabled="
                    !state.pendingAck ||
                    (state.pendingAck === 'ACK_TR' &&
                      state.currentSpeed > 0.1) ||
                    (state.pendingAck === 'ACK_RELEASE' &&
                      !state.brakeReleaseAllowed)
                  "
                  @click="controller.triggerFlashAck"
                >
                  {{ state.pendingAck ? state.pendingAckMessage : "" }}
                </button>
                <div
                  v-for="(name, i) in ['C2', 'C3', 'C4']"
                  :key="name"
                  class="dmi-cell"
                  :style="cell(229 + i * 35, 300, 35, 54)"
                  :data-region="name"
                />
                <div
                  class="dmi-cell dmi-region u-text-16 text-white"
                  :style="cell(334, 300, 244, 50)"
                  data-region="E6-E10"
                >
                  {{ state.stationName }}
                </div>
                <div
                  class="dmi-cell"
                  :style="cell(0, 354, 54, 36)"
                  data-region="E3"
                />
                <div
                  class="dmi-cell dmi-region"
                  :class="{ 'dmi-ack-flash': state.emergencyMessage }"
                  :style="cell(0, 390, 54, 30)"
                  data-region="E4"
                  :title="state.emergencyMessage"
                >
                  <svg
                    v-if="state.emergencyMessage"
                    viewBox="0 0 54 30"
                    class="w-full h-full"
                    aria-label="紧急消息"
                  >
                    <path
                      d="M4 13H18V9L25 15L18 21V17H4ZM34 5H43L49 11V20L43 26H34L28 20V11Z"
                      fill="#bf0002"
                    />
                    <path
                      d="M38.5 9V18M38.5 21V23"
                      stroke="#031122"
                      stroke-width="3"
                    />
                  </svg>
                </div>
                <div
                  class="dmi-cell dmi-region u-text-14 text-white"
                  :style="cell(0, 420, 54, 30)"
                  data-region="E5"
                >
                  {{ state.controlMethod }}
                </div>
                <div
                  class="dmi-cell"
                  :style="cell(0, 450, 54, 30)"
                  data-region="E1"
                />
                <div
                  class="dmi-cell"
                  :style="cell(54, 354, 234, 100)"
                  data-region="E19-E22"
                >
                  <div
                    v-for="(msg, i) in visibleMessages"
                    :key="msg.id"
                    class="h-1/4 flex items-center px-[calc(4*var(--u))] gap-[calc(5*var(--u))] u-text-11"
                    :class="
                      msg.important
                        ? 'text-[#dfdf00]'
                        : i === 0 && state.messageScrollOffset === 0
                          ? 'text-white'
                          : 'text-[#969696]'
                    "
                    :title="msg.textZh"
                  >
                    <span class="dmi-num shrink-0">{{ msg.time }}</span><span
                      class="truncate"
                      >{{ state.lang === "zh" ? msg.textZh : msg.textEn }}</span
                    >
                  </div>
                </div>
                <div
                  class="dmi-cell dmi-region u-text-15 dmi-num text-white"
                  :style="cell(54, 454, 234, 26)"
                  data-region="E23"
                >
                  {{ currentKilometerText }}
                </div>
                <button
                  class="dmi-cell dmi-region u-text-24"
                  :style="cell(288, 354, 46, 63)"
                  data-region="E24"
                  aria-label="向上滚动"
                  :disabled="state.messageScrollOffset === 0"
                  @click="controller.scrollMessages('UP')"
                >
                  ↑
                </button>
                <button
                  class="dmi-cell dmi-region u-text-24"
                  :style="cell(288, 417, 46, 63)"
                  data-region="E25"
                  aria-label="向下滚动"
                  :disabled="
                    state.messageScrollOffset + 4 >= state.messages.length
                  "
                  @click="controller.scrollMessages('DOWN')"
                >
                  ↓
                </button>
                <div
                  v-for="region in [
                    { name: 'E11', x: 334, w: 49 },
                    { name: 'E12', x: 383, w: 49 },
                    { name: 'E13', x: 432, w: 49 },
                    { name: 'E14', x: 481, w: 48.5 },
                    { name: 'E15', x: 529.5, w: 48.5 },
                  ]"
                  :key="region.name"
                  class="dmi-cell dmi-region u-text-22 text-white"
                  :style="cell(region.x, 350, region.w, 50)"
                  :data-region="region.name"
                >
                  <span
                    v-if="
                      region.name === 'E13' &&
                      state.currentSpeed === 0 &&
                      state.positionMeters > 24000
                    "
                    >{{
                      state.platformSide === "LEFT"
                        ? "⇐"
                        : state.platformSide === "RIGHT"
                          ? "⇒"
                          : ""
                    }}</span
                  >
                </div>
                <div
                  class="dmi-cell dmi-region flex-col u-text-12 text-white"
                  :style="cell(334, 400, 65, 80)"
                  data-region="E16a"
                >
                  <span>车次号</span
                  ><span class="dmi-num mt-[calc(6*var(--u))]">{{
                    state.trainNumber
                  }}</span>
                </div>
                <div
                  class="dmi-cell dmi-region"
                  :style="cell(399, 400, 57, 40)"
                  data-region="E16b1"
                >
                  <DmiIcon
                    v-if="state.level === 'CTCS 3' && state.radioRegistered"
                    name="RBC_OK"
                    size="calc(30 * var(--u))"
                  />
                </div>
                <div
                  class="dmi-cell dmi-region"
                  :style="cell(456, 400, 57, 40)"
                  data-region="E16b2"
                >
                  <RbcStatusIcon
                    v-if="state.level === 'CTCS 3'"
                    :status="state.rbcStatus"
                  />
                </div>
                <button
                  class="dmi-cell dmi-region"
                  :style="cell(399, 440, 57, 40)"
                  data-region="E16c"
                  aria-label="放大"
                  :disabled="
                    !state.continuousSupervision || state.scaleMeters === 8000
                  "
                  @click="controller.adjustScale('IN')"
                >
                  <DmiIcon name="ZOOM_IN" size="calc(32 * var(--u))" />
                </button>
                <button
                  class="dmi-cell dmi-region"
                  :style="cell(456, 440, 57, 40)"
                  data-region="E16d"
                  aria-label="缩小"
                  :disabled="
                    !state.continuousSupervision ||
                    state.scaleMeters ===
                      (state.level === 'CTCS 3' ? 32000 : 16000)
                  "
                  @click="controller.adjustScale('OUT')"
                >
                  <DmiIcon name="ZOOM_OUT" size="calc(32 * var(--u))" />
                </button>
                <div
                  class="dmi-cell dmi-region flex-col u-text-10 text-white dmi-num"
                  :style="cell(513, 400, 65, 80)"
                  data-region="E17"
                >
                  <span>{{ clockText }}</span><span
                    class="mt-[calc(6*var(--u))]"
                    >{{ dateText }}</span
                  >
                </div>
                <div
                  :style="cell(578, 0, 62, 480)"
                  data-region="F"
                  class="flex flex-col"
                >
                  <button
                    v-for="(label, i) in softkeyLabels"
                    :key="i"
                    class="dmi-btn flex-1 u-text-14 text-white"
                    :data-testid="`f${i + 1}`"
                    :disabled="!softkeyEnabled[i]"
                    @click="controller.handleSoftkey(i + 1)"
                  >
                    {{ label }}
                  </button>
                </div>
                <div :style="cell(0, 0, 578, 480)" class="pointer-events-none">
                  <div class="pointer-events-auto">
                    <DmiModal
                      :modal="state.activeModal"
                      :state="state"
                      :confirm-enabled="softkeyEnabled[5]"
                      @close="controller.closeModal"
                      @open="state.activeModal = $event"
                      @mode="controller.requestModeChange"
                      @level="controller.requestLevelChange"
                      @brake-test="controller.runBrakeTest"
                      @confirm="controller.confirmModal"
                      @train-data="controller.saveTrainData"
                      @identity="controller.saveIdentity"
                      @carrier="controller.saveCarrier"
                      @rbc="controller.saveRbc"
                    />
                  </div>
                </div>
              </template>
            </div>
            <div
              v-if="state.showBezel"
              class="flex flex-col w-9"
              :style="{ height: `${screenHeight}px` }"
            >
              <button
                v-for="i in 8"
                :key="i"
                class="flex-1 m-0.5 rounded bg-slate-700 text-xs text-white border border-black"
                :aria-label="`硬件 F${i}`"
                :disabled="!softkeyEnabled[i - 1]"
                @click="controller.handleSoftkey(i)"
              >
                F{{ i }}
              </button>
            </div>
          </div>
          <div v-if="state.showBezel" class="flex gap-1 pt-2">
            <button
              v-for="k in hardKeys"
              :key="k[0]"
              class="flex-1 bg-slate-700 text-white text-[10px] py-1.5 rounded border border-black"
              @click="hard(k[0])"
            >
              {{ k[1] }}
            </button>
          </div>
        </div>
      </div>
    </main>
    <SimControlPanel
      v-if="state.showControlPanel"
      :state="state"
      @scenario="controller.simulateScenario"
      @eb="controller.triggerEmergencyBrake"
      @release="controller.releaseBrake"
      @ack="controller.triggerFlashAck"
      @zoom="controller.adjustScale"
      @auto-drive="controller.setAutoDrive"
      @throttle="controller.setThrottle"
      @mode="controller.requestModeChange"
      @rbc="controller.setRbcStatus"
      @atp="controller.setAtpStatus"
      @cab-signal="controller.setCabSignal"
      @brake-test="controller.runBrakeTest"
    />
  </div>
</template>
