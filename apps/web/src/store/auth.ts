import { mergeAuthProfile } from '../utils/auth-profile'
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  authApiService,
  type UserProfile,
  type LoginPayload,
  type RegisterPayload,
  type UpdateProfilePayload,
  type ChangePasswordPayload,
} from '../services/auth.service.js'
import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY } from '../services/api.js'

const USER_KEY = 'loca_user_profile'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<UserProfile | null>(null)
  const accessToken = ref<string | null>(null)
  const refreshToken = ref<string | null>(null)
  const isLoading = ref(false)
  const errorMessage = ref<string | null>(null)

  const isLoggingOut=ref(false)
  const isAuthenticated = computed(() => !!accessToken.value && !!user.value && !isLoggingOut.value)

  /**
   * Khởi tạo trạng thái xác thực từ localStorage khi tải ứng dụng
   */
  async function initAuth() {
    // Lắng nghe sự kiện refresh token từ api.ts để đồng bộ Pinia store tức thì
    if (typeof window !== 'undefined') {
      window.addEventListener('loca:token-refreshed', ((e: CustomEvent) => {
        if (e.detail?.accessToken) {
          accessToken.value = e.detail.accessToken
        }
        if (e.detail?.refreshToken) {
          refreshToken.value = e.detail.refreshToken
        }
        if (e.detail?.user) {
          user.value = mergeAuthProfile(user.value, e.detail.user)
        }
      }) as EventListener)

      window.addEventListener('storage',(event)=>{if(event.key===ACCESS_TOKEN_KEY && !event.newValue)clearAuthData()})
      window.addEventListener('loca:session-expired', (() => {
        accessToken.value = null
        refreshToken.value = null
        user.value = null
      }) as EventListener)
    }

    const savedAccess = localStorage.getItem(ACCESS_TOKEN_KEY)
    const savedRefresh = localStorage.getItem(REFRESH_TOKEN_KEY)
    const savedUser = localStorage.getItem(USER_KEY)

    if (savedAccess && savedUser) {
      try {
        accessToken.value = savedAccess
        refreshToken.value = savedRefresh
        user.value = JSON.parse(savedUser)

        // Kiểm tra tính hợp lệ của token chạy ngầm
        try {
          const freshUser = await authApiService.getMe(savedAccess)
          user.value = freshUser
          localStorage.setItem(USER_KEY, JSON.stringify(freshUser))
        } catch {
          // Nếu access token hết hạn, thử refresh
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
   * Đăng nhập người dùng
   */
  async function login(payload: LoginPayload) {
    isLoading.value = true
    errorMessage.value = null
    try {
      const res = await authApiService.login(payload)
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
   * Đăng ký người dùng mới
   */
  async function register(payload: RegisterPayload) {
    isLoading.value = true
    errorMessage.value = null
    try {
      const res = await authApiService.register(payload)
      if (res.user.status === 'ACTIVE') {
        await login({email:payload.email,password:payload.password})
      }
      return res
    } catch (err: any) {
      errorMessage.value = err.message || 'Đăng ký thất bại'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Xoay vòng Refresh Token
   */
  async function refreshTokens() {
    if (!refreshToken.value) {
      logout()
      return
    }

    try {
      const res = await authApiService.refreshToken(refreshToken.value)
      setAuthData(res.accessToken, res.refreshToken, res.user)
    } catch {
      logout()
    }
  }

  /**
   * Đăng xuất người dùng
   */
  async function logout() {
    isLoggingOut.value=true
    try{if(refreshToken.value)await authApiService.logout(refreshToken.value)}
    finally{clearAuthData();isLoggingOut.value=false}
  }

  function setAuthData(access: string, refresh: string, profile: UserProfile) {
    accessToken.value = access
    refreshToken.value = refresh
    user.value = mergeAuthProfile(user.value, profile)
    localStorage.setItem(ACCESS_TOKEN_KEY, access)
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh)
    localStorage.setItem(USER_KEY, JSON.stringify(user.value))
  }

  function clearAuthData() {
    accessToken.value = null
    refreshToken.value = null
    user.value = null
    errorMessage.value = null
    localStorage.removeItem(ACCESS_TOKEN_KEY)
    localStorage.removeItem(REFRESH_TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }

  async function refreshProfile() {
    if (!accessToken.value) return null
    try {
      const freshUser = await authApiService.getMe(accessToken.value)
      user.value = freshUser
      localStorage.setItem(USER_KEY, JSON.stringify(freshUser))
      return freshUser
    } catch (err) {
      console.error('Không thể làm mới profile:', err)
      return user.value
    }
  }

  async function updateProfile(payload: UpdateProfilePayload) {
    if (!accessToken.value) throw new Error('Chưa đăng nhập')
    isLoading.value = true
    try {
      const updated = await authApiService.updateProfile(payload, accessToken.value)
      user.value = mergeAuthProfile(user.value, updated)
      localStorage.setItem(USER_KEY, JSON.stringify(user.value))
      return updated
    } finally {
      isLoading.value = false
    }
  }

  async function changePassword(payload: ChangePasswordPayload) {
    if (!accessToken.value) throw new Error('Chưa đăng nhập')
    const result = await authApiService.changePassword(payload, accessToken.value)
    clearAuthData()
    return result
  }

  return {
    user,
    accessToken,
    refreshToken,
    isLoading,
    errorMessage,
    isAuthenticated,
    initAuth,
    login,
    register,
    refreshTokens,
    refreshProfile,
    updateProfile,
    changePassword,
    logout,
  }
})
