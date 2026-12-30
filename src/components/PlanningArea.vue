<script setup lang="ts">
import { computed } from "vue";
import CabSignalLamp from "./CabSignalLamp.vue";
import DmiIcon from "./DmiIcon.vue";
import {
  planningDistanceToXRatio,
  getPlanningDistanceTicks,
  type CtcsLevel,
  type CabSignalAspect,
  type SpeedProfileSegment,
  type GradientSegment,
  type TrackEventItem,
} from "../constants/dmiStandard";
import { planningProfile } from "../core/planningGeometry";
const props = defineProps<{
  level: CtcsLevel;
  cabSignal: CabSignalAspect;
  carrierFreq: string;
  positionMeters: number;
  scaleMeters: number;
  currentSpeed: number;
  permittedSpeed: number;
  targetSpeed: number;
  targetDistance: number;
  speedSegments: SpeedProfileSegment[];
  gradients: GradientSegment[];
  trackEvents: TrackEventItem[];
  continuousSupervision: boolean;
  maxSpeed: number;
  serviceDeceleration: number;
}>();
const x = (d: number) =>
  24 + planningDistanceToXRatio(d, props.scaleMeters) * 212;
const maxY = computed(() => (props.level === "CTCS 3" ? 400 : 300));
const y = (s: number) => 200 - (Math.min(maxY.value, s) / maxY.value) * 138;
const ticks = computed(() => getPlanningDistanceTicks(props.scaleMeters));
const speedTicks = computed(() =>
  props.level === "CTCS 3"
    ? [0, 100, 200, 300, 400]
    : [0, 50, 100, 150, 200, 250, 300],
);
const profile = computed(() =>
  planningProfile(
    props.speedSegments,
    props.positionMeters,
    props.scaleMeters,
    props.maxSpeed,
    props.serviceDeceleration,
  ),
);
const line = computed(() =>
  profile.value.points.map((p) => `${x(p.distance)},${y(p.speed)}`).join(" "),
);
const polygon = computed(() => `24,200 ${line.value} 236,200`);
const changes = computed(() => {
  let right = -Infinity;
  return props.speedSegments
    .filter(
      (s) =>
        s.startMeters > props.positionMeters &&
        s.startMeters <= props.positionMeters + props.scaleMeters,
    )
    .filter((s) => {
      const left =
        x(s.startMeters - props.positionMeters) -
        String(s.speedLimit).length * 3;
      if (left < right + 3) return false;
      right = left + String(s.speedLimit).length * 6;
      return true;
    });
});
const grads = computed(() =>
  props.gradients.flatMap((g, i) => {
    const start = Math.max(0, g.startMeters - props.positionMeters),
      end = Math.min(
        props.scaleMeters,
        (props.gradients[i + 1]?.startMeters ?? Infinity) -
          props.positionMeters,
      );
    return end > start
      ? [{ x: x(start), w: x(end) - x(start), g: g.permille }]
      : [];
  }),
);
// Two rows keep adjacent events from overwriting each other; overlapping entries use the next row.
const events = computed(() => {
  const occupied = [-Infinity, -Infinity];
  return props.trackEvents
    .filter(
      (e) =>
        e.posMeters >= props.positionMeters &&
        e.posMeters <= props.positionMeters + props.scaleMeters,
    )
    .flatMap((e) => {
      const px = x(e.posMeters - props.positionMeters),
        row = occupied.findIndex((end) => px >= end);
      if (row < 0) return [];
      occupied[row] = px + 20;
      return [{ ...e, x: px, row }];
    });
});
</script>
<template>
  <div class="w-full h-full relative bg-[#031122]" data-region="D">
    <div
      class="absolute left-0 top-0 w-full h-[calc(50*var(--u))] flex items-center px-[calc(8*var(--u))] gap-[calc(10*var(--u))]"
      data-region="D6"
    >
      <div class="w-[calc(30*var(--u))] h-[calc(30*var(--u))]">
        <CabSignalLamp :aspect="cabSignal" />
      </div>
    </div>
    <svg
      v-if="continuousSupervision"
      viewBox="0 0 244 300"
      class="w-full h-full block"
      aria-label="运行计划"
    >
      <g data-region="D7">
        <polygon :points="polygon" fill="rgb(10,24,70)" />
        <g v-for="s in speedTicks" :key="'s' + s">
          <line
            x1="24"
            :y1="y(s)"
            x2="236"
            :y2="y(s)"
            stroke="#1c4858"
            stroke-width=".6"
          />
          <text
            x="21"
            :y="y(s) + 3"
            fill="#c3c3c3"
            font-size="9"
            text-anchor="end"
          >
            {{ s }}
          </text>
        </g>
        <polyline
          :points="line"
          stroke="#c3c3c3"
          stroke-width="1"
          fill="none"
        />
      </g>
      <g v-if="profile.indication !== null" data-region="D8">
        <line
          :x1="x(profile.indication)"
          y1="50"
          :x2="x(profile.indication)"
          y2="55"
          stroke="#dfdf00"
          stroke-width="2"
        />
        <line
          :x1="x(profile.indication)"
          y1="55"
          :x2="x(profile.indication)"
          y2="205"
          stroke="#dfdf00"
          stroke-width="1.2"
        />
      </g>
      <g data-region="D4">
        <g v-for="s in changes" :key="s.startMeters">
          <text
            :x="x(s.startMeters - positionMeters)"
            y="220"
            fill="#ffffff"
            font-size="10"
            text-anchor="middle"
          >
            {{ s.speedLimit }}
          </text>
        </g>
      </g>
      <g data-region="D5">
        <g v-for="(g, i) in grads" :key="i">
          <rect
            :x="g.x"
            y="225"
            :width="g.w"
            height="15"
            :fill="g.g < 0 ? '#555555' : '#c3c3c3'"
            stroke="#031122"
            stroke-width=".6"
          />
          <text
            v-if="g.w > 30"
            :x="g.x + g.w / 2"
            y="236"
            :fill="g.g < 0 ? '#c3c3c3' : '#555555'"
            font-size="10"
            text-anchor="middle"
          >
            {{
              g.g === 0
                ? "0"
                : `${g.g > 0 ? "+" : "-"} ${Math.abs(g.g)} ${g.g > 0 ? "+" : "-"}`
            }}
          </text>
        </g>
      </g>
      <g data-region="D1">
        <line x1="24" y1="280" x2="236" y2="280" stroke="#c3c3c3" />
        <g v-for="d in ticks" :key="d">
          <line :x1="x(d)" y1="280" :x2="x(d)" y2="284" stroke="#c3c3c3" />
          <text
            :x="x(d)"
            y="296"
            fill="#c3c3c3"
            font-size="9"
            :text-anchor="
              d === 0 ? 'start' : d === scaleMeters ? 'end' : 'middle'
            "
          >
            {{ d === 0 ? "0" : d / 1000 }}
          </text>
        </g>
      </g>
    </svg>
    <template v-if="continuousSupervision">
      <div
        v-for="ev in events"
        :key="ev.id"
        class="absolute pointer-events-none"
        :style="{
          left: `calc(${ev.x} * var(--u))`,
          top: `calc(${240 + ev.row * 20} * var(--u))`,
        }"
        :title="ev.label"
      >
        <DmiIcon :name="ev.type" size="calc(18 * var(--u))" />
      </div>
    </template>
  </div>
</template>
