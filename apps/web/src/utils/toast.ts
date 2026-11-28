import { ref } from 'vue'

export type ToastKind = 'error' | 'success' | 'warning' | 'info'

export interface ToastItem {
  id: string
  type: ToastKind
  title: string
  message: string
  durationMs: number
  pulseKey: number
}

const MAX_TOASTS = 4
const DEFAULT_TITLES: Record<ToastKind, string> = {
  error: 'Cần kiểm tra lại',
  warning: 'Lưu ý',
  success: 'Thành công',
  info: 'Thông báo',
}

export const toasts = ref<ToastItem[]>([])
const timers = new Map<string, ReturnType<typeof setTimeout>>()

function scheduleDismiss(id: string, durationMs: number) {
  const existing = timers.get(id)
  if (existing) clearTimeout(existing)
  if (durationMs <= 0) return
  const timer = setTimeout(() => dismissToast(id), durationMs)
  timers.set(id, timer)
}

export function dismissToast(id: string) {
  const existing = timers.get(id)
  if (existing) {
    clearTimeout(existing)
    timers.delete(id)
  }
  toasts.value = toasts.value.filter(t => t.id !== id)
}

export function clearToasts() {
  for (const timer of timers.values()) clearTimeout(timer)
  timers.clear()
  toasts.value = []
}

/** Hiển thị thông báo toast nổi thu hút sự chú ý; tự nhấn lại nếu thông báo trùng đang mở. */
export function showToast(
  message: string,
  options: { type?: ToastKind; title?: string; durationMs?: number } = {},
) {
  const trimmed = String(message || '').trim()
  if (!trimmed) return ''
  const type = options.type ?? 'info'
  const title = options.title?.trim() || DEFAULT_TITLES[type]
  const durationMs = options.durationMs ?? (type === 'error' || type === 'warning' ? 5200 : 3800)

  const duplicate = toasts.value.find(item => item.type === type && item.message === trimmed)
  if (duplicate) {
    duplicate.pulseKey += 1
    duplicate.title = title
    scheduleDismiss(duplicate.id, durationMs)
    return duplicate.id
  }

  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const next: ToastItem = {
    id,
    type,
    title,
    message: trimmed,
    durationMs,
    pulseKey: 1,
  }
  const trimmedQueue = toasts.value.slice(-(MAX_TOASTS - 1))
  const removed = toasts.value.filter(t => !trimmedQueue.includes(t))
  for (const item of removed) {
    const timer = timers.get(item.id)
    if (timer) {
      clearTimeout(timer)
      timers.delete(item.id)
    }
  }
  toasts.value = [...trimmedQueue, next]
  scheduleDismiss(id, durationMs)
  return id
}

export function toastError(message: string, title?: string) {
  return showToast(message, { type: 'error', title })
}

export function toastWarning(message: string, title?: string) {
  return showToast(message, { type: 'warning', title })
}

export function toastSuccess(message: string, title?: string) {
  return showToast(message, { type: 'success', title })
}

export function toastInfo(message: string, title?: string) {
  return showToast(message, { type: 'info', title })
}
