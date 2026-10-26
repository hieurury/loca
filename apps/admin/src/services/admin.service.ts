/**
 * admin.service.ts — Các API call admin chính
 * Tất cả gọi qua adminApi wrapper (kèm Bearer token, prefix /api/v1/admin)
 */
import { adminApi } from './api.js'

// ============================================================
// Types — Service Management
// ============================================================
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'pending' | 'approved' | 'rejected' | 'suspended'
export type OperatingStatus = 'AVAILABLE' | 'BUSY' | 'PAUSED' | 'OFFLINE' | 'available' | 'busy' | 'inactive' | 'offline' | 'paused'
export type RevisionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'pending' | 'approved' | 'rejected'

export interface ServiceItem {
  id: string
  name: string
  description?: string
  avatarUrl?: string
  coverImageUrl?: string
  rejectionReason?: string
  suspensionReason?: string
  suspendedUntil?: string
  suspendedAt?: string
  suspendedBy?: string
  pausedUntil?: string
  approvalStatus: ApprovalStatus
  operatingStatus: OperatingStatus
  categoryId?: string
  categoryName?: string
  categorySlug?: string
  providerName?: string
  providerEmail?: string
  providerPhone?: string
  providerId?: string
  address?: string
  phone?: string
  website?: string
  locationType?: 'FIXED' | 'MOBILE' | 'fixed' | 'mobile'
  serviceTypeSlug?: string
  connectionDetails?: Record<string, any>
  serviceConfig?: Record<string, any>
  approvedBy?: string
  approvedAt?: string
  approverName?: string
  latitude?: number
  longitude?: number
  createdAt: string
  updatedAt: string
  reviewedBy?: string
  hasPendingRevision: boolean
}

export interface ServiceProfileItem {
  connectionDetails?: Record<string, any>
  id: string
  serviceId: string
  versionNo: number
  name: string
  description?: string | null
  avatarUrl?: string | null
  backgroundUrl?: string | null
  phone?: string | null
  website?: string | null
  address?: string | null
  latitude?: number | null
  longitude?: number | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'pending' | 'approved' | 'rejected' | 'cancelled'
  rejectionReason?: string | null
  reviewedBy?: string | null
  reviewedAt?: string | null
  createdAt: string
}

export interface ServiceDetail extends ServiceItem {
  publishedProfileId?: string
  pendingProfileId?: string
  pendingProfile?: ServiceProfileItem
  pendingRevision?: {
    id: string
    revisionStatus: RevisionStatus
    changedFields: Record<string, unknown>
    submittedAt: string
  }
}

export interface ServiceListParams {
  page?: number
  limit?: number
  approvalStatus?: ApprovalStatus
  operatingStatus?: OperatingStatus
  categoryId?: string
  locationType?: string
  search?: string
}

export interface PaginatedResult<T> {
  data: T[]
  total: number
  page: number
  limit: number
}

// ============================================================
// Types — User Management
// ============================================================
export type UserRole = 'USER' | 'ADMIN' | 'customer' | 'provider' | 'admin'
export type UserStatus = 'ACTIVE' | 'LOCKED' | 'PENDING_VERIFICATION' | 'DEACTIVATED' | 'active' | 'locked' | 'pending_verification'

export interface UserItem {
  id: string
  email: string | null
  phone: string | null
  fullName: string
  avatarUrl: string | null
  role: UserRole
  status: UserStatus
  createdAt: string
  updatedAt: string
}

export interface UserListParams {
  page?: number
  limit?: number
  role?: UserRole
  status?: UserStatus
  search?: string
}

// ============================================================
// Types — Dashboard Stats
// ============================================================
export interface DashboardStats {
  services: {
    total: number
    pending: number
    approved: number
    rejected: number
    suspended?: number
  }
  users: {
    total: number
    users?: number
    customers?: number
    providers?: number
    admins: number
  }
  pendingRequests: number
  unresolvedReports: number
}

// ============================================================
// Admin API Service (Kết nối 100% dữ liệu thực tế từ backend)
// ============================================================
export const adminService = {
  // --- Dashboard ---
  async getDashboardStats(): Promise<DashboardStats> {
    return adminApi.get<DashboardStats>('/stats')
  },

  // --- Services ---
  async getServices(params: ServiceListParams = {}): Promise<PaginatedResult<ServiceItem>> {
    const query = new URLSearchParams()
    if (params.page) query.set('page', String(params.page))
    if (params.limit) query.set('limit', String(params.limit))
    if (params.approvalStatus) query.set('approvalStatus', params.approvalStatus)
    if (params.operatingStatus) query.set('operatingStatus', params.operatingStatus)
    if (params.categoryId) query.set('categoryId', params.categoryId)
    if (params.search) query.set('search', params.search)
    const qs = query.toString()
    return adminApi.get<PaginatedResult<ServiceItem>>(`/services${qs ? `?${qs}` : ''}`)
  },

  async getService(id: string): Promise<ServiceDetail> {
    return adminApi.get<ServiceDetail>(`/services/${id}`)
  },

  /**
   * Duyệt dịch vụ hoặc revision đang pending
   * Backend xác định đây là approve service gốc hay revision
   */
  async approveService(id: string): Promise<void> {
    return adminApi.post<void>(`/services/${id}/approve`)
  },

  /**
   * Từ chối dịch vụ hoặc revision với lý do
   */
  async rejectService(id: string, reason: string): Promise<void> {
    return adminApi.post<void>(`/services/${id}/reject`, { reason })
  },

  /**
   * Lấy danh sách toàn bộ các phiên bản hồ sơ của dịch vụ (SERVICE_PROFILE)
   */
  async getServiceProfiles(id: string): Promise<ServiceProfileItem[]> {
    return adminApi.get<ServiceProfileItem[]>(`/services/${id}/profiles`, { adminPrefix: false })
  },

  /**
   * Phê duyệt một phiên bản hồ sơ cụ thể
   */
  async approveProfile(serviceId: string, profileId: string): Promise<void> {
    return adminApi.post<void>(`/services/${serviceId}/profiles/${profileId}/approve`, undefined, { adminPrefix: false })
  },

  /**
   * Từ chối một phiên bản hồ sơ cụ thể kèm lý do
   */
  async rejectProfile(serviceId: string, profileId: string, reason: string): Promise<void> {
    return adminApi.post<void>(`/services/${serviceId}/profiles/${profileId}/reject`, { rejectionReason: reason }, { adminPrefix: false })
  },

  /**
   * Đình chỉ dịch vụ vi phạm
   */
  async suspendService(id: string, reason: string, suspendedUntil?: string): Promise<void> {
    return adminApi.post<void>(`/services/${id}/suspend`, { reason, suspendedUntil })
  },

  /**
   * Mở lại dịch vụ đã bị đình chỉ
   */
  async unsuspendService(id: string): Promise<void> {
    return adminApi.post<void>(`/services/${id}/unsuspend`, {})
  },

  /**
   * Xóa mềm dịch vụ
   */
  async deleteService(id: string): Promise<void> {
    return adminApi.delete_(`/services/${id}`)
  },

  /**
   * Cập nhật trạng thái vận hành của dịch vụ
   */
  async updateOperatingStatus(id: string, status: OperatingStatus): Promise<void> {
    return adminApi.patch<void>(`/services/${id}/status`, { status })
  },

  // --- Users ---
  async getUsers(params: UserListParams = {}): Promise<PaginatedResult<UserItem>> {
    const query = new URLSearchParams()
    if (params.page) query.set('page', String(params.page))
    if (params.limit) query.set('limit', String(params.limit))
    if (params.role) query.set('role', params.role)
    if (params.status) query.set('status', params.status)
    if (params.search) query.set('search', params.search)
    const qs = query.toString()
    return adminApi.get<PaginatedResult<UserItem>>(`/users${qs ? `?${qs}` : ''}`)
  },

  async getUser(id: string): Promise<UserItem> {
    return adminApi.get<UserItem>(`/users/${id}`)
  },

  /**
   * Khóa tài khoản user — yêu cầu confirm dialog trước khi gọi
   */
  async lockUser(id: string): Promise<void> {
    return adminApi.patch<void>(`/users/${id}/lock`)
  },

  /**
   * Mở khóa tài khoản user — yêu cầu confirm dialog trước khi gọi
   */
  async unlockUser(id: string): Promise<void> {
    return adminApi.patch<void>(`/users/${id}/unlock`)
  },
}
