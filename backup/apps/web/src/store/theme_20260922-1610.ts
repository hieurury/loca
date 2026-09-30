import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'loca_theme_mode'

export const useThemeStore = defineStore('theme', () => {
  const currentTheme = ref<ThemeMode>('light')

  const isDark = computed(() => currentTheme.value === 'dark')

  /**
   * Đồng bộ class và thuộc tính trên thẻ <html>
   */
  function applyTheme(mode: ThemeMode) {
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
   * Đặt chế độ theme cụ thể
   */
  function setTheme(mode: ThemeMode) {
    currentTheme.value = mode
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode)
    } catch {
      // Bỏ qua nếu môi trường không cho phép truy cập localStorage
    }
    applyTheme(mode)
  }

  /**
   * Chuyển đổi qua lại giữa Sáng và Tối
   */
  function toggleTheme() {
    const nextMode: ThemeMode = currentTheme.value === 'dark' ? 'light' : 'dark'
    setTheme(nextMode)
  }

  /**
   * Khởi tạo theme từ bộ nhớ cục bộ hoặc tuỳ chọn hệ thống
   */
  function initTheme() {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null
      if (savedTheme === 'light' || savedTheme === 'dark') {
        currentTheme.value = savedTheme
      } else {
        // Mặc định ưu tiên theme sáng theo yêu cầu của dự án
        currentTheme.value = 'light'
      }
    } catch {
      currentTheme.value = 'light'
    }
    applyTheme(currentTheme.value)
  }

  return {
    currentTheme,
    isDark,
    setTheme,
    toggleTheme,
    initTheme,
  }
})
