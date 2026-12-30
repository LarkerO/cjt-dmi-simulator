import { reactive, computed, onMounted, onUnmounted } from 'vue'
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
} from '@/constants/dmiStandard'
import { dmiAudio } from '@/utils/dmiAudio'

export type BrakeStatus = 'NONE' | 'SB' | 'EB'
export type ModalType =
  | null
  | 'MAIN_MENU'
  | 'DRIVER_ID'
  | 'TRAIN_NUMBER'
  | 'TRAIN_DATA'
  | 'CARRIER_FREQ'
  | 'MODE_SELECT'
  | 'LEVEL_SELECT'
  | 'BRAKE_TEST'
  | 'SETTINGS'

export type BgTheme = 'industrial' | 'matte' | 'pure'
export type SoftkeyMode = 'MAIN' | 'DATA' | 'MODE' | 'OTHER'

export interface DmiState {
  // 语言与外观
  lang: 'zh' | 'en'
  brightness: number // 30..100
  volume: number // 0..100
  voiceEnabled: boolean
  showBezel: boolean
  showControlPanel: boolean
  bgTheme: BgTheme
  autoDrive: boolean
  paused: boolean
  scaleMeters: number // CTCS 3: 8000 | 16000 | 32000; CTCS 2: 8000 | 16000

  // 时间与里程
  simTimeMs: number
  positionMeters: number
  kilometerPostStart: number // 起始公里标 (m), e.g. 7000 = K7+000

  // 列车速度与牵引制动
  currentSpeed: number // km/h
  throttlePercent: number // -100 .. +100
  brakeStatus: BrakeStatus
  ebReason: string
  overspeedWarn: boolean
  releaseSpeed: number
  controlMethod: '机控' | '人控'

  // 许可与曲线 (km/h)
  supervisionZone: SupervisionZone
  brakeWarningIntensity: number // 0..1 (A1 制动预警方块大小)
  permittedSpeed: number
  targetSpeed: number
  interventionSpeed: number
  warningSpeed: number
  targetDistance: number

  // 列控等级与控制模式
  level: CtcsLevel
  mode: ControlMode
  cabSignal: CabSignalAspect
  carrierFreq: string
  rbcStatus: 'OK' | 'CONN' | 'ERR'
  atpStatus: 'OK' | 'FAULT'

  // 司机与列车数据
  driverId: string
  trainNumber: string
  trainModel: string
  trainLength: number
  brakePercentage: number
  maxSpeed: number
  axleLoad: number
  hasTrainData: boolean

  // 交互状态
  softkeyMenu: SoftkeyMode
  activeModal: ModalType
  pendingAck: PendingAckType | null
  pendingAckMessage: string
  messageScrollOffset: number
  messages: TextMessageRow[]
  brakeTestState: 'IDLE' | 'TESTING' | 'PASSED'

  // D区线路与计划数据 (32km 级线路，还原 CR400BF 高铁干线场景)
  speedSegments: SpeedProfileSegment[]
  gradients: GradientSegment[]
  trackEvents: TrackEventItem[]
}

const DEFAULT_SPEED_SEGMENTS: SpeedProfileSegment[] = [
  { startMeters: 0, speedLimit: 350 },
  { startMeters: 5200, speedLimit: 300 },
  { startMeters: 11200, speedLimit: 200 },
  { startMeters: 16500, speedLimit: 160 },
  { startMeters: 21500, speedLimit: 80 },
  { startMeters: 25200, speedLimit: 0 }, // 终点进站停车目标 (0 km/h)
  { startMeters: 26500, speedLimit: 300 },
]

const DEFAULT_GRADIENTS: GradientSegment[] = [
  { startMeters: 0, permille: 1 },
  { startMeters: 4200, permille: 6 },
  { startMeters: 8600, permille: 0 },
  { startMeters: 12000, permille: -4 },
  { startMeters: 16200, permille: 8 },
  { startMeters: 20400, permille: -10 },
  { startMeters: 23800, permille: 0 },
]

const DEFAULT_TRACK_EVENTS: TrackEventItem[] = [
  { id: 'ev1', posMeters: 1650, lengthMeters: 300, type: 'NEUTRAL_WARN', label: '分相区' },
  { id: 'ev2', posMeters: 3400, lengthMeters: 900, type: 'BRIDGE', label: '特大桥' },
  { id: 'ev3', posMeters: 6800, lengthMeters: 1400, type: 'TUNNEL', label: '隧道' },
  { id: 'ev4', posMeters: 10800, lengthMeters: 700, type: 'TSR', label: '临时限速' },
  { id: 'ev5', posMeters: 15200, lengthMeters: 280, type: 'NEUTRAL_EXEC', label: '过分相' },
  { id: 'ev6', posMeters: 19200, lengthMeters: 300, type: 'LOWER_PANTO', label: '降弓' },
  { id: 'ev7', posMeters: 19800, lengthMeters: 300, type: 'RAISE_PANTO', label: '升弓' },
  { id: 'ev8', posMeters: 24400, lengthMeters: 600, type: 'STATION', label: '车站' },
]

export function useDmiSimulator() {
  const initialPreset = TRAIN_PRESETS[0]

  const state = reactive<DmiState>({
    lang: 'zh',
    brightness: 95,
    volume: 65,
    voiceEnabled: true,
    showBezel: true,
    showControlPanel: true,
    bgTheme: 'industrial',
    autoDrive: true,
    paused: false,
    scaleMeters: 32000, // TB/T 3569-2021 7.5.2.2: CTCS-3 完全监控默认 32km

    simTimeMs: Date.now(),
    positionMeters: 900, // 对应 K7 + 900，前方 4300m 处进入 300 限速段
    kilometerPostStart: 7000,

    currentSpeed: 296,
    throttlePercent: 18,
    brakeStatus: 'NONE',
    ebReason: '',
    overspeedWarn: false,
    releaseSpeed: 0,
    controlMethod: '机控',

    supervisionZone: 'TSM',
    brakeWarningIntensity: 0.4,
    permittedSpeed: 332,
    targetSpeed: 300,
    interventionSpeed: 344,
    warningSpeed: 338,
    targetDistance: 4300,

    level: 'CTCS 3',
    mode: 'FS',
    cabSignal: 'L4',
    carrierFreq: '1700-1',
    rbcStatus: 'OK',
    atpStatus: 'OK',

    driverId: '002854',
    trainNumber: 'G102',
    trainModel: initialPreset.model,
    trainLength: initialPreset.length,
    brakePercentage: initialPreset.brakePercentage,
    maxSpeed: initialPreset.maxSpeed,
    axleLoad: initialPreset.axleLoad,
    hasTrainData: true,

    softkeyMenu: 'MAIN',
    activeModal: null,
    pendingAck: null,
    pendingAckMessage: '',
    messageScrollOffset: 0,
    brakeTestState: 'IDLE',
    messages: [
      {
        id: 4,
        time: formatClock(Date.now() - 4000),
        textZh: '进入完全监控模式',
        textEn: 'Entered Full Supervision mode',
      },
      {
        id: 3,
        time: formatClock(Date.now() - 28000),
        textZh: 'RBC 连接已建立',
        textEn: 'RBC connection established',
      },
      {
        id: 2,
        time: formatClock(Date.now() - 62000),
        textZh: '请选择任务开始',
        textEn: 'Please select Start',
      },
      {
        id: 1,
        time: formatClock(Date.now() - 125000),
        textZh: '列车数据输入完成',
        textEn: 'Train data entered',
      },
    ],

    speedSegments: DEFAULT_SPEED_SEGMENTS.map((s) => ({ ...s })),
    gradients: DEFAULT_GRADIENTS.map((g) => ({ ...g })),
    trackEvents: DEFAULT_TRACK_EVENTS.map((e) => ({ ...e })),
  })

  let msgSeq = 10
  let lastTick = performance.now()
  let rafId = 0
  let audioTimer = 0

  function formatClock(ms: number): string {
    const d = new Date(ms)
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    const ss = String(d.getSeconds()).padStart(2, '0')
    return `${hh}:${mm}:${ss}`
  }

  function formatDateShort(ms: number): string {
    const d = new Date(ms)
    const yy = String(d.getFullYear()).slice(-2)
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${yy}-${mm}-${dd}`
  }

  function pushMessage(textZh: string, textEn?: string, important = false) {
    state.messages.unshift({
      id: ++msgSeq,
      time: formatClock(state.simTimeMs),
      textZh,
      textEn: textEn || textZh,
      important,
      acknowledged: !important,
    })
    if (state.messages.length > 24) {
      state.messages.pop()
    }
    state.messageScrollOffset = 0
  }

  /** ATP 监控曲线与 CSM / TSM / RSM 区域计算 (TB/T 3569—2021 7.2 / 7.3 / 附录 H) */
  function computeSupervisionEnvelope() {
    const pos = state.positionMeters
    const mode = state.mode

    if (mode === 'SB' || mode === 'TR' || mode === 'IS' || mode === 'SL' || mode === 'NL') {
      state.supervisionZone = 'CSM'
      state.permittedSpeed = 0
      state.targetSpeed = 0
      state.warningSpeed = 0
      state.interventionSpeed = mode === 'TR' ? 0 : 5
      state.targetDistance = 0
      state.releaseSpeed = 0
      state.brakeWarningIntensity = 0
      return
    }

    if (mode === 'SH' || mode === 'OS' || mode === 'CO' || mode === 'PT') {
      const cap = CONTROL_MODES[mode].defaultCeiling ?? 40
      state.supervisionZone = 'CSM'
      state.permittedSpeed = cap
      state.targetSpeed = cap
      state.warningSpeed = cap + 3
      state.interventionSpeed = cap + 5
      state.targetDistance = 0
      state.releaseSpeed = 0
      state.brakeWarningIntensity = 0
      return
    }

    if (mode === 'CS') {
      const sigCap = aspectToSpeed(state.cabSignal)
      state.supervisionZone = 'CSM'
      state.permittedSpeed = sigCap
      state.targetSpeed = sigCap
      state.warningSpeed = sigCap + 5
      state.interventionSpeed = sigCap + 10
      state.targetDistance = 0
      state.releaseSpeed = 0
      state.brakeWarningIntensity = 0
      return
    }

    // FS / PS 模式：扫描线路限速段，计算动态制动曲线与 TSM 触发距离
    const segs = state.speedSegments
    let currentLimit = state.maxSpeed
    for (const seg of segs) {
      if (pos >= seg.startMeters) {
        currentLimit = Math.min(state.maxSpeed, seg.speedLimit)
      }
    }

    let nextTargetDist = 0
    let nextTargetSpeed = currentLimit
    let dynamicPermitted = currentLimit
    let inTsm = false
    const decelService = 0.68 // m/s²

    for (const seg of segs) {
      if (seg.startMeters > pos) {
        const dist = seg.startMeters - pos
        const targetSpd = Math.min(state.maxSpeed, seg.speedLimit)
        if (targetSpd < currentLimit) {
          const vTargetMs = targetSpd / 3.6
          const vCurLimitMs = currentLimit / 3.6
          // 常用制动曲线距离 + 预告起模提前量 (约 10s 行驶距离)
          const brakeDist = (vCurLimitMs * vCurLimitMs - vTargetMs * vTargetMs) / (2 * decelService)
          const indicationDist = brakeDist + Math.max(1200, (state.currentSpeed / 3.6) * 14)

          const vPermitMs = Math.sqrt(Math.max(0, vTargetMs * vTargetMs + 2 * decelService * dist))
          const vPermitKmh = Math.min(currentLimit, vPermitMs * 3.6)
          if (vPermitKmh < dynamicPermitted) {
            dynamicPermitted = vPermitKmh
          }
          if (dist <= indicationDist) {
            inTsm = true
          }
          if (nextTargetDist === 0 || dist < nextTargetDist) {
            nextTargetDist = dist
            nextTargetSpeed = targetSpd
          }
        }
      }
    }

    if (mode === 'PS') {
      dynamicPermitted = Math.min(dynamicPermitted, 45)
      nextTargetSpeed = Math.min(nextTargetSpeed, 45)
    }

    state.permittedSpeed = Math.round(dynamicPermitted)
    state.targetSpeed = Math.round(nextTargetSpeed)
    state.targetDistance = Math.max(0, Math.round(nextTargetDist))
    state.warningSpeed = state.permittedSpeed > 0 ? Math.min(state.maxSpeed + 8, state.permittedSpeed + 5) : 0
    state.interventionSpeed = state.permittedSpeed > 0 ? Math.min(state.maxSpeed + 15, state.permittedSpeed + 12) : 0
    state.releaseSpeed = nextTargetSpeed === 0 && nextTargetDist < 800 ? 40 : 0

    // 7.2.2.3 & 7.3.2: TSM vs CSM 判断
    state.supervisionZone = inTsm && state.targetSpeed < currentLimit ? 'TSM' : 'CSM'

    // A1 制动预警紧迫度 (距允许速度曲线越近，方块越大)
    if (state.supervisionZone === 'TSM') {
      const margin = Math.max(0, state.permittedSpeed - state.currentSpeed)
      state.brakeWarningIntensity = Math.max(0.15, Math.min(1, 1 - margin / 55))
    } else {
      state.brakeWarningIntensity = 0
    }

    // D6 机车信号灯自动联动
    if (state.targetSpeed === 0 && state.targetDistance < 1200) {
      state.cabSignal = state.targetDistance < 350 ? 'HU' : 'U'
    } else if (state.targetSpeed <= 80 && state.targetDistance < 2400) {
      state.cabSignal = 'UU'
    } else if (state.targetSpeed <= 160 && state.targetDistance < 3600) {
      state.cabSignal = 'LU'
    } else if (state.permittedSpeed >= 300) {
      state.cabSignal = 'L4'
    } else if (state.permittedSpeed >= 240) {
      state.cabSignal = 'L3'
    } else if (state.permittedSpeed >= 180) {
      state.cabSignal = 'L2'
    } else {
      state.cabSignal = 'L'
    }
  }

  function aspectToSpeed(aspect: CabSignalAspect): number {
    switch (aspect) {
      case 'L5':
      case 'L4':
      case 'L3':
      case 'L2':
      case 'L': return 160
      case 'LU': return 120
      case 'U': return 80
      case 'U2':
      case 'U2S':
      case 'UU':
      case 'UUS': return 45
      case 'HU':
      case 'HUS': return 20
      case 'H':
      case 'NONE': return 0
      case 'B': return 40
    }
  }

  function getCurrentGradient(): number {
    let g = 0
    for (const seg of state.gradients) {
      if (state.positionMeters >= seg.startMeters) g = seg.permille
    }
    return g
  }

  function tickPhysics(now: number) {
    const dt = Math.min(0.1, (now - lastTick) / 1000)
    lastTick = now
    state.simTimeMs = Date.now()

    if (!state.paused) {
      computeSupervisionEnvelope()

      if (state.autoDrive && state.brakeStatus === 'NONE' && state.mode !== 'SB' && state.mode !== 'TR') {
        const cruise = Math.max(0, state.permittedSpeed - 8)
        const diff = cruise - state.currentSpeed
        if (diff > 15) state.throttlePercent = 70
        else if (diff > 2) state.throttlePercent = 26
        else if (diff > -2) state.throttlePercent = 0
        else if (diff > -12) state.throttlePercent = -35
        else state.throttlePercent = -75
      }

      let accel = 0
      if (state.brakeStatus === 'EB') {
        accel = -1.25
      } else if (state.brakeStatus === 'SB') {
        accel = -0.82
      } else if (state.throttlePercent >= 0) {
        const factor = Math.max(0.28, 1 - state.currentSpeed / 480)
        accel = (state.throttlePercent / 100) * 0.72 * factor
      } else {
        accel = (state.throttlePercent / 100) * 0.85
      }

      accel -= getCurrentGradient() * 0.0098
      if (state.currentSpeed > 0.5) {
        accel -= 0.015 + state.currentSpeed * 0.00025
      }

      const speedMs = Math.max(0, state.currentSpeed / 3.6 + accel * dt)
      state.currentSpeed = Math.min(state.maxSpeed + 25, speedMs * 3.6)
      state.positionMeters += speedMs * dt

      // 到达终点停车后自动循环演示
      if (state.positionMeters > 25180 && state.currentSpeed < 1 && state.autoDrive) {
        state.positionMeters = 0
        state.currentSpeed = 0
        pushMessage('区段运行完成，复位至起点重新发车', 'Run complete, reset to start')
      }

      // 超速报警与制动干预
      if (state.mode !== 'IS' && state.mode !== 'SL') {
        if (state.permittedSpeed > 0 && state.currentSpeed >= state.interventionSpeed) {
          if (state.brakeStatus !== 'EB') {
            state.brakeStatus = 'EB'
            state.ebReason = '超速触发紧急制动'
            state.pendingAck = 'ACK_RELEASE'
            state.pendingAckMessage = '确认缓解'
            pushMessage('触发紧急制动 (EB)！', 'Emergency Brake triggered!', true)
            dmiAudio.speak('触发紧急制动')
          }
          state.overspeedWarn = true
        } else if (state.permittedSpeed > 0 && state.currentSpeed > state.permittedSpeed + 1.5) {
          state.overspeedWarn = true
          if (state.currentSpeed >= state.warningSpeed && state.brakeStatus === 'NONE') {
            state.brakeStatus = 'SB'
            pushMessage('触发常用制动 (SB)', 'Service Brake triggered', true)
            dmiAudio.speak('触发常用制动')
          }
        } else {
          state.overspeedWarn = false
          if (state.brakeStatus === 'SB' && state.currentSpeed <= Math.max(0, state.permittedSpeed - 5) && state.autoDrive) {
            state.brakeStatus = 'NONE'
          }
        }
      }

      audioTimer += dt
      if (state.overspeedWarn && audioTimer > 0.75) {
        audioTimer = 0
        dmiAudio.playOverspeedTone(state.brakeStatus === 'EB')
      }
    }

    rafId = requestAnimationFrame(tickPhysics)
  }

  // ===== 标准交互操作 =====

  function triggerFlashAck() {
    if (!state.pendingAck) return
    dmiAudio.playKeyClick()
    const ack = state.pendingAck
    state.pendingAck = null
    state.pendingAckMessage = ''

    switch (ack) {
      case 'ACK_OS':
        state.mode = 'OS'
        pushMessage('进入目视行车模式', 'Entered On Sight mode')
        dmiAudio.speak('目视行车')
        break
      case 'ACK_SH':
        state.mode = 'SH'
        pushMessage('进入调车模式', 'Entered Shunting mode')
        dmiAudio.speak('调车')
        break
      case 'ACK_CO':
        state.mode = 'CO'
        pushMessage('进入引导模式', 'Entered Calling On mode')
        dmiAudio.speak('引导')
        break
      case 'ACK_LEVEL_C2':
        state.level = 'CTCS 2'
        state.scaleMeters = Math.min(16000, state.scaleMeters)
        state.rbcStatus = 'ERR'
        pushMessage('等级转换完成：CTCS 2', 'Level changed to CTCS 2')
        dmiAudio.speak('等级转换')
        break
      case 'ACK_LEVEL_C3':
        state.level = 'CTCS 3'
        state.scaleMeters = 32000
        state.rbcStatus = 'OK'
        pushMessage('等级转换完成：CTCS 3', 'Level changed to CTCS 3')
        dmiAudio.speak('等级转换')
        break
      case 'ACK_RELEASE':
        if (state.currentSpeed < 5 || state.currentSpeed <= state.permittedSpeed) {
          state.brakeStatus = 'NONE'
          state.ebReason = ''
          pushMessage('制动已缓解', 'Brake released')
          dmiAudio.speak('允许缓解')
        } else {
          state.pendingAck = 'ACK_RELEASE'
          state.pendingAckMessage = '降速缓解'
          pushMessage('速度未降至允许值以下，请继续减速', 'Reduce speed before releasing brake', true)
        }
        break
      case 'ACK_TR':
        state.mode = 'PT'
        state.brakeStatus = 'NONE'
        pushMessage('冒进已确认，转入冒后模式', 'Trip ack, entered Post Trip')
        break
      case 'ACK_VIGILANCE':
        pushMessage('警惕已确认', 'Vigilance acknowledged')
        break
    }
  }

  function requestModeChange(target: ControlMode) {
    dmiAudio.playKeyClick()
    if (target === 'OS' || target === 'SH' || target === 'CO') {
      state.pendingAck = target === 'OS' ? 'ACK_OS' : target === 'SH' ? 'ACK_SH' : 'ACK_CO'
      state.pendingAckMessage = `确认${CONTROL_MODES[target].b7TextZh}`
      pushMessage(`是否进入${CONTROL_MODES[target].nameZh}模式？请按警惕/C1确认`, `Confirm ${target} mode?`, true)
      dmiAudio.playInfoChime()
      dmiAudio.speak(`确认${CONTROL_MODES[target].nameZh}`)
    } else if (target === 'TR') {
      state.mode = 'TR'
      state.brakeStatus = 'EB'
      state.ebReason = '冒进信号'
      state.pendingAck = 'ACK_TR'
      state.pendingAckMessage = '冒进确认'
      pushMessage('冒进信号触发紧急制动，请确认', 'SPAD Trip! Confirm in C1', true)
      dmiAudio.speak('触发紧急制动')
    } else {
      state.mode = target
      if (state.brakeStatus === 'EB') {
        state.brakeStatus = 'NONE'
      }
      pushMessage(`进入${CONTROL_MODES[target].nameZh}模式`, `Entered ${target} mode`)
    }
    state.activeModal = null
  }

  function requestLevelChange(lvl: CtcsLevel) {
    dmiAudio.playKeyClick()
    if (lvl === 'CTCS 2') {
      state.pendingAck = 'ACK_LEVEL_C2'
      state.pendingAckMessage = '转 C2'
      dmiAudio.playInfoChime()
      dmiAudio.speak('等级转换')
      pushMessage('等级转换预告：请确认转入 CTCS 2', 'Confirm transition to CTCS 2', true)
    } else if (lvl === 'CTCS 3') {
      state.pendingAck = 'ACK_LEVEL_C3'
      state.pendingAckMessage = '转 C3'
      dmiAudio.playInfoChime()
      dmiAudio.speak('等级转换')
      pushMessage('等级转换预告：请确认转入 CTCS 3', 'Confirm transition to CTCS 3', true)
    } else {
      state.level = 'CTCS 0'
      state.rbcStatus = 'ERR'
      pushMessage('等级转换完成：CTCS 0', 'Level changed to CTCS 0')
    }
    state.activeModal = null
  }

  function startMission() {
    dmiAudio.playKeyClick()
    if (!state.hasTrainData) {
      pushMessage('请先输入并确认列车数据', 'Please enter train data first', true)
      state.activeModal = 'TRAIN_DATA'
      return
    }
    if (state.mode === 'SB') {
      state.mode = 'FS'
      state.rbcStatus = state.level === 'CTCS 3' ? 'OK' : 'ERR'
      pushMessage('启动完成，进入完全监控模式', 'Start complete, entered FS mode')
      dmiAudio.playInfoChime()
      dmiAudio.speak('进入完全监控模式')
    } else {
      pushMessage(`当前已处于${CONTROL_MODES[state.mode].nameZh}模式`, `Already in ${state.mode} mode`)
    }
  }

  function runBrakeTest() {
    dmiAudio.playKeyClick()
    state.brakeTestState = 'TESTING'
    pushMessage('正在执行制动测试...', 'Brake test in progress...')
    setTimeout(() => {
      state.brakeTestState = 'PASSED'
      pushMessage('制动测试成功', 'Brake test successful')
      dmiAudio.playInfoChime()
      dmiAudio.speak('制动测试成功')
    }, 1600)
  }

  function triggerEmergencyBrake() {
    dmiAudio.playOverspeedTone(true)
    state.brakeStatus = 'EB'
    state.ebReason = '司机紧急制动'
    state.pendingAck = 'ACK_RELEASE'
    state.pendingAckMessage = '确认缓解'
    pushMessage('触发紧急制动 (EB)！', 'Emergency Brake applied!', true)
    dmiAudio.speak('触发紧急制动')
  }

  function releaseBrake() {
    dmiAudio.playKeyClick()
    if (state.brakeStatus !== 'NONE') {
      state.brakeStatus = 'NONE'
      state.ebReason = ''
      if (state.pendingAck === 'ACK_RELEASE') {
        state.pendingAck = null
        state.pendingAckMessage = ''
      }
      pushMessage('制动已缓解', 'Brake released')
    } else {
      pushMessage('当前无施加的列控干预制动', 'No active ATP brake to release')
    }
  }

  /** 7.5.2.2 比例尺切换: CTCS 3 支持 8/16/32km; CTCS 2 支持 8/16km */
  function adjustScale(dir: 'IN' | 'OUT') {
    dmiAudio.playKeyClick()
    const steps = state.level === 'CTCS 3' ? [8000, 16000, 32000] : [8000, 16000]
    const idx = steps.indexOf(state.scaleMeters)
    if (idx === -1) {
      state.scaleMeters = steps[steps.length - 1]
      return
    }
    if (dir === 'IN' && idx > 0) state.scaleMeters = steps[idx - 1]
    if (dir === 'OUT' && idx < steps.length - 1) state.scaleMeters = steps[idx + 1]
  }

  function scrollMessages(dir: 'UP' | 'DOWN') {
    dmiAudio.playKeyClick()
    const maxOffset = Math.max(0, state.messages.length - 4)
    if (dir === 'UP') state.messageScrollOffset = Math.max(0, state.messageScrollOffset - 1)
    if (dir === 'DOWN') state.messageScrollOffset = Math.min(maxOffset, state.messageScrollOffset + 1)
  }

  function triggerAlertKey() {
    if (state.pendingAck) {
      triggerFlashAck()
    } else {
      dmiAudio.playInfoChime()
      state.pendingAck = 'ACK_VIGILANCE'
      state.pendingAckMessage = '警惕确认'
      pushMessage('请按警惕键确认', 'Please press Vigilance to confirm', true)
      dmiAudio.speak('请确认')
    }
  }

  function simulateScenario(scenario: 'TSM_CRUISE' | 'CSM_CRUISE' | 'APPROACH_STOP' | 'OVERSPEED' | 'LEVEL_DOWN' | 'STANDBY') {
    dmiAudio.playKeyClick()
    switch (scenario) {
      case 'TSM_CRUISE':
        state.level = 'CTCS 3'
        state.scaleMeters = 32000
        state.mode = 'FS'
        state.rbcStatus = 'OK'
        state.brakeStatus = 'NONE'
        state.pendingAck = null
        state.positionMeters = 900
        state.currentSpeed = 298
        state.autoDrive = true
        pushMessage('场景：CTCS 3 目标速度监控 (TSM 黄色弧 + A2距离柱)', 'Scenario: CTCS 3 TSM')
        break
      case 'CSM_CRUISE':
        state.level = 'CTCS 3'
        state.scaleMeters = 32000
        state.mode = 'FS'
        state.rbcStatus = 'OK'
        state.brakeStatus = 'NONE'
        state.pendingAck = null
        state.positionMeters = 100
        state.currentSpeed = 260
        state.autoDrive = true
        pushMessage('场景：CTCS 3 顶棚速度监控 (CSM 灰指针 + A2消隐)', 'Scenario: CTCS 3 CSM')
        break
      case 'APPROACH_STOP':
        state.level = 'CTCS 3'
        state.scaleMeters = 8000
        state.mode = 'FS'
        state.brakeStatus = 'NONE'
        state.positionMeters = 22800
        state.currentSpeed = 128
        state.autoDrive = true
        pushMessage('场景：前方 2.4km 进站停车目标 (0 km/h)', 'Scenario: Approaching stop target')
        break
      case 'OVERSPEED':
        state.autoDrive = false
        state.throttlePercent = 80
        state.currentSpeed = Math.min(state.maxSpeed + 18, state.permittedSpeed + 14)
        pushMessage('场景：模拟超速触发报警与紧急制动', 'Scenario: Overspeed test', true)
        break
      case 'LEVEL_DOWN':
        requestLevelChange('CTCS 2')
        break
      case 'STANDBY':
        state.positionMeters = 0
        state.currentSpeed = 0
        state.throttlePercent = 0
        state.brakeStatus = 'NONE'
        state.ebReason = ''
        state.pendingAck = null
        state.mode = 'SB'
        state.autoDrive = false
        pushMessage('进入待机模式，请输入数据后按 F6 启动', 'Entered Stand By, press F6 Start')
        break
    }
  }

  /**
   * 7.7 / 附录 B.1.2.2 右侧竖排 F1~F8 标准功能键逻辑
   * 主界面: F1数据 / F2模式 / F3载频 / F4等级 / F5其它 / F6启动 / F7缓解 / F8警惕
   */
  function handleSoftkey(index: number) {
    dmiAudio.playKeyClick()
    if (state.softkeyMenu === 'MAIN') {
      switch (index) {
        case 1: state.softkeyMenu = 'DATA'; break
        case 2: state.softkeyMenu = 'MODE'; break
        case 3: state.activeModal = 'CARRIER_FREQ'; break
        case 4: state.activeModal = 'LEVEL_SELECT'; break
        case 5: state.softkeyMenu = 'OTHER'; break
        case 6: startMission(); break
        case 7: releaseBrake(); break
        case 8: triggerAlertKey(); break
      }
      return
    }
    if (state.softkeyMenu === 'DATA') {
      switch (index) {
        case 1: state.activeModal = 'DRIVER_ID'; break
        case 2: state.activeModal = 'TRAIN_NUMBER'; break
        case 3: state.activeModal = 'TRAIN_DATA'; break
        case 4:
          state.rbcStatus = state.rbcStatus === 'OK' ? 'ERR' : 'OK'
          pushMessage(state.rbcStatus === 'OK' ? 'RBC 连接正常' : 'RBC 通信中断', 'RBC status toggled', state.rbcStatus !== 'OK')
          break
        case 8: state.softkeyMenu = 'MAIN'; break
      }
      return
    }
    if (state.softkeyMenu === 'MODE') {
      switch (index) {
        case 1: requestModeChange('SH'); break
        case 2: requestModeChange('OS'); break
        case 3: requestModeChange('CS'); break
        case 4: requestModeChange('CO'); break
        case 5: requestModeChange('FS'); break
        case 6: requestModeChange('SB'); break
        case 8: state.softkeyMenu = 'MAIN'; break
      }
      return
    }
    if (state.softkeyMenu === 'OTHER') {
      switch (index) {
        case 1: state.activeModal = 'BRAKE_TEST'; break
        case 2: state.activeModal = 'SETTINGS'; break
        case 3:
          state.controlMethod = state.controlMethod === '机控' ? '人控' : '机控'
          pushMessage(`控车优先方式切换为：${state.controlMethod}`, `Control mode: ${state.controlMethod}`)
          break
        case 4:
          state.lang = state.lang === 'zh' ? 'en' : 'zh'
          break
        case 5: state.activeModal = 'MAIN_MENU'; break
        case 8: state.softkeyMenu = 'MAIN'; break
      }
    }
  }

  function handleHardKey(key: string) {
    dmiAudio.playKeyClick()
    if (key === 'ALRT') triggerAlertKey()
    else if (key === 'REL') releaseBrake()
    else if (key === 'BRIGHT+') state.brightness = Math.min(100, state.brightness + 10)
    else if (key === 'BRIGHT-') state.brightness = Math.max(30, state.brightness - 10)
    else if (key === 'VOL+') {
      state.volume = Math.min(100, state.volume + 10)
      dmiAudio.volume = state.volume / 100
    } else if (key === 'VOL-') {
      state.volume = Math.max(0, state.volume - 10)
      dmiAudio.volume = state.volume / 100
    } else if (key === 'MENU') {
      state.activeModal = state.activeModal === 'MAIN_MENU' ? null : 'MAIN_MENU'
    } else if (key === 'ESC') {
      state.activeModal = null
      state.softkeyMenu = 'MAIN'
    }
  }

  const softkeyLabels = computed(() => {
    const zh = state.lang === 'zh'
    switch (state.softkeyMenu) {
      case 'MAIN':
        return zh
          ? ['数据', '模式', '载频', '等级', '其它', '启动', '缓解', '警惕']
          : ['Data', 'Mode', 'Freq', 'Level', 'Other', 'Start', 'Rel', 'Alert']
      case 'DATA':
        return zh
          ? ['司机号', '车次号', '列车数据', 'RBC', '', '', '', '返回']
          : ['Driver', 'TrainID', 'TrainDat', 'RBC', '', '', '', 'Back']
      case 'MODE':
        return zh
          ? ['调车', '目视', '机信', '引导', '完全', '待机', '', '返回']
          : ['SH', 'OS', 'CS', 'CO', 'FS', 'SB', '', 'Back']
      case 'OTHER':
        return zh
          ? ['制动测试', '设置', '机/人控', '中/EN', '主菜单', '', '', '返回']
          : ['BrkTest', 'Set', 'Ctrl', 'ZH/EN', 'Menu', '', '', 'Back']
    }
  })

  // E区显示 4 行文本消息 (CR400BF 图 8)
  const visibleMessages = computed(() => {
    return state.messages.slice(state.messageScrollOffset, state.messageScrollOffset + 4)
  })

  // E区底部公里标格式: K7 + 900 (CR400BF 图 8)
  const currentKilometerText = computed(() => {
    const total = Math.round(state.kilometerPostStart + state.positionMeters)
    const km = Math.floor(total / 1000)
    const m = String(total % 1000).padStart(3, '0')
    return `K${km} + ${m}`
  })

  const clockText = computed(() => formatClock(state.simTimeMs))
  const dateText = computed(() => formatDateShort(state.simTimeMs))

  const nextTrackCondition = computed(() => {
    return state.trackEvents
      .filter((e) => e.posMeters + (e.lengthMeters || 200) >= state.positionMeters)
      .sort((a, b) => a.posMeters - b.posMeters)
  })

  onMounted(() => {
    dmiAudio.volume = state.volume / 100
    dmiAudio.voiceEnabled = state.voiceEnabled
    lastTick = performance.now()
    rafId = requestAnimationFrame(tickPhysics)
  })

  onUnmounted(() => {
    cancelAnimationFrame(rafId)
  })

  return {
    state,
    softkeyLabels,
    visibleMessages,
    currentKilometerText,
    clockText,
    dateText,
    nextTrackCondition,
    pushMessage,
    triggerFlashAck,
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
  }
}
