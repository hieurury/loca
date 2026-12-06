<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Crosshair,
  Loader2,
  LocateFixed,
  MapPin,
  Radio,
  Send,
  Tag,
} from 'lucide-vue-next'
import { api } from '../../services/api.js'
import type { AiPublicRequestDraft } from '../../services/ai.service.js'
import { useAuthStore } from '../../store/auth.js'
import { toastError, toastInfo, toastSuccess } from '../../utils/toast.js'

const props = defineProps<{
  draft: AiPublicRequestDraft
  userLocation?: [number, number] | null
}>()

const emit = defineEmits<{
  (e: 'open-login'): void
  (e: 'open-requests-hub'): void
  (e: 'preview-location', point: { lat: number; lng: number }): void
  (
    e: 'pick-location',
    onPicked: (point: { lat: number; lng: number }, label?: string | null) => void,
  ): void
}>()

const authStore = useAuthStore()

const requirement = ref(props.draft.requirement)
const pickup = ref<{ lat: number; lng: number }>({
  lat: props.draft.pickup.lat,
  lng: props.draft.pickup.lng,
})
const pickupLabel = ref<string>(
  props.draft.pickupLabel || 'Vị trí hiện tại của bạn',
)
const durationSeconds = ref<number>(
  props.draft.durationSeconds === 300 ||
    props.draft.durationSeconds === 600 ||
    props.draft.durationSeconds === 900
    ? props.draft.durationSeconds
    : 600,
)
const submitting = ref(false)
const submittedRequestId = ref<string | null>(null)
const submitError = ref('')
let activeIdempotencyKey = ''
let lastPayloadFingerprint = ''

function createIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `ai_pub_${crypto.randomUUID()}`
    : `ai_pub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

const DURATION_OPTIONS = [
  { value: 300, label: '5 phút' },
  { value: 600, label: '10 phút' },
  { value: 900, label: '15 phút' },
]

const hasCustomPickup = computed(() => {
  if (!props.userLocation) return false
  return (
    Math.abs(pickup.value.lat - props.userLocation[1]) > 0.0002 ||
    Math.abs(pickup.value.lng - props.userLocation[0]) > 0.0002
  )
})

function handlePreviewLocation() {
  emit('preview-location', { ...pickup.value })
  toastInfo('Đã di chuyển bản đồ đến vị trí yêu cầu.')
}

function handlePickOnMap() {
  toastInfo('Nhấn vào một điểm bất kỳ trên bản đồ để chọn lại vị trí.')
  emit('pick-location', (pt, label) => {
    pickup.value = { lat: pt.lat, lng: pt.lng }
    pickupLabel.value = label?.trim() || 'Vị trí đã chọn trên bản đồ'
    toastSuccess('Đã cập nhật vị trí yêu cầu trên bản đồ.')
  })
}

function handleResetToUserLocation() {
  if (!props.userLocation) {
    toastError('Chưa có vị trí hiện tại của thiết bị.')
    return
  }
  pickup.value = { lat: props.userLocation[1], lng: props.userLocation[0] }
  pickupLabel.value = 'Vị trí hiện tại của bạn'
  emit('preview-location', { ...pickup.value })
  toastInfo('Đã đặt lại về vị trí hiện tại của bạn.')
}

function selectDuration(val: number, label: string) {
  durationSeconds.value = val
  toastInfo(`Đã đặt thời hạn chờ đề nghị: ${label}.`)
}

async function confirmAndSend() {
  if (!authStore.isAuthenticated) {
    toastInfo('Vui lòng đăng nhập để phát yêu cầu công khai.')
    emit('open-login')
    return
  }
  const text = requirement.value.trim()
  if (!text) {
    submitError.value = 'Vui lòng nhập ngắn gọn tình huống cần hỗ trợ.'
    toastError(submitError.value)
    return
  }
  submitting.value = true
  submitError.value = ''
  const payload = {
    type: 'create',
    categoryId: props.draft.categoryId,
    pickup: {
      lat: pickup.value.lat,
      lng: pickup.value.lng,
    },
    durationSeconds: durationSeconds.value,
    requirement: text,
  }
  const fingerprint = JSON.stringify(payload)
  if (!activeIdempotencyKey || fingerprint !== lastPayloadFingerprint) {
    activeIdempotencyKey = createIdempotencyKey()
    lastPayloadFingerprint = fingerprint
  }
  try {
    const res = await api.post<{ id?: string }>(
      '/connections/commands',
      { command: payload },
      { headers: { 'Idempotency-Key': activeIdempotencyKey } },
    )
    submittedRequestId.value = res?.id ?? 'created'
    toastSuccess('Đã phát yêu cầu công khai. Đang chờ đơn vị phù hợp gửi đề nghị.')
  } catch (err: any) {
    const msg =
      err?.message ||
      'Chưa thể gửi yêu cầu công khai lúc này. Vui lòng thử lại.'
    submitError.value = msg
    toastError(msg)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <article class="ai-pubreq-card" aria-label="Bản nháp yêu cầu công khai">
    <header class="ai-pubreq-head">
      <div class="ai-pubreq-title-row">
        <span class="ai-pubreq-title">
          <Radio :size="15" aria-hidden="true" />
          <strong>Yêu cầu công khai nhanh</strong>
        </span>
        <span class="ai-pubreq-cat">
          <Tag :size="10" aria-hidden="true" />
          {{ draft.categoryName }}
        </span>
      </div>
      <p class="ai-pubreq-sub">
        Kiểm tra nhanh vị trí, nội dung rồi bấm xác nhận để phát yêu cầu đến các đơn vị gần bạn.
      </p>
    </header>

    <div v-if="submittedRequestId" class="ai-pubreq-sent" role="status">
      <CheckCircle2 :size="18" aria-hidden="true" />
      <div class="ai-pubreq-sent-body">
        <strong>Đã phát yêu cầu công khai thành công</strong>
        <small>Các đơn vị phù hợp quanh khu vực sẽ nhận được thông báo và gửi đề nghị hỗ trợ.</small>
      </div>
      <button
        type="button"
        class="ai-pubreq-btn is-primary"
        @click="emit('open-requests-hub')"
      >
        Theo dõi yêu cầu
      </button>
    </div>

    <div v-else class="ai-pubreq-body">
      <div class="ai-pubreq-loc-box">
        <button
          type="button"
          class="ai-pubreq-meta"
          title="Bấm để xem vị trí này trên bản đồ"
          @click="handlePreviewLocation"
        >
          <MapPin :size="14" aria-hidden="true" />
          <span class="ai-pubreq-loc-text">
            <strong>{{ pickupLabel }}</strong>
            <small>{{ pickup.lat.toFixed(5) }}, {{ pickup.lng.toFixed(5) }}</small>
          </span>
        </button>
        <div class="ai-pubreq-loc-actions">
          <button
            type="button"
            class="ai-pubreq-loc-btn"
            :disabled="submitting"
            @click="handlePickOnMap"
          >
            <Crosshair :size="12" aria-hidden="true" />
            <span>Chọn lại trên bản đồ</span>
          </button>
          <button
            v-if="hasCustomPickup"
            type="button"
            class="ai-pubreq-loc-btn"
            :disabled="submitting"
            @click="handleResetToUserLocation"
          >
            <LocateFixed :size="12" aria-hidden="true" />
            <span>Vị trí của tôi</span>
          </button>
        </div>
      </div>

      <label class="ai-pubreq-field">
        <span>Nội dung yêu cầu gửi tới đơn vị hỗ trợ</span>
        <textarea
          v-model="requirement"
          rows="2"
          maxlength="500"
          :disabled="submitting"
          placeholder="Mô tả ngắn sự cố, loại xe hoặc thiết bị cần hỗ trợ..."
        />
      </label>

      <div class="ai-pubreq-duration">
        <span class="ai-pubreq-dur-label">
          <Clock :size="12" aria-hidden="true" />
          Thời hạn chờ đề nghị:
        </span>
        <div class="ai-pubreq-dur-pills" role="group" aria-label="Thời hạn chờ">
          <button
            v-for="opt in DURATION_OPTIONS"
            :key="opt.value"
            type="button"
            class="ai-pubreq-dur-pill"
            :class="{ active: durationSeconds === opt.value }"
            :disabled="submitting"
            @click="selectDuration(opt.value, opt.label)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <p v-if="submitError" class="ai-pubreq-err" role="alert">
        <AlertCircle :size="13" aria-hidden="true" />
        <span>{{ submitError }}</span>
      </p>

      <div class="ai-pubreq-actions">
        <button
          type="button"
          class="ai-pubreq-btn is-primary"
          :disabled="submitting"
          @click="confirmAndSend"
        >
          <Loader2 v-if="submitting" :size="14" class="ai-pubreq-spin" />
          <Send v-else :size="14" />
          <span>
            {{
              !authStore.isAuthenticated
                ? 'Đăng nhập để gửi yêu cầu'
                : submitting
                  ? 'Đang phát yêu cầu...'
                  : 'Xác nhận gửi yêu cầu công khai'
            }}
          </span>
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.ai-pubreq-card {
  margin-top: 10px;
  border-radius: 12px;
  border: 1px solid rgba(15, 118, 110, 0.3);
  background: var(--bg-surface, #ffffff);
  overflow: hidden;
}
.ai-pubreq-head {
  padding: 10px 12px;
  background: rgba(15, 118, 110, 0.06);
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
}
.ai-pubreq-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.ai-pubreq-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  color: var(--text-main, #0f172a);
}
.ai-pubreq-cat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(15, 118, 110, 0.1);
  border: 1px solid rgba(15, 118, 110, 0.24);
  color: #0f766e;
}
.ai-pubreq-sub {
  margin: 5px 0 0;
  font-size: 12px;
  color: var(--text-muted, #475569);
  line-height: 1.4;
}
.ai-pubreq-body {
  padding: 11px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ai-pubreq-loc-box {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, #e2e8f0);
  background: var(--bg-surface-subtle, #f8fafc);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.ai-pubreq-meta {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  border: 0;
  background: transparent;
  padding: 0;
  text-align: left;
  color: var(--text-main, #0f172a);
  cursor: pointer;
}
.ai-pubreq-meta:hover {
  color: #0f766e;
}
.ai-pubreq-meta svg {
  flex: none;
  margin-top: 2px;
  color: #0f766e;
}
.ai-pubreq-loc-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.ai-pubreq-loc-text strong {
  font-size: 12.3px;
  font-weight: 600;
}
.ai-pubreq-loc-text small {
  font-size: 11px;
  color: var(--text-muted, #64748b);
  font-variant-numeric: tabular-nums;
}
.ai-pubreq-loc-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ai-pubreq-loc-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle, #cbd5e1);
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
}
.ai-pubreq-loc-btn:hover:not(:disabled) {
  border-color: #0f766e;
  color: #0f766e;
}
.ai-pubreq-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ai-pubreq-field span {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-main, #0f172a);
}
.ai-pubreq-field textarea {
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, #cbd5e1);
  background: var(--bg-surface-subtle, #f8fafc);
  color: var(--text-main, #0f172a);
  font-size: 12.8px;
  line-height: 1.45;
  resize: vertical;
  outline: none;
}
.ai-pubreq-field textarea:focus {
  border-color: #0f766e;
}
.ai-pubreq-duration {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.ai-pubreq-dur-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--text-muted, #475569);
}
.ai-pubreq-dur-pills {
  display: inline-flex;
  gap: 5px;
}
.ai-pubreq-dur-pill {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle, #cbd5e1);
  background: transparent;
  color: var(--text-muted, #475569);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.ai-pubreq-dur-pill.active {
  background: #0f766e;
  border-color: #0f766e;
  color: #ffffff;
}
.ai-pubreq-err {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #b91c1c;
}
.ai-pubreq-actions {
  display: flex;
  justify-content: flex-end;
}
.ai-pubreq-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 13px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, #cbd5e1);
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.ai-pubreq-btn.is-primary {
  background: #0f766e;
  border-color: #0f766e;
  color: #ffffff;
}
.ai-pubreq-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.ai-pubreq-sent {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #ecfdf5;
  color: #065f46;
}
.ai-pubreq-sent-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ai-pubreq-sent-body strong {
  font-size: 13px;
}
.ai-pubreq-sent-body small {
  font-size: 12px;
}
.ai-pubreq-spin {
  animation: ai-pubreq-spin 0.9s linear infinite;
}
@keyframes ai-pubreq-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
