/**
 * utils/html.ts - Tiện ích chống XSS cho các giá trị động được nhúng vào HTML
 *
 * Sử dụng trong GoongMap.vue, AuthMapPanel.vue và bất kỳ chỗ nào
 * dùng innerHTML / setHTML / v-html với dữ liệu từ server hoặc người dùng nhập.
 *
 * Quy tắc:
 *  - Mọi chuỗi từ server/user phải qua escapeHtml() trước khi nội suy vào template string HTML.
 *  - Mọi URL ảnh phải qua safeImageUrl() để chặn javascript: và data: URI.
 */

const ALLOWED_IMAGE_ORIGINS = (() => {
  const origins: string[] = []
  // Cho phép cùng origin với trang web
  if (typeof window !== 'undefined') {
    origins.push(window.location.origin)
  }
  return origins
})()

/**
 * Escape các ký tự HTML đặc biệt để ngăn chặn XSS lưu trữ.
 * Xử lý null, undefined và các kiểu không phải chuỗi một cách an toàn.
 * Không làm hỏng ký tự Unicode (tiếng Việt có dấu, emoji, v.v.).
 *
 * @example
 *   escapeHtml('<img src=x onerror=alert(1)>')
 *   // => '&lt;img src=x onerror=alert(1)&gt;'
 *   escapeHtml('Phở bò "Sài Gòn"')
 *   // => 'Phở bò &quot;Sài Gòn&quot;'
 *   escapeHtml(null)   // => ''
 *   escapeHtml(123)    // => '123'
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
}

/**
 * Kiểm tra và làm sạch URL ảnh để ngăn chặn XSS qua src.
 * Chỉ cho phép:
 *  - https:// (bất kỳ origin nào)
 *  - http:// (bất kỳ origin nào, dùng trong môi trường dev)
 *  - Đường dẫn tương đối (bắt đầu bằng / hoặc ./)
 *  - Cùng origin với trang web hoặc server uploads
 *
 * Từ chối:
 *  - javascript: URI
 *  - data: URI (có thể chứa mã thực thi)
 *  - blob: URI từ nguồn không tin cậy
 *  - URL rỗng hoặc không hợp lệ
 *
 * @param url - URL cần kiểm tra
 * @param fallback - Chuỗi trả về khi URL không hợp lệ (mặc định: chuỗi rỗng)
 * @returns URL đã được kiểm tra hoặc fallback
 *
 * @example
 *   safeImageUrl('https://cdn.example.com/img.jpg')  // => URL gốc
 *   safeImageUrl('javascript:alert(1)')              // => ''
 *   safeImageUrl('data:text/html,<script>...')       // => ''
 *   safeImageUrl('/uploads/abc.jpg')                 // => '/uploads/abc.jpg'
 */
export function safeImageUrl(url: unknown, fallback = ''): string {
  if (!url || typeof url !== 'string') return fallback

  const trimmed = url.trim()
  if (!trimmed) return fallback

  // Từ chối các URI nguy hiểm
  const lower = trimmed.toLowerCase()
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return fallback
  }

  // Cho phép đường dẫn tương đối
  if (trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return trimmed
  }

  // Kiểm tra protocol
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed
    }
    // blob: chỉ cho phép nếu cùng origin
    if (parsed.protocol === 'blob:') {
      for (const origin of ALLOWED_IMAGE_ORIGINS) {
        if (parsed.href.startsWith(origin)) return trimmed
      }
    }
    return fallback
  } catch {
    // URL không hợp lệ (ví dụ: chuỗi đặc biệt không thể parse)
    return fallback
  }
}
