<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useDmiSimulator } from '@/composables/useDmiSimulator'
import TargetDistanceBar from '@/components/TargetDistanceBar.vue'
import SpeedGauge from '@/components/SpeedGauge.vue'
import PlanningArea from '@/components/PlanningArea.vue'
import DmiIcon from '@/components/DmiIcon.vue'
import DmiModal from '@/components/DmiModal.vue'
import SimControlPanel from '@/components/SimControlPanel.vue'

const {
  state,
  softkeyLabels,
  visibleMessages,
  currentKilometerText,
  clockText,
  dateText,
  nextTrackCondition,
  pushMessage,
  triggerFlashAck,
  requestModeChange,
  requestLevelChange,
  runBrakeTest,
  triggerEmergencyBrake,
  releaseBrake,
  adjustScale,
  scrollMessages,
  simulateScenario,
  handleSoftkey,
  handleHardKey,
} = useDmiSimulator()

// 严格计算 4:3 屏幕最大可用尺寸，确保任意窗口分辨率下维持 4:3 比例且文字等比缩放
const stageRef = ref<HTMLElement | null>(null)
const screenWidth = ref(640)
const screenHeight = ref(480)
let ro: ResizeObserver | null = null

function updateScreenSize() {
  const el = stageRef.value
  if (!el) return
  const padX = state.showBezel ? 104 : 24
  const padY = state.showBezel ? 84 : 24
  const availW = Math.max(240, el.clientWidth - padX)
  const availH = Math.max(180, el.clientHeight - padY)

  if (availW / availH > 4 / 3) {
    screenHeight.value = Math.floor(availH)
    screenWidth.value = Math.floor((availH * 4) / 3)
  } else {
    screenWidth.value = Math.floor(availW)
    screenHeight.value = Math.floor((availW * 3) / 4)
  }
}

onMounted(() => {
  updateScreenSize()
  if (stageRef.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => updateScreenSize())
    ro.observe(stageRef.value)
  }
  window.addEventListener('resize', updateScreenSize)
})

onUnmounted(() => {
  ro?.disconnect()
  window.removeEventListener('resize', updateScreenSize)
})

const bgClass = computed(() => {
  if (state.bgTheme === 'matte') return 'cab-bg-matte'
  if (state.bgTheme === 'pure') return 'cab-bg-pure'
  return 'cab-bg-industrial'
})

const screenStyle = computed(() => ({
  width: `${screenWidth.value}px`,
  height: `${screenHeight.value}px`,
  '--dmi-w': `${screenWidth.value}px`,
  filter: `brightness(${state.brightness / 100})`,
}))

function togglePanel() {
  state.showControlPanel = !state.showControlPanel
  requestAnimationFrame(updateScreenSize)
}

function toggleBezel() {
  state.showBezel = !state.showBezel
  requestAnimationFrame(updateScreenSize)
}

const rbcIconName = computed(() => {
  if (state.rbcStatus === 'OK') return 'RBC_OK'
  if (state.rbcStatus === 'CONN') return 'RBC_CONN'
  return 'RBC_ERR'
})

// C1 闪烁图标选择
const ackIconName = computed(() => {
  switch (state.pendingAck) {
    case 'ACK_OS': return 'ACK_OS'
    case 'ACK_SH': return 'ACK_SH'
    case 'ACK_CO': return 'ACK_CO'
    case 'ACK_LEVEL_C2':
    case 'ACK_LEVEL_C3': return 'ACK_LEVEL'
    case 'ACK_RELEASE': return 'BRAKE_REL'
    default: return 'ACK_VIGILANCE'
  }
})

const bottomHardKeys = [
  { id: 'MENU', label: '主菜单' },
  { id: 'BRIGHT-', label: '亮度-' },
  { id: 'BRIGHT+', label: '亮度+' },
  { id: 'VOL-', label: '音量-' },
  { id: 'VOL+', label: '音量+' },
  { id: 'REL', label: '缓解' },
  { id: 'ALRT', label: '警惕/确认' },
  { id: 'ESC', label: '取消' },
]
</script>

<template>
  <div class="w-full h-full flex overflow-hidden relative" :class="bgClass">
    <!-- 主显示舞台: 非 4:3 留白区域自动呈现驾驶台背景 -->
    <main
      ref="stageRef"
      class="flex-1 h-full flex items-center justify-center relative overflow-hidden"
    >
      <!-- 右上角浮动快捷条 -->
      <div class="absolute top-3 right-3 z-20 flex items-center gap-2">
        <span class="hidden sm:inline text-[10px] text-slate-400/85 bg-black/45 border border-white/10 px-2 py-1 rounded tabular-nums">
          4:3 · {{ screenWidth }}×{{ screenHeight }}
        </span>
        <button
          class="text-[11px] px-2.5 py-1 rounded bg-slate-900/85 hover:bg-slate-800 border border-white/15 text-slate-200 cursor-pointer backdrop-blur"
          @click="toggleBezel"
        >
          {{ state.showBezel ? '纯屏 4:3' : '300T 硬件框' }}
        </button>
        <button
          v-if="!state.showControlPanel"
          class="text-[11px] px-2.5 py-1 rounded bg-sky-600/85 hover:bg-sky-500 border border-sky-400/50 text-white cursor-pointer backdrop-blur shadow"
          @click="togglePanel"
        >
          ◂ 控制台
        </button>
      </div>

      <!-- 300T / CR400BF 硬件外框 (右侧配对 F1~F8 物理按键，内部 LCD 严格 4:3) -->
      <div
        class="transition-all duration-150 flex flex-col items-center justify-center"
        :class="
          state.showBezel
            ? 'rounded-xl bg-gradient-to-b from-[#2e353f] via-[#1f242c] to-[#161a20] p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.16)] border border-[#3d4654]'
            : ''
        "
      >
        <!-- 外框顶部铭牌 -->
        <div
          v-if="state.showBezel"
          class="w-full flex items-center justify-between px-2 pb-2 text-[10px] text-slate-400 tracking-wider select-none"
        >
          <div class="flex items-center gap-2">
            <span class="font-bold text-slate-200">CTCS-300T / CR400 DMI</span>
            <span class="opacity-65">TB/T 3569—2021</span>
          </div>
          <div class="flex items-center gap-3">
            <div class="flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
              <span>PWR</span>
            </div>
            <div class="flex items-center gap-1">
              <span
                class="w-1.5 h-1.5 rounded-full"
                :class="state.brakeStatus === 'EB' ? 'bg-red-500 shadow-[0_0_6px_#ef4444]' : state.overspeedWarn ? 'bg-amber-400' : 'bg-slate-600'"
              />
              <span>ALM</span>
            </div>
          </div>
        </div>

        <!-- 屏体 + 硬件右侧 F1~F8 物理键行 -->
        <div class="flex items-stretch gap-2">
          <!-- ========== 严格 4:3 (640 × 480) TB/T 3569—2021 标准显示屏 ========== -->
          <div
            class="dmi-screen shadow-[inset_0_0_0_2px_#000,0_0_0_1px_rgba(255,255,255,0.08)]"
            :style="screenStyle"
          >
            <!-- 640×480 主分割: 左侧主显区 580px (90.625%) | 右侧 F1~F8 功能键 60px (9.375%) -->
            <div class="w-full h-full flex">
              <!-- ===== 左中主显区 (580 × 480) ===== -->
              <div class="h-full flex flex-col" style="width: 90.625%">
                <!-- 上部 A+B+C+D (580 × 350 = 72.9167%) -->
                <div class="w-full flex" style="height: 72.9167%">
                  <!-- 左侧 A+B+C (334 / 580 = 57.5862%) -->
                  <div class="h-full flex flex-col" style="width: 57.5862%">
                    <!-- A区 + B区 (334 × 300 = 85.7143% of 350) -->
                    <div class="w-full flex" style="height: 85.7143%">
                      <!-- A区: 54 / 334 = 16.1677% -->
                      <div class="h-full" style="width: 16.1677%">
                        <TargetDistanceBar
                          :target-distance="state.targetDistance"
                          :supervision-zone="state.supervisionZone"
                          :mode="state.mode"
                          :overspeed-warn="state.overspeedWarn"
                          :brake-status="state.brakeStatus"
                          :brake-warning-intensity="state.brakeWarningIntensity"
                        />
                      </div>

                      <!-- B区: 280 / 334 = 83.8323% -->
                      <div class="h-full" style="width: 83.8323%">
                        <SpeedGauge
                          :current-speed="state.currentSpeed"
                          :permitted-speed="state.permittedSpeed"
                          :target-speed="state.targetSpeed"
                          :warning-speed="state.warningSpeed"
                          :intervention-speed="state.interventionSpeed"
                          :release-speed="state.releaseSpeed"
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
                    </div>

                    <!-- C区: 补充驾驶信息区 (334 × 50 = 14.2857% of 350) -->
                    <!-- 标准宽度: C8(54) + C2(37) + C3(37) + C4(37) + C1(58) + C5(37) + C6(37) + C7(37) = 334 -->
                    <div class="w-full flex" style="height: 14.2857%">
                      <!-- C8 (54px = 16.1677%): 列控等级文字 CTCS 3 / CTCS 2 / CTCS 0 (附录 J 表 J.1) -->
                      <div class="h-full dmi-cell flex items-center justify-center" style="width: 16.1677%">
                        <span class="dmi-num u-text-12 font-bold text-white tracking-tight whitespace-nowrap">
                          {{ state.level }}
                        </span>
                      </div>

                      <!-- C2 (37px = 11.0778%): 释放速度数字 / 预留 -->
                      <div class="h-full dmi-cell flex items-center justify-center" style="width: 11.0778%">
                        <span v-if="state.releaseSpeed > 0" class="dmi-num u-text-14 font-bold text-[#c3c3c3]">
                          {{ state.releaseSpeed }}
                        </span>
                      </div>

                      <!-- C3 (37px = 11.0778%): 常用/紧急制动图标 -->
                      <div class="h-full dmi-cell flex items-center justify-center p-[calc(3*var(--u))]" style="width: 11.0778%">
                        <DmiIcon v-if="state.brakeStatus === 'EB'" name="BRAKE_EB" size="calc(30 * var(--u))" />
                        <DmiIcon v-else-if="state.brakeStatus === 'SB'" name="BRAKE_SB" size="calc(30 * var(--u))" />
                      </div>

                      <!-- C4 (37px = 11.0778%): 预留 -->
                      <div class="h-full dmi-cell flex items-center justify-center" style="width: 11.0778%" />

                      <!-- C1 (58px = 17.3653%): 待司机确认闪烁黄框区 (7.4.1) -->
                      <button
                        class="h-full dmi-cell flex flex-col items-center justify-center p-[calc(2*var(--u))] cursor-pointer"
                        :class="{ 'dmi-ack-flash !bg-[#262000]': state.pendingAck }"
                        style="width: 17.3653%"
                        :disabled="!state.pendingAck"
                        :title="state.pendingAck ? '点击确认' : 'C1 确认区'"
                        @click="triggerFlashAck"
                      >
                        <template v-if="state.pendingAck">
                          <DmiIcon :name="ackIconName" size="calc(24 * var(--u))" />
                          <span class="u-text-9 text-[#dfdf00] font-bold leading-none mt-[calc(1*var(--u))] whitespace-nowrap">
                            {{ state.pendingAckMessage }}
                          </span>
                        </template>
                      </button>

                      <!-- C5 / C6 / C7 (各 37px = 11.0778%) -->
                      <div class="h-full dmi-cell flex items-center justify-center" style="width: 11.0778%">
                        <span v-if="state.overspeedWarn" class="u-text-10 font-bold text-[#ea9100]">超速</span>
                      </div>
                      <div class="h-full dmi-cell flex items-center justify-center" style="width: 11.0778%" />
                      <div class="h-full dmi-cell flex items-center justify-center" style="width: 11.0778%" />
                    </div>
                  </div>

                  <!-- 右侧 D区: 水平运行计划区 + 顶部 D6 机车信号 (246 / 580 = 42.4138%) -->
                  <div class="h-full" style="width: 42.4138%">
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
                    />
                  </div>
                </div>

                <!-- 底部 E区: 监控信息区 (580 × 130 = 27.0833%) -->
                <!-- 严格对照 TB/T 3569-2021 7.6 & CR400BF 图 8: E1(54) + E2~E11(280) + E12~E20(246) = 580 -->
                <div class="w-full flex" style="height: 27.0833%">
                  <!-- E1 (54 / 580 = 9.3103%): 左下角控车方式 (机控 / 人控) 与制动状态 -->
                  <div class="h-full dmi-cell flex flex-col items-center justify-between py-[calc(8*var(--u))]" style="width: 9.3103%">
                    <div class="h-[calc(32*var(--u))] flex items-center justify-center">
                      <DmiIcon v-if="state.atpStatus === 'FAULT'" name="ATP_FAULT" size="calc(24 * var(--u))" />
                    </div>
                    <span class="u-text-14 font-bold text-white tracking-wider">
                      {{ state.controlMethod }}
                    </span>
                    <div class="h-[calc(10*var(--u))]" />
                  </div>

                  <!-- E2~E11 (280 / 580 = 48.2759%): 4行文本消息 + 右侧上下实心箭头 + 底部公里标 -->
                  <div class="h-full dmi-cell flex flex-col" style="width: 48.2759%">
                    <!-- 上部: 文本区 + 上下翻页箭头 (104 / 130 = 80%) -->
                    <div class="w-full flex" style="height: 80%">
                      <!-- 4行文本消息 (最新一条高亮白色，其余灰色，符合 6.3.2 & 图 8!) -->
                      <div class="flex-1 h-full flex flex-col justify-around px-[calc(6*var(--u))] py-[calc(3*var(--u))] overflow-hidden">
                        <div
                          v-for="(msg, i) in visibleMessages"
                          :key="msg.id"
                          class="flex items-center gap-[calc(6*var(--u))] leading-tight truncate"
                        >
                          <span
                            class="dmi-num u-text-11 shrink-0"
                            :class="i === 0 && state.messageScrollOffset === 0 ? 'text-white' : 'text-[#969696]'"
                          >
                            {{ msg.time }}
                          </span>
                          <span
                            class="u-text-11 truncate"
                            :class="
                              msg.important
                                ? 'text-[#dfdf00] font-bold'
                                : i === 0 && state.messageScrollOffset === 0
                                  ? 'text-white font-medium'
                                  : 'text-[#969696]'
                            "
                          >
                            {{ state.lang === 'zh' ? msg.textZh : msg.textEn }}
                          </span>
                        </div>
                      </div>

                      <!-- E10/E11 上下白色实心翻页箭头 (宽 36px) -->
                      <div class="w-[calc(36*var(--u))] h-full flex flex-col border-l border-[#2a3f5e]">
                        <button
                          class="flex-1 flex items-center justify-center hover:bg-[#0b203d] active:bg-[#041022] cursor-pointer"
                          title="向上翻页"
                          @click="scrollMessages('UP')"
                        >
                          <svg class="w-[calc(18*var(--u))] h-[calc(26*var(--u))]" viewBox="0 0 20 28" fill="none">
                            <path d="M10 3L18 13H13V25H7V13H2L10 3Z" :fill="state.messageScrollOffset > 0 ? '#ffffff' : '#555555'" />
                          </svg>
                        </button>
                        <button
                          class="flex-1 flex items-center justify-center hover:bg-[#0b203d] active:bg-[#041022] cursor-pointer border-t border-[#2a3f5e]/60"
                          title="向下翻页"
                          @click="scrollMessages('DOWN')"
                        >
                          <svg class="w-[calc(18*var(--u))] h-[calc(26*var(--u))]" viewBox="0 0 20 28" fill="none">
                            <path d="M10 25L2 15H7V3H13V15H18L10 25Z" :fill="state.messageScrollOffset + 4 < state.messages.length ? '#ffffff' : '#555555'" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    <!-- 底部公里标 (26 / 130 = 20%, 如 K7 + 900 居中白色粗体，还原图 8!) -->
                    <div
                      class="w-full flex items-center justify-center border-t border-[#2a3f5e]/70"
                      style="height: 20%"
                    >
                      <span class="dmi-num u-text-15 font-bold text-white tracking-wider">
                        {{ currentKilometerText }}
                      </span>
                    </div>
                  </div>

                  <!-- E12~E20 (246 / 580 = 42.4138%): 车次号 | RBC天线+H图标 & (+/-)缩放镜 | 时间日期 -->
                  <div class="h-full dmi-cell flex" style="width: 42.4138%">
                    <!-- 左列: 车次号 (31%) -->
                    <div class="h-full flex flex-col items-center justify-center px-[calc(4*var(--u))] gap-[calc(4*var(--u))]" style="width: 31%">
                      <span class="u-text-11 text-[#c3c3c3]">车次号</span>
                      <span class="dmi-num u-text-13 font-bold text-white tracking-tight">{{ state.trainNumber }}</span>
                      <span class="dmi-num u-text-9 text-[#969696]">{{ state.driverId }}</span>
                    </div>

                    <!-- 中列: 上排无线/轨道联络图标 + 下排放大镜(+)(-)缩放按钮 (38%) -->
                    <div class="h-full flex flex-col justify-between py-[calc(8*var(--u))] px-[calc(2*var(--u))]" style="width: 38%">
                      <!-- 上排: ((Y)) 无线连接 + H 联络状态 -->
                      <div class="flex items-center justify-around">
                        <div class="w-[calc(32*var(--u))] h-[calc(30*var(--u))] flex items-center justify-center" title="无线通信状态 (RBC/GSM-R)">
                          <DmiIcon :name="rbcIconName" size="calc(28 * var(--u))" />
                        </div>
                        <div class="w-[calc(28*var(--u))] h-[calc(28*var(--u))] flex items-center justify-center" title="列控设备联络状态">
                          <DmiIcon name="TRACK_SWITCH" size="calc(24 * var(--u))" />
                        </div>
                      </div>

                      <!-- 下排: D区比例尺 (+) (-) 圆形放大镜按钮 (与 CR400BF 图8 位置完全一致!) -->
                      <div class="flex items-center justify-around">
                        <button
                          class="w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded flex items-center justify-center hover:bg-[#0e2647] active:scale-95 cursor-pointer"
                          title="放大 D区比例尺 (缩小距离量程)"
                          @click="adjustScale('IN')"
                        >
                          <DmiIcon name="ZOOM_IN" size="calc(28 * var(--u))" />
                        </button>
                        <button
                          class="w-[calc(32*var(--u))] h-[calc(32*var(--u))] rounded flex items-center justify-center hover:bg-[#0e2647] active:scale-95 cursor-pointer"
                          title="缩小 D区比例尺 (扩大距离量程)"
                          @click="adjustScale('OUT')"
                        >
                          <DmiIcon name="ZOOM_OUT" size="calc(28 * var(--u))" />
                        </button>
                      </div>
                    </div>

                    <!-- 右列: 时间日期 (31%) -->
                    <div class="h-full flex flex-col items-center justify-center px-[calc(3*var(--u))] gap-[calc(4*var(--u))]" style="width: 31%">
                      <span class="u-text-11 text-[#c3c3c3]">时间日期</span>
                      <span class="dmi-num u-text-12 font-bold text-white">{{ clockText }}</span>
                      <span class="dmi-num u-text-11 text-[#c3c3c3]">{{ dateText }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- ===== 右侧 F区: 竖排 F1~F8 标准软键 (60 × 480 = 9.375%, 每键 60 × 60) ===== -->
              <div class="h-full flex flex-col bg-black" style="width: 9.375%">
                <button
                  v-for="(label, idx) in softkeyLabels"
                  :key="idx"
                  class="dmi-btn flex-1 w-full flex items-center justify-center px-[calc(2*var(--u))] text-center"
                  :disabled="!label"
                  @click="handleSoftkey(idx + 1)"
                >
                  <span
                    class="u-text-15 font-bold tracking-wider leading-tight"
                    :class="
                      label === '返回' || label === 'Back'
                        ? 'text-[#dfdf00]'
                        : idx === 7 && state.pendingAck
                          ? 'text-[#dfdf00]'
                          : 'text-white'
                    "
                  >
                    {{ label }}
                  </span>
                </button>
              </div>
            </div>

            <!-- 屏内标准输入/设置弹窗 -->
            <DmiModal
              :modal="state.activeModal"
              :state="state"
              @close="state.activeModal = null"
              @open="state.activeModal = $event"
              @mode="requestModeChange"
              @level="requestLevelChange"
              @brake-test="runBrakeTest"
              @message="pushMessage"
            />
          </div>

          <!-- 300T 硬件外框右侧配对 F1~F8 物理按键列 (与屏内 F1~F8 逐行对齐!) -->
          <div
            v-if="state.showBezel"
            class="flex flex-col justify-between py-1"
            :style="{ height: `${screenHeight}px` }"
          >
            <button
              v-for="idx in 8"
              :key="'hwf' + idx"
              class="w-9 flex-1 my-[2px] rounded bg-gradient-to-b from-[#3a424e] to-[#242a33] hover:from-[#475160] hover:to-[#2d3440] active:translate-y-[1px] border border-black/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] text-[10px] font-bold text-slate-200 cursor-pointer flex items-center justify-center"
              :title="`硬件功能键 F${idx}`"
              @click="handleSoftkey(idx)"
            >
              F{{ idx }}
            </button>
          </div>
        </div>

        <!-- 外框底部固定物理功能键 (附录 B.1.2.3) -->
        <div
          v-if="state.showBezel"
          class="w-full flex items-center justify-between gap-1.5 pt-2.5 px-0.5"
        >
          <button
            v-for="k in bottomHardKeys"
            :key="k.id"
            class="flex-1 py-1.5 rounded bg-gradient-to-b from-[#363d48] to-[#232830] hover:from-[#434b59] hover:to-[#2b313b] active:translate-y-[1px] border border-black/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] text-[10px] font-medium text-slate-200 cursor-pointer"
            @click="handleHardKey(k.id)"
          >
            {{ k.label }}
          </button>
        </div>
      </div>
    </main>

    <!-- 右侧可折叠仿真控制台 -->
    <SimControlPanel
      v-if="state.showControlPanel"
      :state="state"
      @scenario="simulateScenario"
      @eb="triggerEmergencyBrake"
      @release="releaseBrake"
      @ack="triggerFlashAck"
      @zoom="adjustScale"
    />
  </div>
</template>
