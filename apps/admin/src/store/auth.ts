/**
 * store/auth.ts — Admin Auth Store (Pinia)
 * Tách biệt hoàn toàn với apps/web: key localStorage riêng, kiểm tra role ADMIN.
 */
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  adminAuthService,
  type AdminUserProfile,
  type AdminLoginPayload,
} from '../services/auth.service.js'
import { ADMIN_ACCESS_TOKEN_KEY } from '../services/api.js'

const ADMIN_REFRESH_TOKEN_KEY = 'loca_admin_refresh_token'
const ADMIN_USER_KEY = 'loca_admin_user_profile'

function isRoleAdmin(role?: string | null): boolean {
  if (!role) return false
  return role.toUpperCase() === 'ADMIN'
}

export const useAdminAuthStore = defineStore('adminAuth', () => {
  const user = ref<AdminUserProfile | null>(null)
  const accessToken = ref<string | null>(null)
  const refreshToken = ref<string | null>(null)
  const isLoading = ref(false)
  const errorMessage = ref<string | null>(null)

  const isAuthenticated = computed(() => !!accessToken.value && !!user.value)
  const isAdmin = computed(() => isRoleAdmin(user.value?.role))

  /**
   * Khởi tạo trạng thái từ localStorage khi tải app
   */
  async function initAuth() {
    const savedAccess = localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)
    const savedRefresh = localStorage.getItem(ADMIN_REFRESH_TOKEN_KEY)
    const savedUser = localStorage.getItem(ADMIN_USER_KEY)

    if (savedAccess && savedUser) {
      try {
        accessToken.value = savedAccess
        refreshToken.value = savedRefresh
        user.value = JSON.parse(savedUser)

        // Kiểm tra token hợp lệ ngầm
        try {
          const freshUser = await adminAuthService.getMe(savedAccess)
          if (!isRoleAdmin(freshUser.role)) {
            logout()
            return
          }
          user.value = freshUser
          localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(freshUser))
        } catch {
          if (savedRefresh) {
            await refreshTokens()
          } else {
            logout()
          }
        }
      } catch {
        logout()
      }
    }
  }

  /**
   * Đăng nhập Admin — chỉ chấp nhận role=ADMIN
   */
  async function login(payload: AdminLoginPayload) {
    isLoading.value = true
    errorMessage.value = null
    try {
      const res = await adminAuthService.login(payload)
      setAuthData(res.accessToken, res.refreshToken, res.user)
      return res
    } catch (err: any) {
      errorMessage.value = err.message || 'Đăng nhập thất bại'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Refresh token
   */
  async function refreshTokens() {
    if (!refreshToken.value) {
      logout()
      return
    }
    try {
      const res = await adminAuthService.refreshToken(refreshToken.value)
      if (!isRoleAdmin(res.user.role)) {
        logout()
        return
      }
      setAuthData(res.accessToken, res.refreshToken, res.user)
    } catch {
      logout()
    }
  }

  /**
   * Đăng xuất
   */
  async function logout() {
    if (refreshToken.value) {
      await adminAuthService.logout(refreshToken.value)
    }
    clearAuthData()
  }

  function setAuthData(access: string, refresh: string, profile: AdminUserProfile) {
    accessToken.value = access
    refreshToken.value = refresh
    user.value = profile
    localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY, access)
    localStorage.setItem(ADMIN_REFRESH_TOKEN_KEY, refresh)
    localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(profile))
  }

  function clearAuthData() {
    accessToken.value = null
    refreshToken.value = null
    user.value = null
    errorMessage.value = null
    localStorage.removeItem(ADMIN_ACCESS_TOKEN_KEY)
    localStorage.removeItem(ADMIN_REFRESH_TOKEN_KEY)
    localStorage.removeItem(ADMIN_USER_KEY)
  }

  return {
    user,
    accessToken,
    refreshToken,
    isLoading,
    errorMessage,
    isAuthenticated,
    isAdmin,
    initAuth,
    login,
    refreshTokens,
    logout,
  }
})
