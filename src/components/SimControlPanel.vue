<script setup lang="ts">
import {
  CAB_SIGNAL_ASPECTS,
  CONTROL_MODES,
  type CabSignalAspect,
  type ControlMode,
} from "@/constants/dmiStandard";
import type { BgTheme, DmiState } from "@/composables/useDmiSimulator";
import { dmiAudio } from "@/utils/dmiAudio";

const props = defineProps<{
  state: DmiState;
}>();

const emit = defineEmits<{
  (
    e: "scenario",
    s:
      | "TSM_CRUISE"
      | "CSM_CRUISE"
      | "APPROACH_STOP"
      | "OVERSPEED"
      | "LEVEL_DOWN"
      | "STANDBY",
  ): void;
  (e: "eb"): void;
  (e: "release"): void;
  (e: "ack"): void;
  (e: "zoom", dir: "IN" | "OUT"): void;
  (e: "autoDrive", value: boolean): void;
  (e: "throttle", value: number): void;
  (e: "mode", value: ControlMode): void;
  (e: "rbc", value: DmiState["rbcStatus"]): void;
  (e: "atp", value: DmiState["atpStatus"]): void;
  (e: "brakeTest"): void;
  (e: "cabSignal", value: CabSignalAspect): void;
}>();

const aspectKeys = Object.keys(CAB_SIGNAL_ASPECTS) as CabSignalAspect[];
const bgThemes: Array<{ id: BgTheme; label: string }> = [
  { id: "industrial", label: "驾驶台纹理" },
  { id: "matte", label: "磨砂深灰" },
  { id: "pure", label: "纯黑" },
];

function setVolume(v: number) {
  props.state.volume = v;
  dmiAudio.volume = v / 100;
}
</script>

<template>
  <aside
    class="h-full w-72 shrink-0 bg-[#0d141f]/95 border-l border-white/10 text-slate-200 flex flex-col overflow-hidden backdrop-blur-md z-30 shadow-2xl"
  >
    <div
      class="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between bg-[#0a1019]"
    >
      <div>
        <div class="text-xs font-bold tracking-wide text-white">仿真控制台</div>
        <div class="text-[10px] text-slate-400">
          离线教学模型 · 教员场景与故障注入
        </div>
      </div>
      <button
        class="text-[11px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 cursor-pointer"
        @click="state.showControlPanel = false"
      >
        收起 ▸
      </button>
    </div>

    <div class="flex-1 overflow-y-auto p-3 space-y-3.5 text-[11px]">
      <!-- 运行控制 -->
      <section class="space-y-2">
        <div
          class="text-[10px] font-semibold uppercase tracking-wider text-slate-400"
        >
          运行控制
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <button
            class="px-2 py-1.5 rounded border text-center font-medium cursor-pointer transition"
            :class="
              state.autoDrive
                ? 'bg-emerald-600/25 border-emerald-400/60 text-emerald-200'
                : 'bg-slate-800/80 border-white/10 hover:bg-slate-700'
            "
            @click="emit('autoDrive', !state.autoDrive)"
          >
            {{ state.autoDrive ? "● 自动驾驶中" : "○ 手动驾驶" }}
          </button>
          <button
            class="px-2 py-1.5 rounded border text-center font-medium cursor-pointer transition"
            :class="
              state.paused
                ? 'bg-amber-600/25 border-amber-400/60 text-amber-200'
                : 'bg-slate-800/80 border-white/10 hover:bg-slate-700'
            "
            @click="state.paused = !state.paused"
          >
            {{ state.paused ? "▶ 继续仿真" : "⏸ 暂停仿真" }}
          </button>
        </div>

        <!-- 司控器手柄 -->
        <div
          class="bg-slate-900/80 border border-white/10 rounded p-2 space-y-1.5"
        >
          <div class="flex justify-between text-[10px]">
            <span class="text-slate-400">司控器手柄</span>
            <span
              class="font-bold tabular-nums"
              :class="
                state.throttlePercent > 0
                  ? 'text-emerald-400'
                  : state.throttlePercent < 0
                    ? 'text-amber-400'
                    : 'text-slate-300'
              "
            >
              {{
                state.throttlePercent > 0
                  ? `牵引 +${state.throttlePercent}%`
                  : state.throttlePercent < 0
                    ? `制动 ${state.throttlePercent}%`
                    : "惰行 0%"
              }}
            </span>
          </div>
          <input
            :value="state.throttlePercent"
            type="range"
            min="-100"
            max="100"
            step="5"
            class="w-full accent-sky-400 cursor-pointer"
            @input="
              emit(
                'throttle',
                Number(($event.target as HTMLInputElement).value),
              )
            "
          />
          <div class="grid grid-cols-3 gap-1 pt-0.5">
            <button
              class="py-1 rounded bg-red-600/80 hover:bg-red-500 text-white font-bold cursor-pointer"
              @click="emit('eb')"
            >
              紧急 EB
            </button>
            <button
              class="py-1 rounded bg-amber-600/30 hover:bg-amber-600/50 border border-amber-400/40 text-amber-200 font-medium cursor-pointer"
              @click="emit('release')"
            >
              F7 缓解
            </button>
            <button
              class="py-1 rounded bg-yellow-500/25 hover:bg-yellow-500/40 border border-yellow-400/50 text-yellow-200 font-medium cursor-pointer"
              @click="emit('ack')"
            >
              C1 确认
            </button>
          </div>
        </div>
      </section>

      <!-- 标准工况一键测试 -->
      <section class="space-y-1.5">
        <div
          class="text-[10px] font-semibold uppercase tracking-wider text-slate-400"
        >
          演示场景（复位运行状态）
        </div>
        <div class="grid grid-cols-2 gap-1.5">
          <button
            class="px-2 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 border border-yellow-400/30 text-yellow-200 cursor-pointer"
            @click="emit('scenario', 'TSM_CRUISE')"
          >
            TSM 目标监控
          </button>
          <button
            class="px-2 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 border border-white/10 cursor-pointer"
            @click="emit('scenario', 'CSM_CRUISE')"
          >
            CSM 顶棚监控
          </button>
          <button
            class="px-2 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 border border-white/10 cursor-pointer"
            @click="emit('scenario', 'APPROACH_STOP')"
          >
            进站停车 (0)
          </button>
          <button
            class="px-2 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 border border-red-500/35 text-red-200 cursor-pointer"
            @click="emit('scenario', 'OVERSPEED')"
          >
            超速干预报警
          </button>
          <button
            class="px-2 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 border border-white/10 cursor-pointer"
            @click="emit('scenario', 'LEVEL_DOWN')"
          >
            C3→C2 等级
          </button>
          <button
            class="px-2 py-1.5 rounded bg-slate-800/80 hover:bg-slate-700 border border-white/10 cursor-pointer"
            @click="emit('scenario', 'STANDBY')"
          >
            待机发车流程
          </button>
        </div>
      </section>

      <section class="space-y-1.5">
        <div class="text-[10px] text-slate-400">
          模式操作（须停车；冒进为故障注入）
        </div>
        <select
          :value="state.mode"
          aria-label="教员模式"
          class="w-full bg-slate-900 border border-white/15 rounded px-2 py-1.5"
          @change="
            emit(
              'mode',
              ($event.target as HTMLSelectElement).value as ControlMode,
            )
          "
        >
          <option v-for="(m, code) in CONTROL_MODES" :key="code" :value="code">
            {{ m.nameZh }} ({{ code }})
          </option>
        </select>
        <div class="grid grid-cols-2 gap-1">
          <button
            class="dmi-btn p-1.5"
            @click="emit('rbc', state.rbcStatus === 'OK' ? 'ERR' : 'OK')"
          >
            RBC {{ state.rbcStatus }}
          </button>
          <button
            class="dmi-btn p-1.5"
            @click="emit('atp', state.atpStatus === 'OK' ? 'FAULT' : 'OK')"
          >
            ATP {{ state.atpStatus }}
          </button>
          <button class="dmi-btn p-1.5" @click="emit('brakeTest')">
            仿真制动测试
          </button>
          <button
            class="dmi-btn p-1.5"
            @click="
              state.brakeTestFeedbackHealthy = !state.brakeTestFeedbackHealthy
            "
          >
            反馈 {{ state.brakeTestFeedbackHealthy ? "正常" : "故障" }}
          </button>
          <button
            class="dmi-btn p-1.5"
            @click="state.radioRegistered = !state.radioRegistered"
          >
            无线注册 {{ state.radioRegistered ? "正常" : "中断" }}
          </button>
          <button
            class="dmi-btn p-1.5"
            @click="state.demoLoop = !state.demoLoop"
          >
            自动循环 {{ state.demoLoop ? "开" : "关" }}
          </button>
          <button
            class="dmi-btn p-1.5"
            @click="state.shuntingForbidden = !state.shuntingForbidden"
          >
            禁止调车 {{ state.shuntingForbidden ? "有效" : "无效" }}
          </button>
          <button
            class="dmi-btn p-1.5"
            @click="state.absoluteStop = !state.absoluteStop"
          >
            绝对停车 {{ state.absoluteStop ? "有效" : "无效" }}
          </button>
        </div>
      </section>

      <!-- D6 机车信号灯位测试 -->
      <section class="space-y-1.5">
        <div
          class="text-[10px] font-semibold uppercase tracking-wider text-slate-400"
        >
          D6 机车信号灯位
        </div>
        <select
          :value="state.cabSignal"
          @change="
            emit(
              'cabSignal',
              ($event.target as HTMLSelectElement).value as CabSignalAspect,
            )
          "
          class="w-full bg-slate-900 border border-white/15 rounded px-2 py-1.5 text-slate-100 cursor-pointer"
        >
          <option v-for="k in aspectKeys" :key="k" :value="k">
            {{ CAB_SIGNAL_ASPECTS[k].label }}
          </option>
        </select>
        <button
          class="dmi-btn w-full p-1"
          @click="state.cabSignalAutomatic = true"
        >
          恢复线路自动灯位
        </button>
      </section>

      <!-- 4:3 显示与外观 -->
      <section class="space-y-2">
        <div
          class="text-[10px] font-semibold uppercase tracking-wider text-slate-400"
        >
          4:3 显示与外观
        </div>
        <div class="flex items-center justify-between">
          <span class="text-slate-300">硬件外框 (300T 面板)</span>
          <button
            class="px-2.5 py-0.5 rounded border text-[10px] cursor-pointer"
            :class="
              state.showBezel
                ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                : 'bg-slate-800 border-white/10 text-slate-400'
            "
            @click="state.showBezel = !state.showBezel"
          >
            {{ state.showBezel ? "显示" : "隐藏" }}
          </button>
        </div>
        <div class="space-y-1">
          <div class="text-[10px] text-slate-400">非 4:3 留白背景</div>
          <div class="grid grid-cols-3 gap-1">
            <button
              v-for="t in bgThemes"
              :key="t.id"
              class="py-1 rounded border text-[10px] cursor-pointer"
              :class="
                state.bgTheme === t.id
                  ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
                  : 'bg-slate-800/80 border-white/10 text-slate-300'
              "
              @click="state.bgTheme = t.id"
            >
              {{ t.label }}
            </button>
          </div>
        </div>
        <div class="flex items-center justify-between">
          <span class="text-slate-300"
            >D区距离比例尺 ({{ state.scaleMeters / 1000 }}km)</span
          >
          <div class="flex gap-1">
            <button
              class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 cursor-pointer"
              @click="emit('zoom', 'IN')"
            >
              放大
            </button>
            <button
              class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 cursor-pointer"
              @click="emit('zoom', 'OUT')"
            >
              缩小
            </button>
          </div>
        </div>
        <div class="space-y-1">
          <div class="flex justify-between text-[10px]">
            <span class="text-slate-400">屏幕亮度</span>
            <span class="tabular-nums">{{ state.brightness }}%</span>
          </div>
          <input
            v-model.number="state.brightness"
            type="range"
            min="30"
            max="100"
            class="w-full accent-sky-400 cursor-pointer"
          />
        </div>
        <div class="space-y-1">
          <div class="flex justify-between text-[10px]">
            <span class="text-slate-400">提示音量</span>
            <span class="tabular-nums">{{ state.volume }}%</span>
          </div>
          <input
            :value="state.volume"
            type="range"
            min="0"
            max="100"
            class="w-full accent-sky-400 cursor-pointer"
            @input="
              setVolume(Number(($event.target as HTMLInputElement).value))
            "
          />
        </div>
        <div class="flex items-center justify-between">
          <span class="text-slate-300">中文语音报警</span>
          <button
            class="px-2.5 py-0.5 rounded border text-[10px] cursor-pointer"
            :class="
              state.voiceEnabled
                ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                : 'bg-slate-800 border-white/10 text-slate-400'
            "
            @click="
              state.voiceEnabled = !state.voiceEnabled;
              dmiAudio.voiceEnabled = state.voiceEnabled;
            "
          >
            {{ state.voiceEnabled ? "开启" : "关闭" }}
          </button>
        </div>
      </section>

      <!-- 实时遥测 -->
      <section
        class="bg-slate-950/70 border border-white/10 rounded p-2 space-y-1 text-[10px] text-slate-400 tabular-nums"
      >
        <div class="flex justify-between">
          <span>当前速度</span
          ><span class="text-white font-bold"
            >{{ Math.round(state.currentSpeed) }} km/h</span
          >
        </div>
        <div class="flex justify-between">
          <span>监控区</span
          ><span
            :class="
              state.supervisionZone === 'TSM'
                ? 'text-yellow-300 font-bold'
                : 'text-slate-300'
            "
            >{{ state.supervisionZone }}</span
          >
        </div>
        <div class="flex justify-between">
          <span>允许 / 目标速度</span
          ><span class="text-sky-300"
            >{{ state.permittedSpeed }} / {{ state.targetSpeed }} km/h</span
          >
        </div>
        <div class="flex justify-between">
          <span>目标距离</span
          ><span class="text-yellow-300">{{ state.targetDistance }} m</span>
        </div>
        <div class="flex justify-between">
          <span>等级 / 模式</span
          ><span class="text-emerald-300"
            >{{ state.level }} · {{ CONTROL_MODES[state.mode].b7TextZh }}</span
          >
        </div>
        <div class="flex justify-between">
          <span>表盘量程</span
          ><span class="text-slate-200">{{
            state.level === "CTCS 3" ? "0~450 km/h" : "0~400 km/h"
          }}</span>
        </div>
      </section>
    </div>
  </aside>
</template>
