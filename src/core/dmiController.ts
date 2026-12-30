import { reactive, computed } from "vue";
import {
  CONTROL_MODES,
  TRAIN_PRESETS,
  type CabSignalAspect,
  type ControlMode,
  type CtcsLevel,
  type GradientSegment,
  type PendingAckType,
  type SpeedProfileSegment,
  type SupervisionZone,
  type TextMessageRow,
  type TrackEventItem,
} from "../constants/dmiStandard";
import { type AudioSink, silentAudio } from "../utils/dmiAudio";
import {
  STOP_EPSILON,
  brakingDeceleration,
  clamp,
  gradientAt,
  hasContinuousCurve,
  routeEnvelope,
  validateTrainData,
} from "./supervision";

export type BrakeStatus = "NONE" | "SB" | "EB";
export type ModalType =
  | null
  | "MAIN_MENU"
  | "DRIVER_ID"
  | "TRAIN_NUMBER"
  | "TRAIN_DATA"
  | "CARRIER_FREQ"
  | "MODE_SELECT"
  | "LEVEL_SELECT"
  | "BRAKE_TEST"
  | "SETTINGS"
  | "START_CONFIRM"
  | "RELEASE_CONFIRM"
  | "ACTION_CONFIRM"
  | "VOLUME"
  | "BRIGHTNESS"
  | "VERSION"
  | "RBC_DATA";

export type BgTheme = "industrial" | "matte" | "pure";
export type SoftkeyMode = "MAIN" | "DATA" | "MODE" | "OTHER";

export interface DmiState {
  // 语言与外观
  lang: "zh" | "en";
  brightness: number; // 30..100
  volume: number; // 0..100
  voiceEnabled: boolean;
  showBezel: boolean;
  showControlPanel: boolean;
  bgTheme: BgTheme;
  autoDrive: boolean;
  paused: boolean;
  scaleMeters: number; // CTCS 3: 8000 | 16000 | 32000; CTCS 2: 8000 | 16000

  // 时间与里程
  simTimeMs: number;
  positionMeters: number;
  kilometerPostStart: number; // 起始公里标 (m), e.g. 7000 = K7+000

  // 列车速度与牵引制动
  currentSpeed: number; // km/h
  throttlePercent: number; // -100 .. +100
  brakeStatus: BrakeStatus;
  ebReason: string;
  overspeedWarn: boolean;
  controlMethod: "机控" | "人控";

  // 许可与曲线 (km/h)
  supervisionZone: SupervisionZone;
  brakeWarningIntensity: number; // 0..1 (A1 制动预警方块大小)
  permittedSpeed: number;
  targetSpeed: number;
  interventionSpeed: number;
  warningSpeed: number;
  targetDistance: number;

  // 列控等级与控制模式
  level: CtcsLevel;
  mode: ControlMode;
  cabSignal: CabSignalAspect;
  carrierFreq: string;
  rbcStatus: "OK" | "CONN" | "ERR";
  atpStatus: "OK" | "FAULT";

  // 司机与列车数据
  driverId: string;
  trainNumber: string;
  trainModel: string;
  trainLength: number;
  brakePercentage: number;
  maxSpeed: number;
  axleLoad: number;
  hasTrainData: boolean;

  // 交互状态
  softkeyMenu: SoftkeyMode;
  activeModal: ModalType;
  pendingAck: PendingAckType | null;
  pendingAckMessage: string;
  messageScrollOffset: number;
  messages: TextMessageRow[];
  brakeTestState: "IDLE" | "TESTING" | "PASSED" | "FAILED";

  elapsedSeconds: number;
  timeToIntervention: number;
  serviceDeceleration: number;
  indicationDistance: number;
  continuousSupervision: boolean;
  brakeReleaseAllowed: boolean;
  brakeFeedback: BrakeStatus;
  brakeTestFeedbackHealthy: boolean;
  demoLoop: boolean;
  completedRuns: number;
  missionComplete: boolean;
  emergencyMessage: string;
  stationName: string;
  platformSide: "LEFT" | "RIGHT" | null;
  radioRegistered: boolean;
  rbcId: string;
  rbcPhone: string;
  authorityExpiresAt: number;
  ackQueue: AckRequest[];
  actionTitle: string;
  shuntingForbidden: boolean;
  absoluteStop: boolean;
  cabSignalAutomatic: boolean;
  // D区线路与计划数据 (32km 级线路，还原 CR400BF 高铁干线场景)
  speedSegments: SpeedProfileSegment[];
  gradients: GradientSegment[];
  trackEvents: TrackEventItem[];
}

const DEFAULT_SPEED_SEGMENTS: SpeedProfileSegment[] = [
  { startMeters: 0, speedLimit: 350 },
  { startMeters: 5200, speedLimit: 300 },
  { startMeters: 11200, speedLimit: 200 },
  { startMeters: 16500, speedLimit: 160 },
  { startMeters: 21500, speedLimit: 80 },
  { startMeters: 25200, speedLimit: 0 }, // 终点进站停车目标 (0 km/h)
  { startMeters: 26500, speedLimit: 300 },
];

const DEFAULT_GRADIENTS: GradientSegment[] = [
  { startMeters: 0, permille: 1 },
  { startMeters: 4200, permille: 6 },
  { startMeters: 8600, permille: 0 },
  { startMeters: 12000, permille: -4 },
  { startMeters: 16200, permille: 8 },
  { startMeters: 20400, permille: -10 },
  { startMeters: 23800, permille: 0 },
];

const DEFAULT_TRACK_EVENTS: TrackEventItem[] = [
  {
    id: "ev1",
    posMeters: 1650,
    lengthMeters: 300,
    type: "NEUTRAL_WARN",
    label: "分相区",
  },
  {
    id: "ev2",
    posMeters: 3400,
    lengthMeters: 900,
    type: "BRIDGE",
    label: "特大桥",
  },
  {
    id: "ev3",
    posMeters: 6800,
    lengthMeters: 1400,
    type: "TUNNEL",
    label: "隧道",
  },
  {
    id: "ev4",
    posMeters: 10800,
    lengthMeters: 700,
    type: "TSR",
    label: "临时限速",
  },
  {
    id: "ev5",
    posMeters: 15200,
    lengthMeters: 280,
    type: "NEUTRAL_EXEC",
    label: "过分相",
  },
  {
    id: "ev6",
    posMeters: 19200,
    lengthMeters: 300,
    type: "LOWER_PANTO",
    label: "降弓",
  },
  {
    id: "ev7",
    posMeters: 19800,
    lengthMeters: 300,
    type: "RAISE_PANTO",
    label: "升弓",
  },
  {
    id: "ev8",
    posMeters: 24400,
    lengthMeters: 600,
    type: "STATION",
    label: "车站",
  },
];

export interface AckRequest {
  type: PendingAckType;
  label: string;
  priority: number;
  expiresAt: number;
  originMode: ControlMode;
  originLevel: CtcsLevel;
  targetMode?: ControlMode;
  targetLevel?: CtcsLevel;
}
export type Scenario =
  | "TSM_CRUISE"
  | "CSM_CRUISE"
  | "APPROACH_STOP"
  | "OVERSPEED"
  | "LEVEL_DOWN"
  | "STANDBY";

export function createDmiController(audio: AudioSink = silentAudio) {
  const initialPreset = TRAIN_PRESETS[0];

  const state = reactive<DmiState>({
    lang: "zh",
    brightness: 95,
    volume: 65,
    voiceEnabled: true,
    showBezel: true,
    showControlPanel: true,
    bgTheme: "industrial",
    autoDrive: true,
    paused: false,
    scaleMeters: 32000, // TB/T 3569-2021 7.5.2.2: CTCS-3 完全监控默认 32km

    simTimeMs: Date.now(),
    positionMeters: 900, // 对应 K7 + 900，前方 4300m 处进入 300 限速段
    kilometerPostStart: 7000,

    currentSpeed: 296,
    throttlePercent: 18,
    brakeStatus: "NONE",
    ebReason: "",
    overspeedWarn: false,
    controlMethod: "机控",

    supervisionZone: "CSM",
    brakeWarningIntensity: 0.4,
    permittedSpeed: 332,
    targetSpeed: 300,
    interventionSpeed: 344,
    warningSpeed: 338,
    targetDistance: 4300,

    level: "CTCS 3",
    mode: "FS",
    cabSignal: "L4",
    carrierFreq: "1700-1",
    rbcStatus: "OK",
    atpStatus: "OK",

    driverId: "002854",
    trainNumber: "G102",
    trainModel: initialPreset.model,
    trainLength: initialPreset.length,
    brakePercentage: initialPreset.brakePercentage,
    maxSpeed: initialPreset.maxSpeed,
    axleLoad: initialPreset.axleLoad,
    hasTrainData: true,

    softkeyMenu: "MAIN",
    activeModal: null,
    pendingAck: null,
    pendingAckMessage: "",
    messageScrollOffset: 0,
    brakeTestState: "PASSED",
    messages: [
      {
        id: 4,
        time: formatClock(Date.now() - 4000),
        textZh: "进入完全监控模式",
        textEn: "Entered Full Supervision mode",
      },
      {
        id: 3,
        time: formatClock(Date.now() - 28000),
        textZh: "RBC 连接已建立",
        textEn: "RBC connection established",
      },
      {
        id: 2,
        time: formatClock(Date.now() - 62000),
        textZh: "请选择任务开始",
        textEn: "Please select Start",
      },
      {
        id: 1,
        time: formatClock(Date.now() - 125000),
        textZh: "列车数据输入完成",
        textEn: "Train data entered",
      },
    ],

    elapsedSeconds: 0,
    timeToIntervention: Infinity,
    serviceDeceleration: 0.6,
    indicationDistance: 0,
    continuousSupervision: true,
    brakeReleaseAllowed: false,
    brakeFeedback: "NONE",
    brakeTestFeedbackHealthy: true,
    demoLoop: true,
    completedRuns: 0,
    missionComplete: false,
    emergencyMessage: "",
    stationName: "演示站",
    platformSide: "LEFT",
    radioRegistered: true,
    rbcId: "0001",
    rbcPhone: "12345678901",
    authorityExpiresAt: 5,
    ackQueue: [],
    actionTitle: "",
    shuntingForbidden: false,
    absoluteStop: false,
    cabSignalAutomatic: true,
    speedSegments: DEFAULT_SPEED_SEGMENTS.map((s) => ({ ...s })),
    gradients: DEFAULT_GRADIENTS.map((g) => ({ ...g })),
    trackEvents: DEFAULT_TRACK_EVENTS.map((e) => ({ ...e })),
  });

  let msgSeq = 10;
  let confirmationAction: (() => void) | null = null;
  let testPhase = 0;
  let testTime = 0;
  let releaseAnnounced = false;
  let audioTimer = 0;
  let vigilanceAt = 0;
  let vigilancePos = 0;
  let postTripEnd = Infinity;
  let lastTargetKey = "";
  let lastAspect = state.cabSignal;
  let disposed = false;
  const spokenEvents = new Set<string>();
  const stationary = () => state.currentSpeed <= STOP_EPSILON;
  const train = () => ({
    model: state.trainModel,
    length: state.trainLength,
    brakePercentage: state.brakePercentage,
    maxSpeed: state.maxSpeed,
    axleLoad: state.axleLoad,
  });
  const stopPoint = () =>
    state.speedSegments.find((s) => s.speedLimit === 0)?.startMeters ??
    Infinity;
  const inactive = () => ["SB", "SL", "IS", "NL"].includes(state.mode);
  const healthy = () =>
    state.atpStatus === "OK" &&
    (state.level !== "CTCS 3" ||
      (state.rbcStatus === "OK" && state.radioRegistered));

  function formatClock(ms: number) {
    return new Date(ms).toLocaleTimeString("en-GB", { hour12: false });
  }
  function formatDateShort(ms: number) {
    const d = new Date(ms);
    return `${String(d.getFullYear()).slice(-2)}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function pushMessage(textZh: string, textEn = textZh, important = false) {
    state.messages.unshift({
      id: ++msgSeq,
      time: formatClock(state.simTimeMs),
      textZh,
      textEn,
      important,
      acknowledged: !important,
    });
    state.messages.splice(100);
    state.messageScrollOffset = 0;
    audio.playSound(important ? "S7" : "S6");
  }
  const reject = (message: string) => {
    pushMessage(message, message, true);
    return false;
  };

  function syncAck() {
    state.ackQueue = state.ackQueue
      .filter((a) => {
        const valid =
          a.priority >= 90 ||
          (a.expiresAt >= state.elapsedSeconds &&
            a.originMode === state.mode &&
            a.originLevel === state.level);
        if (!valid) pushMessage(`${a.label}请求已失效，请重新操作`);
        return valid;
      })
      .sort((a, b) => b.priority - a.priority);
    state.pendingAck = state.ackQueue[0]?.type ?? null;
    state.pendingAckMessage = state.ackQueue[0]?.label ?? "";
  }
  function enqueue(
    type: PendingAckType,
    label: string,
    priority: number,
    extra: Partial<AckRequest> = {},
  ) {
    if (state.ackQueue.some((a) => a.type === type)) return;
    state.ackQueue.push({
      type,
      label,
      priority,
      expiresAt: state.elapsedSeconds + 30,
      originMode: state.mode,
      originLevel: state.level,
      ...extra,
    });
    syncAck();
    audio.playSound("S4");
  }
  function cancelAcknowledgement() {
    const ack = state.ackQueue[0];
    if (ack && ack.priority < 90) {
      state.ackQueue.shift();
      pushMessage(`${ack.label}已取消`);
      syncAck();
    } else if (ack) reject("制动与冒进确认不能取消");
  }

  function applyBrake(status: BrakeStatus, reason: string) {
    if (status === "NONE" || (state.brakeStatus === "EB" && status !== "EB"))
      return;
    if (state.brakeStatus === status) return;
    state.brakeStatus = status;
    state.ebReason = reason;
    if (status === "EB" && /故障|超时|无效/.test(reason))
      state.emergencyMessage = reason;
    state.throttlePercent = Math.min(0, state.throttlePercent);
    releaseAnnounced = false;
    state.ackQueue = state.ackQueue.filter(
      (a) => a.priority >= 90 || a.type === "ACK_VIGILANCE",
    );
    pushMessage(reason, reason, true);
    if (status === "EB") enqueue("ACK_RELEASE", "等待停车", 90);
    syncAck();
  }
  function trip(reason = "越过停车目标，冒进防护") {
    if (state.mode !== "TR") {
      state.mode = "TR";
      applyBrake("EB", reason);
      state.ackQueue = [];
      enqueue("ACK_TR", "停车后确认冒进", 100);
      state.emergencyMessage = reason;
    }
  }

  function computeSupervisionEnvelope() {
    const data = train();
    state.serviceDeceleration = validateTrainData(data)
      ? 0.25
      : brakingDeceleration(data, state.gradients, state.positionMeters);
    state.continuousSupervision =
      hasContinuousCurve(state.mode) && state.level !== "CTCS 0";
    state.supervisionZone = "CSM";
    state.targetDistance = 0;
    state.indicationDistance = 0;
    let permitted = 0;
    let target = 0;
    if (state.continuousSupervision) {
      const envelope = routeEnvelope(
        state.speedSegments,
        state.positionMeters,
        data,
        state.serviceDeceleration,
      );
      permitted = envelope.permitted;
      target = envelope.targetSpeed;
      state.targetDistance = envelope.distance;
      state.indicationDistance = envelope.indicationDistance;
      const indicationLead = Math.max(500, (state.currentSpeed / 3.6) * 10);
      if (
        envelope.distance > 0 &&
        envelope.indicationDistance <= indicationLead
      )
        state.supervisionZone = "TSM";
      if (state.positionMeters >= stopPoint()) {
        permitted = 0;
        target = 0;
      }
    } else if (["OS", "SH", "CO", "PT", "PS"].includes(state.mode)) {
      permitted = Math.min(
        state.maxSpeed,
        state.mode === "PS"
          ? 45
          : (CONTROL_MODES[state.mode].defaultCeiling ?? 40),
      );
      target = permitted;
    } else if (state.mode === "CS") {
      const caps: Record<CabSignalAspect, number> = {
        L5: 160,
        L4: 160,
        L3: 160,
        L2: 160,
        L: 160,
        LU: 120,
        U: 80,
        U2: 45,
        U2S: 45,
        UU: 45,
        UUS: 45,
        HU: 20,
        HUS: 20,
        H: 0,
        B: 40,
        NONE: 0,
      };
      permitted = Math.min(state.maxSpeed, caps[state.cabSignal]);
      target = permitted;
    }
    state.permittedSpeed = Math.max(0, permitted);
    state.targetSpeed = Math.max(0, target);
    state.warningSpeed =
      permitted > 0 ? permitted + (state.continuousSupervision ? 5 : 3) : 0;
    state.interventionSpeed =
      permitted > 0 ? permitted + (state.continuousSupervision ? 12 : 5) : 0;
    const v = state.currentSpeed / 3.6;
    const closing =
      Math.max(
        0.02,
        (Math.max(0, state.throttlePercent) / 100) * 0.72 -
          gradientAt(state.gradients, state.positionMeters) * 0.0098,
      ) + (state.supervisionZone === "TSM" ? state.serviceDeceleration : 0);
    state.timeToIntervention = inactive()
      ? Infinity
      : Math.max(
          0,
          (state.interventionSpeed - state.currentSpeed) / 3.6 / closing,
        );
    state.brakeWarningIntensity = Number.isFinite(state.timeToIntervention)
      ? clamp(1 - state.timeToIntervention / 10, 0, 1)
      : 0;
    state.overspeedWarn = !inactive() && state.currentSpeed > permitted;
    state.brakeReleaseAllowed =
      state.brakeStatus !== "NONE" &&
      state.mode !== "TR" &&
      healthy() &&
      (state.brakeTestState !== "FAILED" || state.brakeTestFeedbackHealthy) &&
      !state.absoluteStop &&
      !(state.shuntingForbidden && state.mode === "SH") &&
      state.brakeTestState !== "TESTING" &&
      !state.ackQueue.some((a) => a.type === "ACK_VIGILANCE") &&
      (state.brakeStatus === "EB"
        ? stationary()
        : state.currentSpeed <= Math.max(0, permitted - 5));
    if (state.continuousSupervision && state.cabSignalAutomatic) {
      state.cabSignal =
        target === 0 && state.targetDistance < 1200
          ? state.targetDistance < 350
            ? "HU"
            : "U"
          : target <= 80 && state.targetDistance < 2400
            ? "UU"
            : target <= 160 && state.targetDistance < 3600
              ? "LU"
              : permitted >= 300
                ? "L4"
                : permitted >= 240
                  ? "L3"
                  : permitted >= 180
                    ? "L2"
                    : "L";
    }
    if (state.mode === "TR")
      state.pendingAckMessage = stationary() ? "确认冒进" : "停车后确认冒进";
    else if (state.pendingAck === "ACK_RELEASE")
      state.pendingAckMessage = state.brakeReleaseAllowed
        ? "允许缓解"
        : "等待停车/条件恢复";
    if (state.brakeReleaseAllowed && !releaseAnnounced) {
      audio.speak("允许缓解", "A0");
      releaseAnnounced = true;
    }
    if (state.brakeStatus === "NONE") releaseAnnounced = false;
    if (!Number.isFinite(v)) applyBrake("EB", "速度数据无效");
  }

  function protect() {
    if (state.mode === "IS" || state.mode === "SL" || state.mode === "NL")
      return;
    if (state.absoluteStop) applyBrake("EB", "绝对停车信息有效");
    if (state.shuntingForbidden && state.mode === "SH")
      applyBrake("SB", "禁止调车信息有效");
    if (state.atpStatus === "FAULT" || validateTrainData(train()))
      applyBrake("EB", "设备或列车数据故障");
    if (!inactive() && state.mode !== "TR" && !state.hasTrainData)
      applyBrake("EB", "列车数据尚未确认");
    if (!state.brakeTestFeedbackHealthy && state.brakeTestState !== "TESTING") {
      state.brakeTestState = "FAILED";
      applyBrake("EB", "制动反馈故障");
    }
    if (state.level === "CTCS 0" && state.continuousSupervision)
      applyBrake("EB", "当前等级不支持连续监控");
    if (
      state.level === "CTCS 3" &&
      state.continuousSupervision &&
      (state.rbcStatus !== "OK" || !state.radioRegistered)
    ) {
      if (state.elapsedSeconds >= state.authorityExpiresAt)
        applyBrake("EB", "RBC 授权超时");
      else applyBrake("SB", "RBC 通信中断，减速等待恢复");
    }
    if (
      state.continuousSupervision &&
      state.positionMeters > stopPoint() + 0.05
    )
      trip();
    if (state.mode === "PT" && state.positionMeters > postTripEnd)
      trip("冒后授权距离耗尽");
    if (state.mode === "TR") {
      applyBrake("EB", "冒进防护");
      return;
    }
    if (!inactive() && state.currentSpeed > state.interventionSpeed + 0.001)
      applyBrake("EB", "超速触发紧急制动");
    else if (!inactive() && state.currentSpeed > state.warningSpeed + 0.001)
      applyBrake("SB", "超速触发常用制动");
    if (state.mode === "SB" && state.currentSpeed > 0.5)
      applyBrake("EB", "待机状态溜车防护");
  }

  function refresh() {
    syncAck();
    computeSupervisionEnvelope();
    protect();
    computeSupervisionEnvelope();
  }
  function canChangeMode(target: ControlMode): string | null {
    if (target === state.mode) return "当前已处于该模式";
    if (state.mode === "TR" || target === "PT")
      return "冒进必须停车并通过冒进确认进入冒后";
    if (state.brakeStatus !== "NONE" || state.brakeTestState === "TESTING")
      return "请先完成制动处理";
    if (!stationary()) return "模式切换须停车后进行";
    if (target === "PS" && state.level !== "CTCS 2")
      return "部分模式仅用于 CTCS 2 演示";
    if (target === "SH" && state.shuntingForbidden)
      return "禁止调车信息有效，不能进入调车";
    if (state.absoluteStop) return "请先处理绝对停车信息";
    if (["FS", "PS", "OS", "SH", "CO", "CS"].includes(target)) {
      if (!state.hasTrainData || validateTrainData(train()))
        return "请先输入有效列车数据";
      if (!state.driverId || !state.trainNumber)
        return "请先输入司机号和车次号";
      if (target !== "CS" && state.level === "CTCS 0")
        return "CTCS 0 仅支持机信/待机等非连续监控模式";
      if (!healthy()) return "请先恢复设备和通信状态";
      if (state.brakeTestState !== "PASSED")
        return "请先在待机状态完成制动测试";
    }
    return null;
  }
  function commitMode(target: ControlMode) {
    const error = canChangeMode(target);
    if (error) return reject(error);
    state.mode = target;
    state.throttlePercent = 0;
    state.autoDrive = false;
    state.controlMethod = "人控";
    state.ackQueue = [];
    state.softkeyMenu = "MAIN";
    syncAck();
    refresh();
    pushMessage(`进入${CONTROL_MODES[target].nameZh}模式`);
    return true;
  }
  function requestModeChange(target: ControlMode) {
    audio.playKeyClick();
    refresh();
    // Annex B.1.2.2: selecting SH again exits shunting; C3 cab-signal key toggles likewise.
    if (target === "SH" && state.mode === "SH") target = "FS";
    if (target === "CS" && state.mode === "CS" && state.level === "CTCS 3")
      target = "FS";
    // TR is an explicit instructor/incident injection, never a normal driver menu item.
    if (target === "TR") {
      trip("教员注入冒进事件");
      refresh();
      return true;
    }
    const error = canChangeMode(target);
    if (error) return reject(error);
    if (["OS", "SH", "CO"].includes(target)) {
      const types = { OS: "ACK_OS", SH: "ACK_SH", CO: "ACK_CO" } as const;
      enqueue(
        types[target as "OS" | "SH" | "CO"],
        `确认${CONTROL_MODES[target].b7TextZh}`,
        40,
        { targetMode: target },
      );
      if (target !== "SH")
        audio.speak(
          target === "OS" ? "目视确认" : "引导确认",
          target === "OS" ? "A4" : "A5",
        );
      state.activeModal = null;
      return true;
    }
    return commitMode(target);
  }
  function requestLevelChange(level: CtcsLevel) {
    audio.playKeyClick();
    refresh();
    if (
      state.brakeStatus !== "NONE" ||
      state.mode === "TR" ||
      state.brakeTestState === "TESTING"
    )
      return reject("请先完成制动处理");
    if (level === state.level) return reject("当前已处于该等级");
    if (level === "CTCS 0" && !stationary())
      return reject("转入 CTCS 0 须停车");
    if (
      level === "CTCS 3" &&
      (state.rbcStatus !== "OK" || !state.radioRegistered)
    )
      return reject("RBC 未连接，不能转入 CTCS 3");
    enqueue(
      level === "CTCS 3"
        ? "ACK_LEVEL_C3"
        : level === "CTCS 2"
          ? "ACK_LEVEL_C2"
          : "ACK_LEVEL_C0",
      `确认转入 ${level}`,
      50,
      { targetLevel: level },
    );
    audio.speak("级间切换", "A1", 2);
    state.activeModal = null;
    return true;
  }
  function triggerFlashAck() {
    audio.playKeyClick();
    refresh();
    const ack = state.ackQueue[0];
    if (!ack) return false;
    if (ack.type === "ACK_TR") {
      if (!stationary()) return reject("停车后才可确认冒进");
      if (!healthy()) return reject("请先恢复设备与通信");
      state.ackQueue.shift();
      state.mode = "PT";
      postTripEnd = state.positionMeters + 200;
      enqueue("ACK_RELEASE", "允许缓解", 90);
      pushMessage("冒进已确认，进入冒后；请另行确认缓解（演示授权200m）");
    } else if (ack.type === "ACK_RELEASE") return releaseBrake();
    else if (ack.targetMode) {
      const target = ack.targetMode;
      state.ackQueue.shift();
      const ok = commitMode(target);
      syncAck();
      return ok;
    } else if (ack.targetLevel) {
      if (state.brakeStatus !== "NONE")
        return reject("制动处理期间不能切换等级");
      if (ack.targetLevel === "CTCS 3" && !healthyForC3())
        return reject("RBC 未连接");
      if (ack.targetLevel === "CTCS 0" && !stationary())
        return reject("转入 CTCS 0 须停车");
      state.ackQueue.shift();
      state.level = ack.targetLevel;
      state.scaleMeters = state.level === "CTCS 3" ? 32000 : 16000;
      if (state.level === "CTCS 0") {
        if (!inactive()) state.mode = "CS";
        state.autoDrive = false;
        state.controlMethod = "人控";
        state.throttlePercent = 0;
      }
      state.ackQueue = [];
      pushMessage(`等级转换完成：${state.level}`);
      audio.speak("级间切换", "A1", 2);
    } else {
      state.ackQueue.shift();
      vigilanceAt = state.elapsedSeconds;
      vigilancePos = state.positionMeters;
      pushMessage("警惕已确认");
    }
    syncAck();
    refresh();
    return true;
  }
  function healthyForC3() {
    return (
      state.rbcStatus === "OK" &&
      state.radioRegistered &&
      state.atpStatus === "OK"
    );
  }
  function releaseBrake() {
    refresh();
    if (!state.brakeReleaseAllowed)
      return reject(
        state.brakeStatus === "NONE"
          ? "当前没有制动指令"
          : "尚未允许缓解：请停车并处理制动原因",
      );
    state.brakeStatus = "NONE";
    state.brakeFeedback = "NONE";
    state.ebReason = "";
    state.emergencyMessage = "";
    state.ackQueue = state.ackQueue.filter((a) => a.type !== "ACK_RELEASE");
    state.throttlePercent = 0;
    audio.playSound("S3");
    pushMessage("制动已缓解");
    syncAck();
    refresh();
    return true;
  }
  function triggerEmergencyBrake() {
    applyBrake("EB", "司机紧急制动");
    refresh();
  }
  function startMission() {
    refresh();
    if (!state.hasTrainData) {
      state.activeModal = "TRAIN_DATA";
      return reject("请先输入并确认列车数据");
    }
    return requestModeChange(state.level === "CTCS 0" ? "CS" : "FS");
  }
  function saveTrainData(data: import("../constants/dmiStandard").TrainPreset) {
    if (
      !stationary() ||
      state.mode !== "SB" ||
      state.brakeTestState === "TESTING" ||
      state.brakeStatus !== "NONE"
    )
      return reject("列车数据只能在待机静止且无制动测试时修改");
    const error = validateTrainData(data);
    if (error) return reject(error);
    Object.assign(state, {
      trainModel: data.model,
      trainLength: data.length,
      brakePercentage: data.brakePercentage,
      maxSpeed: data.maxSpeed,
      axleLoad: data.axleLoad,
      hasTrainData: true,
      brakeTestState: "IDLE",
    });
    pushMessage("列车数据已确认，请重新执行制动测试");
    state.activeModal = null;
    refresh();
    return true;
  }
  function saveIdentity(kind: "driver" | "train", value: string) {
    if (!stationary() || state.mode !== "SB")
      return reject("司机号和车次号须在待机停车时输入");
    if (!(kind === "driver" ? /^\d{6,8}$/ : /^[GDCZTAK]?\d{1,7}$/).test(value))
      return reject(
        kind === "driver" ? "司机号须为6～8位数字" : "车次号格式无效",
      );
    if (kind === "driver") state.driverId = value;
    else state.trainNumber = value;
    pushMessage(kind === "driver" ? "司机号输入完成" : "车次号输入完成");
    state.activeModal = null;
    return true;
  }
  function saveCarrier(value: string) {
    if (!stationary()) return reject("请停车后设置载频");
    if (!/^(1700|2000|2300|2600)-[12]$/.test(value)) return reject("载频无效");
    state.carrierFreq = value;
    state.activeModal = null;
    pushMessage(`载频已设置为${value}`);
    return true;
  }
  function saveRbc(id: string, phone: string) {
    if (!stationary() || state.mode !== "SB")
      return reject("RBC数据须在待机停车时修改");
    if (!/^\d{1,8}$/.test(id) || !/^\d{5,16}$/.test(phone))
      return reject("RBC ID或电话号码格式无效");
    state.rbcId = id;
    state.rbcPhone = phone;
    state.activeModal = null;
    pushMessage("RBC数据输入完成");
    return true;
  }
  function runBrakeTest() {
    refresh();
    if (
      !stationary() ||
      state.mode !== "SB" ||
      state.brakeStatus !== "NONE" ||
      !state.hasTrainData ||
      state.brakeTestState === "TESTING" ||
      !healthy()
    )
      return reject("制动测试要求：待机、停车、有效数据、设备正常且无其他制动");
    state.brakeTestState = "TESTING";
    state.throttlePercent = 0;
    state.autoDrive = false;
    testPhase = 0;
    testTime = 0;
    state.brakeStatus = "SB";
    state.brakeFeedback = "NONE";
    pushMessage("开始仿真制动输出/反馈测试");
    return true;
  }
  function advanceBrakeTest(dt: number) {
    if (state.brakeTestState !== "TESTING") return;
    testTime += dt;
    if (
      !stationary() ||
      !healthy() ||
      state.brakeStatus !==
        (testPhase === 0 ? "SB" : testPhase === 1 ? "EB" : "NONE")
    ) {
      state.brakeTestState = "FAILED";
      applyBrake("EB", "制动测试中断");
      return;
    }
    if (testTime < 0.6) return;
    const expected: BrakeStatus =
      testPhase === 0 ? "SB" : testPhase === 1 ? "EB" : "NONE";
    if (state.brakeFeedback !== expected || !state.brakeTestFeedbackHealthy) {
      state.brakeTestState = "FAILED";
      applyBrake("EB", "制动反馈测试失败");
      return;
    }
    testTime = 0;
    testPhase++;
    if (testPhase === 1) state.brakeStatus = "EB";
    else if (testPhase === 2) state.brakeStatus = "NONE";
    else {
      state.brakeTestState = "PASSED";
      state.ebReason = "";
      pushMessage("仿真制动输出/反馈测试成功");
      audio.playSound("S0");
    }
  }
  function setAutoDrive(value: boolean) {
    if (
      value &&
      (inactive() ||
        state.mode === "TR" ||
        state.brakeStatus !== "NONE" ||
        !healthy())
    )
      return reject("当前状态不允许自动操纵");
    state.autoDrive = value;
    state.controlMethod = value ? "机控" : "人控";
    state.throttlePercent = 0;
    return true;
  }
  function setThrottle(value: number) {
    setAutoDrive(false);
    state.throttlePercent = clamp(
      Number.isFinite(value) ? value : 0,
      -100,
      100,
    );
  }
  function setRbcStatus(value: DmiState["rbcStatus"]) {
    state.rbcStatus = value;
    if (value === "OK") state.authorityExpiresAt = state.elapsedSeconds + 5;
    refresh();
  }
  function setAtpStatus(value: DmiState["atpStatus"]) {
    state.atpStatus = value;
    refresh();
  }
  function setCabSignal(value: CabSignalAspect) {
    state.cabSignalAutomatic = false;
    state.cabSignal = value;
    refresh();
  }

  function cueOnce(
    key: string,
    text: string,
    id: import("../utils/dmiAudio").VoiceId,
    repeats = 2,
  ) {
    if (!spokenEvents.has(key)) {
      spokenEvents.add(key);
      audio.speak(text, id, repeats);
    }
  }
  function advancePrompts() {
    const beforeTsm =
      state.indicationDistance - Math.max(500, (state.currentSpeed / 3.6) * 10);
    if (
      state.continuousSupervision &&
      state.supervisionZone === "CSM" &&
      beforeTsm >= 0 &&
      beforeTsm <= 500
    )
      cueOnce(
        `control-${state.targetSpeed}-${Math.round(state.positionMeters + state.targetDistance)}`,
        "控制速度",
        "A2",
      );
    const targetKey =
      state.continuousSupervision && state.targetDistance > 0
        ? `${Math.round(state.positionMeters + state.targetDistance)}:${state.targetSpeed}`
        : "";
    if (targetKey !== lastTargetKey && targetKey && lastTargetKey)
      audio.playSound("S5");
    lastTargetKey = targetKey;
    if (state.cabSignal !== lastAspect) {
      if (state.cabSignal === "L5" || lastAspect === "L5")
        audio.playSound("S5");
      lastAspect = state.cabSignal;
    }
    if (
      state.level === "CTCS 2" &&
      state.mode === "SH" &&
      state.shuntingForbidden
    )
      cueOnce("forbidden", "禁止调车", "A11");
    else spokenEvents.delete("forbidden");
    if (state.level === "CTCS 2" && state.absoluteStop)
      cueOnce("absolute-stop", "绝对停车", "A12");
    else spokenEvents.delete("absolute-stop");
    if (
      state.targetSpeed === 0 &&
      state.targetDistance < 1000 &&
      state.currentSpeed > 0.1
    )
      cueOnce("stop", "注意停车", "A8");
    for (const e of state.trackEvents)
      if (
        e.type === "NEUTRAL_WARN" &&
        state.currentSpeed > 0.1 &&
        (e.posMeters - state.positionMeters) / (state.currentSpeed / 3.6) <=
          10 &&
        e.posMeters >= state.positionMeters
      )
        cueOnce(e.id, "前方过分相", "A7");
    if (state.platformSide && stationary() && state.positionMeters > 24000)
      cueOnce(
        "platform",
        state.platformSide === "LEFT" ? "左侧站台" : "右侧站台",
        state.platformSide === "LEFT" ? "A9" : "A10",
      );
    if (
      stationary() &&
      state.positionMeters > 24000 &&
      state.autoDrive &&
      !spokenEvents.has("driver-intervention")
    ) {
      spokenEvents.add("driver-intervention");
      audio.playSound("S9");
    }
    if (
      state.mode === "CS" &&
      ["U", "HU", "HUS"].includes(state.cabSignal) &&
      (state.elapsedSeconds - vigilanceAt >= 50 ||
        state.positionMeters - vigilancePos >= 150)
    ) {
      enqueue("ACK_VIGILANCE", "机信确认", 95);
      cueOnce(`vigilance-${vigilanceAt}`, "机信确认", "A6", 1);
      if (
        state.elapsedSeconds - vigilanceAt >= 60 ||
        state.positionMeters - vigilancePos >= 200
      )
        applyBrake("SB", "机信警惕确认超时");
    } else if (state.mode !== "CS") {
      vigilanceAt = state.elapsedSeconds;
      vigilancePos = state.positionMeters;
    }
  }
  function step(dt: number) {
    if (disposed) return;
    if (!Number.isFinite(dt) || dt <= 0) {
      refresh();
      return;
    }
    dt = Math.min(0.1, dt);
    state.simTimeMs += dt * 1000;
    refresh();
    if (state.paused) return;
    state.elapsedSeconds += dt;
    if (state.rbcStatus === "OK" && state.radioRegistered)
      state.authorityExpiresAt = state.elapsedSeconds + 5;
    if (state.autoDrive && state.controlMethod === "人控")
      state.autoDrive = false;
    if (!state.autoDrive && state.controlMethod === "机控")
      state.controlMethod = "人控";
    if (state.autoDrive && !inactive() && state.brakeStatus === "NONE") {
      const distance = Math.max(0, stopPoint() - state.positionMeters - 2);
      const stoppingCruise =
        Math.sqrt(2 * state.serviceDeceleration * distance) * 3.6;
      const cruise = Math.min(
        Math.max(0, state.permittedSpeed - 7),
        stoppingCruise,
      );
      const diff = cruise - state.currentSpeed;
      state.throttlePercent = clamp(diff * (diff < 0 ? 65 : 10), -100, 85);
      if (cruise < 1 && distance < 8) state.throttlePercent = -100;
    }
    const grade = gradientAt(state.gradients, state.positionMeters);
    let accel = 0;
    if (state.brakeStatus === "EB")
      accel = -Math.max(0.8, state.serviceDeceleration * 2.2);
    else if (state.brakeStatus === "SB")
      accel = -Math.max(0.65, state.serviceDeceleration * 1.4);
    else if (state.throttlePercent < 0)
      accel =
        (state.throttlePercent / 100) *
        Math.max(0.85, state.serviceDeceleration * 1.5);
    else if (
      !inactive() &&
      state.mode !== "TR" &&
      !state.missionComplete &&
      healthy()
    )
      accel =
        (state.throttlePercent / 100) *
        0.72 *
        Math.max(0.28, 1 - state.currentSpeed / 480);
    // Standstill holding in inactive modes / after a commanded stop.
    if (!(
      stationary() &&
      (inactive() || state.brakeStatus !== "NONE" || state.throttlePercent <= 0)
    )) {
      accel -= grade * 0.0098;
      if (state.currentSpeed > 0.5)
        accel -= 0.015 + state.currentSpeed * 0.00025;
      const old = state.currentSpeed / 3.6;
      const speed = Math.max(0, old + accel * dt);
      state.currentSpeed = speed * 3.6;
      state.positionMeters += ((old + speed) / 2) * dt;
    } else state.currentSpeed = 0;
    if (state.brakeTestFeedbackHealthy) state.brakeFeedback = state.brakeStatus;
    advanceBrakeTest(dt);
    refresh();
    advancePrompts();
    if (
      state.brakeStatus === "SB" &&
      state.brakeReleaseAllowed &&
      state.autoDrive &&
      state.brakeTestState !== "TESTING"
    )
      releaseBrake();
    if (
      !state.missionComplete &&
      state.continuousSupervision &&
      stopPoint() - state.positionMeters <= 5 &&
      stopPoint() - state.positionMeters >= 0 &&
      stationary() &&
      state.brakeStatus === "NONE"
    ) {
      state.missionComplete = true;
      state.completedRuns++;
      state.throttlePercent = 0;
      pushMessage("到达停车目标，区段运行完成");
      if (state.demoLoop && state.autoDrive) {
        state.positionMeters = 0;
        state.missionComplete = false;
        spokenEvents.clear();
      }
    }
    audioTimer += dt;
    if (
      state.overspeedWarn &&
      state.brakeStatus === "NONE" &&
      audioTimer >= 0.75
    ) {
      audioTimer = 0;
      audio.playSound("S2");
      cueOnce(
        `overspeed-${Math.floor(state.elapsedSeconds / 5)}`,
        "减速",
        "A3",
      );
    }
  }

  function resetScenario() {
    Object.assign(state, {
      level: "CTCS 3",
      mode: "FS",
      positionMeters: 900,
      currentSpeed: 296,
      throttlePercent: 0,
      autoDrive: true,
      controlMethod: "机控",
      paused: false,
      brakeStatus: "NONE",
      brakeFeedback: "NONE",
      brakeTestState: "PASSED",
      ebReason: "",
      overspeedWarn: false,
      pendingAck: null,
      pendingAckMessage: "",
      ackQueue: [],
      activeModal: null,
      softkeyMenu: "MAIN",
      elapsedSeconds: 0,
      authorityExpiresAt: 5,
      rbcStatus: "OK",
      atpStatus: "OK",
      radioRegistered: true,
      scaleMeters: 32000,
      missionComplete: false,
      emergencyMessage: "",
      hasTrainData: true,
      brakeTestFeedbackHealthy: true,
      completedRuns: 0,
      demoLoop: true,
      trainModel: initialPreset.model,
      trainLength: initialPreset.length,
      brakePercentage: initialPreset.brakePercentage,
      maxSpeed: initialPreset.maxSpeed,
      axleLoad: initialPreset.axleLoad,
      shuntingForbidden: false,
      absoluteStop: false,
      cabSignalAutomatic: true,
      speedSegments: DEFAULT_SPEED_SEGMENTS.map((s) => ({ ...s })),
      gradients: DEFAULT_GRADIENTS.map((s) => ({ ...s })),
      trackEvents: DEFAULT_TRACK_EVENTS.map((s) => ({ ...s })),
    });
    confirmationAction = null;
    postTripEnd = Infinity;
    testPhase = 0;
    testTime = 0;
    vigilanceAt = 0;
    vigilancePos = state.positionMeters;
    releaseAnnounced = false;
    audioTimer = 0;
    spokenEvents.clear();
    audio.clear();
    lastTargetKey = "";
    lastAspect = "L4";
  }
  function simulateScenario(scenario: Scenario) {
    if (scenario === "LEVEL_DOWN") {
      requestLevelChange("CTCS 2");
      return;
    }
    resetScenario();
    if (scenario === "CSM_CRUISE")
      Object.assign(state, { positionMeters: 100, currentSpeed: 260 });
    if (scenario === "TSM_CRUISE")
      Object.assign(state, { positionMeters: 3500, currentSpeed: 300 });
    if (scenario === "APPROACH_STOP")
      Object.assign(state, {
        positionMeters: 22800,
        currentSpeed: 70,
        scaleMeters: 8000,
        demoLoop: false,
      });
    if (scenario === "STANDBY")
      Object.assign(state, {
        positionMeters: 0,
        currentSpeed: 0,
        mode: "SB",
        hasTrainData: false,
        brakeTestState: "IDLE",
        autoDrive: false,
        controlMethod: "人控",
        demoLoop: false,
      });
    refresh();
    if (scenario === "OVERSPEED") {
      state.autoDrive = false;
      state.controlMethod = "人控";
      state.currentSpeed = state.interventionSpeed + 2;
      refresh();
    }
    pushMessage(`已载入演示场景：${scenario}`);
  }

  function adjustScale(dir: "IN" | "OUT") {
    const steps =
      state.level === "CTCS 3" ? [8000, 16000, 32000] : [8000, 16000];
    const index = steps.indexOf(state.scaleMeters);
    state.scaleMeters =
      steps[clamp(index + (dir === "IN" ? -1 : 1), 0, steps.length - 1)];
  }
  function scrollMessages(dir: "UP" | "DOWN") {
    state.messageScrollOffset = clamp(
      state.messageScrollOffset + (dir === "UP" ? -1 : 1),
      0,
      Math.max(0, state.messages.length - 4),
    );
  }
  function triggerAlertKey() {
    if (state.pendingAck) return triggerFlashAck();
    enqueue("ACK_VIGILANCE", "警惕确认", 95);
    return true;
  }
  function confirmAction(title: string, action: () => void) {
    state.actionTitle = title;
    confirmationAction = action;
    state.activeModal = "ACTION_CONFIRM";
  }
  function confirmModal() {
    const modal = state.activeModal;
    if (modal === "START_CONFIRM") {
      state.activeModal = null;
      startMission();
    } else if (modal === "RELEASE_CONFIRM") {
      state.activeModal = null;
      releaseBrake();
    } else if (modal === "BRAKE_TEST") runBrakeTest();
    else if (modal === "ACTION_CONFIRM") {
      const action = confirmationAction;
      confirmationAction = null;
      state.activeModal = null;
      action?.();
    }
  }
  function closeModal() {
    state.activeModal = null;
    confirmationAction = null;
  }
  function handleSoftkey(index: number) {
    if (!softkeyEnabled.value[index - 1]) return;
    audio.playKeyClick();
    if (state.activeModal) {
      if (index === 8) closeModal();
      else if (
        index === 6 &&
        [
          "START_CONFIRM",
          "RELEASE_CONFIRM",
          "BRAKE_TEST",
          "ACTION_CONFIRM",
        ].includes(state.activeModal)
      )
        confirmModal();
      else if (state.activeModal === "VOLUME" && (index === 1 || index === 2))
        state.volume = clamp(state.volume + (index === 1 ? 10 : -10), 0, 100);
      else if (
        state.activeModal === "BRIGHTNESS" &&
        (index === 1 || index === 2)
      )
        state.brightness = clamp(
          state.brightness + (index === 1 ? 10 : -10),
          30,
          100,
        );
      // Form-specific keys are handled by DmiModal's registered keyboard event.
      else if (typeof window !== "undefined")
        window.dispatchEvent(
          new CustomEvent("dmi-form-key", { detail: index }),
        );
      return;
    }
    const c3 = state.level === "CTCS 3";
    if (index === 8 && state.softkeyMenu !== "MAIN") {
      state.softkeyMenu = "MAIN";
      return;
    }
    if (state.softkeyMenu === "MAIN") {
      if (index === 1) state.softkeyMenu = "DATA";
      if (index === 2) state.softkeyMenu = "MODE";
      if (index === 3) state.activeModal = "CARRIER_FREQ";
      if (index === 4) state.activeModal = "LEVEL_SELECT";
      if (index === 5) state.softkeyMenu = "OTHER";
      if (index === 6) state.activeModal = "START_CONFIRM";
      if (index === 7) state.activeModal = "RELEASE_CONFIRM";
      if (index === 8) triggerAlertKey();
    } else if (state.softkeyMenu === "DATA") {
      if (index === 1) state.activeModal = "DRIVER_ID";
      if (index === 2) state.activeModal = "TRAIN_NUMBER";
      if (index === 3) state.activeModal = "TRAIN_DATA";
      if (index === 4) scrollMessages("UP");
      if (index === 5) scrollMessages("DOWN");
      if (index === 7 && c3) state.activeModal = "RBC_DATA";
    } else if (state.softkeyMenu === "MODE") {
      if (index === 1 || index === 2)
        confirmAction(index === 1 ? "进入调车模式" : "进入目视模式", () => {
          requestModeChange(index === 1 ? "SH" : "OS");
        });
      if (index === 3 && c3)
        confirmAction("进入机信模式", () => {
          requestModeChange("CS");
        });
    } else if (state.softkeyMenu === "OTHER") {
      if (c3 && index === 1) state.activeModal = "BRAKE_TEST";
      if (index === (c3 ? 2 : 1)) state.activeModal = "VOLUME";
      if (index === (c3 ? 3 : 2)) state.activeModal = "BRIGHTNESS";
      if (index === (c3 ? 4 : 3)) state.activeModal = "VERSION";
    }
  }
  function handleHardKey(key: string) {
    if (key === "ALRT") triggerAlertKey();
    else if (key === "REL") state.activeModal = "RELEASE_CONFIRM";
    else if (key === "MENU")
      state.activeModal =
        state.activeModal === "MAIN_MENU" ? null : "MAIN_MENU";
    else if (key === "ESC") {
      if (state.activeModal) closeModal();
      else {
        cancelAcknowledgement();
        state.softkeyMenu = "MAIN";
      }
    } else if (key === "BRIGHT+")
      state.brightness = clamp(state.brightness + 10, 30, 100);
    else if (key === "BRIGHT-")
      state.brightness = clamp(state.brightness - 10, 30, 100);
    else if (key === "VOL+") state.volume = clamp(state.volume + 10, 0, 100);
    else if (key === "VOL-") state.volume = clamp(state.volume - 10, 0, 100);
  }
  const softkeyLabels = computed(() => {
    if (state.activeModal) {
      if (state.activeModal === "MAIN_MENU")
        return [
          "司机号",
          "车次号",
          "列车数据",
          "模式",
          "等级",
          "载频",
          "制动测试",
          "返回",
        ];
      if (state.activeModal === "VOLUME")
        return ["大", "小", "", "", "", "", "", "返回"];
      if (state.activeModal === "BRIGHTNESS")
        return ["亮", "暗", "", "", "", "", "", "返回"];
      if (state.activeModal === "VERSION")
        return ["向上", "向下", "", "", "", "", "", "返回"];
      if (state.activeModal === "MODE_SELECT")
        return [
          "调车",
          "目视",
          state.level === "CTCS 3" ? "机信" : "",
          "",
          "",
          "确定",
          "",
          "取消",
        ];
      if (state.activeModal === "LEVEL_SELECT")
        return state.level === "CTCS 3"
          ? ["CTCS3", "CTCS2", "", "", "", "确定", "", "取消"]
          : ["CTCS2", "CTCS0", "", "", "", "确定", "", "取消"];
      if (state.activeModal === "CARRIER_FREQ")
        return ["上行", "下行", "", "", "", "确定", "", "取消"];
      if (state.activeModal === "TRAIN_DATA")
        return [
          state.trainLength < 300 ? "8辆" : "",
          state.trainLength < 300 ? "16辆" : "",
          "",
          "",
          "",
          "确定",
          "",
          "取消",
        ];
      if (state.activeModal === "RBC_DATA")
        return ["RBC ID", "电话号码", "", "", "", "确定", "删除", "取消"];
      if (
        state.activeModal === "DRIVER_ID" ||
        state.activeModal === "TRAIN_NUMBER"
      )
        return ["", "", "", "", "", "确定", "删除", "取消"];
      return ["", "", "", "", "", "确定", "", "取消"];
    }
    if (state.softkeyMenu === "MAIN")
      return ["数据", "模式", "载频", "等级", "其它", "启动", "缓解", "警惕"];
    if (state.softkeyMenu === "DATA")
      return state.level === "CTCS 3"
        ? [
            "司机号",
            "车次号",
            "列车数据",
            "向上",
            "向下",
            "",
            "RBC数据",
            "返回",
          ]
        : ["司机号", "车次号", "列车数据", "向上", "向下", "", "", "返回"];
    if (state.softkeyMenu === "MODE")
      return [
        "调车",
        "目视",
        state.level === "CTCS 3" ? "机信" : "",
        "",
        "",
        "",
        "",
        "返回",
      ];
    return state.level === "CTCS 3"
      ? ["制动测试", "音量", "亮度", "软件版本", "", "", "", "返回"]
      : ["音量", "亮度", "软件版本", "", "", "", "", "返回"];
  });
  const visibleMessages = computed(() =>
    state.messages.slice(
      state.messageScrollOffset,
      state.messageScrollOffset + 4,
    ),
  );
  const softkeyEnabled = computed(() => {
    const enabled = softkeyLabels.value.map(Boolean);
    if (state.activeModal) {
      if (state.activeModal === "RELEASE_CONFIRM")
        enabled[5] = state.brakeReleaseAllowed;
      if (state.activeModal === "BRAKE_TEST")
        enabled[5] =
          stationary() &&
          state.mode === "SB" &&
          state.hasTrainData &&
          state.brakeStatus === "NONE" &&
          state.brakeTestState !== "TESTING" &&
          healthy();
      if (
        ["TRAIN_DATA", "DRIVER_ID", "TRAIN_NUMBER", "RBC_DATA"].includes(
          state.activeModal,
        )
      )
        enabled[5] =
          stationary() &&
          state.mode === "SB" &&
          state.brakeStatus === "NONE" &&
          state.brakeTestState !== "TESTING";
      if (
        ["MODE_SELECT", "LEVEL_SELECT", "CARRIER_FREQ"].includes(
          state.activeModal,
        )
      )
        enabled[5] = stationary() && state.brakeStatus === "NONE";
    } else if (state.softkeyMenu === "MAIN") {
      enabled[5] =
        state.mode === "SB" && stationary() && state.brakeStatus === "NONE";
      enabled[6] = state.brakeReleaseAllowed;
      if (state.pendingAck === "ACK_TR") enabled[7] = stationary();
      if (state.pendingAck === "ACK_RELEASE")
        enabled[7] = state.brakeReleaseAllowed;
    } else if (state.softkeyMenu === "MODE") {
      for (let i = 0; i < 3; i++)
        enabled[i] = enabled[i] && stationary() && state.brakeStatus === "NONE";
    } else if (state.softkeyMenu === "DATA") {
      enabled[3] = state.messageScrollOffset > 0;
      enabled[4] = state.messageScrollOffset + 4 < state.messages.length;
    }
    return enabled;
  });
  const currentKilometerText = computed(() => {
    const total = Math.round(state.kilometerPostStart + state.positionMeters);
    return `K${Math.floor(total / 1000)} + ${String(total % 1000).padStart(3, "0")}`;
  });
  const clockText = computed(() => formatClock(state.simTimeMs));
  const dateText = computed(() => formatDateShort(state.simTimeMs));
  const nextTrackCondition = computed(() =>
    state.trackEvents
      .filter(
        (e) => e.posMeters + (e.lengthMeters ?? 200) >= state.positionMeters,
      )
      .sort((a, b) => a.posMeters - b.posMeters),
  );
  refresh();
  return {
    state,
    softkeyLabels,
    softkeyEnabled,
    visibleMessages,
    currentKilometerText,
    clockText,
    dateText,
    nextTrackCondition,
    pushMessage,
    triggerFlashAck,
    cancelAcknowledgement,
    requestModeChange,
    requestLevelChange,
    runBrakeTest,
    triggerEmergencyBrake,
    releaseBrake,
    adjustScale,
    scrollMessages,
    simulateScenario,
    handleSoftkey,
    handleHardKey,
    setAutoDrive,
    setThrottle,
    setRbcStatus,
    setAtpStatus,
    setCabSignal,
    saveTrainData,
    saveIdentity,
    saveCarrier,
    saveRbc,
    startMission,
    confirmModal,
    closeModal,
    refresh,
    step,
    dispose: () => {
      disposed = true;
      confirmationAction = null;
      audio.clear();
    },
  };
}
