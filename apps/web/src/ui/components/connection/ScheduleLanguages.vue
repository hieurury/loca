<script setup lang="ts">
import { computed } from 'vue'
import FieldHelp from '../FieldHelp.vue'
import { days, languages } from './options'

const props = defineProps<{ modelValue: Record<string, any>; showErrors?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [Record<string, any>] }>()

function set(k: string, v: unknown) {
  emit('update:modelValue', { ...props.modelValue, [k]: v })
}

function schedule(k: string, v: unknown) {
  const next = { days: [], opensAt: '', closesAt: '', ...props.modelValue.schedule, [k]: v }
  if (!next.days?.length && !next.opensAt && !next.closesAt) {
    set('schedule', undefined)
    return
  }
  set('schedule', next)
}

function toggleDay(day: number) {
  const selected = props.modelValue.schedule?.days || []
  const nextDays = selected.includes(day)
    ? selected.filter((d: number) => d !== day)
    : [...selected, day].sort((a: number, b: number) => a - b)
  if (!nextDays.length && !props.modelValue.schedule?.opensAt && !props.modelValue.schedule?.closesAt) {
    set('schedule', undefined)
    return
  }
  set('schedule', {
    days: nextDays,
    opensAt: props.modelValue.schedule?.opensAt || '',
    closesAt: props.modelValue.schedule?.closesAt || '',
  })
}

function setAllDayHours() {
  const currentDays = props.modelValue.schedule?.days?.length ? props.modelValue.schedule.days : [1, 2, 3, 4, 5, 6, 7]
  set('schedule', { days: currentDays, opensAt: '', closesAt: '' })
}

function toggleLanguage(value: string) {
  const selected = props.modelValue.languages || []
  set(
    'languages',
    selected.includes(value) ? selected.filter((v: string) => v !== value) : [...selected, value],
  )
}

const opensAt = computed(() => String(props.modelValue.schedule?.opensAt || '').trim())
const closesAt = computed(() => String(props.modelValue.schedule?.closesAt || '').trim())
const hasDays = computed(() => (props.modelValue.schedule?.days?.length || 0) > 0)
const isAllDay = computed(() => !opensAt.value && !closesAt.value)
const scheduleError = computed(() => {
  const s = props.modelValue.schedule
  if (!s) return ''
  if (!s.days?.length && (opensAt.value || closesAt.value)) return 'Chọn ít nhất một ngày hoạt động.'
  if ((opensAt.value && !closesAt.value) || (!opensAt.value && closesAt.value)) {
    return 'Chọn đủ giờ bắt đầu và kết thúc, hoặc để trống cả hai để mặc định cả ngày (24h).'
  }
  if (opensAt.value && closesAt.value && opensAt.value === closesAt.value) {
    return 'Giờ bắt đầu và giờ kết thúc cần khác nhau, hoặc dùng Cả ngày (24h).'
  }
  return ''
})
const hasTimeError = computed(() =>
  Boolean(props.showErrors && ((opensAt.value && !closesAt.value) || (!opensAt.value && closesAt.value) || (opensAt.value && opensAt.value === closesAt.value))),
)
</script>

<template>
  <fieldset class="config-section">
    <legend>
      Lịch phục vụ
      <FieldHelp
        label="Lịch phục vụ"
        text="Chọn các ngày hoạt động và khung giờ phục vụ. Nếu không nhập giờ bắt đầu/kết thúc, hệ thống mặc định phục vụ cả ngày (24h)."
      />
    </legend>
    <div class="choice-buttons" :class="{ 'choice-buttons-invalid': showErrors && !hasDays && (opensAt || closesAt) }">
      <button
        v-for="(day, i) in days"
        :key="day"
        type="button"
        :aria-pressed="(modelValue.schedule?.days || []).includes(i + 1)"
        @click="toggleDay(i + 1)"
      >
        {{ day }}
      </button>
    </div>
    <div class="config-grid">
      <label>
        Giờ bắt đầu
        <input
          type="time"
          :value="opensAt"
          :aria-invalid="hasTimeError"
          @input="schedule('opensAt', ($event.target as HTMLInputElement).value)"
        />
      </label>
      <label>
        Giờ kết thúc
        <input
          type="time"
          :value="closesAt"
          :aria-invalid="hasTimeError"
          @input="schedule('closesAt', ($event.target as HTMLInputElement).value)"
        />
      </label>
    </div>
    <p v-if="isAllDay" class="schedule-allday-note">
      Mặc định: Phục vụ cả ngày (24h) nếu không chọn khung giờ riêng.
    </p>
    <p v-else-if="closesAt < opensAt && closesAt">Khung giờ kéo dài qua ngày hôm sau.</p>
    <p v-if="showErrors && scheduleError" class="config-error" role="alert">{{ scheduleError }}</p>
    <div class="schedule-actions">
      <button v-if="!isAllDay" type="button" class="text-action" @click="setAllDayHours">
        Đặt cả ngày (24h)
      </button>
      <button v-if="modelValue.schedule" type="button" class="text-action" @click="set('schedule', undefined)">
        Xóa lịch phục vụ
      </button>
    </div>
  </fieldset>
  <fieldset class="config-section">
    <legend>
      Ngôn ngữ
      <FieldHelp label="Ngôn ngữ" text="Chọn những ngôn ngữ bạn có thể dùng để hỗ trợ khách; có thể chọn nhiều." />
    </legend>
    <div class="choice-buttons">
      <button
        v-for="language in languages"
        :key="language.value"
        type="button"
        :aria-pressed="(modelValue.languages || []).includes(language.value)"
        @click="toggleLanguage(language.value)"
      >
        {{ language.label }}
      </button>
    </div>
  </fieldset>
  <div class="config-section">
    <div class="field-heading">
      <label for="connection-notes">Lưu ý trước khi liên hệ</label>
      <FieldHelp label="Lưu ý" text="Thông tin khách cần biết trước khi liên hệ, tối đa 1.000 ký tự. Không bắt buộc." />
    </div>
    <textarea
      id="connection-notes"
      rows="3"
      maxlength="1000"
      :aria-invalid="showErrors && (modelValue.notes || '').length > 1000"
      :value="modelValue.notes || ''"
      placeholder="Ví dụ: vui lòng liên hệ trước khi đến"
      @input="set('notes', ($event.target as HTMLTextAreaElement).value)"
    />
    <p v-if="showErrors && (modelValue.notes || '').length > 1000" class="config-error" role="alert">
      Lưu ý tối đa 1.000 ký tự.
    </p>
  </div>
</template>
