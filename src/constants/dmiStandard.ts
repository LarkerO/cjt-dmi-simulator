/**
 * TB/T 3569—2021 《列控车载设备人机界面(DMI)显示规范》
 * 显示参考条款：
 * - 附录 D 表 D.1 颜色
 * - 附录 E 图标
 * - 附录 H 表 H.1 环形速度表与速度指针颜色
 * - 附录 I 表 I.1 控制模式文字 (B7区)
 * - 附录 J 表 J.1 列控等级文字 (C8区)
 * - 7.2.2 A2区 0~1000m 对数刻度
 * - 7.3.1 B区 CTCS-3 (450km/h) 与 CTCS-2 (400km/h) 非均匀表盘刻度
 * - 7.5.2 D区 水平对数距离坐标 (0~1km 占 1/3 线性, 1~32km 对数)
 */

export const DMI_COLORS = {
  WHITE: "rgb(255, 255, 255)",
  BLACK: "rgb(0, 0, 0)",
  GREY: "rgb(195, 195, 195)",
  MED_GREY: "rgb(150, 150, 150)",
  DARK_GREY: "rgb(85, 85, 85)",
  BG_DARK_BLUE: "rgb(3, 17, 34)",
  SHADOW_BLUE: "rgb(8, 24, 57)",
  MRSP_BLUE: "rgb(10, 24, 70)",
  PASP_DARK: "rgb(33, 49, 74)",
  YELLOW: "rgb(223, 223, 0)",
  ORANGE: "rgb(234, 145, 0)",
  RED: "rgb(191, 0, 2)",
  GREEN: "rgb(1, 191, 0)",
  BLUE: "rgb(0, 102, 255)",
} as const;

/** 列控等级 (附录 J 表 J.1，C8区标准显示文字: CTCS 3 / CTCS 2 / CTCS 0) */
export type CtcsLevel = "CTCS 3" | "CTCS 2" | "CTCS 0";

/** 监控区状态 (7.3.2 & 附录 H): CSM=顶棚速度监控区, TSM=目标速度监控区 */
export type SupervisionZone = "CSM" | "TSM";

/** 控制模式 (附录 I 表 I.1，B7区标准中文简称!) */
export type ControlMode =
  | "FS" // 完全
  | "PS" // 部分
  | "OS" // 目视
  | "SH" // 调车
  | "CO" // 引导
  | "SB" // 待机
  | "IS" // 隔离
  | "SL" // 休眠
  | "CS" // 机信
  | "TR" // 冒进
  | "PT" // 冒后
  | "NL"; // 非本

export interface ModeMeta {
  code: ControlMode;
  b7TextZh: string; // 对应附录 I 表 I.1 B7区文字
  nameZh: string;
  nameEn: string;
  defaultCeiling?: number;
}

export const CONTROL_MODES: Record<ControlMode, ModeMeta> = {
  FS: {
    code: "FS",
    b7TextZh: "完全",
    nameZh: "完全监控",
    nameEn: "Full Supervision",
  },
  PS: {
    code: "PS",
    b7TextZh: "部分",
    nameZh: "部分监控",
    nameEn: "Partial Supervision",
  },
  OS: {
    code: "OS",
    b7TextZh: "目视",
    nameZh: "目视行车",
    nameEn: "On Sight",
    defaultCeiling: 40,
  },
  SH: {
    code: "SH",
    b7TextZh: "调车",
    nameZh: "调车",
    nameEn: "Shunting",
    defaultCeiling: 40,
  },
  CO: {
    code: "CO",
    b7TextZh: "引导",
    nameZh: "引导",
    nameEn: "Calling On",
    defaultCeiling: 40,
  },
  SB: { code: "SB", b7TextZh: "待机", nameZh: "待机", nameEn: "Stand By" },
  IS: { code: "IS", b7TextZh: "隔离", nameZh: "隔离", nameEn: "Isolation" },
  SL: { code: "SL", b7TextZh: "休眠", nameZh: "休眠", nameEn: "Sleeping" },
  CS: {
    code: "CS",
    b7TextZh: "机信",
    nameZh: "机车信号",
    nameEn: "Cab Signal",
    defaultCeiling: 80,
  },
  TR: {
    code: "TR",
    b7TextZh: "冒进",
    nameZh: "冒进防护",
    nameEn: "Trip",
    defaultCeiling: 0,
  },
  PT: {
    code: "PT",
    b7TextZh: "冒后",
    nameZh: "冒进后防护",
    nameEn: "Post Trip",
    defaultCeiling: 40,
  },
  NL: { code: "NL", b7TextZh: "非本", nameZh: "非本务", nameEn: "Non-Leading" },
};

/** D6区 机车信号灯位定义 (7.5.6 & 附录 E 表 E.4) */
export type CabSignalAspect =
  | "L5" // 绿5
  | "L4" // 绿4
  | "L3" // 绿3
  | "L2" // 绿2
  | "L" // 绿灯
  | "LU" // 绿黄灯
  | "U" // 黄灯
  | "U2" // 黄2灯
  | "U2S" // 黄2闪
  | "UU" // 双黄灯
  | "UUS" // 双黄闪
  | "HU" // 红黄灯
  | "HUS" // 红黄闪
  | "H" // 红灯
  | "B" // 白灯
  | "NONE"; // 无码/灭灯

export interface CabSignalMeta {
  code: CabSignalAspect;
  label: string;
  topColor: string;
  bottomColor?: string;
  flash?: boolean;
  digit?: string; // 如 绿4 显示黑色数字 4 (见 CR400BF 图8!)
  digitColor?: string;
}

export const CAB_SIGNAL_ASPECTS: Record<CabSignalAspect, CabSignalMeta> = {
  L5: {
    code: "L5",
    label: "绿5 (L5)",
    topColor: "#01bf00",
    digit: "5",
    digitColor: "#000000",
  },
  L4: {
    code: "L4",
    label: "绿4 (L4)",
    topColor: "#01bf00",
    digit: "4",
    digitColor: "#000000",
  },
  L3: {
    code: "L3",
    label: "绿3 (L3)",
    topColor: "#01bf00",
    digit: "3",
    digitColor: "#000000",
  },
  L2: {
    code: "L2",
    label: "绿2 (L2)",
    topColor: "#01bf00",
    digit: "2",
    digitColor: "#000000",
  },
  L: { code: "L", label: "绿灯 (L)", topColor: "#01bf00" },
  LU: {
    code: "LU",
    label: "绿黄灯 (LU)",
    topColor: "#01bf00",
    bottomColor: "#dfdf00",
  },
  U: { code: "U", label: "黄灯 (U)", topColor: "#dfdf00" },
  U2: {
    code: "U2",
    label: "黄2灯 (U2)",
    topColor: "#dfdf00",
    digit: "2",
    digitColor: "#000000",
  },
  U2S: {
    code: "U2S",
    label: "黄2闪 (U2S)",
    topColor: "#dfdf00",
    digit: "2",
    digitColor: "#000000",
    flash: true,
  },
  UU: {
    code: "UU",
    label: "双黄灯 (UU)",
    topColor: "#dfdf00",
    bottomColor: "#dfdf00",
  },
  UUS: {
    code: "UUS",
    label: "双黄闪 (UUS)",
    topColor: "#dfdf00",
    bottomColor: "#dfdf00",
    flash: true,
  },
  HU: {
    code: "HU",
    label: "红黄灯 (HU)",
    topColor: "#bf0002",
    bottomColor: "#dfdf00",
  },
  HUS: {
    code: "HUS",
    label: "红黄闪 (HUS)",
    topColor: "#bf0002",
    bottomColor: "#dfdf00",
    flash: true,
  },
  H: { code: "H", label: "红灯 (H)", topColor: "#bf0002" },
  B: { code: "B", label: "白灯 (B)", topColor: "#ffffff" },
  NONE: { code: "NONE", label: "无码/灭灯", topColor: "#969696" },
};

/** 线路条件与动作图标类型 (附录 E 表 E.1 / 表 E.5) */
export type TrackConditionType =
  | "BRIDGE" // 桥梁
  | "STATION" // 车站
  | "TUNNEL" // 隧道
  | "TSR" // 临时限速区
  | "NEUTRAL_WARN" // 分相区预告 (无电区预告)
  | "NEUTRAL_EXEC" // 分相区执行 (过分相 ||_)
  | "LOWER_PANTO" // 降弓
  | "RAISE_PANTO"; // 升弓

export interface TrackEventItem {
  id: string;
  posMeters: number;
  lengthMeters?: number;
  type: TrackConditionType;
  label: string;
}

export interface SpeedProfileSegment {
  startMeters: number;
  speedLimit: number;
}

export interface GradientSegment {
  startMeters: number;
  permille: number;
}

/** C1区待司机闪烁确认事件类型 (7.4.1 & 附录 E 表 E.2) */
export type PendingAckType =
  | "ACK_OS" // 确认进入目视行车
  | "ACK_SH" // 确认进入调车
  | "ACK_CO" // 确认进入引导
  | "ACK_LEVEL_C2" // 确认等级转换至 CTCS 2
  | "ACK_LEVEL_C3" // 确认等级转换至 CTCS 3
  | "ACK_LEVEL_C0"
  | "ACK_RELEASE" // 确认制动缓解
  | "ACK_VIGILANCE" // 警惕确认
  | "ACK_TR"; // 冒进后确认 (TR -> PT)

export interface TextMessageRow {
  id: number;
  time: string;
  textZh: string;
  textEn: string;
  important?: boolean;
  acknowledged?: boolean;
}

export interface TrainPreset {
  model: string;
  length: number;
  brakePercentage: number;
  maxSpeed: number;
  axleLoad: number;
}

export const TRAIN_PRESETS: TrainPreset[] = [
  {
    model: "CR400BF (8编组)",
    length: 209,
    brakePercentage: 145,
    maxSpeed: 350,
    axleLoad: 17,
  },
  {
    model: "CR400AF-A (16编组)",
    length: 415,
    brakePercentage: 145,
    maxSpeed: 350,
    axleLoad: 17,
  },
  {
    model: "CRH380A (8编组)",
    length: 203,
    brakePercentage: 135,
    maxSpeed: 300,
    axleLoad: 15,
  },
  {
    model: "CRH380AL (16编组)",
    length: 403,
    brakePercentage: 135,
    maxSpeed: 300,
    axleLoad: 15,
  },
  {
    model: "CRH2C (8编组 C2)",
    length: 201,
    brakePercentage: 130,
    maxSpeed: 250,
    axleLoad: 14,
  },
];

/**
 * TB/T 3569—2021 7.3.1 图 5 (CTCS-3: 0~450km/h) & 图 6 (CTCS-2: 0~400km/h)
 * SVG坐标：0°在3点钟，顺时针增加。
 * 图5/图6扫描图的刻度锚点近似为0→130°、150→265°、满量程→410°。
 * 使用两段映射保持150以下较疏、以上较密；这些角度是图形拟合值，
 * 不是标准正文规定的数值，也不声称扫描图像素完全一致。
 */
export function speedToDialAngle(
  speedKmh: number,
  maxDialSpeed: 450 | 400,
): number {
  const s = Math.max(0, Math.min(maxDialSpeed, speedKmh));
  const startDeg = 130;
  const topDeg = 265;
  const endDeg = 410;

  if (s <= 150) {
    return startDeg + (s / 150) * (topDeg - startDeg);
  }
  return topDeg + ((s - 150) / (maxDialSpeed - 150)) * (endDeg - topDeg);
}

/**
 * TB/T 3569—2021 7.2.2 A2区 目标距离柱状图对数换算 (0 ~ 1000m -> 0.0 ~ 1.0)
 * 0~100m 线性段，100~1000m 对数段
 */
export function targetDistanceToRatio(distMeters: number): number {
  const d = Math.max(0, Math.min(1000, distMeters));
  if (d <= 0) return 0;
  const base100 = 0.18;
  if (d <= 100) {
    return (d / 100) * base100;
  }
  const logRatio = Math.log10(d / 100);
  return base100 + logRatio * (1 - base100);
}

/**
 * TB/T 3569—2021 7.5.2.2 D区 横坐标距离对数换算 (0 ~ maxScaleMeters -> 0.0 ~ 1.0)
 * 参考标准：
 * - 0 ~ 1000m (1km) 为线性坐标，1km 位于整个横坐标的 1/3 处！
 * - 1000m ~ maxScaleMeters (8000 / 16000 / 32000) 为对数坐标，占右侧 2/3 宽度！
 */
export function planningDistanceToXRatio(
  distMeters: number,
  maxScaleMeters: number,
): number {
  if (distMeters <= 0) return 0;
  const clamped = Math.min(maxScaleMeters, distMeters);
  const oneKmX = 1 / 3;
  if (clamped <= 1000) {
    return (clamped / 1000) * oneKmX;
  }
  const logMax = Math.log10(maxScaleMeters / 1000);
  const logCur = Math.log10(clamped / 1000);
  return oneKmX + (logCur / logMax) * (1 - oneKmX);
}

/**
 * 7.5.2.2 标准横坐标刻度列表:
 * 32km -> [0, 1k, 2k, 4k, 8k, 16k, 32k]
 * 16km -> [0, 1k, 2k, 4k, 8k, 16k]
 * 8km  -> [0, 1k, 2k, 4k, 8k]
 */
export function getPlanningDistanceTicks(maxScaleMeters: number): number[] {
  if (maxScaleMeters >= 32000) return [0, 1000, 2000, 4000, 8000, 16000, 32000];
  if (maxScaleMeters >= 16000) return [0, 1000, 2000, 4000, 8000, 16000];
  return [0, 1000, 2000, 4000, 8000];
}
