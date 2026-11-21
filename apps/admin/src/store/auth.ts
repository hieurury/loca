/**
 * store/auth.ts — Admin Auth Store (Pinia)
 * Tách biệt hoàn toàn với apps/web: key localStorage riêng, kiểm tra role ADMIN.
 */
import { defineStore } from 'pinia'
import { ref, computed, watch, onScopeDispose } from 'vue'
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
  let authGeneration = 0
  let refreshing: Promise<boolean> | null = null
  let expiryTimer: ReturnType<typeof setTimeout> | undefined

  const isAuthenticated = computed(() => !!accessToken.value && !!user.value)
  const isAdmin = computed(() => isRoleAdmin(user.value?.role))

  /**
   * Khởi tạo trạng thái từ localStorage khi tải app
   */
  async function initAuth() {
    const savedAccess = localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)
    const savedRefresh = localStorage.getItem(ADMIN_REFRESH_TOKEN_KEY)
    if (savedAccess || savedRefresh) {
      const generation = authGeneration
      try {
        accessToken.value = savedAccess
        refreshToken.value = savedRefresh
        user.value = null
        if (!savedAccess) { await refreshTokens(); return }
        const freshUser = await adminAuthService.getMe(savedAccess)
        if (generation !== authGeneration) return
        if (!isRoleAdmin(freshUser.role)) {
          expireSession()
          return
        }
        user.value = freshUser
        localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(freshUser))
      } catch {
        if (generation === authGeneration) await refreshTokens()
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
  function refreshTokens(): Promise<boolean> {
    if (refreshing) return refreshing
    if (!refreshToken.value) {
      expireSession()
      return Promise.resolve(false)
    }
    const generation = authGeneration, token = refreshToken.value
    refreshing = (async () => {
      try {
        const res = await adminAuthService.refreshToken(token)
        if (generation !== authGeneration) return false
        if (!isRoleAdmin(res.user.role)) { expireSession(); return false }
        setAuthData(res.accessToken, res.refreshToken, res.user)
        return true
      } catch {
        if (generation === authGeneration) expireSession()
        return false
      }
    })().finally(() => { refreshing = null })
    return refreshing
  }

  /**
   * Đăng xuất
   */
  async function logout() {
    const token = refreshToken.value
    clearAuthData()
    if (token) await adminAuthService.logout(token)
  }

  function expireSession(expectedAccess?: string) {
    if (expectedAccess && accessToken.value !== expectedAccess) return
    clearAuthData()
    errorMessage.value = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  }

  function setAuthData(access: string, refresh: string, profile: AdminUserProfile) {
    authGeneration++
    accessToken.value = access
    refreshToken.value = refresh
    user.value = profile
    localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY, access)
    localStorage.setItem(ADMIN_REFRESH_TOKEN_KEY, refresh)
    localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(profile))
  }

  function clearAuthData() {
    authGeneration++
    clearTimeout(expiryTimer)
    accessToken.value = null
    refreshToken.value = null
    user.value = null
    errorMessage.value = null
    localStorage.removeItem(ADMIN_ACCESS_TOKEN_KEY)
    localStorage.removeItem(ADMIN_REFRESH_TOKEN_KEY)
    localStorage.removeItem(ADMIN_USER_KEY)
  }

  // Refresh at the token deadline even if the current screen makes no requests.
  watch([accessToken, user], () => {
    clearTimeout(expiryTimer)
    if (!isAuthenticated.value) return
    try {
      const payload = accessToken.value!.split('.')[1]!
      const expiresAt = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000
      if (!Number.isFinite(expiresAt)) return
      const schedule = () => {
        expiryTimer = setTimeout(() => {
          if (Date.now() < expiresAt) schedule()
          else void refreshTokens()
        }, Math.min(Math.max(0, expiresAt - Date.now()), 2_147_483_647))
      }
      schedule()
    } catch { /* The server still validates opaque or malformed tokens. */ }
  }, { flush: 'sync' })
  onScopeDispose(() => clearTimeout(expiryTimer))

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
    expireSession,
    logout,
  }
})
