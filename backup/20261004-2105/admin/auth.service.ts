/**
 * auth.service.ts — Auth API calls cho Admin
 * Dùng chung API backend /auth/* nhưng kiểm tra role=admin sau khi login.
 * Tách hoàn toàn khỏi apps/web auth service (token key, logic khác nhau).
 */
import { adminApi, API_BASE_URL, ApiError } from './api.js'

// ============================================================
// Types
// ============================================================
export interface AdminUserProfile {
  id: string
  email: string | null
  phone: string | null
  fullName: string
  avatarUrl: string | null
  role: 'customer' | 'provider' | 'admin'
  status: 'active' | 'locked' | 'pending_verification'
  emailVerifiedAt: string | null
  phoneVerifiedAt: string | null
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
  identifier: string
  password: string
}

// ============================================================
// Auth Service
// ============================================================
export const adminAuthService = {
  /**
   * Đăng nhập — chỉ cho phép nếu user.role === 'admin'
   */
  async login(payload: AdminLoginPayload): Promise<AdminAuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: payload.identifier,
        password: payload.password,
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new ApiError(res.status, data.message || 'Đăng nhập không thành công', data)
    }
    const typedData = data as AdminAuthResponse
    if (typedData.user?.role !== 'admin') {
      throw new ApiError(403, 'Tài khoản này không có quyền truy cập Admin Dashboard')
    }
    return typedData
  },

  /**
   * Lấy thông tin profile hiện tại (kiểm tra token còn hợp lệ không)
   */
  async getMe(accessToken: string): Promise<AdminUserProfile> {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const data = await res.json()
    if (!res.ok) {
      throw new ApiError(res.status, data.message || 'Không thể lấy thông tin người dùng', data)
    }
    return data as AdminUserProfile
  },

  /**
   * Refresh token
   */
  async refreshToken(refreshToken: string): Promise<AdminAuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })
    const data = await res.json()
    if (!res.ok) {
      throw new ApiError(res.status, data.message || 'Phiên đăng nhập đã hết hạn', data)
    }
    return data as AdminAuthResponse
  },

  /**
   * Đăng xuất
   */
  async logout(refreshToken: string): Promise<void> {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
    } catch {
      // Bỏ qua lỗi mạng khi logout để xóa state cục bộ
    }
  },
}
