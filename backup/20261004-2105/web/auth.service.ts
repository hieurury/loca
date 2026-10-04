export interface UserServiceInfo {
  id: string
  name: string
  description?: string
  avatarUrl?: string
  coverImageUrl?: string
  phone?: string
  website?: string
  address?: string
  locationType: 'FIXED' | 'MOBILE' | 'fixed' | 'mobile'
  serviceTypeSlug?: string
  serviceConfig?: Record<string, any>
  status: 'AVAILABLE' | 'BUSY' | 'PAUSED' | 'OFFLINE' | string
  pausedUntil?: string | null
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | string
  rejectionReason?: string
  suspensionReason?: string
  suspendedUntil?: string | null
  createdAt: string
  categoryName?: string
  categorySlug?: string
}

export interface UserProfile {
  id: string
  email: string | null
  phone: string | null
  fullName: string
  avatarUrl: string | null
  role: 'USER' | 'ADMIN' | string
  status: 'ACTIVE' | 'LOCKED' | 'PENDING_VERIFICATION' | 'DEACTIVATED' | string
  emailVerifiedAt: string | null
  phoneVerifiedAt: string | null
  createdAt: string
  updatedAt: string
  services?: UserServiceInfo[]
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: UserProfile
}

export interface RegisterPayload {
  email: string
  phone?: string
  password: string
  fullName: string
}

export interface LoginPayload {
  identifier: string
  password: string
  deviceInfo?: string
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

export const authApiService = {
  async register(payload: RegisterPayload): Promise<{ user: UserProfile; verificationCode?: string }> {
    const res = await fetch(`${API_BASE_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.message || 'Đăng ký không thành công')
    }
    return data
  },

  async login(payload: LoginPayload): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.message || 'Đăng nhập không thành công')
    }
    return data
  },

  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.message || 'Phiên đăng nhập đã hết hạn')
    }
    return data
  },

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

  async getMe(accessToken: string): Promise<UserProfile> {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(data.message || 'Không thể lấy thông tin người dùng')
    }
    return data
  },
}
