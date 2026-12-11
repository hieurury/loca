<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  OTHER_SANCTION_CODE,
  composeReportSanction,
  reportSanctionOptions,
  targetDisplayLabel,
  type ReportResolutionMode,
  type ReportSanctionTarget,
} from '../../utils/report-sanctions'

const props = defineProps<{
  modelValue: string
  target: ReportSanctionTarget
  mode?: ReportResolutionMode
  targetName?: string
  required?: boolean
  disabled?: boolean
  resetKey?: string | number
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'incomplete-change', incomplete: boolean): void
}>()

const presetCode = ref('')
const detailNote = ref('')
const customText = ref('')

const effectiveMode = computed<ReportResolutionMode>(
  () => props.mode ?? 'SANCTION',
)
const isRestoreMode = computed(
  () => effectiveMode.value === 'APPEAL_RESTORE',
)
const options = computed(() =>
  reportSanctionOptions(props.target, effectiveMode.value),
)
const selectedOption = computed(
  () => options.value.find((opt) => opt.code === presetCode.value) ?? null,
)
const isOther = computed(() => presetCode.value === OTHER_SANCTION_CODE)
const composed = computed(() =>
  composeReportSanction({
    target: props.target,
    mode: effectiveMode.value,
    presetCode: presetCode.value,
    detailNote: detailNote.value,
    customText: customText.value,
  }),
)
const incomplete = computed(
  () => isOther.value && !customText.value.trim(),
)

const fieldHeading = computed(() => {
  if (effectiveMode.value === 'APPEAL_RESTORE') {
    return 'Hình thức mở khóa / khôi phục'
  }
  if (effectiveMode.value === 'APPEAL_UPHOLD') {
    return 'Biện pháp xử lý sau kháng cáo'
  }
  return 'Biện pháp xử lý'
})

const defaultOptionLabel = computed(() => {
  if (effectiveMode.value === 'APPEAL_RESTORE') {
    return '-- Chọn hình thức mở khóa / khôi phục --'
  }
  if (effectiveMode.value === 'APPEAL_UPHOLD') {
    return '-- Giữ nguyên hoặc điều chỉnh biện pháp --'
  }
  return '-- Chọn biện pháp xử lý --'
})

const notePlaceholder = computed(() => {
  if (effectiveMode.value === 'APPEAL_RESTORE') {
    return 'Ghi chú bổ sung (không bắt buộc, VD: đã gỡ đình chỉ / mở khóa ngay…)'
  }
  return props.target === 'SERVICE'
    ? 'Ghi chú bổ sung (không bắt buộc, VD: đình chỉ 7 ngày…)'
    : 'Ghi chú bổ sung (không bắt buộc, VD: tạm khóa 7 ngày…)'
})

const customPlaceholder = computed(() => {
  if (effectiveMode.value === 'APPEAL_RESTORE') {
    return props.target === 'SERVICE'
      ? 'Nhập hình thức mở khóa hoặc khôi phục đối với dịch vụ…'
      : 'Nhập hình thức mở khóa hoặc khôi phục đối với tài khoản…'
  }
  return props.target === 'SERVICE'
    ? 'Nhập biện pháp xử lý đối với dịch vụ…'
    : 'Nhập biện pháp xử lý đối với tài khoản…'
})

function resetInputs() {
  presetCode.value = ''
  detailNote.value = ''
  customText.value = ''
}

watch(
  [() => props.target, effectiveMode, () => props.resetKey],
  () => {
    resetInputs()
  },
)

watch(
  () => props.modelValue,
  (value) => {
    if (
      value === '' &&
      (presetCode.value || detailNote.value || customText.value)
    ) {
      resetInputs()
    }
  },
)

watch(
  composed,
  (val) => {
    if (val !== props.modelValue) {
      emit('update:modelValue', val)
    }
  },
  { immediate: true },
)

watch(
  incomplete,
  (val) => {
    emit('incomplete-change', val)
  },
  { immediate: true },
)
</script>

<template>
  <div class="rs-field" :class="{ 'rs-field--restore': isRestoreMode }">
    <div class="rs-label-row">
      <span>{{ fieldHeading }}{{ required ? ' *' : '' }}</span>
      <span
        class="rs-target-pill"
        :class="{ 'rs-target-pill--restore': isRestoreMode }"
      >
        {{ targetDisplayLabel(target) }}
      </span>
    </div>

    <select
      v-model="presetCode"
      class="admin-input"
      :required="required"
      :disabled="disabled"
      :aria-label="fieldHeading"
    >
      <option value="">{{ defaultOptionLabel }}</option>
      <option v-for="opt in options" :key="opt.code" :value="opt.code">
        {{ opt.label }}
      </option>
    </select>

    <small class="rs-hint">
      <template v-if="selectedOption">
        {{ selectedOption.description }}
      </template>
      <template v-else-if="isRestoreMode">
        {{
          target === 'SERVICE'
            ? 'Chọn hình thức mở khóa / khôi phục áp dụng cho dịch vụ sau khi chấp thuận kháng cáo' +
              (targetName ? ` (${targetName})` : '') +
              '.'
            : 'Chọn hình thức mở khóa / khôi phục áp dụng cho tài khoản sau khi chấp thuận kháng cáo' +
              (targetName ? ` (${targetName})` : '') +
              '.'
        }}
      </template>
      <template v-else>
        {{
          target === 'SERVICE'
            ? 'Chọn biện pháp áp dụng cho dịch vụ bị báo cáo' +
              (targetName ? ` (${targetName})` : '') +
              '.'
            : 'Chọn biện pháp áp dụng cho tài khoản bị báo cáo' +
              (targetName ? ` (${targetName})` : '') +
              '.'
        }}
      </template>
    </small>

    <textarea
      v-if="isOther"
      v-model="customText"
      class="admin-input"
      rows="2"
      maxlength="2000"
      :required="required || isOther"
      :disabled="disabled"
      :placeholder="customPlaceholder"
      :aria-label="
        isRestoreMode
          ? 'Nội dung hình thức mở khóa hoặc khôi phục khác'
          : 'Nội dung biện pháp xử lý khác'
      "
    />

    <input
      v-else-if="presetCode"
      v-model="detailNote"
      type="text"
      class="admin-input"
      maxlength="500"
      :disabled="disabled"
      :placeholder="notePlaceholder"
      :aria-label="
        isRestoreMode
          ? 'Ghi chú bổ sung hình thức khôi phục'
          : 'Ghi chú bổ sung biện pháp xử lý'
      "
    />
  </div>
</template>

<style scoped>
.rs-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
}
.rs-field--restore {
  padding: 10px;
  border-radius: 8px;
  border: 1px solid rgba(17, 105, 93, 0.28);
  background: var(--color-primary-subtle);
}
.rs-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.rs-target-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--color-primary-ink);
}
.rs-target-pill--restore {
  background: var(--bg-surface);
  border-color: rgba(17, 105, 93, 0.35);
}
.rs-hint {
  font-size: 11.5px;
  font-weight: 400;
  color: var(--text-muted);
  line-height: 1.45;
}
</style>
