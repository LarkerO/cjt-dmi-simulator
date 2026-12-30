<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from "vue";
import {
  TRAIN_PRESETS,
  type ControlMode,
  type CtcsLevel,
  type TrainPreset,
} from "../constants/dmiStandard";
import type { DmiState, ModalType } from "../composables/useDmiSimulator";
const props = defineProps<{
  modal: ModalType;
  state: DmiState;
  confirmEnabled: boolean;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "open", m: ModalType): void;
  (e: "mode", m: ControlMode): void;
  (e: "level", l: CtcsLevel): void;
  (e: "brakeTest"): void;
  (e: "confirm"): void;
  (e: "trainData", data: TrainPreset): void;
  (e: "identity", kind: "driver" | "train", value: string): void;
  (e: "carrier", value: string): void;
  (e: "rbc", id: string, phone: string): void;
}>();
const input = ref(""),
  model = ref(""),
  length = ref(209),
  brake = ref(145),
  speed = ref(350),
  axle = ref(17);
const selectedMode = ref<ControlMode | null>(null),
  selectedLevel = ref<CtcsLevel | null>(null),
  carrier = ref("1700-1"),
  rbcId = ref(""),
  rbcPhone = ref("");
const rbcField = ref<"id" | "phone">("id");
const versionPage = ref(0);
watch(
  () => props.modal,
  (m) => {
    input.value =
      m === "DRIVER_ID"
        ? props.state.driverId
        : m === "TRAIN_NUMBER"
          ? props.state.trainNumber
          : "";
    model.value = props.state.trainModel;
    length.value = props.state.trainLength;
    brake.value = props.state.brakePercentage;
    speed.value = props.state.maxSpeed;
    axle.value = props.state.axleLoad;
    carrier.value = props.state.carrierFreq;
    rbcId.value = props.state.rbcId;
    rbcPhone.value = props.state.rbcPhone;
    selectedMode.value = null;
    selectedLevel.value = null;
    versionPage.value = 0;
  },
  { immediate: true },
);
function preset(i: number) {
  const p = TRAIN_PRESETS[i];
  model.value = p.model;
  length.value = p.length;
  brake.value = p.brakePercentage;
  speed.value = p.maxSpeed;
  axle.value = p.axleLoad;
}
function submit() {
  if (props.modal === "TRAIN_DATA")
    emit("trainData", {
      model: model.value,
      length: Number(length.value),
      brakePercentage: Number(brake.value),
      maxSpeed: Number(speed.value),
      axleLoad: Number(axle.value),
    });
  else if (props.modal === "DRIVER_ID" || props.modal === "TRAIN_NUMBER")
    emit(
      "identity",
      props.modal === "DRIVER_ID" ? "driver" : "train",
      input.value,
    );
  else if (props.modal === "MODE_SELECT" && selectedMode.value)
    emit("mode", selectedMode.value);
  else if (props.modal === "LEVEL_SELECT" && selectedLevel.value)
    emit("level", selectedLevel.value);
  else if (props.modal === "CARRIER_FREQ") emit("carrier", carrier.value);
  else if (props.modal === "RBC_DATA") emit("rbc", rbcId.value, rbcPhone.value);
  else emit("confirm");
}
function key(event: Event) {
  const i = (event as CustomEvent<number>).detail,
    m = props.modal;
  if (m === "MAIN_MENU") {
    const menus: ModalType[] = [
      "DRIVER_ID",
      "TRAIN_NUMBER",
      "TRAIN_DATA",
      "MODE_SELECT",
      "LEVEL_SELECT",
      "CARRIER_FREQ",
      "BRAKE_TEST",
    ];
    if (i >= 1 && i <= 7) emit("open", menus[i - 1]);
    return;
  }
  if (i === 6) {
    submit();
    return;
  }
  if (i === 7) {
    if (m === "RBC_DATA") {
      if (rbcField.value === "id") rbcId.value = rbcId.value.slice(0, -1);
      else rbcPhone.value = rbcPhone.value.slice(0, -1);
    } else input.value = input.value.slice(0, -1);
  }
  if (
    m === "TRAIN_DATA" &&
    props.state.trainLength < 300 &&
    (i === 1 || i === 2)
  )
    preset(i === 1 ? 0 : 1);
  if (m === "MODE_SELECT") {
    if (i === 1) selectedMode.value = "SH";
    if (i === 2) selectedMode.value = "OS";
    if (i === 3 && props.state.level === "CTCS 3") selectedMode.value = "CS";
  }
  if (m === "LEVEL_SELECT") {
    if (i === 1)
      selectedLevel.value =
        props.state.level === "CTCS 3" ? "CTCS 3" : "CTCS 2";
    if (i === 2)
      selectedLevel.value =
        props.state.level === "CTCS 3" ? "CTCS 2" : "CTCS 0";
  }
  if (m === "CARRIER_FREQ" && (i === 1 || i === 2))
    carrier.value = i === 1 ? "1700-1" : "1700-2";
  if (m === "RBC_DATA" && (i === 1 || i === 2))
    rbcField.value = i === 1 ? "id" : "phone";
  if (m === "VERSION" && (i === 1 || i === 2)) versionPage.value = i - 1;
}
onMounted(() => window.addEventListener("dmi-form-key", key));
onUnmounted(() => window.removeEventListener("dmi-form-key", key));
const titles: Partial<Record<Exclude<ModalType, null>, string>> = {
  MAIN_MENU: "主菜单",
  DRIVER_ID: "司机号",
  TRAIN_NUMBER: "车次号",
  TRAIN_DATA: "列车数据",
  CARRIER_FREQ: "载频",
  MODE_SELECT: "模式",
  LEVEL_SELECT: "等级",
  BRAKE_TEST: "仿真制动测试",
  SETTINGS: "显示设置",
  START_CONFIRM: "启动确认",
  RELEASE_CONFIRM: "缓解确认",
  ACTION_CONFIRM: "操作确认",
  VOLUME: "音量",
  BRIGHTNESS: "亮度",
  VERSION: "软件版本",
  RBC_DATA: "RBC 数据",
};
</script>
<template>
  <div
    v-if="modal"
    class="absolute inset-0 z-40 flex items-center justify-center bg-black/60"
    data-testid="modal"
  >
    <div
      class="dmi-dialog w-[82%] max-h-[94%] bg-[#031122] border-[calc(2*var(--u))] border-[#c3c3c3] flex flex-col overflow-hidden"
    >
      <div
        class="flex justify-between items-center px-[calc(10*var(--u))] py-[calc(6*var(--u))] border-b border-[#555555] u-text-15 text-white"
      >
        <span>{{ titles[modal] }}</span><button
          class="dmi-btn u-text-11 px-[calc(6*var(--u))]"
          @click="emit('close')"
        >
          取消 F8
        </button>
      </div>
      <div
        class="p-[calc(12*var(--u))] overflow-auto u-text-13 space-y-[calc(8*var(--u))]"
      >
        <template v-if="modal === 'DRIVER_ID' || modal === 'TRAIN_NUMBER'">
          <input
            v-model="input"
            :aria-label="titles[modal]"
            maxlength="8"
            class="dmi-input w-full dmi-num u-text-18"
          />
          <div class="grid grid-cols-5 gap-[calc(4*var(--u))]">
            <button
              v-for="d in modal === 'TRAIN_NUMBER'
                ? [
                    'G',
                    'D',
                    'C',
                    'Z',
                    'T',
                    '1',
                    '2',
                    '3',
                    '4',
                    '5',
                    '6',
                    '7',
                    '8',
                    '9',
                    '0',
                  ]
                : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']"
              :key="d"
              class="dmi-btn py-[calc(6*var(--u))]"
              @click="input = (input + d).slice(0, 8)"
            >
              {{ d }}
            </button>
          </div>
          <button
            class="dmi-btn px-[calc(12*var(--u))]"
            @click="input = input.slice(0, -1)"
          >
            删除 F7
          </button>
        </template>
        <template v-else-if="modal === 'TRAIN_DATA'">
          <div
            v-if="state.trainLength < 300"
            class="flex gap-[calc(8*var(--u))]"
          >
            <button class="dmi-btn p-[calc(6*var(--u))]" @click="preset(0)">
              8辆 F1</button
            ><button class="dmi-btn p-[calc(6*var(--u))]" @click="preset(1)">
              16辆 F2
            </button>
          </div>
          <div class="grid grid-cols-2 gap-[calc(8*var(--u))]">
            <label class="col-span-2"
              >车型<input
                v-model="model"
                class="dmi-input w-full"
                aria-label="车型"
            /></label>
            <label
              >长度 (50～500 m)<input
                v-model.number="length"
                class="dmi-input w-full"
                type="number"
                min="50"
                max="500"
                aria-label="列车长度"
            /></label>
            <label
              >最高速度 (40～350)<input
                v-model.number="speed"
                class="dmi-input w-full"
                type="number"
                min="40"
                max="350"
                aria-label="最高速度"
            /></label>
            <label
              >制动百分比 (50～200)<input
                v-model.number="brake"
                class="dmi-input w-full"
                type="number"
                min="50"
                max="200"
                aria-label="制动百分比"
            /></label>
            <label
              >轴重 (10～25 t)<input
                v-model.number="axle"
                class="dmi-input w-full"
                type="number"
                min="10"
                max="25"
                aria-label="轴重"
            /></label>
          </div>
          <p class="u-text-11 text-[#c3c3c3]">
            待机停车时修改；确认后需要重新测试制动。
          </p>
        </template>
        <template v-else-if="modal === 'MODE_SELECT'">
          <div class="flex gap-[calc(8*var(--u))]">
            <button
              v-for="m in (state.level === 'CTCS 3'
                ? ['SH', 'OS', 'CS']
                : ['SH', 'OS']) as ControlMode[]"
              :key="m"
              class="dmi-btn p-[calc(12*var(--u))]"
              :class="{ '!text-[#dfdf00]': selectedMode === m }"
              @click="selectedMode = m"
            >
              {{ m === "SH" ? "调车" : m === "OS" ? "目视" : "机信" }}
            </button>
          </div>
          <p>当前选择：{{ selectedMode ?? "请选择" }}</p>
        </template>
        <template v-else-if="modal === 'LEVEL_SELECT'">
          <div class="flex gap-[calc(8*var(--u))]">
            <button
              v-for="l in (state.level === 'CTCS 3'
                ? ['CTCS 3', 'CTCS 2']
                : ['CTCS 2', 'CTCS 0']) as CtcsLevel[]"
              :key="l"
              class="dmi-btn p-[calc(12*var(--u))]"
              :class="{ '!text-[#dfdf00]': selectedLevel === l }"
              @click="selectedLevel = l"
            >
              {{ l }}
            </button>
          </div>
          <p>当前选择：{{ selectedLevel ?? "请选择" }}</p>
        </template>
        <template v-else-if="modal === 'CARRIER_FREQ'">
          <div class="flex gap-[calc(8*var(--u))]">
            <button
              class="dmi-btn p-[calc(8*var(--u))]"
              @click="carrier = '1700-1'"
            >
              上行 F1</button
            ><button
              class="dmi-btn p-[calc(8*var(--u))]"
              @click="carrier = '1700-2'"
            >
              下行 F2
            </button>
          </div>
          <select v-model="carrier" class="dmi-input" aria-label="载频">
            <option
              v-for="f in [
                '1700-1',
                '1700-2',
                '2000-1',
                '2000-2',
                '2300-1',
                '2300-2',
                '2600-1',
                '2600-2',
              ]"
              :key="f"
            >
              {{ f }}
            </option>
          </select>
        </template>
        <template v-else-if="modal === 'RBC_DATA'">
          <label
            >RBC ID F1<input
              v-model="rbcId"
              class="dmi-input w-full"
              maxlength="8"
              aria-label="RBC ID"
          /></label>
          <label
            >电话号码 F2<input
              v-model="rbcPhone"
              class="dmi-input w-full"
              maxlength="16"
              aria-label="RBC 电话号码"
          /></label>
        </template>
        <template v-else-if="modal === 'BRAKE_TEST'">
          <p>状态：{{ state.brakeTestState }}</p>
          <p class="u-text-11">
            常用输出 → 紧急输出 → 撤销输出，逐段检查仿真反馈。
          </p>
          <p>反馈：{{ state.brakeFeedback }}</p>
        </template>
        <template v-else-if="modal === 'START_CONFIRM'"
          ><p>确认启动任务？</p>
          <p class="u-text-11 text-[#c3c3c3]">
            需要停车、有效列车数据及制动测试通过。
          </p></template
        >
        <template v-else-if="modal === 'RELEASE_CONFIRM'"
          ><p>
            {{
              state.brakeReleaseAllowed
                ? "允许缓解，是否确认？"
                : "尚未允许缓解"
            }}
          </p>
          <p class="u-text-11">{{ state.ebReason }}</p></template
        >
        <template v-else-if="modal === 'ACTION_CONFIRM'"
          ><p>{{ state.actionTitle }}</p></template
        >
        <template v-else-if="modal === 'VOLUME'"
          ><p>音量：{{ state.volume }}%</p>
          <button
            class="dmi-btn p-[calc(8*var(--u))]"
            @click="state.volume = Math.min(100, state.volume + 10)"
          >
            大 F1</button
          ><button
            class="dmi-btn p-[calc(8*var(--u))]"
            @click="state.volume = Math.max(0, state.volume - 10)"
          >
            小 F2
          </button></template
        >
        <template v-else-if="modal === 'BRIGHTNESS'"
          ><p>亮度：{{ state.brightness }}%</p>
          <button
            class="dmi-btn p-[calc(8*var(--u))]"
            @click="state.brightness = Math.min(100, state.brightness + 10)"
          >
            亮 F1</button
          ><button
            class="dmi-btn p-[calc(8*var(--u))]"
            @click="state.brightness = Math.max(30, state.brightness - 10)"
          >
            暗 F2
          </button></template
        >
        <template v-else-if="modal === 'VERSION'"
          ><p>CJT DMI Simulator 1.1.0</p>
          <p v-if="versionPage === 0">显示参考：TB/T 3569—2021</p>
          <p v-else>离线教学仿真，控制参数为演示模型。</p>
          <button
            class="dmi-btn p-[calc(6*var(--u))]"
            @click="versionPage = 1 - versionPage"
          >
            向上 / 向下
          </button></template
        >
        <template v-else-if="modal === 'MAIN_MENU'"
          ><div class="grid grid-cols-2 gap-[calc(8*var(--u))]">
            <button
              v-for="m in [
                'DRIVER_ID',
                'TRAIN_NUMBER',
                'TRAIN_DATA',
                'MODE_SELECT',
                'LEVEL_SELECT',
                'CARRIER_FREQ',
                'BRAKE_TEST',
                'SETTINGS',
              ] as Exclude<ModalType, null>[]"
              :key="m"
              class="dmi-btn p-[calc(8*var(--u))]"
              @click="emit('open', m)"
            >
              {{ titles[m] }}
            </button>
          </div></template
        >
        <template v-else-if="modal === 'SETTINGS'"
          ><button
            class="dmi-btn p-[calc(8*var(--u))]"
            @click="emit('open', 'VOLUME')"
          >
            音量</button
          ><button
            class="dmi-btn p-[calc(8*var(--u))]"
            @click="emit('open', 'BRIGHTNESS')"
          >
            亮度
          </button></template
        >
        <p
          v-if="state.messages[0]?.important"
          class="u-text-11 text-[#dfdf00] whitespace-normal"
          role="status"
        >
          {{ state.messages[0].textZh }}
        </p>
        <button
          v-if="
            ![
              'MAIN_MENU',
              'SETTINGS',
              'VOLUME',
              'BRIGHTNESS',
              'VERSION',
            ].includes(modal)
          "
          class="dmi-btn w-full py-[calc(8*var(--u))] text-white"
          :disabled="
            !confirmEnabled ||
            (modal === 'BRAKE_TEST' && state.brakeTestState === 'TESTING')
          "
          @click="submit"
        >
          确定 F6
        </button>
      </div>
    </div>
  </div>
</template>
