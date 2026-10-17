#!/usr/bin/env node

/**
 * ==============================================================================
 * LOCA INTERACTIVE MOBILE SERVICE SIMULATOR ENGINE (v2.0)
 * Hệ thống mô phỏng & điều khiển di chuyển dịch vụ lưu động thời gian thực.
 *
 * Tính năng nổi bật trong bản thiết kế v2:
 * 1. Thuật toán Arc-Length Geodesic Interpolation: Nội suy đều đặn theo chiều dài
 *    cung đường thực tế (Arc-Length Parameterization), bảo đảm vận tốc xe luôn
 *    chính xác đến từng mét theo đúng km/h cấu hình, loại bỏ triệt để hiện tượng
 *    xe bị bò chậm / giật cục tại các khúc cua có mật độ điểm polyline dày.
 * 2. Lộ trình khép kín 2 chiều (Round-Trip / Circuit Mode): Tự động tìm tuyến đi
 *    và tuyến về qua Goong Directions API theo đúng chiều lưu thông đường bộ,
 *    không đi lùi ngược chiều trên đường có dải phân cách hoặc đường 1 chiều.
 * 3. Điểm dừng thương mại / Dịch vụ (Dwell Time): Tự động đỗ xe phục vụ khách
 *    tại các trạm dừng với đồng hồ đếm ngược chân thực.
 * 4. Tính toán góc la bàn & Hướng di chuyển (Heading / Bearing 0° - 360°):
 *    Hiển thị mũi tên la bàn động và phương hướng địa lý chi tiết.
 * 5. Bộ đệm lộ trình thông minh (Route Cache): Tự động lưu cache các tuyến Goong
 *    vào .route-cache.json, khởi động tức thì, chống lỗi mạng và quá hạn quota.
 * 6. Cơ chế Tự động kết nối lại (Auto-Reconnect) & Dual-layer JWT Token Lifecycle:
 *    Tự động hồi phục khi API Server bật sau hoặc bị ngắt quãng.
 * ==============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Bảng màu ANSI chuẩn mực và hiện đại
const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  underline: '\x1b[4m',

  // Foreground
  black: '\x1b[30m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',

  // Bright
  brightRed: '\x1b[91m',
  brightGreen: '\x1b[92m',
  brightYellow: '\x1b[93m',
  brightBlue: '\x1b[94m',
  brightMagenta: '\x1b[95m',
  brightCyan: '\x1b[96m',
  brightWhite: '\x1b[97m',

  // Background
  bgBlue: '\x1b[44m',
  bgDark: '\x1b[40m',
  bgTeal: '\x1b[46m',
};

// Đọc tham số dòng lệnh
const args = process.argv.slice(2);
const apiArg = args.find((a) => a.startsWith('--api='));
const isHeadless = args.includes('--headless') || !process.stdin.isTTY;

const API_BASE = apiArg ? apiArg.split('=')[1] : (process.env.API_BASE || 'http://localhost:3000');
const CONFIGS_DIR = path.join(__dirname, 'configs');
const CACHE_FILE = path.join(CONFIGS_DIR, '.route-cache.json');
const GOONG_API_KEY =
  process.env.VITE_GOONG_API_KEY ||
  process.env.GOONG_API_KEY ||
  'koWLsUj8bzVctiHU9fJVVHcHsbnJlz6iaFj1W5Yx';

// ─────────────────────────────────────────────────────────────────────────────
// TOÁN HỌC & XỬ LÝ KHÔNG GIAN ĐỊA LÝ (GEODESICS & MATH)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tính khoảng cách địa lý chính xác (mét) theo công thức Haversine
 */
function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Tính góc la bàn (bearing / heading 0° - 360°) từ điểm P1 đến điểm P2
 */
function calculateBearing(p1, p2) {
  const lat1 = (p1.lat * Math.PI) / 180;
  const lat2 = (p2.lat * Math.PI) / 180;
  const dLon = ((p2.lng - p1.lng) * Math.PI) / 180;

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

/**
 * Chuyển đổi góc bearing thành thông tin la bàn chi tiết
 */
function getCompassInfo(bearing) {
  const b = (bearing + 360) % 360;
  if (b >= 337.5 || b < 22.5) return { arrow: '↑', code: 'N', label: 'Bắc' };
  if (b >= 22.5 && b < 67.5) return { arrow: '↗', code: 'NE', label: 'Đông Bắc' };
  if (b >= 67.5 && b < 112.5) return { arrow: '→', code: 'E', label: 'Đông' };
  if (b >= 112.5 && b < 157.5) return { arrow: '↘', code: 'SE', label: 'Đông Nam' };
  if (b >= 157.5 && b < 202.5) return { arrow: '↓', code: 'S', label: 'Nam' };
  if (b >= 202.5 && b < 247.5) return { arrow: '↙', code: 'SW', label: 'Tây Nam' };
  if (b >= 247.5 && b < 292.5) return { arrow: '←', code: 'W', label: 'Tây' };
  return { arrow: '↖', code: 'NW', label: 'Tây Bắc' };
}

/**
 * Giải mã chuỗi Encoded Polyline của Goong/Google Maps thành mảng tọa độ {lat, lng}
 */
function decodePolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return [];
  const points = [];
  let index = 0,
    len = encoded.length;
  let lat = 0,
    lng = 0;
  while (index < len) {
    let b,
      shift = 0,
      result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({
      lat: Number((lat / 1e5).toFixed(6)),
      lng: Number((lng / 1e5).toFixed(6)),
    });
  }
  return points;
}

/**
 * Thuật toán nội suy theo chiều dài cung đường thực tế (Uniform Geodesic Arc-Length Interpolation).
 *
 * Khắc phục triệt để nhược điểm của việc nội suy từng cặp điểm phụ thuộc mật độ polyline.
 * Thuật toán phân bổ các bước di chuyển hoàn toàn đều đặn theo đúng khoảng cách stepDistMeters.
 */
function interpolateUniformArcLength(rawPoints, stepDistMeters) {
  if (!rawPoints || rawPoints.length === 0) return [];
  if (rawPoints.length === 1) {
    return [{ lat: rawPoints[0].lat, lng: rawPoints[0].lng, bearing: 0, distAlongM: 0 }];
  }

  // 1. Lọc bỏ các điểm trùng lặp cực nhỏ (< 0.2m)
  const clean = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length; i++) {
    const prev = clean[clean.length - 1];
    const curr = rawPoints[i];
    const d = haversineDistanceMeters(prev.lat, prev.lng, curr.lat, curr.lng);
    if (d >= 0.2) {
      clean.push(curr);
    }
  }

  if (clean.length === 1) {
    return [{ lat: clean[0].lat, lng: clean[0].lng, bearing: 0, distAlongM: 0 }];
  }

  // 2. Tính mảng khoảng cách tích lũy (Cumulative Distances)
  const cumDists = [0];
  for (let i = 0; i < clean.length - 1; i++) {
    const d = haversineDistanceMeters(clean[i].lat, clean[i].lng, clean[i + 1].lat, clean[i + 1].lng);
    cumDists.push(cumDists[i] + d);
  }
  const totalLength = cumDists[cumDists.length - 1];

  if (totalLength < 1.0) {
    return [{ lat: clean[0].lat, lng: clean[0].lng, bearing: 0, distAlongM: 0 }];
  }

  // 3. Lấy mẫu đều đặn cách nhau đúng stepDistMeters dọc theo cung đường
  const steps = [];
  let currentSegIndex = 0;
  const numSteps = Math.max(1, Math.floor(totalLength / stepDistMeters));

  for (let s = 0; s <= numSteps; s++) {
    const targetDist = Math.min(totalLength, s * stepDistMeters);

    while (
      currentSegIndex < clean.length - 2 &&
      cumDists[currentSegIndex + 1] < targetDist
    ) {
      currentSegIndex++;
    }

    const segStartDist = cumDists[currentSegIndex];
    const segEndDist = cumDists[currentSegIndex + 1];
    const segLength = segEndDist - segStartDist;

    const p1 = clean[currentSegIndex];
    const p2 = clean[currentSegIndex + 1];

    let t = segLength > 0 ? (targetDist - segStartDist) / segLength : 0;
    t = Math.max(0, Math.min(1, t));

    const lat = Number((p1.lat + (p2.lat - p1.lat) * t).toFixed(6));
    const lng = Number((p1.lng + (p2.lng - p1.lng) * t).toFixed(6));
    const bearing = Math.round(calculateBearing(p1, p2));

    steps.push({
      lat,
      lng,
      bearing,
      distAlongM: Math.round(targetDist),
      totalLengthM: Math.round(totalLength),
    });
  }

  // Luôn đảm bảo điểm cuối cùng khớp chính xác với đích đến
  const lastRaw = clean[clean.length - 1];
  const lastStep = steps[steps.length - 1];
  if (
    haversineDistanceMeters(lastStep.lat, lastStep.lng, lastRaw.lat, lastRaw.lng) > 1.0
  ) {
    const prevPt = clean[clean.length - 2];
    steps.push({
      lat: lastRaw.lat,
      lng: lastRaw.lng,
      bearing: Math.round(calculateBearing(prevPt, lastRaw)),
      distAlongM: Math.round(totalLength),
      totalLengthM: Math.round(totalLength),
    });
  }

  return steps;
}

// ─────────────────────────────────────────────────────────────────────────────
// BỘ NHỚ ĐỆM TUYẾN ĐƯỜNG (ROUTE CACHE) & GOONG DIRECTIONS
// ─────────────────────────────────────────────────────────────────────────────

class RouteCache {
  constructor(filePath = CACHE_FILE) {
    this.filePath = filePath;
    this.cache = {};
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        this.cache = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      }
    } catch (e) {
      this.cache = {};
    }
  }

  save() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.cache, null, 2), 'utf-8');
    } catch (e) {
      // Ignore cache write error
    }
  }

  get(origin, destination) {
    const key = `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}_TO_${destination.lat.toFixed(6)},${destination.lng.toFixed(6)}`;
    return this.cache[key] || null;
  }

  set(origin, destination, data) {
    const key = `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}_TO_${destination.lat.toFixed(6)},${destination.lng.toFixed(6)}`;
    this.cache[key] = data;
    this.save();
  }
}

const routeCache = new RouteCache();

/**
 * Gọi Goong Directions API với cơ chế tự động nạp Cache & Fallback an toàn
 */
async function fetchGoongLeg(origin, destination, apiKey = GOONG_API_KEY) {
  // 1. Kiểm tra Cache trước
  const cached = routeCache.get(origin, destination);
  if (cached && cached.points && cached.points.length > 1) {
    return cached;
  }

  // 2. Gọi Goong Directions API
  try {
    const url = `https://rsapi.goong.io/Direction?origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&vehicle=bike&api_key=${apiKey}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        const polyline = route.overview_polyline ? route.overview_polyline.points : null;
        if (polyline) {
          const points = decodePolyline(polyline);
          const leg = route.legs && route.legs[0] ? route.legs[0] : {};
          const result = {
            points,
            distanceText: leg.distance ? leg.distance.text : '',
            durationText: leg.duration ? leg.duration.text : '',
            startAddress: leg.start_address || origin.label || '',
            endAddress: leg.end_address || destination.label || '',
          };
          routeCache.set(origin, destination, result);
          return result;
        }
      }
    }
  } catch (err) {
    // API bận hoặc mất mạng
  }

  // 3. Fallback: Nếu không gọi được API, tự động nội suy đoạn thẳng nối 2 điểm
  const fallbackPoints = [
    { lat: origin.lat, lng: origin.lng },
    { lat: destination.lat, lng: destination.lng },
  ];
  const dist = haversineDistanceMeters(origin.lat, origin.lng, destination.lat, destination.lng);
  return {
    points: fallbackPoints,
    distanceText: `${(dist / 1000).toFixed(2)} km`,
    durationText: 'Tự động',
    startAddress: origin.label || 'Điểm đầu',
    endAddress: destination.label || 'Điểm cuối',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// QUẢN LÝ NHẬT KÝ & TIỆN ÍCH AUTH
// ─────────────────────────────────────────────────────────────────────────────

class ActivityLogger {
  constructor(maxLines = 6) {
    this.maxLines = maxLines;
    this.logs = [];
  }

  log(msg, type = 'info') {
    const now = new Date().toLocaleTimeString('vi-VN');
    let color = C.dim;
    if (type === 'success') color = C.brightGreen;
    if (type === 'warn') color = C.brightYellow;
    if (type === 'error') color = C.brightRed;
    if (type === 'action') color = C.brightCyan;
    if (type === 'dwell') color = C.brightMagenta;

    this.logs.unshift({
      time: now,
      msg,
      color,
    });

    if (this.logs.length > this.maxLines) {
      this.logs.pop();
    }
  }

  getLogs() {
    return this.logs;
  }
}

const logger = new ActivityLogger(6);

function isTokenExpired(token) {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return true;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    if (!payload.exp) return false;
    return Date.now() >= payload.exp * 1000 - 60000;
  } catch (e) {
    return true;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SERVICE SIMULATOR ENGINE (CLASS MÔ PHỎNG DỊCH VỤ)
// ─────────────────────────────────────────────────────────────────────────────

class ServiceSimulator {
  constructor(config, index) {
    this.index = index;
    this.config = config;
    this.selected = true;

    // Trạng thái: 'IDLE' | 'RUNNING' | 'DWELLING' | 'PAUSED' | 'STOPPED' | 'ERROR' | 'CONNECTING'
    this.status = 'IDLE';
    this.isOperating = true;

    this.token = null;
    this.timer = null;
    this.reconnectTimer = null;

    this.speedKmH = config.speedKmH || 20;
    this.intervalMs = config.intervalMs || 2500;
    this.dwellSeconds = typeof config.dwellSeconds === 'number' ? config.dwellSeconds : 15;
    this.dwellRemaining = 0;

    // Lộ trình đa chặng (Multi-leg Routes)
    // Mỗi chặng là 1 mảng các steps đã nội suy Arc-Length chuẩn xác
    this.legs = [];
    this.legDetails = [];
    this.currentLegIndex = 0;
    this.currentStepIndex = 0;

    this.coords = config.origin || (config.waypoints && config.waypoints[0]) || { lat: 0, lng: 0 };
    this.currentBearing = 0;

    this.lastHttpCode = null;
    this.lastUpdated = null;
    this.totalDistanceM = 0;
    this.totalUpdates = 0;

    // Khởi tạo sơ bộ các bước để sẵn sàng chạy ngay
    const initialWaypoints = config.waypoints || [config.origin, config.destination];
    const initialSteps = interpolateUniformArcLength(initialWaypoints, 15);
    this.legs = [initialSteps];
    this.legDetails = [
      {
        name: 'Tuyến đường mặc định',
        from: config.origin?.label || 'Điểm A',
        to: config.destination?.label || 'Điểm B',
        distanceText: '---',
      },
    ];
  }

  /**
   * Tính bước di chuyển (mét) trong 1 tick
   */
  getStepDistanceMeters() {
    const speedMs = (this.speedKmH * 1000) / 3600;
    const intervalSec = this.intervalMs / 1000;
    return Math.max(1.0, speedMs * intervalSec);
  }

  /**
   * Khởi tạo và nạp toàn bộ các chặng đường (Outbound + Inbound) qua Goong Directions
   */
  async initRoute() {
    const stepDist = this.getStepDistanceMeters();
    const mode = this.config.mode || 'roundtrip'; // 'roundtrip' | 'circuit' | 'loop'

    this.legs = [];
    this.legDetails = [];

    const origin = this.config.origin || this.config.waypoints?.[0];
    const destination = this.config.destination || this.config.waypoints?.[1];

    if (!origin || !destination) {
      logger.log(`[${this.config.name}] Thiếu thông tin origin/destination!`, 'error');
      return;
    }

    if (mode === 'roundtrip') {
      // 1. Chặng đi: Origin -> Destination
      const outbound = await fetchGoongLeg(origin, destination);
      const outboundSteps = interpolateUniformArcLength(outbound.points, stepDist);
      this.legs.push(outboundSteps);
      this.legDetails.push({
        name: 'Chặng đi',
        from: outbound.startAddress || origin.label,
        to: outbound.endAddress || destination.label,
        distanceText: outbound.distanceText,
      });

      // 2. Chặng về: Destination -> Origin (Tự động tìm theo đường phố thực tế)
      const inbound = await fetchGoongLeg(destination, origin);
      const inboundSteps = interpolateUniformArcLength(inbound.points, stepDist);
      this.legs.push(inboundSteps);
      this.legDetails.push({
        name: 'Chặng về',
        from: inbound.startAddress || destination.label,
        to: inbound.endAddress || origin.label,
        distanceText: inbound.distanceText,
      });

      logger.log(
        `[${this.config.name}] Tuyến 2 chiều khép kín: Đi ${outbound.distanceText} (${outboundSteps.length} bước) ⇄ Về ${inbound.distanceText} (${inboundSteps.length} bước)`,
        'success',
      );
    } else {
      // Chế độ 1 chặng đơn giản
      const legData = await fetchGoongLeg(origin, destination);
      const steps = interpolateUniformArcLength(legData.points, stepDist);
      this.legs.push(steps);
      this.legDetails.push({
        name: 'Tuyến đường',
        from: legData.startAddress,
        to: legData.endAddress,
        distanceText: legData.distanceText,
      });
      logger.log(
        `[${this.config.name}] Lộ trình: ${legData.distanceText} (${steps.length} bước đều đặn)`,
        'success',
      );
    }

    this.currentLegIndex = 0;
    this.currentStepIndex = 0;
    if (this.legs[0] && this.legs[0].length > 0) {
      this.coords = { lat: this.legs[0][0].lat, lng: this.legs[0][0].lng };
      this.currentBearing = this.legs[0][0].bearing || 0;
    }
  }

  /**
   * Thay đổi vận tốc xe và tự động tính toán lại bước di chuyển mượt mà
   */
  changeSpeed(delta) {
    const newSpeed = Math.max(5, Math.min(100, this.speedKmH + delta));
    if (newSpeed === this.speedKmH) return;

    this.speedKmH = newSpeed;
    const stepDist = this.getStepDistanceMeters();

    // Tái cấu trúc lại bước di chuyển cho từng chặng theo vận tốc mới
    // Đồng thời bảo toàn tỷ lệ tiến độ hiện tại để không bị nhảy giật
    for (let l = 0; l < this.legs.length; l++) {
      const leg = this.legs[l];
      if (!leg || leg.length === 0) continue;

      const rawPoints = leg.map((s) => ({ lat: s.lat, lng: s.lng }));
      const currentRatio =
        l === this.currentLegIndex && leg.length > 0
          ? this.currentStepIndex / leg.length
          : 0;

      const newSteps = interpolateUniformArcLength(rawPoints, stepDist);
      this.legs[l] = newSteps;

      if (l === this.currentLegIndex) {
        this.currentStepIndex = Math.min(
          newSteps.length - 1,
          Math.floor(currentRatio * newSteps.length),
        );
      }
    }

    logger.log(`[${this.config.name}] Vận tốc điều chỉnh thành ${this.speedKmH} km/h`, 'action');
  }

  /**
   * Xác thực và kiểm tra tính hợp lệ của token trước mỗi request
   */
  async ensureValidToken() {
    if (!this.token || isTokenExpired(this.token)) {
      return await this.authenticate();
    }
    return true;
  }

  /**
   * Đăng nhập lấy JWT Access Token với cơ chế tự phục hồi kết nối
   */
  async authenticate() {
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: this.config.ownerEmail,
          password: this.config.ownerPassword,
        }),
      });

      if (!res.ok) {
        this.status = 'ERROR';
        this.lastHttpCode = res.status;
        logger.log(`[${this.config.name}] Đăng nhập thất bại (HTTP ${res.status})`, 'error');
        this.scheduleReconnect();
        return false;
      }

      const data = await res.json();
      this.token = data.accessToken || data.token;
      logger.log(`[${this.config.name}] Xác thực tài khoản thành công!`, 'success');
      return true;
    } catch (err) {
      this.status = 'CONNECTING';
      this.lastHttpCode = 'OFFLINE';
      logger.log(
        `[${this.config.name}] Chưa kết nối được API Server (${err.message}). Đang đợi kết nối lại...`,
        'warn',
      );
      this.scheduleReconnect();
      return false;
    }
  }

  /**
   * Tự động thử kết nối lại khi API Server chưa bật hoặc bị ngắt quãng
   */
  scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      if (this.status === 'ERROR' || this.status === 'CONNECTING') {
        const ok = await this.authenticate();
        if (ok) {
          this.status = 'RUNNING';
          this.start();
        }
      }
    }, 4000);
  }

  /**
   * Bật / Tắt trạng thái hoạt động kinh doanh (AVAILABLE ⇄ OFFLINE)
   */
  async toggleOperating(isRetry = false) {
    this.isOperating = !this.isOperating;
    const targetStatus = this.isOperating ? 'AVAILABLE' : 'OFFLINE';
    const hasToken = await this.ensureValidToken();
    if (!hasToken) return;

    try {
      const res = await fetch(`${API_BASE}/services/${this.config.serviceId}/operating-status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({
          isActive: this.isOperating,
          status: targetStatus,
        }),
      });

      if (res.status === 401 && !isRetry) {
        this.token = null;
        const reauthOk = await this.authenticate();
        if (reauthOk) {
          this.isOperating = !this.isOperating; // hoàn cờ trước retry
          return await this.toggleOperating(true);
        }
      }

      if (res.ok) {
        logger.log(
          `[${this.config.name}] ${this.isOperating ? 'ĐÃ BẬT HOẠT ĐỘNG (Online/Sẵn sàng)' : 'ĐÃ TẮT HOẠT ĐỘNG (Offline/Đóng cửa)'}`,
          this.isOperating ? 'success' : 'warn',
        );
      } else {
        logger.log(`[${this.config.name}] Đổi trạng thái lỗi: HTTP ${res.status}`, 'error');
      }
    } catch (err) {
      logger.log(`[${this.config.name}] Lỗi kết nối API: ${err.message}`, 'error');
    }
  }

  /**
   * Gửi tọa độ GPS thời gian thực về Backend Server
   */
  async sendPresence(coords, isRetry = false) {
    const hasToken = await this.ensureValidToken();
    if (!hasToken) return false;

    try {
      const res = await fetch(`${API_BASE}/services/${this.config.serviceId}/presence`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
        },
        body: JSON.stringify({
          status: this.isOperating ? 'AVAILABLE' : 'OFFLINE',
          locationSharingEnabled: this.isOperating,
          latitude: coords.lat,
          longitude: coords.lng,
          accuracyM: 3.5,
          bearing: coords.bearing || 0,
          speedKmH: this.config.speedKmH || 25,
        }),
      });

      this.lastHttpCode = res.status;
      this.lastUpdated = new Date().toLocaleTimeString('vi-VN');

      if (res.status === 401 && !isRetry) {
        this.token = null;
        const reauthOk = await this.authenticate();
        if (reauthOk) {
          return await this.sendPresence(coords, true);
        }
        return false;
      }

      if (res.ok) {
        this.totalUpdates++;
        return true;
      }
      return false;
    } catch (err) {
      this.lastHttpCode = 'ERR';
      this.scheduleReconnect();
      return false;
    }
  }

  /**
   * Kích hoạt điểm dừng phục vụ khách (Dwell Station)
   */
  triggerDwell(seconds = null) {
    this.status = 'DWELLING';
    this.dwellRemaining = seconds !== null ? seconds : this.dwellSeconds;
    const currentLegInfo = this.legDetails[this.currentLegIndex] || {};
    logger.log(
      `[${this.config.name}] DỪNG PHỤC VỤ KHÁCH tại ${currentLegInfo.to || 'trạm dừng'} (${this.dwellRemaining}s)`,
      'dwell',
    );
  }

  /**
   * Bắt đầu chạy mô phỏng
   */
  async start() {
    if (this.status === 'RUNNING' || this.status === 'DWELLING') return;

    const ok = await this.ensureValidToken();
    if (!ok) {
      this.scheduleReconnect();
      return;
    }

    this.status = 'RUNNING';
    logger.log(`[${this.config.name}] Bắt đầu di chuyển...`, 'action');

    // Bắn nhịp đầu tiên
    await this.tick();

    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.tick();
    }, this.intervalMs);
  }

  pause() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.status = 'PAUSED';
    logger.log(`[${this.config.name}] Đã tạm dừng tại tọa độ hiện tại.`, 'warn');
  }

  resume() {
    if (this.status !== 'PAUSED') return;
    this.status = 'RUNNING';
    logger.log(`[${this.config.name}] Tiếp tục hành trình...`, 'action');

    this.tick();
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.tick();
    }, this.intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.status = 'STOPPED';
    this.currentLegIndex = 0;
    this.currentStepIndex = 0;
    this.dwellRemaining = 0;

    if (this.legs[0] && this.legs[0].length > 0) {
      this.coords = { lat: this.legs[0][0].lat, lng: this.legs[0][0].lng };
      this.currentBearing = this.legs[0][0].bearing || 0;
      this.sendPresence(this.coords);
    }
    logger.log(`[${this.config.name}] Đã dừng và hoàn nguyên về điểm xuất phát.`, 'dim');
  }

  /**
   * Nhảy tới chặng tiếp theo (phím W)
   */
  skipToNextLeg() {
    this.currentLegIndex = (this.currentLegIndex + 1) % this.legs.length;
    this.currentStepIndex = 0;
    this.status = 'RUNNING';
    const legInfo = this.legDetails[this.currentLegIndex] || {};
    logger.log(`[${this.config.name}] Chuyển sang ${legInfo.name}: ${legInfo.from} ➔ ${legInfo.to}`, 'action');
    this.tick();
  }

  /**
   * Nhịp xử lý chính của xe mô phỏng
   */
  async tick() {
    const currentLeg = this.legs[this.currentLegIndex];
    if (!currentLeg || currentLeg.length === 0) return;

    // Xử lý trạng thái dừng đỗ phục vụ (DWELLING)
    if (this.status === 'DWELLING') {
      const step = currentLeg[this.currentStepIndex] || currentLeg[currentLeg.length - 1];
      this.coords = { lat: step.lat, lng: step.lng };
      this.currentBearing = step.bearing || 0;

      await this.sendPresence(this.coords);

      this.dwellRemaining = Math.max(0, this.dwellRemaining - Math.round(this.intervalMs / 1000));
      if (this.dwellRemaining <= 0) {
        // Hết thời gian đỗ, chuyển sang chặng tiếp theo và tiếp tục di chuyển
        this.currentLegIndex = (this.currentLegIndex + 1) % this.legs.length;
        this.currentStepIndex = 0;
        this.status = 'RUNNING';
        const nextLegInfo = this.legDetails[this.currentLegIndex] || {};
        logger.log(
          `[${this.config.name}] Rời trạm dừng, bắt đầu ${nextLegInfo.name}: ${nextLegInfo.from} ➔ ${nextLegInfo.to}`,
          'action',
        );
      }
      return;
    }

    if (this.status !== 'RUNNING') return;

    // Lấy tọa độ bước hiện tại
    const step = currentLeg[this.currentStepIndex];
    this.coords = { lat: step.lat, lng: step.lng };
    this.currentBearing = step.bearing || 0;

    const ok = await this.sendPresence(this.coords);

    if (ok && isHeadless) {
      const progress = `${this.currentStepIndex + 1}/${currentLeg.length}`;
      const compass = getCompassInfo(this.currentBearing);
      console.log(
        `[${this.lastUpdated}] [${this.config.name}] ${compass.arrow} ${compass.code} (${this.currentBearing}°) ${step.lat.toFixed(6)}, ${step.lng.toFixed(6)} [${progress}] → 200 OK`,
      );
    }

    // Tiến bước tiếp theo
    this.currentStepIndex++;

    // Kiểm tra chạm đích của chặng hiện tại
    if (this.currentStepIndex >= currentLeg.length) {
      const currentLegInfo = this.legDetails[this.currentLegIndex] || {};

      if (this.dwellSeconds > 0) {
        // Vào chế độ dừng phục vụ khách tại đích
        this.triggerDwell(this.dwellSeconds);
      } else {
        // Chuyển ngay sang chặng kế tiếp
        this.currentLegIndex = (this.currentLegIndex + 1) % this.legs.length;
        this.currentStepIndex = 0;
        const nextLegInfo = this.legDetails[this.currentLegIndex] || {};
        logger.log(
          `[${this.config.name}] Chạm đích ${currentLegInfo.to}, chuyển tiếp sang ${nextLegInfo.name}`,
          'dim',
        );
      }
    }
  }

  getProgressPercent() {
    const currentLeg = this.legs[this.currentLegIndex];
    if (!currentLeg || currentLeg.length === 0) return 0;
    return Math.round(((this.currentStepIndex + 1) / currentLeg.length) * 100);
  }

  renderProgressBar(width = 10) {
    const pct = Math.min(100, Math.max(0, this.getProgressPercent()));
    const filled = Math.round((pct / 100) * width);
    const empty = width - filled;
    return `${'█'.repeat(filled)}${'░'.repeat(empty)}`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// GIAO DIỆN BẢNG ĐIỀU KHIỂN TƯƠNG TÁC (TUI CONTROLLER)
// ─────────────────────────────────────────────────────────────────────────────

class SimulatorTUI {
  constructor(simulators) {
    this.simulators = simulators;
    this.renderTimer = null;
    this.isRunning = true;
  }

  async init() {
    if (!process.stdin.isTTY || isHeadless) {
      console.log(
        `${C.yellow}Chạy ở chế độ Headless / Non-TTY. Đang nạp lộ trình Arc-Length 2 chiều...${C.reset}`,
      );
      await Promise.all(this.simulators.map((s) => s.initRoute()));
      console.log(
        `${C.brightGreen}Đã nạp xong lộ trình Goong Directions! Tự động khởi động tất cả dịch vụ...${C.reset}`,
      );
      for (const sim of this.simulators) {
        sim.start();
      }
      return;
    }

    // Bật chế độ nhận phím trực tiếp (Raw Mode)
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdin.resume();

    // Ẩn con trỏ terminal
    process.stdout.write('\x1b[?25l');

    process.stdin.on('keypress', (str, key) => {
      this.handleKeypress(str, key);
    });

    // Vòng lặp cập nhật màn hình
    this.render();
    this.renderTimer = setInterval(() => {
      this.render();
    }, 700);

    // Tự động nạp lộ trình Goong Directions và khởi chạy
    logger.log('Đang nạp lộ trình Arc-Length 2 chiều từ Goong Directions...', 'action');
    Promise.all(this.simulators.map((s) => s.initRoute())).then(() => {
      logger.log('Đã nạp xong lộ trình khép kín! Bắt đầu lăn bánh tất cả các xe...', 'success');
      for (const sim of this.simulators) {
        sim.start();
      }
      this.render();
    });
  }

  handleKeypress(str, key) {
    if (!key) return;

    // Thoát khi bấm Ctrl+C hoặc Q
    if ((key.ctrl && key.name === 'c') || key.name === 'q') {
      this.shutdown();
      return;
    }

    // Phím số 1..9 để chọn/bỏ chọn từng xe
    const num = parseInt(key.name || str, 10);
    if (!isNaN(num) && num >= 1 && num <= this.simulators.length) {
      const target = this.simulators[num - 1];
      target.selected = !target.selected;
      logger.log(
        `Đã ${target.selected ? 'chọn' : 'bỏ chọn'} [Xe ${num}] ${target.config.name}`,
        'action',
      );
      this.render();
      return;
    }

    // Phím A: Chọn tất cả hoặc bỏ chọn tất cả
    if (key.name === 'a') {
      const allSelected = this.simulators.every((s) => s.selected);
      for (const sim of this.simulators) {
        sim.selected = !allSelected;
      }
      logger.log(
        allSelected ? 'Đã bỏ chọn tất cả các xe' : 'Đã chọn toàn bộ tất cả các xe',
        'action',
      );
      this.render();
      return;
    }

    // Phím T: Bật / Tắt trạng thái hoạt động kinh doanh của các xe đã chọn
    if (key.name === 't') {
      const targets = this.simulators.filter((s) => s.selected);
      if (targets.length === 0) {
        logger.log('Chưa chọn xe nào để đổi trạng thái hoạt động! Nhấn [1..N] để chọn.', 'warn');
      } else {
        for (const sim of targets) sim.toggleOperating();
      }
      this.render();
      return;
    }

    // Phím S hoặc Space: Bắt đầu chạy các xe được chọn
    if (key.name === 's' || key.name === 'space') {
      const targets = this.simulators.filter((s) => s.selected);
      if (targets.length === 0) {
        logger.log('Chưa chọn xe nào! Nhấn [1..N] hoặc [A] để chọn xe.', 'warn');
      } else {
        for (const sim of targets) {
          if (sim.status === 'PAUSED') {
            sim.resume();
          } else {
            sim.start();
          }
        }
      }
      this.render();
      return;
    }

    // Phím P: Tạm dừng
    if (key.name === 'p') {
      const targets = this.simulators.filter(
        (s) => s.selected && (s.status === 'RUNNING' || s.status === 'DWELLING'),
      );
      if (targets.length === 0) {
        logger.log('Không có xe nào được chọn đang chạy để tạm dừng.', 'warn');
      } else {
        for (const sim of targets) sim.pause();
      }
      this.render();
      return;
    }

    // Phím R: Tiếp tục
    if (key.name === 'r') {
      const targets = this.simulators.filter((s) => s.selected && s.status === 'PAUSED');
      if (targets.length === 0) {
        logger.log('Không có xe nào được chọn đang tạm dừng để tiếp tục.', 'warn');
      } else {
        for (const sim of targets) sim.resume();
      }
      this.render();
      return;
    }

    // Phím D: Kích hoạt / buộc dừng phục vụ khách tại chỗ (Dwell Stop)
    if (key.name === 'd') {
      const targets = this.simulators.filter((s) => s.selected);
      for (const sim of targets) {
        if (sim.status === 'DWELLING') {
          sim.dwellRemaining = 0; // huỷ dừng, đi tiếp ngay
        } else {
          sim.triggerDwell(15);
        }
      }
      this.render();
      return;
    }

    // Phím W: Nhảy sang chặng tiếp theo (Skip Leg)
    if (key.name === 'w') {
      const targets = this.simulators.filter((s) => s.selected);
      for (const sim of targets) sim.skipToNextLeg();
      this.render();
      return;
    }

    // Phím X: Dừng & Hủy (Reset)
    if (key.name === 'x') {
      const targets = this.simulators.filter((s) => s.selected && s.status !== 'IDLE');
      if (targets.length === 0) {
        logger.log('Không có xe nào đang hoạt động để dừng/hủy.', 'warn');
      } else {
        for (const sim of targets) sim.stop();
      }
      this.render();
      return;
    }

    // Phím +: Tăng tốc độ
    if (str === '+' || str === '=') {
      const targets = this.simulators.filter((s) => s.selected);
      for (const sim of targets) sim.changeSpeed(5);
      this.render();
      return;
    }

    // Phím -: Giảm tốc độ
    if (str === '-' || str === '_') {
      const targets = this.simulators.filter((s) => s.selected);
      for (const sim of targets) sim.changeSpeed(-5);
      this.render();
      return;
    }

    // Phím C: Xóa màn hình vẽ lại
    if (key.name === 'c') {
      this.render(true);
    }
  }

  render(fullClear = false) {
    if (fullClear) {
      process.stdout.write('\x1b[2J\x1b[H');
    } else {
      process.stdout.write('\x1b[H');
    }

    const now = new Date().toLocaleTimeString('vi-VN');
    const out = [];

    // Header Banner
    out.push(
      `${C.bold}${C.brightCyan}╔════════════════════════════════════════════════════════════════════════════════════════════════════════════╗${C.reset}`,
    );
    out.push(
      `${C.bold}${C.brightCyan}║                     LOCA - SIMULATOR ENGINE v2.0 (ARC-LENGTH ROAD NETWORK)                         ║${C.reset}`,
    );
    out.push(
      `${C.bold}${C.brightCyan}╚════════════════════════════════════════════════════════════════════════════════════════════════════════════╝${C.reset}`,
    );
    out.push(
      `${C.dim}API Server:${C.reset} ${C.bold}${API_BASE}${C.reset}  ${C.dim}|${C.reset}  Thời gian: ${C.yellow}${now}${C.reset}  ${C.dim}|${C.reset}  Đang giả lập: ${C.brightGreen}${this.simulators.length} dịch vụ lưu động${C.reset}`,
    );
    out.push('');

    // Table Header
    out.push(
      `${C.bold}${C.brightWhite}  #  CHỌN  TÊN DỊCH VỤ LƯU ĐỘNG              HOẠT ĐỘNG  TRẠNG THÁI          TIẾN ĐỘ        HƯỚNG & TỌA ĐỘ GPS              TUYẾN ĐƯỜNG               TỐC ĐỘ   HTTP${C.reset}`,
    );
    out.push(
      `${C.dim} ──  ────  ────────────────────────────────  ──────────  ──────────────────  ────────────   ──────────────────────────────  ────────────────────────  ──────   ────${C.reset}`,
    );

    // Render từng xe
    this.simulators.forEach((sim, idx) => {
      const numStr = `[${idx + 1}]`;
      const chkStr = sim.selected ? `${C.brightGreen}[✔]${C.reset}` : `${C.dim}[ ]${C.reset}`;

      // Tên rút gọn 30 ký tự
      const rawName = sim.config.name;
      const nameStr = rawName.length > 30 ? rawName.slice(0, 29) + '…' : rawName.padEnd(30);

      // Trạng thái hoạt động
      const opStr = sim.isOperating
        ? `${C.brightGreen}[BẬT]${C.reset}     `
        : `${C.dim}[TẮT]${C.reset}     `;

      // Status badge
      let statusStr = '';
      switch (sim.status) {
        case 'RUNNING':
          statusStr = `${C.brightGreen}${C.bold}[ĐANG CHẠY]      ${C.reset}`;
          break;
        case 'DWELLING':
          statusStr = `${C.brightMagenta}${C.bold}[ĐỖ XE (${sim.dwellRemaining}s)]    ${C.reset}`;
          break;
        case 'PAUSED':
          statusStr = `${C.brightYellow}${C.bold}[TẠM DỪNG]      ${C.reset}`;
          break;
        case 'STOPPED':
          statusStr = `${C.dim}[ĐÃ DỪNG]        ${C.reset}`;
          break;
        case 'CONNECTING':
          statusStr = `${C.brightYellow}${C.bold}[KẾT NỐI LẠI...] ${C.reset}`;
          break;
        case 'ERROR':
          statusStr = `${C.brightRed}${C.bold}[LỖI MẠNG]       ${C.reset}`;
          break;
        default:
          statusStr = `${C.brightCyan}[CHỜ LỆNH]       ${C.reset}`;
          break;
      }

      // Progress bar & chặng
      const pBar = sim.renderProgressBar(7);
      const pctStr = `${sim.getProgressPercent()}%`.padStart(4);
      const legTag = sim.legs.length > 1 ? `L${sim.currentLegIndex + 1}` : '  ';
      const progressText = `${C.cyan}${pBar}${C.reset} ${pctStr} ${C.dim}${legTag}${C.reset}`;

      // Hướng & Tọa độ la bàn
      const compass = getCompassInfo(sim.currentBearing);
      const lat = sim.coords?.lat ? sim.coords.lat.toFixed(6) : '00.000000';
      const lng = sim.coords?.lng ? sim.coords.lng.toFixed(6) : '00.000000';
      const bearingStr = `${sim.currentBearing}°`.padStart(4);
      const compassText = `${C.brightCyan}${compass.arrow}${compass.code.padEnd(2)}${C.reset} ${C.dim}${bearingStr}${C.reset} ${C.yellow}${lat},${lng}${C.reset}`;

      // Thông tin tuyến đường hiện tại
      const currentLegInfo = sim.legDetails[sim.currentLegIndex] || {};
      const routeRaw = `${currentLegInfo.from || 'A'} ➔ ${currentLegInfo.to || 'B'}`;
      const routeText = (routeRaw.length > 24 ? routeRaw.slice(0, 23) + '…' : routeRaw).padEnd(24);

      // Vận tốc
      const speedText = `${sim.speedKmH} km/h`.padEnd(7);

      // HTTP Code
      let httpText = `${C.dim}---${C.reset}`;
      if (sim.lastHttpCode === 200) {
        httpText = `${C.brightGreen}200${C.reset}`;
      } else if (sim.lastHttpCode) {
        httpText = `${C.brightRed}${sim.lastHttpCode}${C.reset}`;
      }

      out.push(
        ` ${numStr}  ${chkStr}   ${nameStr}  ${opStr} ${statusStr} ${progressText}  ${compassText}  ${routeText}  ${speedText}  ${httpText}`,
      );
    });

    out.push('');

    // Activity Log Box
    out.push(
      `${C.bold}${C.brightWhite}┌─ NHẬT KÝ HOẠT ĐỘNG THỜI GIAN THỰC (ACTIVITY LOG) ────────────────────────────────────────────────────────┐${C.reset}`,
    );
    const logs = logger.getLogs();
    if (logs.length === 0) {
      out.push(
        `│  ${C.dim}Chưa có sự kiện nào. Nhấn [S] để bắt đầu giả lập.${C.reset}`.padEnd(118) +
          '│',
      );
    } else {
      logs.forEach((item) => {
        const line = `│  ${C.dim}[${item.time}]${C.reset} ${item.color}${item.msg}${C.reset}`;
        out.push(line);
      });
      for (let i = logs.length; i < 6; i++) {
        out.push(
          `│                                                                                                          │`,
        );
      }
    }
    out.push(
      `${C.bold}${C.brightWhite}└──────────────────────────────────────────────────────────────────────────────────────────────────────────┘${C.reset}`,
    );

    // Interactive Key Box
    out.push(
      `${C.bold}${C.brightYellow}┌─ BẢNG ĐIỀU KHIỂN & PHÍM TẮT TƯƠNG TÁC (INTERACTIVE CONTROLS) ────────────────────────────────────────────┐${C.reset}`,
    );
    out.push(
      `│  ${C.bold}[1..${this.simulators.length}]${C.reset} Bật/Tắt chọn xe  ${C.dim}│${C.reset}  ${C.bold}[A]${C.reset} Chọn tất cả     ${C.dim}│${C.reset}  ${C.bold}${C.brightCyan}[T]${C.reset} Bật/Tắt hoạt động  ${C.dim}│${C.reset}  ${C.bold}${C.brightYellow}[P]${C.reset} Tạm dừng      │`,
    );
    out.push(
      `│  ${C.bold}${C.brightGreen}[S / Space]${C.reset} Chạy lại      ${C.dim}│${C.reset}  ${C.bold}${C.brightGreen}[R]${C.reset} Tiếp tục        ${C.dim}│${C.reset}  ${C.bold}${C.brightMagenta}[D]${C.reset} Dừng đỗ/Đi tiếp    ${C.dim}│${C.reset}  ${C.bold}${C.brightCyan}[W]${C.reset} Nhảy chặng    │`,
    );
    out.push(
      `│  ${C.bold}[+] / [-]${C.reset} Tốc độ (+/-5)   ${C.dim}│${C.reset}  ${C.bold}${C.brightRed}[X]${C.reset} Reset chặng     ${C.dim}│${C.reset}  ${C.bold}[C]${C.reset} Làm mới màn hình   ${C.dim}│${C.reset}  ${C.bold}[Q]${C.reset} Thoát         │`,
    );
    out.push(
      `${C.bold}${C.brightYellow}└──────────────────────────────────────────────────────────────────────────────────────────────────────────┘${C.reset}`,
    );
    out.push(
      `${C.dim}Mẹo: Mở Web http://localhost:5173 và F5 để quan sát các biểu tượng xe lướt mượt mà trên bản đồ Goong!${C.reset}`,
    );

    process.stdout.write(out.join('\n') + '\n');
  }

  shutdown() {
    if (!this.isRunning) return;
    this.isRunning = false;

    if (this.renderTimer) {
      clearInterval(this.renderTimer);
      this.renderTimer = null;
    }

    for (const sim of this.simulators) {
      sim.stop();
    }

    process.stdout.write('\x1b[?25h');
    process.stdout.write('\n\n' + `${C.brightYellow}Đã dừng toàn bộ giả lập. Tạm biệt!${C.reset}\n`);
    process.exit(0);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// KHỞI ĐỘNG HỆ THỐNG
// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  if (!fs.existsSync(CONFIGS_DIR)) {
    console.error(`${C.red}Thư mục cấu hình không tồn tại: ${CONFIGS_DIR}${C.reset}`);
    process.exit(1);
  }

  const configFiles = fs
    .readdirSync(CONFIGS_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
    .sort();

  if (configFiles.length === 0) {
    console.error(`${C.red}Không tìm thấy file cấu hình nào trong thư mục configs/${C.reset}`);
    process.exit(1);
  }

  const simulators = [];
  configFiles.forEach((file, index) => {
    const fullPath = path.join(CONFIGS_DIR, file);
    try {
      const config = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
      const sim = new ServiceSimulator(config, index);
      simulators.push(sim);
    } catch (err) {
      console.error(`${C.red}Lỗi đọc cấu hình ${file}: ${err.message}${C.reset}`);
    }
  });

  logger.log(`Hệ thống nạp ${simulators.length} dịch vụ lưu động sẵn sàng mô phỏng`, 'action');

  const tui = new SimulatorTUI(simulators);
  tui.init();

  process.on('SIGINT', () => tui.shutdown());
  process.on('SIGTERM', () => tui.shutdown());
}

main().catch((err) => {
  console.error(`${C.red}Lỗi ngoài ý muốn: ${err.message}${C.reset}`);
  process.exit(1);
});
