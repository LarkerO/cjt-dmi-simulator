<script setup lang="ts">
import { ref, watch } from 'vue'
import { TRAIN_PRESETS, type ControlMode, type CtcsLevel } from '@/constants/dmiStandard'
import type { DmiState, ModalType } from '@/composables/useDmiSimulator'
import { dmiAudio } from '@/utils/dmiAudio'

const props = defineProps<{
  modal: ModalType
  state: DmiState
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'open', modal: ModalType): void
  (e: 'mode', mode: ControlMode): void
  (e: 'level', level: CtcsLevel): void
  (e: 'brakeTest'): void
  (e: 'message', zh: string, en?: string): void
}>()

const localDriverId = ref(props.state.driverId)
const localTrainNumber = ref(props.state.trainNumber)
const localLength = ref(props.state.trainLength)
const localBrakePct = ref(props.state.brakePercentage)
const localMaxSpeed = ref(props.state.maxSpeed)
const localAxleLoad = ref(props.state.axleLoad)

watch(() => props.modal, (m) => {
  if (m === 'DRIVER_ID') localDriverId.value = props.state.driverId
  if (m === 'TRAIN_NUMBER') localTrainNumber.value = props.state.trainNumber
  if (m === 'TRAIN_DATA') {
    localLength.value = props.state.trainLength
    localBrakePct.value = props.state.brakePercentage
    localMaxSpeed.value = props.state.maxSpeed
    localAxleLoad.value = props.state.axleLoad
  }
})

function appendDigit(target: 'driver' | 'train', ch: string) {
  dmiAudio.playKeyClick()
  if (target === 'driver') {
    if (ch === 'DEL') localDriverId.value = localDriverId.value.slice(0, -1)
    else if (localDriverId.value.length < 8) localDriverId.value += ch
  } else {
    if (ch === 'DEL') localTrainNumber.value = localTrainNumber.value.slice(0, -1)
    else if (localTrainNumber.value.length < 8) localTrainNumber.value += ch
  }
}

function saveDriverId() {
  dmiAudio.playKeyClick()
  props.state.driverId = localDriverId.value || '000000'
  emit('message', `司机号已更新为 ${props.state.driverId}`, `Driver ID updated: ${props.state.driverId}`)
  emit('close')
}

function saveTrainNumber() {
  dmiAudio.playKeyClick()
  props.state.trainNumber = localTrainNumber.value || 'G102'
  emit('message', `车次号已注册为 ${props.state.trainNumber}`, `Train No updated: ${props.state.trainNumber}`)
  emit('close')
}

function applyPreset(idx: number) {
  dmiAudio.playKeyClick()
  const p = TRAIN_PRESETS[idx]
  props.state.trainModel = p.model
  localLength.value = p.length
  localBrakePct.value = p.brakePercentage
  localMaxSpeed.value = p.maxSpeed
  localAxleLoad.value = p.axleLoad
}

function saveTrainData() {
  dmiAudio.playKeyClick()
  props.state.trainLength = Number(localLength.value) || 209
  props.state.brakePercentage = Number(localBrakePct.value) || 145
  props.state.maxSpeed = Number(localMaxSpeed.value) || 350
  props.state.axleLoad = Number(localAxleLoad.value) || 17
  props.state.hasTrainData = true
  emit('message', `列车数据已确认: ${props.state.trainLength}m / ${props.state.maxSpeed}km/h`, `Train data confirmed`)
  emit('close')
}

function selectCarrier(freq: string) {
  dmiAudio.playKeyClick()
  props.state.carrierFreq = freq
  emit('message', `载频切换为 ${freq} Hz`, `Carrier freq set to ${freq} Hz`)
  emit('close')
}

const carrierOptions = ['1700-1', '1700-2', '2000-1', '2000-2', '2300-1', '2300-2', '2600-1', '2600-2']
</script>

<template>
  <div
    v-if="modal"
    class="absolute inset-0 z-40 flex items-center justify-center bg-black/55"
    @click.self="emit('close')"
  >
    <div class="w-[74%] max-h-[82%] bg-[#071d38] border-[calc(2*var(--u))] border-[#7aa0cf] shadow-2xl flex flex-col overflow-hidden">
      <!-- 弹窗标题栏 -->
      <div class="h-[calc(28*var(--u))] px-[calc(10*var(--u))] bg-[#0d2e56] border-b border-white/20 flex items-center justify-between">
        <span class="u-text-13 font-bold text-white">
          <template v-if="modal === 'MAIN_MENU'">主菜单</template>
          <template v-else-if="modal === 'DRIVER_ID'">输入司机号</template>
          <template v-else-if="modal === 'TRAIN_NUMBER'">输入车次号</template>
          <template v-else-if="modal === 'TRAIN_DATA'">输入 / 确认列车数据</template>
          <template v-else-if="modal === 'CARRIER_FREQ'">载频选择 (上行/下行)</template>
          <template v-else-if="modal === 'MODE_SELECT'">模式选择</template>
          <template v-else-if="modal === 'LEVEL_SELECT'">列控等级选择</template>
          <template v-else-if="modal === 'BRAKE_TEST'">制动测试 (300T 标准流程)</template>
          <template v-else-if="modal === 'SETTINGS'">DMI 亮度 / 音量 / 语言设置</template>
        </span>
        <button class="dmi-btn u-text-11 px-[calc(8*var(--u))] py-[calc(2*var(--u))]" @click="emit('close')">
          ✕ 关闭
        </button>
      </div>

      <!-- 弹窗主体 -->
      <div class="flex-1 p-[calc(12*var(--u))] overflow-y-auto">
        <!-- 主菜单 -->
        <div v-if="modal === 'MAIN_MENU'" class="grid grid-cols-2 gap-[calc(8*var(--u))]">
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'DRIVER_ID')">1. 司机号 ({{ state.driverId }})</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'TRAIN_NUMBER')">2. 车次号 ({{ state.trainNumber }})</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'TRAIN_DATA')">3. 列车数据 ({{ state.trainLength }}m)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'MODE_SELECT')">4. 模式选择 ({{ state.mode }})</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'LEVEL_SELECT')">5. 等级选择 ({{ state.level }})</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'CARRIER_FREQ')">6. 载频选择 ({{ state.carrierFreq }})</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'BRAKE_TEST')">7. 制动测试</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('open', 'SETTINGS')">8. 亮度 / 音量设置</button>
        </div>

        <!-- 司机号输入 -->
        <div v-else-if="modal === 'DRIVER_ID'" class="flex flex-col gap-[calc(10*var(--u))]">
          <div class="bg-black border border-[#4a6a91] px-[calc(10*var(--u))] py-[calc(6*var(--u))] flex items-center justify-between">
            <span class="u-text-11 text-[#969696]">司机号:</span>
            <span class="dmi-num u-text-18 font-bold text-[#dfdf00] tracking-widest">{{ localDriverId || '_' }}</span>
          </div>
          <div class="grid grid-cols-5 gap-[calc(6*var(--u))]">
            <button v-for="d in ['1','2','3','4','5','6','7','8','9','0']" :key="d" class="dmi-btn dmi-num py-[calc(8*var(--u))] u-text-14 font-bold" @click="appendDigit('driver', d)">{{ d }}</button>
          </div>
          <div class="flex gap-[calc(8*var(--u))]">
            <button class="dmi-btn flex-1 py-[calc(8*var(--u))] u-text-12" @click="appendDigit('driver', 'DEL')">⌫ 删除</button>
            <button class="dmi-btn flex-1 py-[calc(8*var(--u))] u-text-12 !bg-[#114223] !border-[#22a055] font-bold" @click="saveDriverId">✓ 确认</button>
          </div>
        </div>

        <!-- 车次号输入 -->
        <div v-else-if="modal === 'TRAIN_NUMBER'" class="flex flex-col gap-[calc(10*var(--u))]">
          <div class="bg-black border border-[#4a6a91] px-[calc(10*var(--u))] py-[calc(6*var(--u))] flex items-center justify-between">
            <span class="u-text-11 text-[#969696]">车次号:</span>
            <span class="dmi-num u-text-18 font-bold text-[#dfdf00] tracking-widest">{{ localTrainNumber || '_' }}</span>
          </div>
          <div class="grid grid-cols-6 gap-[calc(5*var(--u))]">
            <button v-for="c in ['G','D','C','A','Z','T']" :key="c" class="dmi-btn dmi-num py-[calc(6*var(--u))] u-text-12 font-bold text-[#dfdf00]" @click="appendDigit('train', c)">{{ c }}</button>
          </div>
          <div class="grid grid-cols-5 gap-[calc(5*var(--u))]">
            <button v-for="d in ['1','2','3','4','5','6','7','8','9','0']" :key="d" class="dmi-btn dmi-num py-[calc(6*var(--u))] u-text-13 font-bold" @click="appendDigit('train', d)">{{ d }}</button>
          </div>
          <div class="flex gap-[calc(8*var(--u))]">
            <button class="dmi-btn flex-1 py-[calc(7*var(--u))] u-text-12" @click="appendDigit('train', 'DEL')">⌫ 删除</button>
            <button class="dmi-btn flex-1 py-[calc(7*var(--u))] u-text-12 !bg-[#114223] !border-[#22a055] font-bold" @click="saveTrainNumber">✓ 确认</button>
          </div>
        </div>

        <!-- 列车数据 -->
        <div v-else-if="modal === 'TRAIN_DATA'" class="flex flex-col gap-[calc(8*var(--u))]">
          <div class="flex flex-wrap gap-[calc(4*var(--u))]">
            <button
              v-for="(p, idx) in TRAIN_PRESETS"
              :key="p.model"
              class="dmi-btn px-[calc(6*var(--u))] py-[calc(3*var(--u))] u-text-10"
              :class="{ '!border-[#dfdf00] !text-[#dfdf00]': state.trainModel === p.model }"
              @click="applyPreset(idx)"
            >
              {{ p.model }}
            </button>
          </div>
          <div class="grid grid-cols-2 gap-[calc(8*var(--u))] u-text-12">
            <label class="flex flex-col gap-[calc(2*var(--u))]">
              <span class="text-[#969696] u-text-10">列车长度 (m)</span>
              <input v-model.number="localLength" type="number" class="dmi-num bg-black border border-[#4a6a91] px-[calc(6*var(--u))] py-[calc(4*var(--u))] text-white font-bold u-text-12" />
            </label>
            <label class="flex flex-col gap-[calc(2*var(--u))]">
              <span class="text-[#969696] u-text-10">最高允许速度 (km/h)</span>
              <input v-model.number="localMaxSpeed" type="number" class="dmi-num bg-black border border-[#4a6a91] px-[calc(6*var(--u))] py-[calc(4*var(--u))] text-white font-bold u-text-12" />
            </label>
            <label class="flex flex-col gap-[calc(2*var(--u))]">
              <span class="text-[#969696] u-text-10">制动百分比 (%)</span>
              <input v-model.number="localBrakePct" type="number" class="dmi-num bg-black border border-[#4a6a91] px-[calc(6*var(--u))] py-[calc(4*var(--u))] text-white font-bold u-text-12" />
            </label>
            <label class="flex flex-col gap-[calc(2*var(--u))]">
              <span class="text-[#969696] u-text-10">轴重 (t)</span>
              <input v-model.number="localAxleLoad" type="number" class="dmi-num bg-black border border-[#4a6a91] px-[calc(6*var(--u))] py-[calc(4*var(--u))] text-white font-bold u-text-12" />
            </label>
          </div>
          <button class="dmi-btn w-full py-[calc(8*var(--u))] u-text-12 !bg-[#114223] !border-[#22a055] font-bold mt-[calc(4*var(--u))]" @click="saveTrainData">
            ✓ 确认列车数据
          </button>
        </div>

        <!-- 载频选择 -->
        <div v-else-if="modal === 'CARRIER_FREQ'" class="grid grid-cols-4 gap-[calc(8*var(--u))]">
          <button
            v-for="f in carrierOptions"
            :key="f"
            class="dmi-btn dmi-num py-[calc(10*var(--u))] u-text-12 font-bold"
            :class="{ '!border-[#dfdf00] !text-[#dfdf00]': state.carrierFreq === f }"
            @click="selectCarrier(f)"
          >
            {{ f }}
          </button>
        </div>

        <!-- 模式选择 -->
        <div v-else-if="modal === 'MODE_SELECT'" class="grid grid-cols-3 gap-[calc(8*var(--u))]">
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('mode', 'FS')">完全 (FS)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('mode', 'PS')">部分 (PS)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold text-[#dfdf00]" @click="emit('mode', 'OS')">目视 (OS)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('mode', 'SH')">调车 (SH)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold text-[#ea9100]" @click="emit('mode', 'CO')">引导 (CO)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold text-[#01bf00]" @click="emit('mode', 'CS')">机信 (CS)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('mode', 'SB')">待机 (SB)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold text-[#ff4d4f]" @click="emit('mode', 'TR')">冒进 (TR)</button>
          <button class="dmi-btn py-[calc(10*var(--u))] u-text-12 font-bold" @click="emit('mode', 'IS')">隔离 (IS)</button>
        </div>

        <!-- 等级选择 -->
        <div v-else-if="modal === 'LEVEL_SELECT'" class="grid grid-cols-3 gap-[calc(10*var(--u))]">
          <button
            class="dmi-btn dmi-num py-[calc(16*var(--u))] u-text-14 font-bold"
            :class="{ '!border-[#dfdf00] !text-[#dfdf00]': state.level === 'CTCS 3' }"
            @click="emit('level', 'CTCS 3')"
          >
            CTCS 3
          </button>
          <button
            class="dmi-btn dmi-num py-[calc(16*var(--u))] u-text-14 font-bold"
            :class="{ '!border-[#dfdf00] !text-[#dfdf00]': state.level === 'CTCS 2' }"
            @click="emit('level', 'CTCS 2')"
          >
            CTCS 2
          </button>
          <button
            class="dmi-btn dmi-num py-[calc(16*var(--u))] u-text-14 font-bold"
            :class="{ '!border-[#dfdf00] !text-[#dfdf00]': state.level === 'CTCS 0' }"
            @click="emit('level', 'CTCS 0')"
          >
            CTCS 0
          </button>
        </div>

        <!-- 制动测试 -->
        <div v-else-if="modal === 'BRAKE_TEST'" class="flex flex-col gap-[calc(10*var(--u))] u-text-12">
          <div class="bg-black/60 border border-white/15 p-[calc(10*var(--u))] space-y-[calc(4*var(--u))]">
            <div>当前状态：
              <span
                class="font-bold"
                :class="state.brakeTestState === 'PASSED' ? 'text-[#01bf00]' : state.brakeTestState === 'TESTING' ? 'text-[#dfdf00]' : 'text-[#c3c3c3]'"
              >
                {{ state.brakeTestState === 'PASSED' ? '制动测试成功' : state.brakeTestState === 'TESTING' ? '正在执行常用/紧急制动回路自检...' : '未测试 (待机静止时可执行)' }}
              </span>
            </div>
            <div class="u-text-10 text-[#969696]">注：参照 300T 标准化操作手册，发车前执行制动测试以确认列控常用/紧急制动输出正常。</div>
          </div>
          <button
            class="dmi-btn py-[calc(10*var(--u))] u-text-13 font-bold !bg-[#114223] !border-[#22a055]"
            :disabled="state.brakeTestState === 'TESTING'"
            @click="emit('brakeTest')"
          >
            开始制动测试
          </button>
        </div>

        <!-- 显示与声音设置 -->
        <div v-else-if="modal === 'SETTINGS'" class="flex flex-col gap-[calc(10*var(--u))] u-text-12">
          <div class="flex items-center justify-between gap-[calc(10*var(--u))]">
            <span>屏幕亮度 ({{ state.brightness }}%)</span>
            <input v-model.number="state.brightness" type="range" min="30" max="100" class="w-[55%]" />
          </div>
          <div class="flex items-center justify-between gap-[calc(10*var(--u))]">
            <span>提示音量 ({{ state.volume }}%)</span>
            <input v-model.number="state.volume" type="range" min="0" max="100" class="w-[55%]" @input="dmiAudio.volume = state.volume / 100" />
          </div>
          <div class="flex items-center justify-between">
            <span>中文语音播报</span>
            <button class="dmi-btn px-[calc(12*var(--u))] py-[calc(4*var(--u))] u-text-11" @click="state.voiceEnabled = !state.voiceEnabled; dmiAudio.voiceEnabled = state.voiceEnabled">
              {{ state.voiceEnabled ? '已开启' : '已关闭' }}
            </button>
          </div>
          <div class="flex items-center justify-between">
            <span>界面语言</span>
            <button class="dmi-btn px-[calc(12*var(--u))] py-[calc(4*var(--u))] u-text-11" @click="state.lang = state.lang === 'zh' ? 'en' : 'zh'">
              {{ state.lang === 'zh' ? '中文' : 'English' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
