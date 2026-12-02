import { mergeAuthProfile } from '../utils/auth-profile'
/**
 * api.ts — HTTP Client / Fetch Wrapper chuẩn cho ứng dụng LOCA Web
 * Đóng gói toàn bộ các thao tác HTTP Request (GET, POST, PATCH, PUT, DELETE, UPLOAD),
 * tự động đính kèm Bearer token từ localStorage, tự động xoay vòng refresh token khi gặp 401,
 * chuẩn hóa lỗi ApiError và parse JSON.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
const ACCESS_TOKEN_KEY = 'loca_access_token'
const REFRESH_TOKEN_KEY = 'loca_refresh_token'

export class ApiError extends Error {
  readonly statusCode: number
  readonly raw?: unknown

  constructor(statusCode: number, message: string, raw?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.raw = raw
  }
}

export interface RequestOptions extends RequestInit {
  token?: string | null
  skipAuth?: boolean
  params?: Record<string, string | number | boolean | undefined | null>
  _retry?: boolean
  responseType?: "blob"
}

function getStoredAccessToken(): string | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem(ACCESS_TOKEN_KEY)
  }
  return null
}

function getStoredRefreshToken(): string | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem(REFRESH_TOKEN_KEY)
  }
  return null
}

function buildUrl(path: string, params?: RequestOptions['params']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = new URL(`${API_BASE_URL}${normalizedPath}`)

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        url.searchParams.append(key, String(value))
      }
    })
  }

  return url.toString()
}

async function handleResponse<T>(res: Response): Promise<T> {
  let data: any
  try {
    data = await res.json()
  } catch {
    data = {}
  }

  if (!res.ok) {
    const rawMessage = data?.message
    let message = `Lỗi hệ thống (${res.status})`

    if (Array.isArray(rawMessage)) {
      message = rawMessage.join(', ')
    } else if (typeof rawMessage === 'string') {
      message = rawMessage
    } else if (res.statusText) {
      message = res.statusText
    }

    throw new ApiError(res.status, message, data)
  }

  return data as T
}

let refreshingPromise: Promise<string | null> | null = null

/**
 * Tự động gọi endpoint /auth/refresh xoay vòng refresh token khi access token hết hạn
 */
async function tryRefreshToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null
  const savedRefresh = getStoredRefreshToken()
  if (!savedRefresh) return null

  if (refreshingPromise) {
    return refreshingPromise
  }

  refreshingPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: savedRefresh }),
      })
      if (!res.ok) {
        throw new Error('Refresh token không hợp lệ hoặc đã hết hạn')
      }
      const data = await res.json()
      if (data?.accessToken) {
        localStorage.setItem(ACCESS_TOKEN_KEY, data.accessToken)
        if (data.refreshToken) {
          localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken)
        }
        if (data.user) {
          let previous = null
          try { previous = JSON.parse(localStorage.getItem('loca_user_profile') || 'null') } catch { /* ignore invalid cached profile */ }
          data.user = mergeAuthProfile(previous, data.user)
          localStorage.setItem('loca_user_profile', JSON.stringify(data.user))
        }
        window.dispatchEvent(new CustomEvent('loca:token-refreshed', { detail: data }))
        return data.accessToken
      }
      return null
    } catch {
      localStorage.removeItem(ACCESS_TOKEN_KEY)
      localStorage.removeItem(REFRESH_TOKEN_KEY)
      localStorage.removeItem('loca_user_profile')
      window.dispatchEvent(new CustomEvent('loca:session-expired'))
      return null
    } finally {
      refreshingPromise = null
    }
  })()

  return refreshingPromise
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts?: RequestOptions,
): Promise<T> {
  const url = buildUrl(path, opts?.params)
  const token = opts?.skipAuth ? null : (opts?.token ?? getStoredAccessToken())

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts?.headers as Record<string, string>),
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(url, {
    ...opts,
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  // Cơ chế auto-refresh khi nhận 401 Unauthorized
  if (
    res.status === 401 &&
    !opts?.skipAuth &&
    !opts?._retry &&
    !path.includes('/auth/login') &&
    !path.includes('/auth/refresh')
  ) {
    const newToken = await tryRefreshToken()
    if (newToken) {
      return request<T>(method, path, body, {
        ...opts,
        token: newToken,
        _retry: true,
      })
    }
  }

  if (res.ok && opts?.responseType === "blob") return await res.blob() as T
  return handleResponse<T>(res)
}

export const api = {
  get<T>(path: string, opts?: RequestOptions): Promise<T> {
    return request<T>('GET', path, undefined, opts)
  },

  post<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
    return request<T>('POST', path, body, opts)
  },

  patch<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
    return request<T>('PATCH', path, body, opts)
  },

  put<T>(path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
    return request<T>('PUT', path, body, opts)
  },

  delete_<T>(path: string, opts?: RequestOptions): Promise<T> {
    return request<T>('DELETE', path, undefined, opts)
  },

  /**
   * Tải tệp FormData lên máy chủ (có tự động đính kèm token và auto-refresh khi 401)
   */
  async upload<T>(path: string, formData: FormData, opts?: RequestOptions): Promise<T> {
    const url = buildUrl(path, opts?.params)
    const token = opts?.skipAuth ? null : (opts?.token ?? getStoredAccessToken())

    const headers: Record<string, string> = {
      ...(opts?.headers as Record<string, string>),
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`
    }

    const res = await fetch(url, {
      ...opts,
      method: 'POST',
      headers,
      body: formData,
    })

    if (res.status === 401 && !opts?.skipAuth && !opts?._retry) {
      const newToken = await tryRefreshToken()
      if (newToken) {
        return api.upload<T>(path, formData, {
          ...opts,
          token: newToken,
          _retry: true,
        })
      }
    }

    return handleResponse<T>(res)
  },

  setAccessToken(token: string) {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(ACCESS_TOKEN_KEY, token)
    }
  },

  setRefreshToken(token: string) {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(REFRESH_TOKEN_KEY, token)
    }
  },

  getAccessToken(): string | null {
    return getStoredAccessToken()
  },

  getRefreshToken(): string | null {
    return getStoredRefreshToken()
  },

  clearTokens() {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(ACCESS_TOKEN_KEY)
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    }
  },
}

export { API_BASE_URL, ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, tryRefreshToken as refreshAccessToken }
