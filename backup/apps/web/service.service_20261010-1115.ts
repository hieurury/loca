/**
 * service.service.ts — Service API Client cho Web
 */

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
   * Reverse geocoding: Toạ độ lat,lng -> Địa chỉ văn bản
   */
  async reverseGeocode(lat: number, lng: number): Promise<{ address: string; compound?: any; name?: string }> {
    const res = await fetch(`${API_BASE_URL}/geocode/reverse?lat=${lat}&lng=${lng}`)
    if (!res.ok) {
      throw new Error('Không thể tra cứu địa chỉ từ toạ độ')
    }
    return res.json()
  },

  /**
   * Forward geocoding: Địa chỉ văn bản -> Toạ độ lat,lng
   */
  async forwardGeocode(address: string): Promise<{ latitude: number; longitude: number; formattedAddress: string } | null> {
    const res = await fetch(`${API_BASE_URL}/geocode/forward?address=${encodeURIComponent(address)}`)
    if (!res.ok) {
      throw new Error('Không thể định vị địa chỉ')
    }
    return res.json()
  },

  /**
   * Place Autocomplete: Gợi ý tìm kiếm địa chỉ
   */
  async placeAutocomplete(input: string, location?: string): Promise<any[]> {
    let url = `${API_BASE_URL}/places/autocomplete?input=${encodeURIComponent(input)}`
    if (location) {
      url += `&location=${location}`
    }
    const res = await fetch(url)
    if (!res.ok) {
      return []
    }
    return res.json()
  },

  /**
   * Place Detail: Lấy toạ độ từ place_id
   */
  async placeDetail(placeId: string): Promise<any> {
    const res = await fetch(`${API_BASE_URL}/places/detail?place_id=${placeId}`)
    if (!res.ok) {
      return null
    }
    return res.json()
  },
}
