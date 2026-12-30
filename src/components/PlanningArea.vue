<script setup lang="ts">
/**
 * TB/T 3569—2021 7.5 D区 (246 × 350) 水平运行计划区
 * 严格按标准与 CR400BF 图 8 布局:
 * - 顶部 D6 区 (height 44px): 左上角机车信号灯 (如绿4) + 载频/线路状态
 * - 中部 D1/D7/D8 (height 188px):
 *   * 原点位于左下角
 *   * 横坐标为距离 (0~1km 线性占 1/3, 1~maxScale 对数占 2/3)
 *   * 纵坐标为速度 (CTCS 3: 0,100,200,300,400; CTCS 2: 0,50,100,150,200,250,300)
 *   * D7: 暗蓝色 RGB(10,24,70) MRSP 速度填充区 + 动态斜降制动曲线
 *   * D8: 黄色垂直起模点光标线 + 黄色圆点
 * - 下部 D5 坡度区 (height 24px):
 *   * 水平矩形条: 上坡/零坡度 = 浅灰底 #c3c3c3 + 暗灰字 (+ 1 + / 0)
 *   * 下坡 = 暗灰底 #555555 + 浅灰字 (- 1 -)
 * - 底部 D2/D3/D4 (height 94px): 线路条件图标 + 水平距离刻度标签 (0 1k 2k 4k 8k 16k 32k)
 */
import { computed } from 'vue'
import CabSignalLamp from '@/components/CabSignalLamp.vue'
import DmiIcon from '@/components/DmiIcon.vue'
import {
  getPlanningDistanceTicks,
  planningDistanceToXRatio,
  type CabSignalAspect,
  type CtcsLevel,
  type GradientSegment,
  type SpeedProfileSegment,
  type TrackEventItem,
} from '@/constants/dmiStandard'

const props = defineProps<{
  level: CtcsLevel
  cabSignal: CabSignalAspect
  carrierFreq: string
  positionMeters: number
  scaleMeters: number
  currentSpeed: number
  permittedSpeed: number
  targetSpeed: number
  targetDistance: number
  speedSegments: SpeedProfileSegment[]
  gradients: GradientSegment[]
  trackEvents: TrackEventItem[]
}>()

// SVG 坐标系 (宽 246, 规划主图区高度 298: y=0..186 速度曲线, y=190..210 坡度条, y=214..274 线路图标, y=276..298 刻度文字)
const X_LEFT = 24
const X_RIGHT = 238
const PLOT_W = X_RIGHT - X_LEFT

const Y_TOP = 14
const Y_BOTTOM = 182
const PLOT_H = Y_BOTTOM - Y_TOP

// 7.5.2.3 纵轴速度刻度: CTCS-3 (0..400), CTCS-2 (0..300)
const maxPlotSpeed = computed(() => (props.level === 'CTCS 3' ? 400 : 300))
const speedTicks = computed(() =>
  props.level === 'CTCS 3' ? [0, 100, 200, 300, 400] : [0, 50, 100, 150, 200, 250, 300]
)

const distanceTicks = computed(() => getPlanningDistanceTicks(props.scaleMeters))

function distToX(relMeters: number): number {
  return X_LEFT + planningDistanceToXRatio(relMeters, props.scaleMeters) * PLOT_W
}

function speedToY(speed: number): number {
  const clamped = Math.max(0, Math.min(maxPlotSpeed.value, speed))
  return Y_BOTTOM - (clamped / maxPlotSpeed.value) * PLOT_H
}

function formatDistTick(m: number): string {
  if (m === 0) return '0'
  return `${m / 1000}k`
}

// 7.5.7 构建水平 MRSP 最限制速度填充多边形 (沿横轴距离展开，暗蓝色 RGB(10,24,70) + 减速制动斜线!)
const mrspGeometry = computed(() => {
  const pos = props.positionMeters
  const end = pos + props.scaleMeters
  const segs = props.speedSegments

  // 采样点沿横轴计算包络速度 (结合前方限速与常用制动曲线，还原图8平滑斜降蓝面!)
  const samples = 110
  const topPoints: Array<{ x: number; y: number }> = []
  const decelService = 0.68

  for (let i = 0; i <= samples; i++) {
    const xRatio = i / samples
    // 反算该 xRatio 对应的相对距离 relDist
    let relDist = 0
    if (xRatio <= 1 / 3) {
      relDist = (xRatio / (1 / 3)) * 1000
    } else {
      const logMax = Math.log10(props.scaleMeters / 1000)
      relDist = 1000 * Math.pow(10, ((xRatio - 1 / 3) / (2 / 3)) * logMax)
    }
    const absPos = pos + relDist

    // 该位置静态 MRSP 限速
    let staticLim = 350
    for (const s of segs) {
      if (absPos >= s.startMeters) staticLim = s.speedLimit
    }

    // 考虑前方更低限速的制动包络曲线
    let envLim = staticLim
    for (const s of segs) {
      if (s.startMeters > absPos && s.speedLimit < staticLim) {
        const d = s.startMeters - absPos
        const vt = s.speedLimit / 3.6
        const vp = Math.sqrt(Math.max(0, vt * vt + 2 * decelService * d)) * 3.6
        if (vp < envLim) envLim = vp
      }
    }

    const x = X_LEFT + xRatio * PLOT_W
    const y = speedToY(envLim)
    topPoints.push({ x, y })
  }

  if (topPoints.length === 0) return { polygon: '', strokeLine: '' }
  const lineStr = topPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const polyStr = `${X_LEFT},${Y_BOTTOM} ${lineStr} ${X_RIGHT},${Y_BOTTOM}`
  return { polygon: polyStr, strokeLine: lineStr }
})

// 7.5.8 起模点 (D8 黄色垂直光标线 + 黄色圆点): 前方最近降速曲线与当前允许速度的交点
const indicationPoint = computed(() => {
  if (props.targetDistance <= 0 || props.targetSpeed >= props.permittedSpeed) return null
  // 起模点大约位于制动曲线开始下降处
  const vPermMs = props.permittedSpeed / 3.6
  const vTargMs = props.targetSpeed / 3.6
  const brakeDist = Math.max(0, (vPermMs * vPermMs - vTargMs * vTargMs) / (2 * 0.68))
  const indDist = Math.max(0, props.targetDistance - brakeDist)
  if (indDist > props.scaleMeters) return null
  return {
    x: distToX(indDist),
    y: speedToY(props.permittedSpeed),
  }
})

// 7.5.5 D5 水平坡度矩形块
const gradientRects = computed(() => {
  const pos = props.positionMeters
  const end = pos + props.scaleMeters
  const grads = props.gradients
  const out: Array<{ x1: number; x2: number; w: number; permille: number }> = []

  for (let i = 0; i < grads.length; i++) {
    const gStart = grads[i].startMeters
    const gEnd = i + 1 < grads.length ? grads[i + 1].startMeters : end + 5000
    if (gEnd <= pos || gStart >= end) continue

    const relStart = Math.max(0, gStart - pos)
    const relEnd = Math.min(props.scaleMeters, gEnd - pos)
    const x1 = distToX(relStart)
    const x2 = distToX(relEnd)
    out.push({ x1, x2, w: Math.max(1, x2 - x1), permille: grads[i].permille })
  }
  return out
})

// 速度变化点标记 (沿水平轴显示下降箭头/0目标)
const speedChangePoints = computed(() => {
  const pos = props.positionMeters
  const end = pos + props.scaleMeters
  const segs = props.speedSegments
  const list: Array<{ x: number; limit: number; isDown: boolean }> = []
  for (let i = 1; i < segs.length; i++) {
    const sp = segs[i].startMeters
    if (sp <= pos || sp > end) continue
    list.push({
      x: distToX(sp - pos),
      limit: segs[i].speedLimit,
      isDown: segs[i].speedLimit < segs[i - 1].speedLimit,
    })
  }
  return list
})

// 沿水平距离轴分布的线路条件图标 (D2/D3/D4)
const visibleEvents = computed(() => {
  const pos = props.positionMeters
  const end = pos + props.scaleMeters
  return props.trackEvents
    .filter((e) => e.posMeters >= pos - 50 && e.posMeters <= end)
    .map((e) => ({
      ...e,
      xPct: (distToX(Math.max(0, e.posMeters - pos)) / 246) * 100,
    }))
})
</script>

<template>
  <div class="w-full h-full dmi-cell flex flex-col bg-[#031122]">
    <!-- D6区: 顶部机车信号灯 (44px 高, 左上角标准圆形机车信号灯如 绿4!) -->
    <div class="h-[calc(44*var(--u))] w-full flex items-center justify-between px-[calc(6*var(--u))] border-b border-[#1c4858]/60">
      <div class="w-[calc(40*var(--u))] h-[calc(40*var(--u))]">
        <CabSignalLamp :aspect="cabSignal" />
      </div>
      <div class="flex flex-col items-end justify-center leading-tight">
        <span class="dmi-num u-text-10 text-[#969696]">载频 {{ carrierFreq }}</span>
        <span class="dmi-num u-text-10 text-[#c3c3c3]">
          {{ level }} · {{ scaleMeters / 1000 }}km
        </span>
      </div>
    </div>

    <!-- D1 / D7 / D8 / D5 / D2~D4 水平运行计划 SVG (246 × 306) -->
    <div class="flex-1 w-full relative overflow-hidden">
      <svg class="w-full h-full block" viewBox="0 0 246 306" preserveAspectRatio="none">
        <!-- 绘图区背景 -->
        <rect :x="X_LEFT" :y="Y_TOP" :width="PLOT_W" :height="PLOT_H" fill="#031122" />

        <!-- 7.5.7 MRSP 最限制速度暗蓝色填充区域 RGB(10, 24, 70) -->
        <polygon :points="mrspGeometry.polygon" fill="rgb(10, 24, 70)" />

        <!-- 速度水平网格线与左侧速度标尺 (0..400 / 0..300) -->
        <g v-for="s in speedTicks" :key="'sv' + s">
          <line
            :x1="X_LEFT"
            :y1="speedToY(s)"
            :x2="X_RIGHT"
            :y2="speedToY(s)"
            :stroke="s === 0 ? '#5b8296' : 'rgb(28, 72, 88)'"
            :stroke-width="s === 0 ? 1.2 : 0.8"
          />
          <text
            :x="X_LEFT - 3"
            :y="speedToY(s) + 3"
            fill="#969696"
            font-size="9.5"
            text-anchor="end"
            font-family="Arial"
          >
            {{ s }}
          </text>
        </g>

        <!-- 距离垂直对数网格线 (0, 1k, 2k, 4k, 8k, 16k, 32k) -->
        <g v-for="d in distanceTicks" :key="'dv' + d">
          <line
            :x1="distToX(d)"
            :y1="Y_TOP"
            :x2="distToX(d)"
            :y2="Y_BOTTOM"
            :stroke="d === 0 ? '#5b8296' : 'rgb(28, 72, 88)'"
            :stroke-width="d === 0 ? 1.2 : 0.8"
          />
        </g>

        <!-- MRSP 上边界折线 -->
        <polyline
          :points="mrspGeometry.strokeLine"
          fill="none"
          stroke="#2659b8"
          stroke-width="1.6"
        />

        <!-- 7.5.8 起模点 D8: 黄色垂直光标线 + 黄色圆点 (与 CR400BF 图8 一致!) -->
        <g v-if="indicationPoint">
          <line
            :x1="indicationPoint.x"
            :y1="Y_TOP"
            :x2="indicationPoint.x"
            :y2="Y_BOTTOM"
            stroke="#dfdf00"
            stroke-width="1.4"
          />
          <circle
            :cx="indicationPoint.x"
            :cy="indicationPoint.y"
            r="3.2"
            fill="#dfdf00"
          />
        </g>

        <!-- 当前列车允许速度水平虚线提示 -->
        <line
          v-if="permittedSpeed > 0"
          :x1="X_LEFT"
          :y1="speedToY(permittedSpeed)"
          :x2="X_LEFT + 10"
          :y2="speedToY(permittedSpeed)"
          stroke="#dfdf00"
          stroke-width="2"
        />

        <!-- 7.5.5 D5 水平坡度带 (y: 192..214) -->
        <g v-for="(g, idx) in gradientRects" :key="'gr' + idx">
          <!-- 上坡/零坡度: 浅灰底 #c3c3c3, 下坡: 暗灰底 #555555 -->
          <rect
            :x="g.x1"
            y="192"
            :width="g.w"
            height="20"
            :fill="g.permille < 0 ? '#555555' : '#c3c3c3'"
            stroke="#031122"
            stroke-width="1"
          />
          <!-- 坡度数值与 +/- 符号 -->
          <template v-if="g.w >= 16">
            <text
              v-if="g.permille === 0"
              :x="g.x1 + g.w / 2"
              y="206"
              fill="#333333"
              font-size="10.5"
              font-weight="bold"
              text-anchor="middle"
              font-family="Arial"
            >
              0
            </text>
            <template v-else>
              <text
                v-if="g.w >= 34"
                :x="g.x1 + 5"
                y="206"
                :fill="g.permille < 0 ? '#c3c3c3' : '#333333'"
                font-size="10"
                font-weight="bold"
                font-family="Arial"
              >
                {{ g.permille > 0 ? '+' : '-' }}
              </text>
              <text
                :x="g.x1 + g.w / 2"
                y="206"
                :fill="g.permille < 0 ? '#c3c3c3' : '#333333'"
                font-size="10.5"
                font-weight="bold"
                text-anchor="middle"
                font-family="Arial"
              >
                {{ Math.abs(g.permille) }}
              </text>
              <text
                v-if="g.w >= 34"
                :x="g.x2 - 5"
                y="206"
                :fill="g.permille < 0 ? '#c3c3c3' : '#333333'"
                font-size="10"
                font-weight="bold"
                text-anchor="end"
                font-family="Arial"
              >
                {{ g.permille > 0 ? '+' : '-' }}
              </text>
            </template>
          </template>
        </g>

        <!-- 速度变化点下箭头/数字标注 (位于 D5 坡度条上方/下方) -->
        <g v-for="(sc, idx) in speedChangePoints" :key="'sc' + idx">
          <line
            :x1="sc.x"
            y1="216"
            :x2="sc.x"
            y2="230"
            :stroke="sc.limit === 0 ? '#bf0002' : sc.isDown ? '#dfdf00' : '#c3c3c3'"
            stroke-width="1.6"
          />
          <polygon
            v-if="sc.isDown"
            :points="`${sc.x - 4},225 ${sc.x + 4},225 ${sc.x},232`"
            :fill="sc.limit === 0 ? '#bf0002' : '#dfdf00'"
          />
          <polygon
            v-else
            :points="`${sc.x - 4},222 ${sc.x + 4},222 ${sc.x},215`"
            fill="#c3c3c3"
          />
          <text
            :x="sc.x"
            y="243"
            :fill="sc.limit === 0 ? '#ff4d4f' : sc.isDown ? '#dfdf00' : '#c3c3c3'"
            font-size="9.5"
            font-weight="bold"
            text-anchor="middle"
            font-family="Arial"
          >
            {{ sc.limit }}
          </text>
        </g>

        <!-- 底部水平距离对数刻度轴线与标签 (0, 1k, 2k, 4k, 8k, 16k, 32k) -->
        <line :x1="X_LEFT" y1="286" :x2="X_RIGHT" y2="286" stroke="#4a6980" stroke-width="1" />
        <g v-for="d in distanceTicks" :key="'dl' + d">
          <line :x1="distToX(d)" y1="283" :x2="distToX(d)" y2="288" stroke="#969696" stroke-width="1" />
          <text
            :x="distToX(d)"
            y="300"
            fill="#c3c3c3"
            font-size="9.5"
            :text-anchor="d === 0 ? 'start' : d === scaleMeters ? 'end' : 'middle'"
            font-family="Arial"
          >
            {{ formatDistTick(d) }}
          </text>
        </g>
      </svg>

      <!-- 叠加线路条件图标沿横轴分布 (y: 248..276 -> ~82%) -->
      <div
        v-for="ev in visibleEvents"
        :key="ev.id"
        class="absolute pointer-events-none -translate-x-1/2"
        :style="{
          left: `${ev.xPct}%`,
          top: '80%',
        }"
        :title="ev.label"
      >
        <DmiIcon :name="ev.type" size="calc(18 * var(--u))" />
      </div>
    </div>
  </div>
</template>
