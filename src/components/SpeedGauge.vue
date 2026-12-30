<script setup lang="ts">
/**
 * TB/T 3569—2021 7.3 B区 (280 × 300) 速度信息显示区:
 * - CTCS 3: 0~450 km/h 非均匀刻度，150附近为上下分段点
 * - CTCS 2/0: 0~400 km/h 非均匀刻度，沿用图6的分段刻度
 * - B1 中心圆帽与数字: 未超干预速度为黑色数字，超过干预速度(红)为白色数字 (7.3.3.2)
 * - B2 环形速度表: 参考附录 H 表 H.1 (CSM灰/TSM黄+内钩/超允许双宽橙/超干预双宽红)
 * - B3/B4/B5: 底部线路条件预告/执行图标 (如过分相 ||_)
 * - B7: 表盘右下角中文控制模式简称 (附录 I 表 I.1: 完全/部分/目视/调车/引导/待机/隔离/休眠/机信/冒进/冒后)
 */
import { computed } from "vue";
import DmiIcon from "@/components/DmiIcon.vue";
import { hasContinuousCurve, speedPresentation } from "@/core/supervision";
import {
  CONTROL_MODES,
  speedToDialAngle,
  type ControlMode,
  type CtcsLevel,
  type SupervisionZone,
  type TrackEventItem,
} from "@/constants/dmiStandard";

const props = defineProps<{
  currentSpeed: number;
  permittedSpeed: number;
  targetSpeed: number;
  warningSpeed: number;
  interventionSpeed: number;
  level: CtcsLevel;
  mode: ControlMode;
  supervisionZone: SupervisionZone;
  overspeedWarn: boolean;
  brakeStatus: "NONE" | "SB" | "EB";
  upcomingEvents: TrackEventItem[];
  positionMeters: number;
  lang: "zh" | "en";
}>();

// 7.3.1: CTCS-3 最大 450 km/h (图5), CTCS-2 最大 400 km/h (图6)
const maxDialSpeed = computed<450 | 400>(() =>
  props.level === "CTCS 3" ? 450 : 400,
);

const CX = 140;
const CY = 146;
const R_CSG_OUT = 128;
const R_CSG_IN = 119;
const R_CSG_WIDE_IN = 110;
const R_TICK_OUT = 115;

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  rOut: number,
  rIn: number,
  s1: number,
  s2: number,
): string {
  const a1 = speedToDialAngle(s1, maxDialSpeed.value);
  const a2 = speedToDialAngle(s2, maxDialSpeed.value);
  if (a2 <= a1 + 0.05) return "";
  const largeArc = a2 - a1 > 180 ? 1 : 0;
  const p1 = polar(CX, CY, rOut, a1);
  const p2 = polar(CX, CY, rOut, a2);
  const p3 = polar(CX, CY, rIn, a2);
  const p4 = polar(CX, CY, rIn, a1);
  return `M ${p1.x} ${p1.y} A ${rOut} ${rOut} 0 ${largeArc} 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rIn} ${rIn} 0 ${largeArc} 0 ${p4.x} ${p4.y} Z`;
}

// 生成符合图 5 / 图 6 的非均匀刻度线和标数
const ticks = computed(() => {
  const maxS = maxDialSpeed.value;
  const list: Array<{
    speed: number;
    isMajor: boolean;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    tx: number;
    ty: number;
  }> = [];

  for (let s = 0; s <= maxS; s += 10) {
    // 150 km/h 以上按每 10 km/h 或 25/50 显示 (图5: 0..150 每10一格, 150..450 每10一格, 每50长格标数字)
    const isMajor = s % 50 === 0;
    // 150 km/h 以上空间较紧，每 10 km/h 绘制细短线，每 50 km/h 绘制长白线+数字
    const isStep = s <= 150 ? s % 10 === 0 : s % 10 === 0;
    if (!isStep) continue;
    const angle = speedToDialAngle(s, maxS);
    const tickLen = isMajor ? 20 : 11;
    const pOut = polar(CX, CY, R_TICK_OUT, angle);
    const pIn = polar(CX, CY, R_TICK_OUT - tickLen, angle);
    // 标数半径 (150以上略向内微调防重叠)
    const labelRadius =
      s >= 150 && s <= 250 ? R_TICK_OUT - 33 : R_TICK_OUT - 35;
    const pText = polar(CX, CY, labelRadius, angle);
    list.push({
      speed: s,
      isMajor,
      x1: pOut.x,
      y1: pOut.y,
      x2: pIn.x,
      y2: pIn.y,
      tx: pText.x,
      ty: pText.y,
    });
  }
  return list;
});

const showCsg = computed(() => {
  return hasContinuousCurve(props.mode) && props.level !== "CTCS 0";
});

// 7.3.2.2 表 3 速度指针颜色
const isIntervention = computed(() => {
  return (
    !["SB", "IS", "SL", "NL"].includes(props.mode) &&
    props.currentSpeed > props.interventionSpeed
  );
});

const isOverspeed = computed(() => {
  return (
    !isIntervention.value &&
    props.currentSpeed > props.permittedSpeed &&
    !["SB", "IS", "SL", "NL"].includes(props.mode)
  );
});

const needleColor = computed(() => {
  return speedPresentation(
    props.currentSpeed,
    props.permittedSpeed,
    props.interventionSpeed,
    props.supervisionZone === "TSM" && showCsg.value,
    ["SB", "IS", "SL", "NL"].includes(props.mode),
    showCsg.value,
  ).needle;
});

// 7.3.3.2 中心数字车速颜色: 未超干预速度 -> 黑色; 超过干预速度 -> 白色!
const speedDigitsColor = computed(() => {
  return isIntervention.value ? "#ffffff" : "#000000";
});

const needleAngle = computed(() =>
  speedToDialAngle(props.currentSpeed, maxDialSpeed.value),
);

// 附录 H 表 H.1 允许速度钩 (Hook) 位置
const permHookPath = computed(() => {
  if (!showCsg.value || props.permittedSpeed <= 0) return "";
  const aEnd = speedToDialAngle(props.permittedSpeed, maxDialSpeed.value);
  const aStart = Math.max(speedToDialAngle(0, maxDialSpeed.value), aEnd - 2.6);
  const p1 = polar(CX, CY, R_CSG_OUT, aStart);
  const p2 = polar(CX, CY, R_CSG_OUT, aEnd);
  const p3 = polar(CX, CY, R_CSG_WIDE_IN - 2, aEnd);
  const p4 = polar(CX, CY, R_CSG_WIDE_IN - 2, aStart);
  return `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y} L ${p3.x} ${p3.y} L ${p4.x} ${p4.y} Z`;
});

const permColor = computed(() => {
  if (props.supervisionZone === "TSM") return "#dfdf00"; // 黄色 (表 H.1 TSM)
  return "#c3c3c3"; // 灰色 (CSM)
});

// B7 控制模式文字 (附录 I 表 I.1)
const modeLabel = computed(() => {
  const m = CONTROL_MODES[props.mode];
  return props.lang === "zh" ? m.b7TextZh : m.code;
});

// 筛选即将经过或正在经过的线路条件图标 (如分相区、降弓等, 1000m 内在 B3/B4/B5 提示)
const activeDialIcons = computed(() => {
  return props.upcomingEvents
    .filter(
      (ev) =>
        ev.posMeters - props.positionMeters <= 1200 &&
        ev.posMeters + (ev.lengthMeters || 200) >= props.positionMeters,
    )
    .slice(0, 3);
});
</script>

<template>
  <div class="w-full h-full dmi-cell relative bg-[#031122]">
    <!-- B区 速度表盘 SVG (280 × 300) -->
    <svg class="w-full h-full block" viewBox="0 0 280 300">
      <!-- B2 环形速度表 (附录 H 表 H.1) -->
      <template v-if="showCsg">
        <!-- 背景暗环槽 -->
        <path
          :d="describeArc(R_CSG_OUT, R_CSG_IN, 0, maxDialSpeed)"
          fill="#0b1a2e"
        />

        <!-- CSM 顶棚监控区: 0 -> permittedSpeed 暗灰色带 + 灰色/白色末端钩 -->
        <template v-if="supervisionZone === 'CSM'">
          <path
            v-if="targetSpeed > 0"
            :d="
              describeArc(
                R_CSG_OUT,
                R_CSG_IN,
                0,
                Math.min(targetSpeed, permittedSpeed),
              )
            "
            fill="#555555"
          />
          <path
            v-if="permittedSpeed > targetSpeed"
            :d="
              describeArc(
                R_CSG_OUT,
                R_CSG_IN,
                Math.max(0, targetSpeed),
                permittedSpeed,
              )
            "
            fill="#c3c3c3"
          />
          <path v-if="permHookPath" :d="permHookPath" fill="#c3c3c3" />
        </template>

        <!-- TSM 目标速度监控区: 0 -> targetSpeed 暗灰, targetSpeed -> permittedSpeed 黄色带 + 黄色内钩 -->
        <template v-else>
          <path
            v-if="targetSpeed > 0"
            :d="
              describeArc(
                R_CSG_OUT,
                R_CSG_IN,
                0,
                Math.min(targetSpeed, permittedSpeed),
              )
            "
            fill="#555555"
          />
          <path
            v-if="permittedSpeed > targetSpeed"
            :d="
              describeArc(
                R_CSG_OUT,
                R_CSG_IN,
                Math.max(0, targetSpeed),
                permittedSpeed,
              )
            "
            fill="#dfdf00"
          />
          <path
            v-else-if="permittedSpeed > 0"
            :d="describeArc(R_CSG_OUT, R_CSG_IN, 0, permittedSpeed)"
            fill="#dfdf00"
          />
          <path v-if="permHookPath" :d="permHookPath" fill="#dfdf00" />
        </template>

        <!-- 超允许速度未超干预: 双倍宽度橙色 (permitted -> current/intervention) -->
        <path
          v-if="isOverspeed && interventionSpeed > permittedSpeed"
          :d="
            describeArc(
              R_CSG_OUT,
              R_CSG_WIDE_IN,
              permittedSpeed,
              Math.max(currentSpeed, warningSpeed),
            )
          "
          fill="#ea9100"
        />

        <!-- 超干预速度 / 制动介入: 双倍宽度红色 (permitted -> intervention) -->
        <path
          v-if="isIntervention && interventionSpeed > permittedSpeed"
          :d="
            describeArc(
              R_CSG_OUT,
              R_CSG_WIDE_IN,
              permittedSpeed,
              Math.max(currentSpeed, interventionSpeed),
            )
          "
          fill="#bf0002"
        />
      </template>

      <!-- 7.3.4.9: non-continuous supervision shows a grey permitted-speed marker. -->
      <path
        v-if="
          !showCsg &&
          ['OS', 'SH', 'CO', 'PS', 'CS', 'PT'].includes(mode) &&
          permittedSpeed > 0
        "
        :d="
          describeArc(
            R_CSG_OUT,
            R_CSG_IN,
            Math.max(0, permittedSpeed - 2),
            permittedSpeed,
          )
        "
        fill="#c3c3c3"
      />
      <path
        v-if="!showCsg && (isOverspeed || isIntervention)"
        :d="
          describeArc(
            R_CSG_OUT,
            R_CSG_IN,
            Math.max(
              0,
              (isIntervention ? interventionSpeed : warningSpeed) - 2,
            ),
            isIntervention ? interventionSpeed : warningSpeed,
          )
        "
        :fill="isIntervention ? '#bf0002' : '#dfdf00'"
      />

      <!-- 白色表盘刻度线与 Arial 速度数字 (7.3.1) -->
      <g v-for="t in ticks" :key="t.speed">
        <line
          :x1="t.x1"
          :y1="t.y1"
          :x2="t.x2"
          :y2="t.y2"
          stroke="#ffffff"
          :stroke-width="t.isMajor ? 1.8 : 1.0"
        />
        <text
          v-if="t.isMajor"
          :x="t.tx"
          :y="t.ty + 4.5"
          fill="#ffffff"
          font-size="13.5"
          font-weight="bold"
          text-anchor="middle"
          font-family="Arial, Helvetica, sans-serif"
        >
          {{ t.speed }}
        </text>
      </g>

      <!-- 速度指针 (7.3.2 表3颜色) -->
      <g :transform="`translate(${CX}, ${CY}) rotate(${needleAngle})`">
        <!-- 细长标准列控指针 -->
        <polygon
          points="-10,-4.2 66,-3.2 98,-1.2 103,0 98,1.2 66,3.2 -10,4.2"
          :fill="needleColor"
        />
        <!-- 中心实心圆帽 (半径 25px, 与指针同色, B1数字直接显示在其上!) -->
        <circle cx="0" cy="0" r="25" :fill="needleColor" />
      </g>

      <!-- B1: 中心数字车速 (7.3.3.2: 正常/预警黑字, 干预红底白字!) -->
      <text
        :x="CX"
        :y="CY + 7"
        :fill="speedDigitsColor"
        font-size="21"
        font-weight="bold"
        text-anchor="middle"
        font-family="Arial, Helvetica, sans-serif"
      >
        {{ Math.round(currentSpeed) }}
      </text>
    </svg>

    <!-- B3 / B4 / B5 底部线路条件预告/执行图标 (距 1200m 内显示，如过分相 ||_) -->
    <div
      class="absolute bottom-[calc(6*var(--u))] left-[calc(68*var(--u))] flex items-center gap-[calc(8*var(--u))] pointer-events-none"
    >
      <div
        v-for="ev in activeDialIcons"
        :key="ev.id"
        class="w-[calc(32*var(--u))] h-[calc(32*var(--u))] flex items-center justify-center"
      >
        <DmiIcon :name="ev.type" size="calc(28 * var(--u))" />
      </div>
    </div>

    <!-- B7区 (右下角): 附录 I 表 I.1 控制模式纯中文简称 (完全/部分/目视/调车/引导/待机/...) -->
    <div
      class="absolute bottom-[calc(6*var(--u))] right-[calc(8*var(--u))] px-[calc(4*var(--u))] flex items-center justify-center pointer-events-none"
    >
      <span class="u-text-16 font-bold tracking-wider text-white">
        {{ modeLabel }}
      </span>
    </div>
  </div>
</template>
