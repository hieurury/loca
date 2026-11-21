/**
 * auth.service.ts — Auth API calls cho Admin
 * Dùng chung API backend /auth/* nhưng kiểm tra role ADMIN sau khi login.
 * Tách hoàn toàn khỏi apps/web auth service (token key, logic khác nhau).
 * Triển khai qua adminApi wrapper.
 */
import { adminApi, ApiError } from './api.js'

// ============================================================
// Types
// ============================================================
export type AdminUserRole = 'ADMIN' | 'USER' | 'admin' | 'customer' | 'provider'
export type AdminUserStatus = 'ACTIVE' | 'LOCKED' | 'PENDING_VERIFICATION' | 'DEACTIVATED' | 'active' | 'locked'

export interface AdminUserProfile {
  id: string
  email: string | null
  phone: string | null
  fullName: string
  avatarUrl: string | null
  backgroundUrl?: string | null
  gender?: string | null
  role: AdminUserRole
  status: AdminUserStatus
  emailVerifiedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminAuthResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: AdminUserProfile
}

export interface AdminLoginPayload {
  email?: string
  identifier?: string
  password: string
}

export interface AdminChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

export interface AdminUpdateProfilePayload {
  fullName?: string
  avatarUrl?: string
  backgroundUrl?: string
  gender?: 'MALE' | 'FEMALE'
  phone?: string
}

// ============================================================
// Auth Service
// ============================================================
export const adminAuthService = {
  async forgotPassword(email: string): Promise<{ message: string }> {
    return adminApi.post('/auth/forgot-password', { email }, { adminPrefix: false })
  },

  async resetPassword(email: string, code: string, newPassword: string): Promise<{ message: string }> {
    return adminApi.post('/auth/reset-password', { email, code, newPassword }, { adminPrefix: false })
  },

  /**
   * Đăng nhập — chỉ cho phép nếu user.role === 'ADMIN' hoặc 'admin'
   */
  async login(payload: AdminLoginPayload): Promise<AdminAuthResponse> {
    const email = (payload.email || payload.identifier || '').trim().toLowerCase()
    const data = await adminApi.post<AdminAuthResponse>(
      '/auth/login',
      {
        email,
        identifier: email,
        password: payload.password,
      },
      { adminPrefix: false },
    )

    const role = String(data.user?.role || '').toUpperCase()
    if (role !== 'ADMIN') {
      throw new ApiError(403, 'Tài khoản này không có quyền truy cập Admin Dashboard')
    }
    return data
  },

  /**
   * Lấy thông tin profile hiện tại (kiểm tra token còn hợp lệ không)
   */
  async getMe(accessToken?: string): Promise<AdminUserProfile> {
    return adminApi.get<AdminUserProfile>('/auth/me', { adminPrefix: false })
  },

  /**
   * Xoay vòng Refresh Token
   */
  async refreshToken(refreshToken: string): Promise<AdminAuthResponse> {
    return adminApi.post<AdminAuthResponse>(
      '/auth/refresh',
      { refreshToken },
      { adminPrefix: false },
    )
  },

  /**
   * Đổi mật khẩu quản trị viên
   */
  async changePassword(
    payload: AdminChangePasswordPayload,
  ): Promise<{ success: boolean; message: string }> {
    return adminApi.post<{ success: boolean; message: string }>(
      '/auth/change-password',
      payload,
      { adminPrefix: false },
    )
  },

  /**
   * Cập nhật thông tin hồ sơ cá nhân
   */
  async updateProfile(
    payload: AdminUpdateProfilePayload,
  ): Promise<AdminUserProfile> {
    return adminApi.patch<AdminUserProfile>(
      '/auth/profile',
      payload,
      { adminPrefix: false },
    )
  },

  /**
   * Đăng xuất
   */
  async logout(refreshToken: string): Promise<void> {
    try {
      await adminApi.post(
        '/auth/logout',
        { refreshToken },
        { adminPrefix: false },
      )
    } catch {
      // Bỏ qua lỗi mạng khi logout để xóa state cục bộ
    }
  },
}
