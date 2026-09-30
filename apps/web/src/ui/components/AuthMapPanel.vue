<script setup lang="ts">
/**
 * AuthMapPanel.vue — Bản đồ hoạt cảnh Goong Map thực trong cột trái AuthPage
 *
 * HỆ THỐNG KỊCH BẢN LUÂN PHIÊN TUẦN HOÀN (MASTER LOOP):
 *
 * ═════════════════════════════════════════════════════════════════════════
 * KỊCH BẢN 1: ĐIỀU HƯỚNG & POPOVER CHI TIẾT
 * ═════════════════════════════════════════════════════════════════════════
 *  - Pha 1: Bản đồ ở trạng thái bình thường, zoom xa (zoom 15.85) bao quát 5 điểm.
 *           Marker User 1 mặc định sẵn trên map.
 *           4 Marker dịch vụ lần lượt xuất hiện với thiết kế tối giản, thanh lịch.
 *  - Pha 2: Target vào marker "Bánh mì bơ".
 *           Các marker khác bị mờ đi.
 *           Marker User và Bánh mì bơ được phóng to nhẹ làm điểm nhấn.
 *           POPOVER THÔNG TIN XUẤT HIỆN TRÊN ĐẦU BÁNH MÌ BƠ:
 *           Gồm Tên, Mô tả, Đánh giá (4.8 ★), Khoảng cách (878 m), Trạng thái (Đang mở cửa).
 *  - Pha 3: Các marker khác lần lượt biến mất.
 *           Nối đường đi thực tế từ User đến Bánh mì bơ bằng Goong Directions API.
 *  - Pha 4: Zoom map ôm trọn vừa vặn 2 tọa độ (fitBounds có padding cân đối cho thẻ ETA).
 *           Hiển thị tiến độ và khoảng cách trên thẻ ETA Card ở đỉnh.
 *           Giữ 5 giây rồi dọn dẹp sạch sẽ chuyển sang Kịch bản 2.
 *
 * ═════════════════════════════════════════════════════════════════════════
 * KỊCH BẢN 2: PHẠM VI TÌM KIẾM DỊCH VỤ (500M -> 1KM)
 * ═════════════════════════════════════════════════════════════════════════
 *  - Pha 2.1: Camera bay đến vị trí User 2 [105.755809, 10.034488], zoom chi tiết (zoom 16.3).
 *             Hiển thị vòng tròn khoanh vùng tìm kiếm 500m (GeoJSON Circle 0.5km).
 *             Widget Toggle Phạm vi tìm kiếm xuất hiện ở góc phải hiển thị nấc [500m] active.
 *             8 dịch vụ nằm trong bán kính 500m lần lượt xuất hiện từ từ với animation trồi lên.
 *  - Pha 2.2: Tương tác mô phỏng toggle: nút [1km] ở widget bên phải được bấm kích hoạt.
 *             Vòng tròn bán kính mở rộng mượt mà từ 500m lên 1km.
 *             Map tự động zoom out (zoom: 16.3 -> 15.15) bao trọn bán kính 1km.
 *             2 dịch vụ nhóm 1km (Rửa xe bọt tuyết 79 & Bánh xèo Miền Tây) bắt đầu xuất hiện nổi lên từ từ.
 *             Giữ 5.5 giây rồi dọn dẹp sạch sẽ chuyển về Kịch bản 1.
 *
 * THIẾT KẾ ĐƠN GIẢN, TINH TẾ, DỄ NHÌN (DESIGN SYSTEM LOCA):
 *  - 100% SVG icon Lucide chuẩn mực, tuyệt đối không dùng emoji.
 *  - Marker phẳng, tối giản, thanh lịch, đồng bộ động theo Theme Sáng / Tối (`themeStore.isDark`).
 */
import { ref, watch, onMounted, onUnmounted, shallowRef } from 'vue'
import goongjs from '@goongmaps/goong-js'
import '@goongmaps/goong-js/dist/goong-js.css'
import { mapService } from '../../services/map.service.js'
import { useThemeStore } from '../../store/theme.js'
import { createGeoJSONCircle } from '../../utils/geo.js'

const themeStore = useThemeStore()

// ═══════════════════════════════════════════════════════════════
// DỮ LIỆU KỊCH BẢN 1 (ĐIỀU HƯỚNG VÀ TARGET)
// ═══════════════════════════════════════════════════════════════
// User 1: 10.030778, 105.768891
const USER_1_COORD: [number, number] = [105.768891, 10.030778]
const WIDE_CENTER_1: [number, number] = [105.77105, 10.03020]
const WIDE_ZOOM_1 = 15.85

// 4 Dịch vụ Kịch bản 1
const SERVICES_1 = [
  {
    id: 'cafe',
    coord: [105.773152, 10.031292] as [number, number],
    label: 'Xe cafe Hoàng Minh',
    isTarget: false,
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>`,
  },
  {
    id: 'mi',
    coord: [105.773220, 10.031080] as [number, number],
    label: 'Mì trộn Mahi',
    isTarget: false,
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2"/><path d="M12 2v20"/><path d="M21 15v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5"/><path d="M21 15H3"/></svg>`,
  },
  {
    id: 'banhmi',
    coord: [105.771577, 10.029098] as [number, number],
    label: 'Bánh mì bơ',
    isTarget: true,
    desc: 'Bánh mì bơ đường giòn rụm thơm lừng',
    rating: '4.8',
    reviews: '128',
    status: 'Đang mở cửa',
    icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m2 14 3-3a5 5 0 0 1 7 0l2 2a5 5 0 0 0 7 0l3 3"/><path d="M2 14v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4"/><path d="M7 10V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4"/></svg>`,
  },
  {
    id: 'suadau',
    coord: [105.771332, 10.029173] as [number, number],
    label: 'Sữa đậu nành',
    isTarget: false,
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v20"/><path d="M18 2v20"/><path d="M6 12h12"/><path d="M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/></svg>`,
  },
]

const TARGET_1 = SERVICES_1.find(s => s.isTarget)!
const TARGET_1_COORD = TARGET_1.coord

// ═══════════════════════════════════════════════════════════════
// DỮ LIỆU KỊCH BẢN 2 (PHẠM VI TÌM KIẾM 500M VÀ 1KM)
// ═══════════════════════════════════════════════════════════════
// User 2: 10.034488, 105.755809
const USER_2_COORD: [number, number] = [105.755809, 10.034488]

// 10 Dịch vụ Kịch bản 2 với danh mục phong phú, icon Lucide sắc nét
// Phân nhóm:
// - group: '500m' (cự ly <= 500m): Xuất hiện ở pha đầu
// - group: '1km' (cự ly > 500m): Xuất hiện sau khi toggle 1km
const SERVICES_2 = [
  {
    id: 's2_1',
    coord: [105.754983, 10.033658] as [number, number], // ~130m
    label: 'Cơm tấm Đêm Sài Gòn',
    category: 'Ăn uống',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2"/><path d="M12 2v20"/><path d="M21 15v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5"/><path d="M21 15H3"/></svg>`,
  },
  {
    id: 's2_2',
    coord: [105.755542, 10.035471] as [number, number], // ~112m
    label: 'Tiệm Trà Tháng Năm',
    category: 'Đồ uống',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/></svg>`,
  },
  {
    id: 's2_3',
    coord: [105.758319, 10.034923] as [number, number], // ~279m
    label: 'Tạp hóa Cô Ba',
    category: 'Cửa hàng',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
  },
  {
    id: 's2_4',
    coord: [105.758217, 10.036891] as [number, number], // ~374m
    label: 'Nhà thuốc An Khang',
    category: 'Y tế',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 2a2 2 0 0 0-2 2v5H4a2 2 0 0 0-2 2v2c0 1.1.9 2 2 2h5v5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-5h5a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-5V4a2 2 0 0 0-2-2h-2z"/></svg>`,
  },
  {
    id: 's2_5',
    coord: [105.754096, 10.031953] as [number, number], // ~337m
    label: 'Tiệm Giặt Tươi Mới',
    category: 'Dịch vụ',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`,
  },
  {
    id: 's2_6',
    coord: [105.752818, 10.030002] as [number, number], // ~595m (nhóm 1km)
    label: 'Rửa xe bọt tuyết 79',
    category: 'Chăm sóc xe',
    group: '1km',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`,
  },
  {
    id: 's2_7',
    coord: [105.751670, 10.030974] as [number, number], // ~597m (nhóm 1km)
    label: 'Bánh xèo Miền Tây',
    category: 'Ăn uống',
    group: '1km',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
  },
  {
    id: 's2_8',
    coord: [105.755468, 10.036538] as [number, number], // ~229m
    label: 'Phở Bò Gia Truyền',
    category: 'Ăn uống',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z"/><path d="M7 8v1"/><path d="M12 7v2"/><path d="M17 8v1"/></svg>`,
  },
  {
    id: 's2_9',
    coord: [105.757595, 10.034821] as [number, number], // ~199m
    label: 'Cà phê Muối Chú Long',
    category: 'Đồ uống',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h12Z"/><path d="M6 2v2"/></svg>`,
  },
  {
    id: 's2_10',
    coord: [105.758337, 10.036144] as [number, number], // ~332m
    label: 'Siêu thị mini WinMart',
    category: 'Tiện ích',
    group: '500m',
    icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>`,
  },
]

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

// ═══════════════════════════════════════════════════════════════
// DECODE POLYLINE CHO ROUTE
// ═══════════════════════════════════════════════════════════════
function decodePolyline(encoded: string): [number, number][] {
  const result: [number, number][] = []
  let idx = 0, lat = 0, lng = 0
  while (idx < encoded.length) {
    let b: number, shift = 0, res = 0
    do { b = encoded.charCodeAt(idx++) - 63; res |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lat += res & 1 ? ~(res >> 1) : res >> 1
    shift = 0; res = 0
    do { b = encoded.charCodeAt(idx++) - 63; res |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lng += res & 1 ? ~(res >> 1) : res >> 1
    result.push([lng / 1e5, lat / 1e5])
  }
  return result
}

// ═══════════════════════════════════════════════════════════════
// STATE VÀ QUẢN LÝ VÒNG ĐỜI
// ═══════════════════════════════════════════════════════════════
const mapContainer = ref<HTMLDivElement | null>(null)
const mapInstance = shallowRef<any>(null)
const cachedMapKey = ref<string>('K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51')

// Thẻ ETA kịch bản 1
const etaVisible = ref(false)
const etaData = ref({ dist: '878 m', dur: '4 phút' })

// Widget Toggle Bán kính kịch bản 2
const rangeToggleVisible = ref(false)
const selectedRadius = ref<'500m' | '1km'>('500m')
const isToggleActiveSim = ref(false)

// User Marker Instance & Element
const userMarkerInstance = shallowRef<any>(null)
const userMarkerInnerEl = shallowRef<HTMLElement | null>(null)

// Marker Instances & Elements của cả 2 kịch bản
const activeMarkers: Record<string, any> = {}
const activeElements: Record<string, {
  inner: HTMLElement
  labelEl: HTMLElement
  popoverWrap: HTMLElement | null
}> = {}

// Layer & Source Keys cho Tuyến đường (Kịch bản 1)
const ROUTE_SRC = 'loca-sim-route-src'
const ROUTE_BGL = 'loca-sim-route-bg'
const ROUTE_FGL = 'loca-sim-route-fg'
let currentActiveRoute: [number, number][] = []

// Layer & Source Keys cho Vòng tròn bán kính (Kịch bản 2)
const CIRCLE_SRC = 'loca-sim-circle-src'
const CIRCLE_FILL = 'loca-sim-circle-fill'
const CIRCLE_STROKE = 'loca-sim-circle-stroke'
let currentCircleRadiusKm = 0.5

let isAlive = true
const activeTimers: ReturnType<typeof setTimeout>[] = []

function waitMs(ms: number) {
  return new Promise<void>(res => {
    const t = setTimeout(res, ms)
    activeTimers.push(t)
  })
}

// ═══════════════════════════════════════════════════════════════
// TẠO DOM CHO USER MARKER (TEAL 600 ĐƠN GIẢN, TINH TẾ)
// ═══════════════════════════════════════════════════════════════
function createUserMarkerDOM(): { root: HTMLElement; inner: HTMLElement } {
  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor'
  root.style.width = '34px'
  root.style.height = '44px'

  const inner = document.createElement('div')
  inner.className = 'loca-user-marker-inner is-visible'

  inner.innerHTML = `
    <div class="loca-user-pulse-ring-1"></div>
    <div class="loca-user-ground-shadow"></div>
    <div class="loca-user-pin-svg">
      <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="upin-sh" x="-25%" y="-15%" width="150%" height="135%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#000000" flood-opacity="0.3"/>
          </filter>
        </defs>
        <path d="M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z"
          fill="#0F6E56" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"
          filter="url(#upin-sh)"/>
        <circle cx="17" cy="15.5" r="4.5" fill="#FFFFFF"/>
      </svg>
    </div>
    <div class="loca-user-badge">Bạn</div>
  `

  root.appendChild(inner)
  return { root, inner }
}

// ═══════════════════════════════════════════════════════════════
// TẠO DOM CHO SERVICE MARKER (TỐI GIẢN + POPOVER CHO TARGET)
// ═══════════════════════════════════════════════════════════════
function createServiceMarkerDOM(svc: {
  id: string
  coord: [number, number]
  label: string
  icon: string
  isTarget?: boolean
  desc?: string
  rating?: string
  reviews?: string
  status?: string
}): {
  root: HTMLElement
  inner: HTMLElement
  labelEl: HTMLElement
  popoverWrap: HTMLElement | null
} {
  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor'
  root.style.width = '34px'
  root.style.height = '44px'

  const inner = document.createElement('div')
  inner.className = 'loca-svc-marker-inner'

  let popoverHtml = ''
  if (svc.isTarget) {
    popoverHtml = `
      <div class="amp-popover-wrap">
        <div class="amp-popover-card">
          <div class="amp-popover-header">
            <div class="amp-popover-title-row">
              <span class="amp-popover-title">${svc.label}</span>
              <span class="amp-popover-status">
                <span class="amp-popover-status-dot"></span>
                <span>${svc.status || 'Đang mở'}</span>
              </span>
            </div>
            <p class="amp-popover-desc">${svc.desc || ''}</p>
          </div>

          <div class="amp-popover-divider"></div>

          <div class="amp-popover-meta">
            <div class="amp-popover-rating">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="#F59E0B" stroke="#F59E0B" stroke-width="2">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
              </svg>
              <span class="rating-val">${svc.rating || '4.8'}</span>
              <span class="rating-count">(${svc.reviews || '100+'})</span>
            </div>
            <div class="amp-popover-dist">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
              <span>878 m</span>
            </div>
          </div>

          <div class="amp-popover-arrow"></div>
        </div>
      </div>
    `
  }

  let pinSvgHtml = ''
  if (svc.isTarget) {
    pinSvgHtml = `
      <div class="loca-svc-ground-shadow"></div>
      <div class="loca-svc-pin-wrap is-target-pin">
        <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="target-pin-sh" x="-25%" y="-15%" width="150%" height="135%">
              <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.32"/>
            </filter>
          </defs>
          <path d="M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z"
            fill="#D85A30" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"
            filter="url(#target-pin-sh)"/>
          <circle cx="17" cy="15.5" r="9" fill="#FFFFFF"/>
          <g transform="translate(10, 8.5)" style="color: #D85A30;">
            ${svc.icon}
          </g>
        </svg>
      </div>
    `
  } else {
    pinSvgHtml = `
      <div class="loca-svc-ground-shadow"></div>
      <div class="loca-svc-pin-wrap">
        <svg width="30" height="38" viewBox="0 0 30 38" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <filter id="norm-pin-sh" x="-25%" y="-15%" width="150%" height="135%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000000" flood-opacity="0.22"/>
            </filter>
          </defs>
          <path class="amp-norm-pin-body" d="M 15,36.5 C 15,36.5 2.5,22.5 2.5,13.5 A 12.5,12.5 0 1,1 27.5,13.5 C 27.5,22.5 15,36.5 15,36.5 Z"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
            filter="url(#norm-pin-sh)"/>
          <g transform="translate(8.5, 7)" class="amp-norm-pin-icon">
            ${svc.icon}
          </g>
        </svg>
      </div>
    `
  }

  inner.innerHTML = `
    ${popoverHtml}
    ${pinSvgHtml}
    <div class="loca-svc-label-pill">
      <span class="loca-svc-label-text">${svc.label}</span>
    </div>
  `

  const labelEl = inner.querySelector('.loca-svc-label-pill') as HTMLElement
  const popoverWrap = inner.querySelector('.amp-popover-wrap') as HTMLElement | null

  root.appendChild(inner)
  return { root, inner, labelEl, popoverWrap }
}

// ═══════════════════════════════════════════════════════════════
// ROUTE & VẼ ĐIỀU HƯỚNG CHO KỊCH BẢN 1
// ═══════════════════════════════════════════════════════════════
function clearRoute(map: any) {
  try { if (map.getLayer(ROUTE_FGL)) map.removeLayer(ROUTE_FGL) } catch {}
  try { if (map.getLayer(ROUTE_BGL)) map.removeLayer(ROUTE_BGL) } catch {}
  try { if (map.getSource(ROUTE_SRC)) map.removeSource(ROUTE_SRC) } catch {}
  currentActiveRoute = []
}

function ensureRouteLayers(map: any) {
  if (!map.getSource(ROUTE_SRC)) {
    map.addSource(ROUTE_SRC, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [] },
      },
    })
    map.addLayer({
      id: ROUTE_BGL,
      type: 'line',
      source: ROUTE_SRC,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#0F6E56', 'line-width': 12, 'line-opacity': 0.25 },
    })
    map.addLayer({
      id: ROUTE_FGL,
      type: 'line',
      source: ROUTE_SRC,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#0F6E56', 'line-width': 5, 'line-opacity': 1 },
    })
  }
}

async function fetchAndAnimateRoute(map: any): Promise<{ dist: string; dur: string }> {
  const origin = `${USER_1_COORD[1]},${USER_1_COORD[0]}`
  const dest   = `${TARGET_1_COORD[1]},${TARGET_1_COORD[0]}`
  let coords: [number, number][] = [USER_1_COORD, TARGET_1_COORD]
  let dist = '878 m'
  let dur = '4 phút'

  try {
    const res = await fetch(`${API_BASE}/directions?origin=${origin}&destination=${dest}&vehicle=bike`)
    if (res.ok) {
      const data = await res.json()
      const route = data.routes?.[0]
      if (route) {
        dist = route.legs?.[0]?.distance?.text || dist
        dur  = route.legs?.[0]?.duration?.text  || dur
        const enc = route.overview_polyline?.points || ''
        if (enc) {
          const decoded = decodePolyline(enc)
          if (decoded.length > 1) coords = decoded
        }
      }
    }
  } catch (e) {
    console.warn('[AuthMapPanel] Directions API fallback:', e)
  }

  currentActiveRoute = coords
  ensureRouteLayers(map)

  const N = coords.length
  const STEPS = Math.min(N, 45)
  for (let i = 1; i <= STEPS; i++) {
    if (!isAlive) break
    const end = Math.round((i / STEPS) * (N - 1))
    try {
      ;(map.getSource(ROUTE_SRC) as any)?.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: coords.slice(0, end + 1) },
      })
    } catch {}
    await waitMs(20)
  }

  return { dist, dur }
}

// ═══════════════════════════════════════════════════════════════
// VÒNG TRÒN PHẠM VI BÁN KÍNH TÌM KIẾM CHO KỊCH BẢN 2
// ═══════════════════════════════════════════════════════════════
function clearCircle(map: any) {
  try { if (map.getLayer(CIRCLE_STROKE)) map.removeLayer(CIRCLE_STROKE) } catch {}
  try { if (map.getLayer(CIRCLE_FILL)) map.removeLayer(CIRCLE_FILL) } catch {}
  try { if (map.getSource(CIRCLE_SRC)) map.removeSource(CIRCLE_SRC) } catch {}
}

function ensureCircleLayers(map: any, center: [number, number], radiusKm: number) {
  currentCircleRadiusKm = radiusKm
  const circleFeature = createGeoJSONCircle(center, radiusKm, 64)

  if (!map.getSource(CIRCLE_SRC)) {
    map.addSource(CIRCLE_SRC, {
      type: 'geojson',
      data: circleFeature,
    })

    // Fill mờ bán kính
    map.addLayer({
      id: CIRCLE_FILL,
      type: 'fill',
      source: CIRCLE_SRC,
      paint: {
        'fill-color': '#0F6E56',
        'fill-opacity': 0.12,
      },
    })

    // Viền nét đứt thanh lịch
    map.addLayer({
      id: CIRCLE_STROKE,
      type: 'line',
      source: CIRCLE_SRC,
      paint: {
        'line-color': '#0F6E56',
        'line-width': 2,
        'line-dasharray': [3, 2],
        'line-opacity': 0.85,
      },
    })
  } else {
    try {
      ;(map.getSource(CIRCLE_SRC) as any)?.setData(circleFeature)
    } catch {}
  }
}

async function animateCircleExpansion(map: any, center: [number, number], startKm: number, targetKm: number) {
  const STEPS = 20
  for (let i = 1; i <= STEPS; i++) {
    if (!isAlive) break
    const currentR = startKm + (targetKm - startKm) * (i / STEPS)
    const circleFeature = createGeoJSONCircle(center, currentR, 64)
    try {
      ;(map.getSource(CIRCLE_SRC) as any)?.setData(circleFeature)
    } catch {}
    await waitMs(25)
  }
}

// ═══════════════════════════════════════════════════════════════
// DỌN DẸP DỮ LIỆU & MARKERS
// ═══════════════════════════════════════════════════════════════
function clearAllMarkers() {
  Object.values(activeMarkers).forEach(m => { try { m.remove() } catch {} })
  Object.keys(activeMarkers).forEach(k => delete activeMarkers[k])
  Object.keys(activeElements).forEach(k => delete activeElements[k])
}

function cleanupScenario1(map: any) {
  etaVisible.value = false
  const targetGroup = activeElements['banhmi']
  if (targetGroup?.popoverWrap) {
    targetGroup.popoverWrap.classList.remove('is-open')
  }
  clearRoute(map)
  clearAllMarkers()
}

function cleanupScenario2(map: any) {
  rangeToggleVisible.value = false
  clearCircle(map)
  clearAllMarkers()
}

// ═══════════════════════════════════════════════════════════════
// KỊCH BẢN 1: NAVIGATION & ETA
// ═══════════════════════════════════════════════════════════════
async function runScenario1(map: any) {
  if (!isAlive) return

  // 1. Zoom xa bao quát 5 điểm kịch bản 1
  map.flyTo({ center: WIDE_CENTER_1, zoom: WIDE_ZOOM_1, duration: 1200, essential: true })

  // Đặt Marker User 1
  if (!userMarkerInstance.value) {
    const { root, inner } = createUserMarkerDOM()
    userMarkerInnerEl.value = inner
    userMarkerInstance.value = new goongjs.Marker({ element: root, anchor: 'bottom' })
      .setLngLat(USER_1_COORD)
      .addTo(map)
  } else {
    userMarkerInstance.value.setLngLat(USER_1_COORD)
    if (userMarkerInnerEl.value) {
      userMarkerInnerEl.value.className = 'loca-user-marker-inner is-visible'
    }
  }

  await waitMs(500)

  // 2. 4 Marker dịch vụ xuất hiện lần lượt
  for (const svc of SERVICES_1) {
    if (!isAlive) return
    const { root, inner, labelEl, popoverWrap } = createServiceMarkerDOM(svc)
    activeElements[svc.id] = { inner, labelEl, popoverWrap }

    const m = new goongjs.Marker({ element: root, anchor: 'bottom' })
      .setLngLat(svc.coord)
      .addTo(map)
    activeMarkers[svc.id] = m

    await waitMs(220)
    inner.classList.add('is-visible')
  }

  // Giữ bao quát để người dùng quan sát
  await waitMs(1800)
  if (!isAlive) return

  // 3. Target vào "Bánh mì bơ"
  if (userMarkerInnerEl.value) {
    userMarkerInnerEl.value.classList.add('is-user-focus')
  }

  for (const svc of SERVICES_1) {
    const elGroup = activeElements[svc.id]
    if (!elGroup) continue

    if (svc.isTarget) {
      elGroup.inner.classList.add('is-target-focus')
      elGroup.labelEl.classList.add('is-target-label')
      if (elGroup.popoverWrap) {
        elGroup.popoverWrap.classList.add('is-open')
      }
    } else {
      elGroup.inner.classList.add('is-dimmed')
    }
  }

  await waitMs(2200)
  if (!isAlive) return

  // 4. Các marker khác biến mất
  for (const svc of SERVICES_1) {
    if (!isAlive) return
    if (!svc.isTarget) {
      const elGroup = activeElements[svc.id]
      if (elGroup) {
        elGroup.inner.classList.remove('is-dimmed')
        elGroup.inner.classList.add('is-dismissed')
      }
      await waitMs(120)
    }
  }

  await waitMs(300)
  if (!isAlive) return

  // Nối đường đi thực tế từ User 1 -> Bánh mì bơ
  const { dist, dur } = await fetchAndAnimateRoute(map)
  if (!isAlive) return

  // Zoom ôm trọn 2 tọa độ
  map.fitBounds([USER_1_COORD, TARGET_1_COORD], {
    padding: { top: 125, bottom: 65, left: 65, right: 65 },
    maxZoom: 17.0,
    duration: 1200,
  })

  await waitMs(450)
  etaData.value = { dist, dur }
  etaVisible.value = true

  // Giữ lại 5 giây quan sát kết quả Kịch bản 1
  await waitMs(5000)
}

// ═══════════════════════════════════════════════════════════════
// KỊCH BẢN 2: PHẠM VI TÌM KIẾM DỊCH VỤ (500M -> 1KM)
// ═══════════════════════════════════════════════════════════════
async function runScenario2(map: any) {
  if (!isAlive) return

  // 1. Đặt User Marker tại vị trí User 2
  if (userMarkerInstance.value) {
    userMarkerInstance.value.setLngLat(USER_2_COORD)
    if (userMarkerInnerEl.value) {
      userMarkerInnerEl.value.className = 'loca-user-marker-inner is-visible'
    }
  }

  // Reset widget bán kính
  selectedRadius.value = '500m'
  isToggleActiveSim.value = false
  rangeToggleVisible.value = true

  // Vẽ vòng tròn bán kính khởi đầu 500m (0.5km)
  ensureCircleLayers(map, USER_2_COORD, 0.5)

  await waitMs(500)

  // 2. Nhóm dịch vụ 500m (8 dịch vụ) lần lượt xuất hiện từ từ với animation trồi lên
  const group500 = SERVICES_2.filter(s => s.group === '500m')
  for (const svc of group500) {
    if (!isAlive) return
    const { root, inner, labelEl, popoverWrap } = createServiceMarkerDOM(svc)
    activeElements[svc.id] = { inner, labelEl, popoverWrap }

    const m = new goongjs.Marker({ element: root, anchor: 'bottom' })
      .setLngLat(svc.coord)
      .addTo(map)
    activeMarkers[svc.id] = m

    await waitMs(150)
    inner.classList.add('is-visible')
  }

  // Giữ để người xem thấy trọn vẹn 8 dịch vụ nằm gọn trong vòng 500m
  await waitMs(2500)
  if (!isAlive) return

  // 3. Tương tác mô phỏng: Bấm toggle chuyển phạm vi sang 1km
  isToggleActiveSim.value = true
  await waitMs(200)
  selectedRadius.value = '1km'
  await waitMs(250)
  isToggleActiveSim.value = false

  // Đồng thời:
  // a) Mở rộng vòng tròn bán kính từ 0.5km lên 1.0km
  // b) Camera zoom out nhẹ để bao quát trọn vẹn bán kính 1km (zoom ~15.15)
  map.easeTo({
    center: USER_2_COORD,
    zoom: 15.15,
    duration: 1000,
    essential: true,
  })

  await animateCircleExpansion(map, USER_2_COORD, 0.5, 1.0)
  if (!isAlive) return

  await waitMs(350)

  // 4. Nhóm dịch vụ 1km (2 dịch vụ ngoài 500m) bắt đầu xuất hiện nổi lên từ từ
  const group1km = SERVICES_2.filter(s => s.group === '1km')
  for (const svc of group1km) {
    if (!isAlive) return
    const { root, inner, labelEl, popoverWrap } = createServiceMarkerDOM(svc)
    activeElements[svc.id] = { inner, labelEl, popoverWrap }

    const m = new goongjs.Marker({ element: root, anchor: 'bottom' })
      .setLngLat(svc.coord)
      .addTo(map)
    activeMarkers[svc.id] = m

    await waitMs(220)
    inner.classList.add('is-visible')
  }

  // 5. Giữ lại 5.5 giây để người xem chiêm ngưỡng trọn vẹn 10 dịch vụ trong vòng 1km
  await waitMs(5500)
}

// ═══════════════════════════════════════════════════════════════
// BỘ ĐIỀU PHỐI VÒNG LẶP TUẦN HOÀN 2 KỊCH BẢN (MASTER LOOP)
// ═══════════════════════════════════════════════════════════════
async function startMasterLoop(map: any) {
  while (isAlive) {
    // ─────────────── CHẠY KỊCH BẢN 1 ───────────────
    await runScenario1(map)
    if (!isAlive) break

    // Kết thúc Kịch bản 1: Dọn dẹp sạch sẽ
    cleanupScenario1(map)

    // Điều hướng bay mượt mà đến vị trí Kịch bản 2 ngay vị trí User 2
    map.flyTo({
      center: USER_2_COORD,
      zoom: 16.3,
      duration: 1600,
      essential: true,
    })
    await waitMs(1700)
    if (!isAlive) break

    // ─────────────── CHẠY KỊCH BẢN 2 ───────────────
    await runScenario2(map)
    if (!isAlive) break

    // Kết thúc Kịch bản 2: Dọn dẹp sạch sẽ
    cleanupScenario2(map)

    // Điều hướng bay mượt mà trở về vị trí Kịch bản 1 ngay vị trí User 1
    map.flyTo({
      center: WIDE_CENTER_1,
      zoom: WIDE_ZOOM_1,
      duration: 1600,
      essential: true,
    })
    await waitMs(1700)
    if (!isAlive) break
  }
}

// ═══════════════════════════════════════════════════════════════
// ĐỒNG BỘ THEME CHO BẢN ĐỒ
// ═══════════════════════════════════════════════════════════════
function getThemeStyleUrl(key: string, isDark: boolean): string {
  return isDark
    ? `https://tiles.goong.io/assets/goong_map_dark.json?api_key=${key}`
    : `https://tiles.goong.io/assets/goong_map_web.json?api_key=${key}`
}

watch(
  () => themeStore.isDark,
  (isDark) => {
    if (!mapInstance.value) return
    const newStyle = getThemeStyleUrl(cachedMapKey.value, isDark)
    try {
      mapInstance.value.setStyle(newStyle, { diff: false })
    } catch (e) {
      console.warn('[AuthMapPanel] Error updating theme map style:', e)
    }
  }
)

// ═══════════════════════════════════════════════════════════════
// LIFECYCLE
// ═══════════════════════════════════════════════════════════════
onMounted(async () => {
  try {
    const cfg = await mapService.getMap()
    const key = cfg.mapTilesKey
      || import.meta.env.VITE_GOONG_MAPTILES_KEY
      || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
    cachedMapKey.value = key

    goongjs.accessToken = key
    const initialStyle = getThemeStyleUrl(key, themeStore.isDark)

    const map = new goongjs.Map({
      container: mapContainer.value!,
      style: initialStyle,
      center: WIDE_CENTER_1,
      zoom: WIDE_ZOOM_1,
      interactive: false,
      attributionControl: false,
    })
    mapInstance.value = map

    // Tắt tương tác người dùng để bản đồ tự vận hành hoàn hảo
    ;['scrollZoom', 'boxZoom', 'dragRotate', 'dragPan', 'keyboard', 'doubleClickZoom', 'touchZoomRotate']
      .forEach(ctrl => { try { (map as any)[ctrl].disable() } catch {} })

    map.on('error', (e: any) => {
      const msg = String(e?.error?.message || '')
      if (msg.includes('abort') || msg.includes('cancel') || msg.includes('fetch')) return
    })

    // Khôi phục các layer cần thiết khi chuyển đổi theme
    map.on('style.load', () => {
      if (currentActiveRoute.length > 0) {
        ensureRouteLayers(map)
        try {
          ;(map.getSource(ROUTE_SRC) as any)?.setData({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: currentActiveRoute },
          })
        } catch {}
      }
      if (rangeToggleVisible.value) {
        ensureCircleLayers(map, USER_2_COORD, currentCircleRadiusKm)
      }
    })

    map.on('load', () => {
      startMasterLoop(map)
    })
  } catch (err) {
    console.error('[AuthMapPanel] Error mounting map:', err)
  }
})

onUnmounted(() => {
  isAlive = false
  activeTimers.forEach(clearTimeout)
  clearAllMarkers()
  if (userMarkerInstance.value) { try { userMarkerInstance.value.remove() } catch {} }
  if (mapInstance.value) { try { mapInstance.value.remove() } catch {} }
})
</script>

<template>
  <div :class="['amp-root', themeStore.isDark ? 'amp-dark' : 'amp-light']">
    <!-- Map Canvas Container -->
    <div ref="mapContainer" class="amp-map" />

    <!-- ================= THẺ ETA THỜI GIAN & KHOẢNG CÁCH (KỊCH BẢN 1) ================= -->
    <Transition name="eta-slide">
      <div v-if="etaVisible" class="amp-eta-card" role="status" aria-live="polite">
        <!-- Phương tiện: Icon xe máy SVG chuẩn Lucide -->
        <div class="amp-eta-vehicle-icon" title="Xe máy">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0F6E56" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="5.5" cy="17.5" r="3.5"/>
            <circle cx="18.5" cy="17.5" r="3.5"/>
            <path d="M15 6a1 1 0 0 0-1-1h-1l-2 8h8l-2-8h-1a1 1 0 0 0-1 1z"/>
            <path d="M5.5 17.5 9 10l4 4"/>
          </svg>
        </div>

        <div class="amp-eta-divider"></div>

        <!-- Cột Thời gian dự kiến -->
        <div class="amp-eta-metric">
          <div class="amp-eta-metric-val">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0F6E56" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <polyline points="12 6 12 12 16 14"/>
            </svg>
            <span class="text-teal">{{ etaData.dur }}</span>
          </div>
          <span class="amp-eta-metric-lbl">Thời gian</span>
        </div>

        <div class="amp-eta-divider"></div>

        <!-- Cột Khoảng cách -->
        <div class="amp-eta-metric">
          <div class="amp-eta-metric-val">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
              <circle cx="12" cy="10" r="3"/>
            </svg>
            <span class="text-dist">{{ etaData.dist }}</span>
          </div>
          <span class="amp-eta-metric-lbl">Khoảng cách</span>
        </div>
      </div>
    </Transition>

    <!-- ================= WIDGET TOGGLE PHẠM VI TÌM KIẾM (KỊCH BẢN 2) ================= -->
    <Transition name="panel-fade">
      <div v-if="rangeToggleVisible" class="amp-range-widget" role="region" aria-label="Bán kính tìm kiếm">
        <div class="amp-range-header">
          <div class="amp-range-radar-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0F6E56" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/>
              <path d="M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0"/>
              <path d="M12 2v2"/>
              <path d="M12 20v2"/>
              <path d="M20 12h2"/>
              <path d="M2 12h2"/>
            </svg>
            <div class="amp-radar-ping"></div>
          </div>
          <span class="amp-range-title">Phạm vi quét</span>
        </div>

        <!-- Hai nấc Toggle 500m & 1km -->
        <div class="amp-range-toggle-group">
          <button
            type="button"
            :class="['amp-range-btn', selectedRadius === '500m' ? 'is-active' : '']"
          >
            <span>500 m</span>
          </button>
          <button
            type="button"
            :class="[
              'amp-range-btn',
              selectedRadius === '1km' ? 'is-active' : '',
              isToggleActiveSim ? 'is-sim-click' : '',
            ]"
          >
            <span>1 km</span>
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.amp-root {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  transition: background-color 0.3s ease;
}

.amp-dark {
  background-color: #0B1120;
}

.amp-light {
  background-color: #F8FAFC;
}

.amp-map {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* ==========================================================================
   THẺ ETA TRÊN CÙNG ĐỒNG BỘ THEME (KỊCH BẢN 1)
   ========================================================================== */
.amp-eta-card {
  position: absolute;
  top: 24px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 22px;
  border-radius: 14px;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  white-space: nowrap;
  z-index: 50;
  font-family: 'Inter', -apple-system, sans-serif;
  user-select: none;
  transition: background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
}

.amp-dark .amp-eta-card {
  background: rgba(11, 17, 32, 0.94);
  border: 1px solid rgba(15, 110, 86, 0.45);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(15, 110, 86, 0.15);
}

.amp-light .amp-eta-card {
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid rgba(15, 110, 86, 0.35);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(15, 110, 86, 0.1);
}

.amp-eta-vehicle-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: rgba(15, 110, 86, 0.14);
  border: 1px solid rgba(15, 110, 86, 0.28);
}

.amp-eta-divider {
  width: 1px;
  height: 28px;
}

.amp-dark .amp-eta-divider {
  background: rgba(51, 65, 85, 0.65);
}

.amp-light .amp-eta-divider {
  background: rgba(226, 232, 240, 0.9);
}

.amp-eta-metric {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.amp-eta-metric-val {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.2;
}

.amp-eta-metric-val .text-teal {
  color: #0F6E56;
}

.amp-dark .amp-eta-metric-val .text-dist {
  color: #F8FAFC;
}

.amp-light .amp-eta-metric-val .text-dist {
  color: #0F172A;
}

.amp-eta-metric-lbl {
  font-size: 10px;
  font-weight: 500;
  color: #94A3B8;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* ==========================================================================
   WIDGET TOGGLE PHẠM VI TÌM KIẾM (KỊCH BẢN 2 - GÓC PHẢI)
   ========================================================================== */
.amp-range-widget {
  position: absolute;
  top: 24px;
  right: 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 14px;
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  z-index: 50;
  font-family: 'Inter', -apple-system, sans-serif;
  user-select: none;
  transition: all 0.3s ease;
}

.amp-dark .amp-range-widget {
  background: rgba(11, 17, 32, 0.94);
  border: 1px solid rgba(15, 110, 86, 0.45);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(15, 110, 86, 0.15);
  color: #F8FAFC;
}

.amp-light .amp-range-widget {
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid rgba(15, 110, 86, 0.35);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(15, 110, 86, 0.1);
  color: #0F172A;
}

.amp-range-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.amp-range-radar-icon {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: rgba(15, 110, 86, 0.14);
}

.amp-radar-ping {
  position: absolute;
  inset: 0;
  border-radius: 8px;
  border: 1.5px solid rgba(15, 110, 86, 0.6);
  animation: amp-ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
}

@keyframes amp-ping {
  0% { transform: scale(0.9); opacity: 0.8; }
  80%, 100% { transform: scale(1.6); opacity: 0; }
}

.amp-range-title {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.amp-range-toggle-group {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(0, 0, 0, 0.08);
  padding: 3px;
  border-radius: 10px;
}

.amp-dark .amp-range-toggle-group {
  background: rgba(15, 23, 42, 0.8);
  border: 1px solid rgba(51, 65, 85, 0.6);
}

.amp-light .amp-range-toggle-group {
  background: rgba(241, 245, 249, 0.95);
  border: 1px solid rgba(226, 232, 240, 0.9);
}

.amp-range-btn {
  flex: 1;
  padding: 4px 10px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 600;
  border: none;
  background: transparent;
  color: #94A3B8;
  cursor: pointer;
  transition: all 0.25s ease;
  white-space: nowrap;
}

.amp-range-btn.is-active {
  background: #0F6E56;
  color: #FFFFFF;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(15, 110, 86, 0.35);
}

/* Hiệu ứng click giả lập */
.amp-range-btn.is-sim-click {
  transform: scale(0.92);
  filter: brightness(1.2);
}

/* Transitions */
.eta-slide-enter-active {
  transition: opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1), transform 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}
.eta-slide-leave-active {
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.eta-slide-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(-24px) scale(0.92);
}
.eta-slide-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-12px);
}

.panel-fade-enter-active,
.panel-fade-leave-active {
  transition: opacity 0.4s ease, transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}
.panel-fade-enter-from {
  opacity: 0;
  transform: translateY(-16px) scale(0.95);
}
.panel-fade-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.95);
}
</style>

<!-- ==========================================================================
     GLOBAL STYLES CHO MARKERS & POPOVER (NON-SCOPED CHO GOONG JS DOM)
     ========================================================================== -->
<style>
/* ── Goong JS Marker Anchor Container ────────────────────────────────────── */
.loca-map-marker-anchor {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  pointer-events: auto !important;
  cursor: pointer !important;
  user-select: none !important;
  will-change: transform !important;
  z-index: 20 !important;
}

/* ══════════════════════════════════════════════════════════════════════════
   1. USER MARKER (TEAL 600 ĐƠN GIẢN, TINH TẾ)
   ══════════════════════════════════════════════════════════════════════════ */
.loca-user-marker-inner {
  position: relative;
  width: 34px;
  height: 44px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  opacity: 1;
  transform: scale(1);
  transition: opacity 0.5s ease, transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-origin: 50% 100%;
}

.loca-user-marker-inner.is-user-focus {
  transform: scale(1.15) translateY(-3px);
  z-index: 25;
}

.loca-user-pin-svg {
  position: relative;
  z-index: 3;
  width: 34px;
  height: 44px;
  display: block;
}

.loca-user-ground-shadow {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  width: 16px;
  height: 4px;
  border-radius: 9999px;
  background: rgba(0, 0, 0, 0.35);
  filter: blur(1.2px);
  z-index: 1;
}

.loca-user-pulse-ring-1 {
  position: absolute;
  bottom: -5px;
  left: 50%;
  transform: translateX(-50%);
  width: 24px;
  height: 10px;
  border-radius: 9999px;
  border: 1.5px solid rgba(15, 110, 86, 0.7);
  background: radial-gradient(ellipse, rgba(15, 110, 86, 0.25) 0%, rgba(15, 110, 86, 0) 70%);
  animation: loca-user-radar 2.4s ease-out infinite;
  z-index: 0;
}

@keyframes loca-user-radar {
  0%   { transform: translateX(-50%) scale(0.6); opacity: 0.8; }
  75%  { transform: translateX(-50%) scale(2.4); opacity: 0.05; }
  100% { transform: translateX(-50%) scale(2.4); opacity: 0; }
}

.loca-user-badge {
  position: absolute;
  top: -18px;
  left: 50%;
  transform: translateX(-50%);
  background: #0F6E56;
  color: #FFFFFF;
  font-size: 9.5px;
  font-weight: 700;
  padding: 1.5px 6.5px;
  border-radius: 5px;
  white-space: nowrap;
  font-family: 'Inter', sans-serif;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.25);
  z-index: 4;
}

/* ══════════════════════════════════════════════════════════════════════════
   2. SERVICE MARKERS (TỐI GIẢN, DỄ NHÌN, KHÔNG MÀU MÈ)
   ══════════════════════════════════════════════════════════════════════════ */
.loca-svc-marker-inner {
  position: relative;
  width: 34px;
  height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  opacity: 0;
  transform: translateY(14px) scale(0.4);
  transition: opacity 0.45s cubic-bezier(0.34, 1.56, 0.64, 1), transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-origin: 50% 100%;
}

/* Xuất hiện tuần tự */
.loca-svc-marker-inner.is-visible {
  opacity: 1;
  transform: translateY(0) scale(1);
}

/* Target phóng to nhẹ */
.loca-svc-marker-inner.is-target-focus {
  opacity: 1 !important;
  transform: scale(1.15) translateY(-3px) !important;
  z-index: 35 !important;
}

/* Mờ đi */
.loca-svc-marker-inner.is-dimmed {
  opacity: 0.25 !important;
  transform: scale(0.9) !important;
}

/* Biến mất */
.loca-svc-marker-inner.is-dismissed {
  opacity: 0 !important;
  transform: translateY(-24px) scale(0.35) !important;
  transition: opacity 0.4s ease, transform 0.4s cubic-bezier(0.4, 0, 0.6, 1) !important;
}

.loca-svc-pin-wrap {
  position: relative;
  z-index: 3;
  display: block;
}

/* Dark theme cho pin thường: Nền Slate 800 thanh lịch */
.amp-dark .amp-norm-pin-body {
  fill: #1E293B;
  stroke: #475569;
}
.amp-dark .amp-norm-pin-icon {
  color: #E2E8F0;
}

/* Light theme cho pin thường: Nền trắng thanh lịch */
.amp-light .amp-norm-pin-body {
  fill: #FFFFFF;
  stroke: #CBD5E1;
}
.amp-light .amp-norm-pin-icon {
  color: #334155;
}

.loca-svc-ground-shadow {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  width: 14px;
  height: 4px;
  border-radius: 9999px;
  background: rgba(0, 0, 0, 0.35);
  filter: blur(1.2px);
  z-index: 1;
}

/* ── Nhãn tên dịch vụ tối giản ────────────────────────────────────────── */
.loca-svc-label-pill {
  position: absolute;
  top: 42px;
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 7px;
  border-radius: 6px;
  white-space: nowrap;
  font-family: 'Inter', -apple-system, sans-serif;
  font-size: 10px;
  font-weight: 600;
  z-index: 5;
  transition: all 0.3s ease;
}

.amp-dark .loca-svc-label-pill {
  background: rgba(15, 23, 42, 0.88);
  color: #E2E8F0;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
}

.amp-light .loca-svc-label-pill {
  background: rgba(255, 255, 255, 0.94);
  color: #334155;
  border: 1px solid rgba(0, 0, 0, 0.1);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.08);
}

.loca-svc-label-pill.is-target-label {
  background: #D85A30 !important;
  color: #FFFFFF !important;
  border-color: #FFA07A !important;
  transform: translateX(-50%) scale(1.08);
  box-shadow: 0 4px 12px rgba(216, 90, 48, 0.5) !important;
}

/* ══════════════════════════════════════════════════════════════════════════
   3. POPOVER THÔNG TIN TRÊN ĐẦU DỊCH VỤ TARGET (BÁNH MÌ BƠ)
   ══════════════════════════════════════════════════════════════════════════ */
.amp-popover-wrap {
  position: absolute;
  bottom: 48px;
  left: 50%;
  transform: translateX(-50%) translateY(8px) scale(0.92);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s cubic-bezier(0.16, 1, 0.3, 1), transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  z-index: 40;
}

.amp-popover-wrap.is-open {
  opacity: 1;
  transform: translateX(-50%) translateY(0) scale(1);
  pointer-events: auto;
}

.amp-popover-card {
  position: relative;
  width: 216px;
  padding: 10px 12px;
  border-radius: 12px;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  font-family: 'Inter', -apple-system, sans-serif;
  line-height: 1.35;
  user-select: none;
}

/* Dark Theme Popover */
.amp-dark .amp-popover-card {
  background: rgba(15, 23, 42, 0.95);
  border: 1px solid rgba(51, 65, 85, 0.85);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05);
  color: #F8FAFC;
}

/* Light Theme Popover */
.amp-light .amp-popover-card {
  background: rgba(255, 255, 255, 0.98);
  border: 1px solid rgba(226, 232, 240, 0.95);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(0, 0, 0, 0.04);
  color: #0F172A;
}

.amp-popover-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.amp-popover-title {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.amp-dark .amp-popover-title { color: #F8FAFC; }
.amp-light .amp-popover-title { color: #0F172A; }

.amp-popover-status {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 9.5px;
  font-weight: 600;
  color: #10B981;
}

.amp-popover-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #10B981;
  box-shadow: 0 0 5px #10B981;
}

.amp-popover-desc {
  font-size: 10.5px;
  margin: 3px 0 0;
  line-height: 1.35;
}

.amp-dark .amp-popover-desc { color: #94A3B8; }
.amp-light .amp-popover-desc { color: #64748B; }

.amp-popover-divider {
  width: 100%;
  height: 1px;
  margin: 8px 0;
}

.amp-dark .amp-popover-divider { background: rgba(51, 65, 85, 0.6); }
.amp-light .amp-popover-divider { background: rgba(226, 232, 240, 0.9); }

.amp-popover-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
}

.amp-popover-rating {
  display: flex;
  align-items: center;
  gap: 3.5px;
}

.amp-popover-rating .rating-val {
  font-weight: 700;
}
.amp-dark .amp-popover-rating .rating-val { color: #F8FAFC; }
.amp-light .amp-popover-rating .rating-val { color: #0F172A; }

.amp-popover-rating .rating-count {
  font-size: 10px;
  color: #94A3B8;
}

.amp-popover-dist {
  display: flex;
  align-items: center;
  gap: 3.5px;
  font-weight: 600;
  color: #0F6E56;
}

.amp-popover-arrow {
  position: absolute;
  bottom: -5px;
  left: 50%;
  transform: translateX(-50%) rotate(45deg);
  width: 10px;
  height: 10px;
}

.amp-dark .amp-popover-arrow {
  background: rgba(15, 23, 42, 0.95);
  border-right: 1px solid rgba(51, 65, 85, 0.85);
  border-bottom: 1px solid rgba(51, 65, 85, 0.85);
}

.amp-light .amp-popover-arrow {
  background: rgba(255, 255, 255, 0.98);
  border-right: 1px solid rgba(226, 232, 240, 0.95);
  border-bottom: 1px solid rgba(226, 232, 240, 0.95);
}
</style>
