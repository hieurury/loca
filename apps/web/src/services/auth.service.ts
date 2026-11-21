/**
 * auth.service.ts — Danh sách các hàm gọi API Xác thực (Auth Domain)
 * Triển khai qua API Wrapper (api.ts) chuẩn hóa theo mô hình 3 lớp:
 * USER, USER_SECURITY, USER_PROFILE.
 */
import { api, ApiError, API_BASE_URL } from './api.js'

// ============================================================
// Types & Enums theo sơ đồ lớp
// ============================================================
export type UserRole = 'USER' | 'ADMIN' | string
export type UserStatus = 'ACTIVE' | 'LOCKED' | 'PENDING_VERIFICATION' | 'DEACTIVATED' | string
export type UserGender = 'MALE' | 'FEMALE'

export interface UserProfileDetails {
  userId: string
  fullName: string
  avatarUrl: string | null
  backgroundUrl: string | null
  gender: UserGender | null
  phone: string | null
  updatedAt: string
}

export interface UserServiceInfo {
  id: string
  name: string
  description?: string
  avatarUrl?: string
  backgroundUrl?: string
  coverImageUrl?: string
  phone?: string
  website?: string
  address?: string
  locationType?: 'FIXED' | 'MOBILE' | 'fixed' | 'mobile' | string
  serviceTypeSlug?: string
  serviceConfig?: Record<string, any>
  status?: 'AVAILABLE' | 'BUSY' | 'PAUSED' | 'OFFLINE' | string
  online?: boolean
  isActive?: boolean
  isTogglingStatus?: boolean
  pausedUntil?: string | null
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | string
  rejectionReason?: string
  suspensionReason?: string
  suspendedUntil?: string | null
  createdAt: string
  categoryName?: string
  categorySlug?: string
  hasPendingRevision?: boolean
  pendingProfileId?: string
}

export interface UserProfile {
  id: string
  email: string
  role: UserRole
  status: UserStatus
  emailVerifiedAt: string | null
  createdAt: string
  updatedAt: string
  profile?: UserProfileDetails | null
  // Thuộc tính tiện ích mở rộng (flatten) tương thích UI
  fullName: string
  avatarUrl: string | null
  backgroundUrl?: string | null
  phone: string | null
  gender?: UserGender | null
  phoneVerifiedAt?: string | null
  services?: UserServiceInfo[]
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: UserProfile
}

// ============================================================
// Payloads
// ============================================================
export interface RegisterPayload {
  email: string
  password: string
  fullName: string
  phone?: string
}

export interface LoginPayload {
  email: string
  password: string
  identifier?: string
  deviceInfo?: string
}

export interface UpdateProfilePayload {
  fullName?: string
  avatarUrl?: string
  backgroundUrl?: string
  gender?: UserGender
  phone?: string
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

export interface VerifyEmailPayload {
  email: string
  code: string
}

export interface ForgotPasswordPayload {
  email: string
}

export interface ResetPasswordPayload {
  email: string
  code: string
  newPassword: string
}

// ============================================================
// Danh sách các API Auth qua API Wrapper
// ============================================================
export const authApiService = {
  /**
   * 1. Đăng ký tài khoản người dùng mới (USER + USER_SECURITY + USER_PROFILE)
   */
  async register(
    payload: RegisterPayload,
  ): Promise<{ user: UserProfile; message?: string; verificationCode?: string }> {
    return api.post('/auth/register', payload, { skipAuth: true })
  },

  /**
   * 2. Đăng nhập bằng Email
   */
  async login(payload: LoginPayload): Promise<AuthResponse> {
    const email = (payload.email || payload.identifier || '').trim().toLowerCase()
    const res = await api.post<AuthResponse>(
      '/auth/login',
      {
        email,
        password: payload.password,
        deviceInfo: payload.deviceInfo,
      },
      { skipAuth: true },
    )
    if (res.accessToken) {
      api.setAccessToken(res.accessToken)
    }
    if (res.refreshToken) {
      api.setRefreshToken(res.refreshToken)
    }
    return res
  },

  /**
   * 3. Xoay vòng Refresh Token (Token Rotation)
   */
  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    const res = await api.post<AuthResponse>(
      '/auth/refresh',
      { refreshToken },
      { skipAuth: true },
    )
    if (res.accessToken) {
      api.setAccessToken(res.accessToken)
    }
    if (res.refreshToken) {
      api.setRefreshToken(res.refreshToken)
    }
    return res
  },

  /**
   * 4. Đăng xuất và thu hồi Refresh Token
   */
  async logout(refreshToken: string): Promise<{ success: boolean; message: string }> {
    try {
      const res = await api.post<{ success: boolean; message: string }>(
        '/auth/logout',
        { refreshToken },
        { skipAuth: true },
      )
      return res
    } finally {
      api.clearTokens()
    }
  },

  /**
   * 5. Lấy hồ sơ tài khoản hiện tại (Yêu cầu JWT Bearer)
   */
  async getMe(accessToken?: string): Promise<UserProfile> {
    return api.get<UserProfile>('/auth/me', accessToken ? { token: accessToken } : undefined)
  },

  /**
   * 6. Cập nhật hồ sơ người dùng (USER_PROFILE: full_name, avatar, background, gender, phone)
   */
  async updateProfile(
    payload: UpdateProfilePayload,
    accessToken?: string,
  ): Promise<UserProfile> {
    return api.patch<UserProfile>(
      '/auth/profile',
      payload,
      accessToken ? { token: accessToken } : undefined,
    )
  },

  /**
   * 7. Đổi mật khẩu tài khoản (USER_SECURITY: password_hash, password_changed_at)
   */
  async changePassword(
    payload: ChangePasswordPayload,
    accessToken?: string,
  ): Promise<{ success: boolean; message: string }> {
    return api.post<{ success: boolean; message: string }>(
      '/auth/change-password',
      payload,
      accessToken ? { token: accessToken } : undefined,
    )
  },

  /**
   * 8. Kích hoạt tài khoản người dùng bằng mã OTP email
   */
  async resendVerification(payload: ForgotPasswordPayload): Promise<{success:boolean;message:string}> {
    return api.post('/auth/resend-verification', payload, {skipAuth:true})
  },

  async verifyEmail(
    payload: VerifyEmailPayload,
  ): Promise<{ success: boolean; message: string }> {
    return api.post<{ success: boolean; message: string }>(
      '/auth/verify-email',
      payload,
      { skipAuth: true },
    )
  },

  /**
   * 9. Yêu cầu mã khôi phục mật khẩu qua Email
   */
  async forgotPassword(
    payload: ForgotPasswordPayload,
  ): Promise<{ success: boolean; message: string; code?: string }> {
    return api.post<{ success: boolean; message: string; code?: string }>(
      '/auth/forgot-password',
      payload,
      { skipAuth: true },
    )
  },

  /**
   * 10. Đặt lại mật khẩu mới với mã xác thực
   */
  async resetPassword(
    payload: ResetPasswordPayload,
  ): Promise<{ success: boolean; message: string }> {
    return api.post<{ success: boolean; message: string }>(
      '/auth/reset-password',
      payload,
      { skipAuth: true },
    )
  },
}

export { ApiError, API_BASE_URL }
