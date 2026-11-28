export interface LatestRequestGuard {
  next(): number
  isLatest(token: number): boolean
}

/**
 * Create a monotonic token guard so stale async responses never overwrite newer queries.
 */
export function createLatestRequestGuard(): LatestRequestGuard {
  let seq = 0
  return {
    next() {
      return ++seq
    },
    isLatest(token: number) {
      return token === seq
    },
  }
}

export type MarkerPoint = [number, number]

export function resolveServiceSearchCenter(options: {
  userCoords: MarkerPoint | null
  defaultCenter: MarkerPoint
}): MarkerPoint {
  return options.userCoords || options.defaultCenter
}

export function geolocationErrorFeedback(
  code: number | undefined,
  reason: 'locate' | 'navigate',
  hasFallbackLocation = false,
): { qualityLabel: string; notice: string } {
  if (code === 1) {
    return {
      qualityLabel: hasFallbackLocation
        ? 'Quyền vị trí bị chặn · đang dùng vị trí hiện tại'
        : 'Quyền truy cập vị trí đang bị chặn',
      notice:
        reason === 'navigate'
          ? 'Quyền truy cập vị trí đang bị chặn nên chưa thể lấy GPS mới. Vui lòng bật quyền vị trí trên trình duyệt nếu muốn cập nhật vị trí thực tế.'
          : hasFallbackLocation
            ? 'Quyền truy cập vị trí đang bị chặn nên hệ thống đã đưa bản đồ về vị trí đang dùng của bạn.'
            : 'Quyền truy cập vị trí đang bị chặn. Vui lòng cho phép quyền vị trí trên trình duyệt để định vị bạn trên bản đồ.',
    }
  }
  return {
    qualityLabel: hasFallbackLocation
      ? 'Chưa lấy được GPS mới · đang giữ vị trí hiện tại'
      : 'Chưa lấy được GPS; bạn vẫn có thể chọn điểm trên bản đồ',
    notice:
      reason === 'navigate'
        ? 'Chưa lấy được tín hiệu GPS mới để cập nhật điểm xuất phát chỉ đường. Vui lòng thử lại hoặc kiểm tra định vị thiết bị.'
        : hasFallbackLocation
          ? 'Thiết bị chưa trả về tín hiệu GPS mới nên hệ thống giữ nguyên vị trí hiện tại của bạn trên bản đồ.'
          : 'Chưa lấy được tín hiệu GPS từ thiết bị lúc này. Hệ thống đã đưa bản đồ về vị trí mặc định để bạn tiếp tục sử dụng.',
  }
}
