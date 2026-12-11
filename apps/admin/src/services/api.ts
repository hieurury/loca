/**
 * api.ts — Fetch wrapper riêng cho Admin
 * Tách biệt hoàn toàn với apps/web: token key, interceptor, base URL đều riêng.
 * Pattern: function-based (không axios), giống apps/web auth.service.ts
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
// Fixed resource path; deployment config controls the host, not API versions.
const ADMIN_PREFIX = '/admin'

const ADMIN_ACCESS_TOKEN_KEY = 'loca_admin_access_token'

// ============================================================
// Loại lỗi API chuẩn
// ============================================================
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

// ============================================================
// Helpers nội bộ
// ============================================================
function getAdminToken(): string | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)
  }
  return null
}

function buildUrl(path: string, useAdminPrefix = true): string {
  const prefix = useAdminPrefix ? ADMIN_PREFIX : ''
  return `${API_BASE_URL}${prefix}${path}`
}

let refreshing: Promise<void> | null = null
let authModule: Promise<typeof import('../store/auth')> | null = null
export async function authenticatedFetch(url: string, init: RequestInit): Promise<Response> {
  let response = await fetch(url, init)
  const basePath = new URL(API_BASE_URL).pathname.replace(/\/$/, '')
  const path = new URL(url).pathname.slice(basePath.length)
  const protectedAuth = ['/auth/me', '/auth/profile', '/auth/change-password'].includes(path)
  if (response.status !== 401 || (path.startsWith('/auth/') && !protectedAuth)) return response
  const { useAdminAuthStore } = await (authModule ??= import('../store/auth'))
  const auth = useAdminAuthStore()
  const rejectedToken = new Headers(init.headers).get('Authorization')
  if (!getAdminToken() || rejectedToken === `Bearer ${getAdminToken()}`) {
    if (!refreshing) refreshing = auth.refreshTokens().then(() => {}).finally(() => { refreshing = null })
    await refreshing
  }
  const token=getAdminToken()
  if(!token)return response
  const headers=new Headers(init.headers);headers.set('Authorization','Bearer '+token)
  response = await fetch(url,{...init,headers})
  if (response.status === 401) auth.expireSession(token)
  return response
}

async function parseResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message =
      (data as any)?.message || `HTTP ${res.status}: ${res.statusText}`
    throw new ApiError(res.status, message, data)
  }
  return data as T
}

function notifyAdminMutated(path: string) {
  if (
    typeof window === 'undefined' ||
    typeof window.dispatchEvent !== 'function' ||
    typeof CustomEvent !== 'function'
  ) {
    return
  }
  if (path.startsWith('/auth/') || path.startsWith('/simulation')) return
  window.dispatchEvent(new CustomEvent('loca-admin:mutated'))
}

// ============================================================
// Fetch wrapper — Admin API client
// ============================================================
export const adminApi = {
  async get<T>(path: string, opts?: { adminPrefix?: boolean }): Promise<T> {
    const token = getAdminToken()
    const res = await authenticatedFetch(buildUrl(path, opts?.adminPrefix !== false), {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    return parseResponse<T>(res)
  },

  async post<T>(
    path: string,
    body?: unknown,
    opts?: { adminPrefix?: boolean; headers?: Record<string,string> },
  ): Promise<T> {
    const token = getAdminToken()
    const res = await authenticatedFetch(buildUrl(path, opts?.adminPrefix !== false), {
      method: 'POST',
      headers: {
        ...opts?.headers,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const parsed = await parseResponse<T>(res)
    notifyAdminMutated(path)
    return parsed
  },

  async patch<T>(
    path: string,
    body?: unknown,
    opts?: { adminPrefix?: boolean },
  ): Promise<T> {
    const token = getAdminToken()
    const res = await authenticatedFetch(buildUrl(path, opts?.adminPrefix !== false), {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const parsed = await parseResponse<T>(res)
    notifyAdminMutated(path)
    return parsed
  },

  async delete_<T>(
    path: string,
    opts?: { adminPrefix?: boolean; body?: unknown },
  ): Promise<T> {
    const token = getAdminToken()
    const res = await authenticatedFetch(buildUrl(path, opts?.adminPrefix !== false), {
      method: 'DELETE',
      body: opts?.body === undefined ? undefined : JSON.stringify(opts.body),
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
    const parsed = await parseResponse<T>(res)
    notifyAdminMutated(path)
    return parsed
  },
}

export { API_BASE_URL, ADMIN_PREFIX, ADMIN_ACCESS_TOKEN_KEY }
