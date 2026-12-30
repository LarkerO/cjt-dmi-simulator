<script setup lang="ts">
/**
 * TB/T 3569—2021 7.2 A区 (54 × 300):
 * - A1 (54 × 54): 制动预警时间图标 (实心正方形，随距制动介入时间缩短而增大，黄/橙/红)
 * - A2 (54 × 222): 目标距离数字 + 白色对数柱状光带 + 左侧无数字白色刻度线
 *   7.2.2.3: 仅在目标速度监控区 (TSM) 显示；顶棚速度监控区 (CSM) 不显示!
 *   7.2.2.1: ≥1000m 精度 10m，<1000m 精度 1m
 * - A3 (54 × 24): 底部预留区
 */
import { computed } from "vue";
import {
  targetDistanceToRatio,
  type ControlMode,
  type SupervisionZone,
} from "@/constants/dmiStandard";
import { speedPresentation, warningSquareRatio } from "@/core/supervision";

const props = defineProps<{
  targetDistance: number;
  supervisionZone: SupervisionZone;
  mode: ControlMode;
  overspeedWarn: boolean;
  brakeStatus: "NONE" | "SB" | "EB";
  brakeWarningIntensity: number; // 0 ~ 1, 距常用制动介入的紧迫程度
  timeToIntervention: number;
  currentSpeed: number;
  permittedSpeed: number;
  interventionSpeed: number;
  continuousSupervision: boolean;
}>();

// 仅在连续监控模式的 TSM 下显示 A2 (7.2.2.3)
const showA2 = computed(() => {
  if (props.mode !== "FS" && props.mode !== "PS") return false;
  return props.continuousSupervision && props.supervisionZone === "TSM";
});

// 7.2.2.1 数值精度规则
const formattedDistance = computed(() => {
  const d = Math.max(0, props.targetDistance);
  if (d >= 1000) {
    return String(Math.floor(d / 10) * 10);
  }
  return String(Math.round(d));
});

const barRatio = computed(() => targetDistanceToRatio(props.targetDistance));

// A1 制动预警方块颜色与尺寸 (7.2.1)
const a1SquareColor = computed(() => {
  return speedPresentation(
    props.currentSpeed,
    props.permittedSpeed,
    props.interventionSpeed,
    props.supervisionZone === "TSM",
  ).needle;
});

const a1SquareSize = computed(() => {
  if (!props.continuousSupervision) return 0;
  return (
    32 *
    warningSquareRatio(
      props.timeToIntervention,
      10,
      props.supervisionZone === "TSM",
    )
  );
});

const ticks = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
</script>

<template>
  <div class="w-full h-full flex flex-col bg-[#031122]">
    <!-- A1区: 54 × 54 (18%) 制动预警时间图标 -->
    <div class="dmi-cell flex items-center justify-center" style="height: 18%">
      <div
        v-if="a1SquareSize > 0"
        :style="{
          width: `calc(${a1SquareSize} * var(--u))`,
          height: `calc(${a1SquareSize} * var(--u))`,
          backgroundColor: a1SquareColor,
        }"
      />
    </div>

    <!-- A2区: 54 × 222 (74%) 目标距离数字 + 白色对数光带 + 左侧白色刻度线 -->
    <div class="dmi-cell flex flex-col items-center" style="height: 74%">
      <!-- 上方目标距离数值 (7.2.2.1 白色 Arial) -->
      <div
        class="w-full h-[calc(28*var(--u))] flex items-center justify-center"
      >
        <span
          v-if="showA2"
          class="dmi-num u-text-14 font-bold text-white tracking-tight"
        >
          {{ formattedDistance }}
        </span>
      </div>

      <!-- 下方对数刻度尺与白色柱状光带 (7.2.2.2 无刻度数字，刻度在左侧，光带白色) -->
      <div class="flex-1 w-full px-[calc(4*var(--u))] pb-[calc(6*var(--u))]">
        <svg
          v-if="showA2"
          class="w-full h-full block"
          viewBox="0 0 46 188"
          preserveAspectRatio="none"
        >
          <!-- 左侧白色刻度线 (0 ~ 1000m，不显示刻度数字) -->
          <g v-for="t in ticks" :key="t">
            <line
              :x1="t === 0 || t === 100 || t === 500 || t === 1000 ? 4 : 11"
              :y1="180 - targetDistanceToRatio(t) * 172"
              x2="24"
              :y2="180 - targetDistanceToRatio(t) * 172"
              stroke="#ffffff"
              :stroke-width="
                t === 0 || t === 100 || t === 500 || t === 1000 ? 1.8 : 1.1
              "
            />
          </g>

          <!-- 白色目标距离柱状光带 (右侧) -->
          <rect
            v-if="barRatio > 0"
            x="27"
            :y="180 - barRatio * 172"
            width="12"
            :height="Math.max(1.5, barRatio * 172)"
            fill="#ffffff"
          />
        </svg>
      </div>
    </div>

    <!-- A3区: 54 × 24 (8%) 预留区 -->
    <div class="dmi-cell" style="height: 8%" />
  </div>
</template>
