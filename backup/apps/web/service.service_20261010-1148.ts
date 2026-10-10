/**
 * service.service.ts — Service API Client cho Web
 */
import { api } from './api.js'

export interface ServiceCategory {
  id: string
  name: string
  slug: string
  iconUrl?: string
  isActive: boolean
}

export interface NearbyServiceItem {
  id: string
  name: string
  description?: string | null
  avatarUrl?: string | null
  coverImageUrl?: string | null
  phone?: string | null
  address: string
  latitude: number
  longitude: number
  locationType?: 'fixed' | 'mobile'
  serviceTypeSlug?: string | null
  serviceConfig?: Record<string, Record<string, unknown>> | null
  operatingStatus: 'available' | 'busy' | 'inactive' | 'offline'
  approvalStatus: 'pending' | 'approved' | 'rejected'
  categoryId: string
  categoryName?: string
  categorySlug?: string
  distanceMeters?: number
  distanceKm?: number
  createdAt?: string
}

export interface NearbyServicesResponse {
  items: NearbyServiceItem[]
  count: number
  center: { lat: number; lng: number }
  radiusKm: number
}

export interface SearchServicesResponse {
  items: NearbyServiceItem[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface CreateServicePayload {
  name: string
  categoryId: string
  serviceTypeSlug?: string
  address: string
  latitude: number
  longitude: number
  phone?: string
  website?: string
  description?: string
  avatarUrl?: string
  coverImageUrl?: string
  locationType?: 'fixed' | 'mobile'
  /** Cấu hình module: { order_food: true, delivery: true } */
  serviceConfig?: Record<string, any>
}

export interface CreatedServiceResponse {
  message: string
  service: {
    id: string
    name: string
    approvalStatus: 'pending' | 'approved' | 'rejected'
    operatingStatus: 'available' | 'busy' | 'inactive' | 'offline'
    createdAt: string
  }
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

export const serviceApiService = {
  /**
   * Lấy danh sách danh mục dịch vụ hoạt động (Public / Optional Token)
   */
  async getCategories(token?: string): Promise<ServiceCategory[]> {
    const headers: Record<string, string> = {}
    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }
    const res = await fetch(`${API_BASE_URL}/services/categories`, { headers })
    if (!res.ok) {
      throw new Error('Không thể tải danh mục dịch vụ')
    }
    return res.json()
  },

  /**
   * Quét các dịch vụ lân cận theo bán kính không gian PostGIS
   */
  async getNearbyServices(params: {
    lat: number
    lng: number
    radius?: number
    category?: string
    keyword?: string
    limit?: number
  }): Promise<NearbyServicesResponse> {
    const query = new URLSearchParams()
    query.set('lat', String(params.lat))
    query.set('lng', String(params.lng))
    if (params.radius !== undefined) query.set('radius', String(params.radius))
    if (params.category && params.category !== 'all') query.set('category', params.category)
    if (params.keyword) query.set('keyword', params.keyword)
    if (params.limit) query.set('limit', String(params.limit))

    const res = await fetch(`${API_BASE_URL}/services/nearby?${query.toString()}`)
    if (!res.ok) {
      throw new Error('Không thể quét dịch vụ lân cận')
    }
    return res.json()
  },

  /**
   * Tìm kiếm toàn văn và lọc dịch vụ
   */
  async searchServices(params: {
    q?: string
    category?: string
    lat?: number
    lng?: number
    page?: number
    limit?: number
    sortBy?: string
  }): Promise<SearchServicesResponse> {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.category && params.category !== 'all') query.set('category', params.category)
    if (params.lat !== undefined) query.set('lat', String(params.lat))
    if (params.lng !== undefined) query.set('lng', String(params.lng))
    if (params.page) query.set('page', String(params.page))
    if (params.limit) query.set('limit', String(params.limit))
    if (params.sortBy) query.set('sortBy', params.sortBy)

    const res = await fetch(`${API_BASE_URL}/services/search?${query.toString()}`)
    if (!res.ok) {
      throw new Error('Không thể tìm kiếm dịch vụ')
    }
    return res.json()
  },

  /**
   * Lấy chi tiết thông tin một dịch vụ
   */
  async getServiceById(id: string): Promise<NearbyServiceItem> {
    const res = await fetch(`${API_BASE_URL}/services/${id}`)
    if (!res.ok) {
      throw new Error('Không thể tải thông tin dịch vụ')
    }
    return res.json()
  },

  /**
   * Đăng ký dịch vụ mới
   */
  async registerService(
    payload: CreateServicePayload,
    token: string,
  ): Promise<CreatedServiceResponse> {
    const res = await fetch(`${API_BASE_URL}/services`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    })

    const data = await res.json()
    if (!res.ok) {
      const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message
      throw new Error(msg || 'Đăng ký dịch vụ không thành công')
    }
    return data
  },

  /**
   * Reverse geocoding: Toạ độ lat,lng -> Địa chỉ văn bản (Tự động kèm Bearer token)
   */
  async reverseGeocode(lat: number, lng: number): Promise<{ address: string; compound?: any; name?: string }> {
    try {
      return await api.get<{ address: string; compound?: any; name?: string }>('/geocode/reverse', {
        params: { lat, lng },
      })
    } catch {
      return { address: '' }
    }
  },

  /**
   * Forward geocoding: Địa chỉ văn bản -> Toạ độ lat,lng (Tự động kèm Bearer token)
   */
  async forwardGeocode(address: string): Promise<{ latitude: number; longitude: number; formattedAddress: string } | null> {
    try {
      return await api.get<{ latitude: number; longitude: number; formattedAddress: string }>('/geocode/forward', {
        params: { address },
      })
    } catch {
      return null
    }
  },

  /**
   * Place Autocomplete: Gợi ý tìm kiếm địa chỉ (Tự động kèm Bearer token)
   */
  async placeAutocomplete(input: string, location?: string): Promise<any[]> {
    try {
      const res = await api.get<any>('/places/autocomplete', {
        params: { input, location },
      })
      return Array.isArray(res) ? res : res?.predictions || []
    } catch {
      return []
    }
  },

  /**
   * Place Detail: Lấy toạ độ từ place_id (Tự động kèm Bearer token)
   */
  async placeDetail(placeId: string): Promise<any> {
    try {
      return await api.get<any>('/places/detail', {
        params: { place_id: placeId },
      })
    } catch {
      return null
    }
  },
}
