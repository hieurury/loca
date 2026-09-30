/**
 * admin.service.ts — Các API call admin chính
 * Tất cả gọi qua adminApi wrapper (kèm Bearer token, prefix /api/v1/admin)
 */
import { adminApi } from './api.js'

// ============================================================
// Types — Service Management
// ============================================================
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'
export type OperatingStatus = 'available' | 'busy' | 'inactive' | 'offline'
export type RevisionStatus = 'pending' | 'approved' | 'rejected'

export interface ServiceItem {
  id: string
  name: string
  description?: string
  approvalStatus: ApprovalStatus
  operatingStatus: OperatingStatus
  categoryId?: string
  categoryName?: string
  providerName?: string
  providerId?: string
  address?: string
  phone?: string
  latitude?: number
  longitude?: number
  createdAt: string
  updatedAt: string
  hasPendingRevision: boolean
}

export interface ServiceDetail extends ServiceItem {
  coverImageUrl?: string
  avatarUrl?: string
  rejectionReason?: string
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
export type UserRole = 'customer' | 'provider' | 'admin'
export type UserStatus = 'active' | 'locked' | 'pending_verification'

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
  }
  users: {
    total: number
    customers: number
    providers: number
    admins: number
  }
  pendingRequests: number
  unresolvedReports: number
}

// ============================================================
// Mock data helpers — thay bằng API call thật khi backend sẵn sàng
// ============================================================
function mockStats(): DashboardStats {
  return {
    services: { total: 142, pending: 18, approved: 108, rejected: 16 },
    users: { total: 874, customers: 712, providers: 158, admins: 4 },
    pendingRequests: 18,
    unresolvedReports: 7,
  }
}

// ============================================================
// Admin API Service
// ============================================================
export const adminService = {
  // --- Dashboard ---
  async getDashboardStats(): Promise<DashboardStats> {
    // TODO: thay bằng adminApi.get<DashboardStats>('/stats') khi endpoint có
    return Promise.resolve(mockStats())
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
