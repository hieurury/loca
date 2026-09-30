import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'loca_theme_mode'

export const useThemeStore = defineStore('theme', () => {
  const currentTheme = ref<ThemeMode>('light')
  let isMediaListenerAttached = false

  const isDark = computed(() => currentTheme.value === 'dark')

  /**
   * Lấy chế độ theme của hệ điều hành / trình duyệt
   */
  function getSystemTheme(): ThemeMode {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return 'light'
  }

  /**
   * Đồng bộ class và thuộc tính trên thẻ <html>
   */
  function applyTheme(mode: ThemeMode) {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (mode === 'dark') {
      root.classList.add('dark')
      root.setAttribute('data-theme', 'dark')
    } else {
      root.classList.remove('dark')
      root.setAttribute('data-theme', 'light')
    }
  }

  /**
   * Đặt chế độ theme cụ thể (có tùy chọn lưu vào localStorage)
   */
  function setTheme(mode: ThemeMode, persist = true) {
    currentTheme.value = mode
    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, mode)
      } catch {
        // Bỏ qua nếu môi trường không cho phép truy cập localStorage
      }
    }
    applyTheme(mode)
  }

  /**
   * Chuyển đổi qua lại giữa Sáng và Tối (người dùng chủ động toggle)
   */
  function toggleTheme() {
    const nextMode: ThemeMode = currentTheme.value === 'dark' ? 'light' : 'dark'
    setTheme(nextMode, true)
  }

  /**
   * Khởi tạo theme: ưu tiên localStorage, nếu chưa có thì lấy theo Theme của hệ thống (OS)
   * và lắng nghe thay đổi thời gian thực từ hệ thống
   */
  function initTheme() {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null
      if (savedTheme === 'light' || savedTheme === 'dark') {
        currentTheme.value = savedTheme
      } else {
        // Tự động nhận diện theme hệ thống nếu chưa có lưu trữ
        currentTheme.value = getSystemTheme()
      }
    } catch {
      currentTheme.value = getSystemTheme()
    }

    applyTheme(currentTheme.value)

    // Lắng nghe thay đổi theme từ hệ điều hành nếu chưa đăng ký
    if (typeof window !== 'undefined' && window.matchMedia && !isMediaListenerAttached) {
      isMediaListenerAttached = true
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      const handler = (e: MediaQueryListEvent) => {
        // Nếu người dùng chưa ghim theme trong localStorage, tự động chuyển theo hệ thống
        const savedTheme = localStorage.getItem(THEME_STORAGE_KEY)
        if (!savedTheme) {
          const sysTheme: ThemeMode = e.matches ? 'dark' : 'light'
          setTheme(sysTheme, false)
        }
      }

      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', handler)
      } else if ((mediaQuery as any).addListener) {
        ;(mediaQuery as any).addListener(handler)
      }
    }
  }

  return {
    currentTheme,
    isDark,
    getSystemTheme,
    setTheme,
    toggleTheme,
    initTheme,
  }
})
