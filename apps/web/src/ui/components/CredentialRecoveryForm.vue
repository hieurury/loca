<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  Mail,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  RefreshCw,
} from 'lucide-vue-next'
import { authApiService } from '../../services/auth.service'
import { toastError, toastSuccess } from '../../utils/toast'

const props = withDefaults(
  defineProps<{
    mode: 'verify' | 'recover'
    initialEmail?: string
    initialNotice?: string
    autoRequested?: boolean
  }>(),
  {
    autoRequested: undefined,
  },
)

const emit = defineEmits<{
  done: [email: string]
  back: []
}>()

const email = ref(props.initialEmail ?? '')
const code = ref('')
const password = ref('')
const confirm = ref('')
const showNewPassword = ref(false)
const showConfirmPassword = ref(false)
const requested = ref(
  props.autoRequested !== undefined
    ? props.autoRequested
    : props.mode === 'verify' && Boolean(props.initialEmail?.trim()),
)
const busy = ref(false)
const error = ref('')
const invalidField = ref<'email' | 'code' | 'password' | 'confirm' | null>(null)
const notice = ref(props.initialNotice ?? '')

const stepNumber = computed(() => (requested.value ? 2 : 1))
const stepTitle = computed(() => {
  if (props.mode === 'verify') {
    return requested.value ? 'Bước 2/2 · Nhập mã xác thực email' : 'Bước 1/2 · Gửi mã xác thực tới email'
  }
  return requested.value ? 'Bước 2/2 · Nhập mã & đặt mật khẩu mới' : 'Bước 1/2 · Nhập email nhận mã khôi phục'
})

function setFormError(message: string, field: 'email' | 'code' | 'password' | 'confirm' | null = null) {
  error.value = message
  invalidField.value = field
  toastError(message)
}

function validEmail() {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) return true
  setFormError('Nhập địa chỉ email hợp lệ.', 'email')
  return false
}

function changeEmail() {
  requested.value = false
  code.value = ''
  password.value = ''
  confirm.value = ''
  error.value = ''
  invalidField.value = null
  notice.value = ''
}

async function send() {
  if (busy.value) return
  error.value = ''
  invalidField.value = null
  if (!validEmail()) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const result =
      props.mode === 'verify'
        ? await authApiService.resendVerification({ email: email.value.trim() })
        : await authApiService.forgotPassword({ email: email.value.trim() })
    requested.value = true
    code.value = ''
    notice.value = result.message
    toastSuccess(result.message)
  } catch (e) {
    setFormError(e instanceof Error ? e.message : 'Chưa gửi được mã. Vui lòng thử lại.')
  } finally {
    busy.value = false
  }
}

async function submit() {
  if (!requested.value) {
    await send()
    return
  }
  if (busy.value) return
  error.value = ''
  invalidField.value = null
  notice.value = ''
  if (!validEmail()) return
  if (!/^[0-9]{6}$/.test(code.value.trim())) {
    setFormError('Nhập mã gồm đúng 6 chữ số.', 'code')
    return
  }
  if (props.mode === 'recover' && password.value.length < 6) {
    setFormError('Mật khẩu cần ít nhất 6 ký tự.', 'password')
    return
  }
  if (props.mode === 'recover' && password.value !== confirm.value) {
    setFormError('Mật khẩu xác nhận không trùng khớp.', 'confirm')
    return
  }
  busy.value = true
  try {
    if (props.mode === 'verify') {
      await authApiService.verifyEmail({
        email: email.value.trim(),
        code: code.value.trim(),
      })
      toastSuccess('Email đã được xác thực thành công!')
    } else {
      await authApiService.resetPassword({
        email: email.value.trim(),
        code: code.value.trim(),
        newPassword: password.value,
      })
      toastSuccess('Đã đặt mật khẩu mới thành công!')
    }
    code.value = ''
    password.value = ''
    confirm.value = ''
    emit('done', email.value.trim())
  } catch (e) {
    setFormError(e instanceof Error ? e.message : 'Chưa xử lý được yêu cầu. Vui lòng thử lại.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form novalidate class="credential-form" @submit.prevent="submit">
    <!-- Thanh chỉ báo bước rõ ràng -->
    <div class="credential-stepper" aria-label="Tiến trình xác thực">
      <div class="credential-steps-bar">
        <span class="credential-step-dot is-active">1</span>
        <span class="credential-step-line" :class="{ 'is-active': stepNumber >= 2 }"></span>
        <span class="credential-step-dot" :class="{ 'is-active': stepNumber >= 2 }">2</span>
      </div>
      <div class="credential-step-meta">
        <strong class="credential-step-title">{{ stepTitle }}</strong>
        <p class="credential-desc">
          {{
            mode === 'verify'
              ? requested
                ? 'Nhập mã OTP gồm 6 chữ số đã gửi về hộp thư của bạn để kích hoạt tài khoản.'
                : 'Xác nhận địa chỉ email đăng ký để hệ thống gửi mã kích hoạt gồm 6 chữ số.'
              : requested
                ? 'Kiểm tra hộp thư đến hoặc thư rác để lấy mã 6 chữ số và tạo mật khẩu mới.'
                : 'Nhập địa chỉ email đã đăng ký tài khoản để nhận mã khôi phục mật khẩu.'
          }}
        </p>
      </div>
    </div>

    <!-- Thông báo lỗi / trạng thái -->
    <div v-if="error" class="credential-alert credential-error" role="alert">
      <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
      <span>{{ error }}</span>
    </div>
    <p v-if="notice" class="credential-alert credential-notice" role="status">
      <CheckCircle2 class="w-4 h-4 shrink-0 mt-0.5 text-(--color-primary)" />
      <span>{{ notice }}</span>
    </p>

    <!-- Bước 1 hoặc hiển thị email đang xác thực ở Bước 2 -->
    <div class="credential-field-group">
      <div class="credential-label-row">
        <label for="credential-email-input" class="credential-label">Email tài khoản</label>
        <button
          v-if="requested"
          type="button"
          class="credential-inline-link"
          :disabled="busy"
          @click="changeEmail"
        >Đổi email</button>
      </div>
      <div class="credential-input-wrap">
        <Mail class="credential-input-icon" />
        <input
          id="credential-email-input"
          v-model="email"
          type="email"
          placeholder="ten@email.com"
          autocomplete="email"
          maxlength="255"
          :readonly="requested"
          :disabled="busy"
          :aria-invalid="invalidField === 'email'"
          class="credential-input"
          :class="{ 'is-readonly': requested, 'is-invalid': invalidField === 'email' }"
          @input="invalidField === 'email' && (invalidField = null)"
        />
      </div>
    </div>

    <!-- Bước 2: Chỉ hiển thị sau khi đã gửi mã (requested = true) -->
    <template v-if="requested">
      <div class="credential-field-group">
        <div class="credential-label-row">
          <label for="credential-code-input" class="credential-label">Mã xác thực (6 chữ số)</label>
          <button
            type="button"
            class="credential-inline-link"
            :disabled="busy"
            @click="send"
          ><RefreshCw class="w-3.5 h-3.5" /><span>Gửi lại mã</span></button>
        </div>
        <div class="credential-input-wrap">
          <ShieldCheck class="credential-input-icon" />
          <input
            id="credential-code-input"
            v-model="code"
            inputmode="numeric"
            autocomplete="one-time-code"
            pattern="[0-9]{6}"
            maxlength="6"
            placeholder="Nhập 6 chữ số (VD: 123456)"
            :disabled="busy"
            :aria-invalid="invalidField === 'code'"
            class="credential-input credential-otp-input"
            :class="{ 'is-invalid': invalidField === 'code' }"
            @input="invalidField === 'code' && (invalidField = null)"
          />
        </div>
        <p class="credential-hint">
          {{
            mode === 'verify'
              ? 'Mã có hiệu lực 24 giờ. Gửi lại mã sẽ thay thế mã cũ.'
              : 'Mã có hiệu lực 15 phút. Gửi lại mã sẽ thay thế mã cũ.'
          }}
        </p>
      </div>

      <template v-if="mode === 'recover'">
        <div class="credential-field-group">
          <label for="credential-new-password" class="credential-label">Mật khẩu mới</label>
          <div class="credential-input-wrap">
            <Lock class="credential-input-icon" />
            <input
              id="credential-new-password"
              v-model="password"
              :type="showNewPassword ? 'text' : 'password'"
              minlength="6"
              placeholder="Tối thiểu 6 ký tự"
              autocomplete="new-password"
              :disabled="busy"
              :aria-invalid="invalidField === 'password'"
              class="credential-input has-trailing"
              :class="{ 'is-invalid': invalidField === 'password' }"
              @input="invalidField === 'password' && (invalidField = null)"
            />
            <button
              type="button"
              class="credential-eye-btn"
              :aria-label="showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'"
              @click="showNewPassword = !showNewPassword"
            >
              <EyeOff v-if="showNewPassword" class="w-4 h-4" />
              <Eye v-else class="w-4 h-4" />
            </button>
          </div>
        </div>

        <div class="credential-field-group">
          <label for="credential-confirm-password" class="credential-label">Xác nhận mật khẩu mới</label>
          <div class="credential-input-wrap">
            <Lock class="credential-input-icon" />
            <input
              id="credential-confirm-password"
              v-model="confirm"
              :type="showConfirmPassword ? 'text' : 'password'"
              minlength="6"
              placeholder="Nhập lại mật khẩu mới"
              autocomplete="new-password"
              :disabled="busy"
              :aria-invalid="invalidField === 'confirm'"
              class="credential-input has-trailing"
              :class="{ 'is-invalid': invalidField === 'confirm' }"
              @input="invalidField === 'confirm' && (invalidField = null)"
            />
            <button
              type="button"
              class="credential-eye-btn"
              :aria-label="showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'"
              @click="showConfirmPassword = !showConfirmPassword"
            >
              <EyeOff v-if="showConfirmPassword" class="w-4 h-4" />
              <Eye v-else class="w-4 h-4" />
            </button>
          </div>
        </div>
      </template>
    </template>

    <!-- Cụm nút hành động chính / phụ -->
    <div class="credential-actions">
      <button class="credential-submit" type="submit" :disabled="busy">
        <Loader2 v-if="busy" class="w-4 h-4 animate-spin" />
        <span>
          {{
            busy
              ? 'Đang xử lý…'
              : mode === 'verify'
                ? requested
                  ? 'Xác thực email'
                  : 'Gửi mã xác thực'
                : requested
                  ? 'Đặt mật khẩu mới'
                  : 'Gửi mã khôi phục'
          }}
        </span>
      </button>

      <button type="button" class="credential-back-btn" :disabled="busy" @click="emit('back')">
        <ArrowLeft class="w-4 h-4" />
        <span>Quay lại đăng nhập</span>
      </button>
    </div>
  </form>
</template>

<style scoped>
.credential-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.credential-stepper {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border-radius: var(--radius-sm, 8px);
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
}

.credential-steps-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.credential-step-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: var(--bg-surface);
  color: var(--text-muted);
  border: 1px solid var(--border-hover);
  transition: all 0.2s ease;
}

.credential-step-dot.is-active {
  background: var(--color-primary);
  color: #ffffff;
  border-color: var(--color-primary);
}

.credential-step-line {
  flex: 1;
  height: 2px;
  background: var(--border-hover);
  border-radius: 2px;
  transition: background-color 0.2s ease;
}

.credential-step-line.is-active {
  background: var(--color-primary);
}

.credential-step-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.credential-step-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-main);
}

.credential-desc {
  margin: 0;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.5;
}

.credential-alert {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--radius-sm, 8px);
  font-size: 13.5px;
  line-height: 1.5;
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}

.credential-error {
  border-left: 4px solid var(--color-accent, #b42318);
  color: var(--color-error, #b42318);
}

.credential-notice {
  border-left: 4px solid var(--color-primary);
}

.credential-field-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.credential-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.credential-label {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-main);
}

.credential-inline-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 6px;
  min-height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--color-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.credential-inline-link:hover:not(:disabled) {
  background: var(--bg-surface-subtle);
  text-decoration: underline;
}

.credential-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.credential-input-icon {
  position: absolute;
  left: 12px;
  width: 16px;
  height: 16px;
  color: var(--text-muted);
  pointer-events: none;
}

.credential-input {
  width: 100%;
  min-height: 48px;
  padding: 12px 14px 12px 38px;
  border: 1px solid var(--border-hover);
  border-radius: var(--radius-sm, 8px);
  background: var(--bg-app);
  color: var(--text-main);
  font-size: 15px;
  line-height: 22px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.credential-input.has-trailing {
  padding-right: 44px;
}

.credential-input.is-readonly {
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}

.credential-otp-input {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.08em;
  font-weight: 600;
}

.credential-input:hover:not(:disabled):not(.is-readonly) {
  border-color: var(--text-muted);
}

.credential-input:focus {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
  border-color: var(--color-primary);
}

.credential-eye-btn {
  position: absolute;
  right: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.credential-eye-btn:hover {
  color: var(--text-main);
}

.credential-hint {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.45;
}

.credential-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 4px;
}

.credential-submit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  padding: 12px 16px;
  border: 0;
  border-radius: var(--radius-sm, 8px);
  background: var(--color-primary);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.credential-submit:hover:not(:disabled) {
  background: var(--color-primary-hover);
}

.credential-back-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 44px;
  padding: 10px 16px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm, 8px);
  background: var(--bg-surface);
  color: var(--text-main);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.credential-back-btn:hover:not(:disabled) {
  background: var(--bg-surface-subtle);
  border-color: var(--border-hover);
}

.credential-form :focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}

.credential-form button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.credential-input.is-invalid,
.credential-input[aria-invalid='true'] {
  border-color: #ef4444;
  background: color-mix(in srgb, #ef4444 4%, var(--bg-app));
}
</style>
