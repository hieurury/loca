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

export interface CreateServicePayload {
  name: string
  categoryId: string
  address: string
  latitude: number
  longitude: number
  phone?: string
  description?: string
  avatarUrl?: string
  coverImageUrl?: string
  locationType?: 'fixed' | 'mobile'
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
   * Lấy danh sách danh mục dịch vụ hoạt động
   */
  async getCategories(token: string): Promise<ServiceCategory[]> {
    const res = await fetch(`${API_BASE_URL}/services/categories`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
    if (!res.ok) {
      throw new Error('Không thể tải danh mục dịch vụ')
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
