/**
 * LOCA GPS SIGNAL STABILIZER & FILTER ENGINE
 * ============================================================================
 * Bộ lọc tín hiệu GPS chuyên sâu chống rung lắc (Jitter), loại bỏ mẫu ngoại lai
 * (Outliers/Spikes), thiết lập vùng đệm đứng yên (Deadband) và làm mịn tọa độ
 * (Exponential Moving Average) để marker định vị cố định vững chắc và di chuyển êm dịu.
 */

export type GpsSignalQuality = 'excellent' | 'good' | 'moderate' | 'poor' | 'rejected'

export interface GpsFilterResult {
  /** Tọa độ đã lọc và làm mịn: [longitude, latitude] */
  coords: [number, number]
  /** Sai số thực tế (mét) */
  accuracy: number
  /** Cờ cho biết marker có cần dịch chuyển tọa độ hay không */
  isPositionChanged: boolean
  /** Người dùng đang đứng yên trong vùng đệm deadband */
  isStationary: boolean
  /** Khoảng cách dịch chuyển so với điểm ổn định trước đó (mét) */
  distanceMovedMeters: number
  /** Đánh giá chất lượng tín hiệu GPS */
  signalQuality: GpsSignalQuality
  /** Nhãn mô tả chất lượng tín hiệu trực quan cho UI */
  qualityLabel: string
  /** Thời điểm mẫu đo */
  timestamp: number
}

/** Cấu hình tham số bộ lọc */
export interface GpsFilterConfig {
  /** Sai số tối đa chấp nhận (m). Mẫu có sai số lớn hơn ngưỡng này bị reject */
  maxAllowedAccuracyMeters: number
  /** Ngưỡng vùng đệm đứng yên (m). Dao động nhỏ hơn ngưỡng này không làm marker giật */
  deadbandMeters: number
  /** Vận tốc tối đa phi vật lý (m/s) để phát hiện nhảy đột biến do mạng IP/Wi-Fi */
  maxSpeedMetersPerSec: number
  /** Trọng số làm mịn cơ sở cho thuật toán EMA */
  smoothingFactor: number
}

const DEFAULT_CONFIG: GpsFilterConfig = {
  maxAllowedAccuracyMeters: 140, // Loại bỏ vị trí mạng IP sai số hàng trăm mét
  deadbandMeters: 8,            // 8 mét: dao động vi mô khi đứng yên được giữ cố định
  maxSpeedMetersPerSec: 65,     // ~234 km/h: chặn GPS teleport spike
  smoothingFactor: 0.45,
}

/**
 * Tính khoảng cách (mét) giữa 2 tọa độ địa lý theo công thức Haversine
 */
export function calculateDistanceMeters(c1: [number, number], c2: [number, number]): number {
  const R = 6371000 // Bán kính trái đất tính bằng mét
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180
  const dLng = ((c2[0] - c1[0]) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((c1[1] * Math.PI) / 180) *
      Math.cos((c2[1] * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

export class GpsSignalStabilizer {
  private config: GpsFilterConfig
  private lastStableCoords: [number, number] | null = null
  private lastStableAccuracy: number | null = null
  private lastTimestamp: number = 0
  private consecutiveRejects: number = 0

  constructor(config: Partial<GpsFilterConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  /**
   * Đánh giá chất lượng tín hiệu GPS theo độ chính xác accuracy (m)
   */
  public evaluateQuality(accuracy: number): { quality: GpsSignalQuality; label: string } {
    if (accuracy <= 18) {
      return { quality: 'excellent', label: `Độ chính xác cao (±${Math.round(accuracy)}m)` }
    }
    if (accuracy <= 45) {
      return { quality: 'good', label: `Tín hiệu tốt (±${Math.round(accuracy)}m)` }
    }
    if (accuracy <= 90) {
      return { quality: 'moderate', label: `Tín hiệu khá (±${Math.round(accuracy)}m)` }
    }
    if (accuracy <= this.config.maxAllowedAccuracyMeters) {
      return { quality: 'poor', label: `Tín hiệu trung bình (±${Math.round(accuracy)}m)` }
    }
    return { quality: 'rejected', label: `Tín hiệu không tin cậy (±${Math.round(accuracy)}m)` }
  }

  /**
   * Đưa mẫu GeolocationPosition vào bộ lọc
   * @param rawPos Mẫu tọa độ thô từ navigator.geolocation
   * @returns GpsFilterResult hoặc null nếu mẫu bị loại bỏ
   */
  public filter(rawPos: GeolocationPosition): GpsFilterResult | null {
    const rawLng = rawPos.coords.longitude
    const rawLat = rawPos.coords.latitude
    const rawAcc = rawPos.coords.accuracy || 30
    const rawTime = rawPos.timestamp || Date.now()
    const rawCoords: [number, number] = [rawLng, rawLat]

    const { quality, label } = this.evaluateQuality(rawAcc)

    // 1. Lọc mẫu có sai số quá lớn (IP Geolocation hoặc trạm BTS xa)
    if (rawAcc > this.config.maxAllowedAccuracyMeters) {
      this.consecutiveRejects++
      // Nếu đã từ chối quá 5 lần liên tiếp và chưa có tọa độ nào, chấp nhận tạm
      if (!this.lastStableCoords && this.consecutiveRejects > 5) {
        this.lastStableCoords = rawCoords
        this.lastStableAccuracy = rawAcc
        this.lastTimestamp = rawTime
        return {
          coords: rawCoords,
          accuracy: rawAcc,
          isPositionChanged: true,
          isStationary: false,
          distanceMovedMeters: 0,
          signalQuality: quality,
          qualityLabel: label,
          timestamp: rawTime,
        }
      }
      return null
    }

    // 2. Mẫu đầu tiên (Khởi tạo)
    if (!this.lastStableCoords) {
      this.lastStableCoords = rawCoords
      this.lastStableAccuracy = rawAcc
      this.lastTimestamp = rawTime
      this.consecutiveRejects = 0

      return {
        coords: rawCoords,
        accuracy: rawAcc,
        isPositionChanged: true,
        isStationary: false,
        distanceMovedMeters: 0,
        signalQuality: quality,
        qualityLabel: label,
        timestamp: rawTime,
      }
    }

    // 3. Tính khoảng cách và vận tốc so với mẫu ổn định trước đó
    const distMeters = calculateDistanceMeters(this.lastStableCoords, rawCoords)
    const timeDeltaSec = Math.max(0.2, (rawTime - this.lastTimestamp) / 1000)
    const impliedSpeed = distMeters / timeDeltaSec

    // 4. Kiểm tra đột biến phi lý (Spike / Teleportation)
    // Nếu nhảy vọt quá xa với tốc độ phi lý VÀ độ chính xác mẫu mới kém hơn mẫu cũ
    if (
      impliedSpeed > this.config.maxSpeedMetersPerSec &&
      distMeters > 70 &&
      this.lastStableAccuracy !== null &&
      rawAcc > this.lastStableAccuracy * 1.5
    ) {
      this.consecutiveRejects++
      if (this.consecutiveRejects < 3) {
        // Tạm thời bỏ qua spike này để chờ mẫu xác nhận kế tiếp
        return null
      }
    }

    this.consecutiveRejects = 0

    // 5. Ngưỡng vùng đệm đứng yên (Deadband)
    // Nếu khoảng cách dịch chuyển nhỏ hơn ngưỡng deadband VÀ độ chính xác không chênh lệch đột biến
    if (distMeters < this.config.deadbandMeters) {
      // Người dùng đứng yên: Giữ cố định tọa độ trước đó, chỉ cập nhật độ chính xác
      if (this.lastStableAccuracy === null || rawAcc < this.lastStableAccuracy) {
        this.lastStableAccuracy = rawAcc
      }
      this.lastTimestamp = rawTime

      return {
        coords: this.lastStableCoords,
        accuracy: this.lastStableAccuracy,
        isPositionChanged: false, // Báo cho marker KHÔNG dịch chuyển, giữ cố định 100%
        isStationary: true,
        distanceMovedMeters: distMeters,
        signalQuality: quality,
        qualityLabel: label,
        timestamp: rawTime,
      }
    }

    // 6. Làm mịn tọa độ khi di chuyển (Exponential Moving Average)
    // Hệ số alpha: tín hiệu càng chính xác thì alpha càng lớn (phản hồi nhạy hơn)
    let alpha = this.config.smoothingFactor
    if (rawAcc <= 15) {
      alpha = 0.65 // Rất chính xác -> bám sát chuyển động
    } else if (rawAcc <= 40) {
      alpha = 0.45
    } else {
      alpha = 0.28 // Kém chính xác -> làm mịn mạnh để triệt rung lắc
    }

    // Nếu dịch chuyển xa đáng kể (> 60m) thì đẩy nhanh mức bắt kịp
    if (distMeters > 60) {
      alpha = Math.min(0.85, alpha + 0.3)
    }

    const smoothedLng = this.lastStableCoords[0] + alpha * (rawLng - this.lastStableCoords[0])
    const smoothedLat = this.lastStableCoords[1] + alpha * (rawLat - this.lastStableCoords[1])
    const smoothedCoords: [number, number] = [smoothedLng, smoothedLat]

    this.lastStableCoords = smoothedCoords
    this.lastStableAccuracy = rawAcc
    this.lastTimestamp = rawTime

    return {
      coords: smoothedCoords,
      accuracy: rawAcc,
      isPositionChanged: true,
      isStationary: false,
      distanceMovedMeters: distMeters,
      signalQuality: quality,
      qualityLabel: label,
      timestamp: rawTime,
    }
  }

  /**
   * Lấy tọa độ ổn định hiện tại
   */
  public getLastStablePosition(): [number, number] | null {
    return this.lastStableCoords
  }

  /**
   * Reset bộ lọc khi người dùng đổi chế độ hoặc ngắt kết nối
   */
  public reset() {
    this.lastStableCoords = null
    this.lastStableAccuracy = null
    this.lastTimestamp = 0
    this.consecutiveRejects = 0
  }
}

/** Thể hiện mặc định dùng cho toàn ứng dụng */
export const defaultGpsStabilizer = new GpsSignalStabilizer()
