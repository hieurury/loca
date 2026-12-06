import { decodeNearbyGeoJSON } from './nearby-geojson'
import type { CatalogCategory } from '../utils/registration-catalog'
/**
 * service.service.ts — Service API Client cho Web
 */
import { api } from './api.js'

export interface ServiceCategory extends CatalogCategory {
  iconUrl?: string
}

export interface NavigationStopTarget {
  waypointIndex: number
  label: string
  number: string
  color: string
  latitude: number
  longitude: number
  address?: string
  vehicleId?: string
  vehicleName?: string
  vehicleLatitude?: number
  vehicleLongitude?: number
  vehicleType?: 'bike' | 'car'
}

export interface NearbyServiceItem {
  id: string
  name: string
  navigationStop?: NavigationStopTarget
  modules?: string[]
  enabledModules?: string[]
  ownerId?: string
  locationSharingEnabled?: boolean
  description?: string | null
  avatarUrl?: string | null
  coverImageUrl?: string | null
  phone?: string | null
  website?: string | null
  address: string
  latitude: number
  longitude: number
  locationType?: 'fixed' | 'mobile'
  isLiveLocation?: boolean
  serviceTypeSlug?: string | null
  connectionDetails?: Record<string, any>
  serviceConfig?: Record<string, Record<string, unknown>> | null
  online?: boolean
  isActive?: boolean
  operatingStatus: 'available' | 'busy' | 'inactive' | 'offline' | 'AVAILABLE' | 'BUSY' | 'PAUSED' | 'OFFLINE'
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'PENDING' | 'APPROVED' | 'REJECTED'
  categoryId: string
  categoryName?: string
  categorySlug?: string
  distanceMeters?: number
  distanceKm?: number
  outOfRadar?: boolean
  serviceTypeName?: string | null
  bearing?: number
  speedKmH?: number
  locationSampleAt?: number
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
  categoryId?: string
  serviceTypeId?: string
  serviceTypeSlug?: string
  address: string
  latitude: number
  longitude: number
  phone?: string
  website?: string
  description?: string
  avatarUrl?: string
  coverImageUrl?: string
  backgroundUrl?: string
  locationType?: 'fixed' | 'mobile'
  /** Cấu hình module: { order_food: true, delivery: true } */
  connectionDetails?: Record<string, any>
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

    const res = await fetch(`${API_BASE_URL}/services/nearby?${query.toString()}`, { headers: { Accept: 'application/geo+json' } })
    if (!res.ok) {
      throw new Error('Không thể quét dịch vụ lân cận')
    }
    const contentType = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
    if (contentType !== 'application/geo+json') throw new Error('API chưa hỗ trợ GeoJSON cho bản đồ')
    return decodeNearbyGeoJSON(await res.json())
  },

  /**
   * Tìm kiếm toàn văn và lọc dịch vụ
   */
  async searchServices(params: {
    q?: string
    category?: string
    lat?: number
    lng?: number
    radius?: number
    includeOffline?: boolean
    page?: number
    limit?: number
    sortBy?: string
  }): Promise<SearchServicesResponse> {
    const query = new URLSearchParams()
    if (params.q) query.set('q', params.q)
    if (params.category && params.category !== 'all') query.set('category', params.category)
    if (params.lat !== undefined) query.set('lat', String(params.lat))
    if (params.lng !== undefined) query.set('lng', String(params.lng))
    if (params.radius !== undefined) query.set('radius', String(params.radius))
    if (params.includeOffline) query.set('includeOffline', 'true')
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
   * Lấy chi tiết thông tin một dịch vụ (Tự động kèm Bearer Token nếu có)
   */
  async getServiceById(id: string): Promise<NearbyServiceItem> {
    return api.get<NearbyServiceItem>(`/services/${id}`)
  },

  /**
   * Đăng ký dịch vụ mới (Tự động kèm Bearer Token và auto-refresh khi 401)
   */
  async registerService(
    payload: CreateServicePayload,
    token?: string,
  ): Promise<CreatedServiceResponse> {
    return api.post<CreatedServiceResponse>(
      '/services',
      payload,
      token ? { token } : undefined,
    )
  },

  /**
   * Cập nhật thông tin dịch vụ (Dành cho chủ dịch vụ / hỗ trợ dịch vụ chờ duyệt)
   */
  async updateService(
    id: string,
    payload: Partial<CreateServicePayload>,
  ): Promise<any> {
    return api.patch(`/services/${id}`, payload)
  },

  /**
   * Hủy / Xóa mềm yêu cầu dịch vụ (Dành cho chủ sở hữu)
   */
  async deleteService(id: string): Promise<{ message: string }> {
    return api.delete_<{ message: string }>(`/services/${id}`)
  },

  /**
   * Lấy lịch sử các phiên bản hồ sơ của dịch vụ (SERVICE_PROFILE)
   */
  async getServiceProfiles(id: string): Promise<any[]> {
    return api.get<any[]>(`/services/${id}/profiles`)
  },

  /**
   * Chủ dịch vụ hủy bản đề xuất chỉnh sửa đang chờ duyệt (Revision / Profile)
   */
  async cancelRevision(serviceId: string, revisionId: string): Promise<{ success: boolean; message: string }> {
    return api.delete_<{ success: boolean; message: string }>(`/services/${serviceId}/revisions/${revisionId}`)
  },

  /**
   * Reverse geocoding: Toạ độ lat,lng -> Địa chỉ văn bản (Backend Proxy + Goong Fallback)
   */
  async reverseGeocode(lat: number, lng: number): Promise<{ address: string; compound?: any; name?: string }> {
    try {
      const res = await api.get<{ address: string; compound?: any; name?: string }>('/geocode/reverse', {
        params: { lat, lng },
      })
      if (res?.address) return res
    } catch {
      // Fallback bên dưới
    }

    try {
      const goongKey = import.meta.env.VITE_GOONG_API_KEY || 'koWLsUj8bzVctiHU9fJVVHcHsbnJlz6iaFj1W5Yx'
      const raw = await fetch(`https://rsapi.goong.io/Geocode?latlng=${lat},${lng}&api_key=${goongKey}`)
      if (raw.ok) {
        const data = await raw.json()
        const first = data?.results?.[0]
        const addr = first?.formatted_address || first?.address || ''
        if (addr) {
          return { address: addr, compound: first?.compound, name: first?.name }
        }
      }
    } catch (err) {
      console.warn('Fallback reverse geocode error:', err)
    }

    return { address: '' }
  },

  /**
   * Forward geocoding: Địa chỉ văn bản -> Toạ độ lat,lng (Backend Proxy + Goong Fallback)
   */
  async forwardGeocode(address: string): Promise<{ latitude: number; longitude: number; formattedAddress: string } | null> {
    try {
      const res = await api.get<{ latitude: number; longitude: number; formattedAddress: string }>('/geocode/forward', {
        params: { address },
      })
      if (res?.latitude && res?.longitude) return res
    } catch {
      // Fallback bên dưới
    }

    try {
      const goongKey = import.meta.env.VITE_GOONG_API_KEY || 'koWLsUj8bzVctiHU9fJVVHcHsbnJlz6iaFj1W5Yx'
      const raw = await fetch(`https://rsapi.goong.io/Geocode?address=${encodeURIComponent(address)}&api_key=${goongKey}`)
      if (raw.ok) {
        const data = await raw.json()
        const first = data?.results?.[0]
        if (first?.geometry?.location) {
          return {
            latitude: first.geometry.location.lat,
            longitude: first.geometry.location.lng,
            formattedAddress: first.formatted_address || address,
          }
        }
      }
    } catch (err) {
      console.warn('Fallback forward geocode error:', err)
    }

    return null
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

  /**
   * Bật / Tắt trạng thái hoạt động kinh doanh của dịch vụ (Owner / Admin)
   */
  async updateOperatingStatus(
    serviceId: string,
    data: { isActive?: boolean; status?: string }
  ): Promise<any> {
    return await api.patch(`/services/${serviceId}/operating-status`, data)
  },
}
