<script setup lang="ts">
defineProps<{ status: "NONE" | "SB" | "EB"; releaseAllowed: boolean }>();
</script>
<template>
  <!-- Annex E table E.2: 54×27, red brake symbols, without EB/SB text. -->
  <svg
    v-if="status !== 'NONE'"
    viewBox="0 0 54 27"
    class="w-full h-full"
    :aria-label="
      releaseAllowed ? '允许缓解' : status === 'EB' ? '紧急制动' : '常用制动'
    "
    :data-brake="releaseAllowed ? 'RELEASE' : status"
  >
    <g v-if="releaseAllowed" fill="none" stroke="#bf0002" stroke-width="1.8">
      <circle cx="27" cy="13.5" r="7" />
      <path
        d="M16 5Q6 13.5 16 22M38 5Q48 13.5 38 22M4 13.5H11M50 13.5H43M7 10L3 13.5L7 17M47 10L51 13.5L47 17"
      />
    </g>
    <g v-else fill="#bf0002">
      <circle cx="27" cy="13.5" r="10.5" />
      <template v-if="status === 'EB'">
        <rect x="5" y="3" width="10" height="21" />
        <rect x="39" y="3" width="10" height="21" />
      </template>
      <template v-else>
        <path
          d="M5 3H17V8H5ZM5 11H14V16H5ZM5 19H17V24H5ZM37 3H49V8H37ZM40 11H49V16H40ZM37 19H49V24H37Z"
        />
      </template>
    </g>
  </svg>
</template>
