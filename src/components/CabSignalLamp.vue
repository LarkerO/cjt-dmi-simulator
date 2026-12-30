<script setup lang="ts">
/**
 * TB/T 3569—2021 7.5.6 D6区 机车信号灯位组件
 * 严格还原 CR400BF 图 8 左上角绿灯带黑色数字 (如绿4)、双半圆双色灯 (LU/UU/HU) 及闪灯效果
 */
import { computed } from 'vue'
import { CAB_SIGNAL_ASPECTS, type CabSignalAspect } from '@/constants/dmiStandard'

const props = defineProps<{
  aspect: CabSignalAspect
}>()

const meta = computed(() => CAB_SIGNAL_ASPECTS[props.aspect])
</script>

<template>
  <div class="w-full h-full flex items-center justify-center">
    <div
      class="w-[calc(36*var(--u))] h-[calc(36*var(--u))] rounded-full border-[calc(1.5*var(--u))] border-[#28384e] overflow-hidden relative flex items-center justify-center"
      :class="{ 'dmi-lamp-flash': meta.flash }"
      :style="{
        boxShadow: aspect !== 'NONE' ? `0 0 calc(5 * var(--u)) ${meta.topColor}66` : 'none',
      }"
    >
      <!-- 双色上下半圆 (LU / UU / HU / HUS / UUS) -->
      <template v-if="meta.bottomColor">
        <div
          class="absolute top-0 left-0 right-0 h-1/2"
          :style="{ backgroundColor: meta.topColor }"
        />
        <div
          class="absolute bottom-0 left-0 right-0 h-1/2 border-t border-black/40"
          :style="{ backgroundColor: meta.bottomColor }"
        />
      </template>

      <!-- 单色实心圆灯 (L5/L4/L3/L2/L/U/U2/H/B) -->
      <template v-else>
        <div
          class="absolute inset-0"
          :style="{ backgroundColor: meta.topColor }"
        />
      </template>

      <!-- 灯心数字 (如 绿4 -> 黑色数字 4，严格还原 CR400BF 图8!) -->
      <span
        v-if="meta.digit"
        class="relative z-10 dmi-num u-text-18 font-bold leading-none"
        :style="{ color: meta.digitColor || '#000000' }"
      >
        {{ meta.digit }}
      </span>
    </div>
  </div>
</template>
