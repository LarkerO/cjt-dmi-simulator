<script setup lang="ts">
defineProps<{ status: "OK" | "CONN" | "ERR" }>();
</script>
<template>
  <svg
    viewBox="0 0 32 32"
    class="w-[calc(32*var(--u))] h-[calc(32*var(--u))]"
    fill="none"
    stroke="#c3c3c3"
    stroke-width="3"
    :aria-label="
      status === 'OK'
        ? '与一个RBC建立连接'
        : status === 'CONN'
          ? '正在建立RBC连接'
          : '与RBC未连接'
    "
  >
    <path d="M7 3L12 7V25L7 29M24 5V27" />
    <path v-if="status === 'OK'" d="M12 16H24" />
    <path
      v-else-if="status === 'CONN'"
      d="M12 16H20M16 12L20 16L16 20"
      stroke-width="2"
    />
  </svg>
</template>
