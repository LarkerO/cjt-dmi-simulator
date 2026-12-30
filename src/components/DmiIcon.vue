<script setup lang="ts">
/**
 * TB/T 3569—2021 附录 E 标准 DMI 矢量图标
 * 参考附录 E 表 E.1 ~ E.6 及 CR400BF 图 8 绘制
 */
import type { TrackConditionType } from "@/constants/dmiStandard";

defineProps<{
  name:
    | TrackConditionType
    | "BRAKE_EB"
    | "BRAKE_SB"
    | "BRAKE_REL"
    | "RBC_OK"
    | "RBC_ERR"
    | "RBC_CONN"
    | "ATP_ON"
    | "ATP_FAULT"
    | "ZOOM_IN"
    | "ZOOM_OUT"
    | "TRACK_SWITCH"
    | "ACK_OS"
    | "ACK_SH"
    | "ACK_CO"
    | "ACK_LEVEL"
    | "ACK_VIGILANCE";
  size?: number | string;
}>();
</script>

<template>
  <!-- 过分相预告 / 执行 (表 E.1 断电过分相图标，如 CR400BF 图8 B区底部白色 ||_ 符号) -->
  <svg
    v-if="name === 'NEUTRAL_WARN' || name === 'NEUTRAL_EXEC'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <rect
      v-if="name === 'NEUTRAL_EXEC'"
      x="2"
      y="2"
      width="32"
      height="32"
      fill="none"
      stroke="#dfdf00"
      stroke-width="2.4"
    />
    <!-- 左侧竖条与右侧竖条（断开接触网）+ 底部横杠 -->
    <rect
      x="9"
      y="7"
      width="4.5"
      height="14"
      :fill="name === 'NEUTRAL_EXEC' ? '#dfdf00' : '#ffffff'"
    />
    <rect
      x="22.5"
      y="7"
      width="4.5"
      height="14"
      :fill="name === 'NEUTRAL_EXEC' ? '#dfdf00' : '#ffffff'"
    />
    <rect
      x="9"
      y="25"
      width="18"
      height="4"
      :fill="name === 'NEUTRAL_EXEC' ? '#dfdf00' : '#ffffff'"
    />
  </svg>

  <!-- 降弓 (表 E.1) -->
  <svg
    v-else-if="name === 'LOWER_PANTO'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <rect
      x="3"
      y="3"
      width="30"
      height="30"
      fill="#031122"
      stroke="#c3c3c3"
      stroke-width="1.8"
    />
    <line x1="9" y1="11" x2="27" y2="11" stroke="#dfdf00" stroke-width="2.5" />
    <path
      d="M18 14V26M18 26L12 20M18 26L24 20"
      stroke="#ffffff"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>

  <!-- 升弓 (表 E.1) -->
  <svg
    v-else-if="name === 'RAISE_PANTO'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <rect
      x="3"
      y="3"
      width="30"
      height="30"
      fill="#031122"
      stroke="#c3c3c3"
      stroke-width="1.8"
    />
    <line x1="9" y1="26" x2="27" y2="26" stroke="#c3c3c3" stroke-width="2.5" />
    <path
      d="M18 23V11M18 11L12 17M18 11L24 17"
      stroke="#ffffff"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>

  <!-- 桥梁 (表 E.5) -->
  <svg
    v-else-if="name === 'BRIDGE'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <path
      d="M3 24H33M4 24C7 12 29 12 32 24"
      stroke="#c3c3c3"
      stroke-width="2.4"
    />
    <line x1="11" y1="17" x2="11" y2="24" stroke="#c3c3c3" stroke-width="1.8" />
    <line
      x1="18"
      y1="14.5"
      x2="18"
      y2="24"
      stroke="#c3c3c3"
      stroke-width="1.8"
    />
    <line x1="25" y1="17" x2="25" y2="24" stroke="#c3c3c3" stroke-width="1.8" />
  </svg>

  <!-- 车站 (表 E.5) -->
  <svg
    v-else-if="name === 'STATION'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <path d="M4 28V16L18 8L32 16V28H4Z" fill="#c3c3c3" />
    <rect x="14" y="18" width="8" height="10" fill="#031122" />
  </svg>

  <!-- 隧道 (表 E.5) -->
  <svg
    v-else-if="name === 'TUNNEL'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <path d="M4 29V8H32V29H25V20C25 14.5 11 14.5 11 20V29H4Z" fill="#c3c3c3" />
  </svg>

  <!-- 临时限速区 TSR (表 E.5) -->
  <svg
    v-else-if="name === 'TSR'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <rect
      x="3"
      y="6"
      width="30"
      height="24"
      fill="#031122"
      stroke="#dfdf00"
      stroke-width="2"
    />
    <path d="M6 22H17V16H30" stroke="#dfdf00" stroke-width="2.6" />
    <text
      x="18"
      y="13.5"
      fill="#dfdf00"
      font-size="8"
      font-weight="bold"
      text-anchor="middle"
      font-family="Arial"
    >
      TSR
    </text>
  </svg>

  <!-- 紧急制动介入图标 (表 E.1 红色圆圈内车轮制动闸瓦) -->
  <svg
    v-else-if="name === 'BRAKE_EB'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <rect x="2" y="2" width="32" height="32" fill="#bf0002" />
    <circle cx="18" cy="18" r="9.5" stroke="#ffffff" stroke-width="2.6" />
    <path
      d="M7 12C5 15 5 21 7 24M29 12C31 15 31 21 29 24"
      stroke="#ffffff"
      stroke-width="2.6"
      stroke-linecap="round"
    />
    <text
      x="18"
      y="21.5"
      fill="#ffffff"
      font-size="10"
      font-weight="bold"
      text-anchor="middle"
      font-family="Arial"
    >
      EB
    </text>
  </svg>

  <!-- 常用制动介入图标 (表 E.1 橙色/黄色制动闸瓦) -->
  <svg
    v-else-if="name === 'BRAKE_SB'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <rect x="2" y="2" width="32" height="32" fill="#ea9100" />
    <circle cx="18" cy="18" r="9.5" stroke="#000000" stroke-width="2.4" />
    <path
      d="M7 12C5 15 5 21 7 24M29 12C31 15 31 21 29 24"
      stroke="#000000"
      stroke-width="2.4"
      stroke-linecap="round"
    />
    <text
      x="18"
      y="21.5"
      fill="#000000"
      font-size="10"
      font-weight="bold"
      text-anchor="middle"
      font-family="Arial"
    >
      SB
    </text>
  </svg>

  <!-- 缓解图标 -->
  <svg
    v-else-if="name === 'BRAKE_REL'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <rect
      x="2"
      y="2"
      width="32"
      height="32"
      fill="#031122"
      stroke="#dfdf00"
      stroke-width="2.2"
    />
    <path d="M10 22L18 11L26 22H21V27H15V22H10Z" fill="#dfdf00" />
  </svg>

  <!-- 无线连接正常 (表 E.3 / CR400BF 图8 E区白色双波纹天线 ((Y))) -->
  <svg
    v-else-if="name === 'RBC_OK'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 32"
    fill="none"
  >
    <line x1="18" y1="12" x2="18" y2="28" stroke="#c3c3c3" stroke-width="2.2" />
    <path
      d="M13 10L18 15L23 10"
      stroke="#c3c3c3"
      stroke-width="2"
      fill="none"
    />
    <path
      d="M10 7C7 10.5 7 16.5 10 20"
      stroke="#c3c3c3"
      stroke-width="1.8"
      stroke-linecap="round"
    />
    <path
      d="M6 4C2 9.5 2 17.5 6 23"
      stroke="#c3c3c3"
      stroke-width="1.8"
      stroke-linecap="round"
    />
    <path
      d="M26 7C29 10.5 29 16.5 26 20"
      stroke="#c3c3c3"
      stroke-width="1.8"
      stroke-linecap="round"
    />
    <path
      d="M30 4C34 9.5 34 17.5 30 23"
      stroke="#c3c3c3"
      stroke-width="1.8"
      stroke-linecap="round"
    />
  </svg>

  <!-- 无线连接断开 (表 E.3 红色斜杠) -->
  <svg
    v-else-if="name === 'RBC_ERR'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 32"
    fill="none"
  >
    <line x1="18" y1="12" x2="18" y2="28" stroke="#bf0002" stroke-width="2.2" />
    <path
      d="M13 10L18 15L23 10"
      stroke="#bf0002"
      stroke-width="2"
      fill="none"
    />
    <path
      d="M10 7C7 10.5 7 16.5 10 20M26 7C29 10.5 29 16.5 26 20"
      stroke="#bf0002"
      stroke-width="1.8"
      stroke-linecap="round"
    />
    <line x1="6" y1="4" x2="30" y2="28" stroke="#bf0002" stroke-width="2.8" />
  </svg>

  <!-- 无线连接中 -->
  <svg
    v-else-if="name === 'RBC_CONN'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 32"
    fill="none"
  >
    <line x1="18" y1="12" x2="18" y2="28" stroke="#dfdf00" stroke-width="2.2" />
    <path
      d="M10 7C7 10.5 7 16.5 10 20M26 7C29 10.5 29 16.5 26 20"
      stroke="#dfdf00"
      stroke-width="1.8"
      stroke-dasharray="3 2"
    />
  </svg>

  <!-- 列车接口 / 双机热备状态图标 (CR400BF 图8 E区 "H" 轨道联络符号) -->
  <svg
    v-else-if="name === 'TRACK_SWITCH'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 32 32"
    fill="none"
  >
    <path
      d="M8 6V26M24 6V26M8 16H24"
      stroke="#c3c3c3"
      stroke-width="2.4"
      stroke-linecap="round"
    />
    <path
      d="M6 7L10 7M22 7L26 7M6 25L10 25M22 25L26 25"
      stroke="#c3c3c3"
      stroke-width="2"
    />
  </svg>

  <!-- D区放大镜 + / - 图标 (CR400BF 图8 E区底部) -->
  <svg
    v-else-if="name === 'ZOOM_IN'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <circle cx="15" cy="15" r="10.5" stroke="#c3c3c3" stroke-width="2" />
    <line
      x1="23"
      y1="23"
      x2="31"
      y2="31"
      stroke="#c3c3c3"
      stroke-width="2.8"
      stroke-linecap="round"
    />
    <line x1="10" y1="15" x2="20" y2="15" stroke="#ffffff" stroke-width="2.2" />
    <line x1="15" y1="10" x2="15" y2="20" stroke="#ffffff" stroke-width="2.2" />
  </svg>
  <svg
    v-else-if="name === 'ZOOM_OUT'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 36 36"
    fill="none"
  >
    <circle cx="15" cy="15" r="10.5" stroke="#c3c3c3" stroke-width="2" />
    <line
      x1="23"
      y1="23"
      x2="31"
      y2="31"
      stroke="#c3c3c3"
      stroke-width="2.8"
      stroke-linecap="round"
    />
    <line x1="10" y1="15" x2="20" y2="15" stroke="#ffffff" stroke-width="2.2" />
  </svg>

  <!-- C1 确认图标 (表 E.2: 目视/调车/引导/等级转换/警惕) -->
  <svg
    v-else-if="name === 'ACK_OS'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 42 34"
    fill="none"
  >
    <ellipse
      cx="21"
      cy="17"
      rx="16"
      ry="9"
      stroke="#dfdf00"
      stroke-width="2.2"
    />
    <circle cx="21" cy="17" r="4.5" fill="#dfdf00" />
  </svg>
  <svg
    v-else-if="name === 'ACK_SH'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 42 34"
    fill="none"
  >
    <path
      d="M8 24H34M12 10H30L26 24H16L12 10Z"
      stroke="#dfdf00"
      stroke-width="2.2"
    />
  </svg>
  <svg
    v-else-if="name === 'ACK_CO'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 42 34"
    fill="none"
  >
    <rect
      x="6"
      y="6"
      width="30"
      height="22"
      stroke="#dfdf00"
      stroke-width="2.2"
    />
    <text
      x="21"
      y="21"
      fill="#dfdf00"
      font-size="12"
      font-weight="bold"
      text-anchor="middle"
      font-family="Arial"
    >
      CO
    </text>
  </svg>
  <svg
    v-else-if="name === 'ACK_LEVEL'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 42 34"
    fill="none"
  >
    <path
      d="M8 17H32M25 10L33 17L25 24"
      stroke="#dfdf00"
      stroke-width="2.6"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
  <svg
    v-else-if="name === 'ACK_VIGILANCE'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 42 34"
    fill="none"
  >
    <path
      d="M21 5L36 29H6L21 5Z"
      stroke="#dfdf00"
      stroke-width="2.4"
      fill="none"
    />
    <text
      x="21"
      y="25"
      fill="#dfdf00"
      font-size="14"
      font-weight="bold"
      text-anchor="middle"
      font-family="Arial"
    >
      !
    </text>
  </svg>

  <!-- ATP 状态 -->
  <svg
    v-else-if="name === 'ATP_ON'"
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 28 24"
    fill="none"
  >
    <circle
      cx="14"
      cy="12"
      r="9"
      stroke="#01bf00"
      stroke-width="2"
      fill="#042212"
    />
    <path
      d="M9.5 12L12.5 15L18.5 9"
      stroke="#01bf00"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
  <svg
    v-else
    :width="size || '100%'"
    :height="size || '100%'"
    viewBox="0 0 28 24"
    fill="none"
  >
    <path
      d="M14 3L25 21H3L14 3Z"
      fill="#bf0002"
      stroke="#ffffff"
      stroke-width="1.2"
    />
    <text
      x="14"
      y="18.5"
      fill="#ffffff"
      font-size="12"
      font-weight="bold"
      text-anchor="middle"
    >
      !
    </text>
  </svg>
</template>
