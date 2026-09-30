<script setup lang="ts">
/**
 * AuthMapPanel.vue — Bản đồ hoạt cảnh Goong Map thực trong cột trái AuthPage
 *
 * KỊCH BẢN 4 PHA:
 *  - Pha 1: Bản đồ ở trạng thái bình thường, zoom xa bao quát 5 điểm.
 *           Marker User mặc định sẵn trên map.
 *           4 Marker dịch vụ lần lượt xuất hiện với thiết kế tối giản, thanh lịch.
 *  - Pha 2: Target vào marker "Bánh mì bơ".
 *           Các marker khác bị mờ đi.
 *           Marker User và Bánh mì bơ được phóng to nhẹ làm điểm nhấn.
 *           POPOVER THÔNG TIN XUẤT HIỆN TRÊN ĐẦU BÁNH MÌ BƠ:
 *           Gồm Tên, Mô tả, Đánh giá (4.8 ★), Khoảng cách (878 m), Trạng thái (Đang mở cửa).
 *  - Pha 3: Các marker khác lần lượt biến mất.
 *           Nối đường đi thực tế từ User đến Bánh mì bơ bằng Goong Directions API.
 *  - Pha 4: Zoom map ôm trọn vừa vặn 2 tọa độ (fitBounds có padding phía trên cho ETA Card).
 *           Hiển thị tiến độ và khoảng cách trên thẻ ETA Card ở đỉnh.
 *
 * THIẾT KẾ ĐƠN GIẢN, TINH TẾ, DỄ NHÌN:
 *  - Loại bỏ hoàn toàn sự sặc sỡ, màu mè.
 *  - Marker dịch vụ dạng Pin tối giản: nền trung tính xám/trắng thanh lịch, icon Lucide sắc nét.
 *  - Chỉ duy nhất điểm target (Bánh mì bơ) mang sắc Accent Coral nổi bật.
 *  - Popover Frosted Glass sang trọng hiển thị trên đỉnh ghim.
 *  - Đồng bộ trọn vẹn theo Theme Sáng / Tối của hệ thống (`themeStore.isDark`).
 */
import { ref, watch, onMounted, onUnmounted, shallowRef } from 'vue'
import goongjs from '@goongmaps/goong-js'
import '@goongmaps/goong-js/dist/goong-js.css'
import { mapService } from '../../services/map.service.js'
import { useThemeStore } from '../../store/theme.js'

const themeStore = useThemeStore()

// ═══════════════════════════════════════════════════════════════
// TỌA ĐỘ [lng, lat]
// ═══════════════════════════════════════════════════════════════
// User: 10.030778, 105.768891
const USER_COORD: [number, number] = [105.768891, 10.030778]

// 4 Dịch vụ (Icon SVG Lucide tối giản, đơn sắc)
const SERVICES = [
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

const TARGET = SERVICES.find(s => s.isTarget)!
const TARGET_COORD = TARGET.coord

// Điểm trung tâm quan sát rộng bao quát tất cả 5 đối tượng
const WIDE_CENTER: [number, number] = [105.77105, 10.03020]
const WIDE_ZOOM = 15.85

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

// ═══════════════════════════════════════════════════════════════
// DECODE POLYLINE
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
// STATE
// ═══════════════════════════════════════════════════════════════
const mapContainer = ref<HTMLDivElement | null>(null)
const mapInstance = shallowRef<any>(null)
const cachedMapKey = ref<string>('K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51')
const etaVisible = ref(false)
const etaData = ref({ dist: '878 m', dur: '4 phút' })

const userMarkerInstance = shallowRef<any>(null)
const userMarkerInnerEl = shallowRef<HTMLElement | null>(null)
const svcMarkerInstances: Record<string, any> = {}

const SRC = 'loca-sim-route-src'
const BGL = 'loca-sim-route-bg'
const FGL = 'loca-sim-route-fg'

let currentActiveRoute: [number, number][] = []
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
  inner.className = 'loca-user-marker-inner is-visible' // Mặc định hiển thị sẵn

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
// TẠO DOM CHO SERVICE MARKER (TỐI GIẢN + POPOVER TRÊN ĐẦU)
// ═══════════════════════════════════════════════════════════════
function createServiceMarkerDOM(svc: typeof SERVICES[0]): {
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

  // Pin SVG tối giản: nếu target thì Coral 400, nếu thường thì phong cách xám/trắng thanh thoát
  let pinSvgHtml = ''
  if (svc.isTarget) {
    pinSvgHtml = `
      <div class="loca-svc-target-pulse" style="display: none;"></div>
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
// ROUTE VÀ VẼ TUYẾN ĐƯỜNG
// ═══════════════════════════════════════════════════════════════
function clearRoute(map: any) {
  try { if (map.getLayer(FGL)) map.removeLayer(FGL) } catch {}
  try { if (map.getLayer(BGL)) map.removeLayer(BGL) } catch {}
  try { if (map.getSource(SRC)) map.removeSource(SRC) } catch {}
  currentActiveRoute = []
}

function ensureRouteLayers(map: any) {
  if (!map.getSource(SRC)) {
    map.addSource(SRC, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: [] },
      },
    })
    map.addLayer({
      id: BGL,
      type: 'line',
      source: SRC,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#0F6E56', 'line-width': 12, 'line-opacity': 0.25 },
    })
    map.addLayer({
      id: FGL,
      type: 'line',
      source: SRC,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#0F6E56', 'line-width': 5, 'line-opacity': 1 },
    })
  }
}

async function fetchAndAnimateRoute(map: any): Promise<{ dist: string; dur: string }> {
  const origin = `${USER_COORD[1]},${USER_COORD[0]}`
  const dest   = `${TARGET_COORD[1]},${TARGET_COORD[0]}`
  let coords: [number, number][] = [USER_COORD, TARGET_COORD]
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
      ;(map.getSource(SRC) as any)?.setData({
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
// KỊCH BẢN HOẠT CẢNH 4 PHA CHÍNH
// ═══════════════════════════════════════════════════════════════
const svcElements: Record<string, {
  inner: HTMLElement
  labelEl: HTMLElement
  popoverWrap: HTMLElement | null
}> = {}

async function runScenarioLoop(map: any) {
  if (!isAlive) return

  // 0. Dọn dẹp trạng thái cũ
  etaVisible.value = false
  clearRoute(map)
  Object.values(svcMarkerInstances).forEach(m => { try { m.remove() } catch {} })
  Object.keys(svcMarkerInstances).forEach(k => delete svcMarkerInstances[k])
  Object.keys(svcElements).forEach(k => delete svcElements[k])

  // ═════════════════════════════════════════════════════════════
  // PHA 1: Bản đồ bình thường, zoom xa bao quát, User mặc định,
  //        các marker dịch vụ lần lượt xuất hiện.
  // ═════════════════════════════════════════════════════════════
  map.flyTo({ center: WIDE_CENTER, zoom: WIDE_ZOOM, duration: 1000, essential: true })

  // Đảm bảo Marker User luôn hiện diện mặc định
  if (!userMarkerInstance.value) {
    const { root, inner } = createUserMarkerDOM()
    userMarkerInnerEl.value = inner
    userMarkerInstance.value = new goongjs.Marker({ element: root, anchor: 'bottom' })
      .setLngLat(USER_COORD)
      .addTo(map)
  } else if (userMarkerInnerEl.value) {
    userMarkerInnerEl.value.className = 'loca-user-marker-inner is-visible'
  }

  await waitMs(400)

  // 4 Marker dịch vụ lần lượt xuất hiện tuần tự
  for (const svc of SERVICES) {
    if (!isAlive) return
    const { root, inner, labelEl, popoverWrap } = createServiceMarkerDOM(svc)
    svcElements[svc.id] = { inner, labelEl, popoverWrap }

    const m = new goongjs.Marker({ element: root, anchor: 'bottom' })
      .setLngLat(svc.coord)
      .addTo(map)
    svcMarkerInstances[svc.id] = m

    await waitMs(240)
    inner.classList.add('is-visible')
  }

  // Giữ bao quát để người dùng quan sát toàn bộ
  await waitMs(1800)

  // ═════════════════════════════════════════════════════════════
  // PHA 2: Target vào "Bánh mì bơ", các marker khác mờ đi,
  //        User và Bánh mì bơ phóng to 1 chút làm điểm nhấn.
  //        POPOVER HIỆN TRÊN ĐẦU BÁNH MÌ BƠ.
  // ═════════════════════════════════════════════════════════════
  if (!isAlive) return

  // Phóng to nhẹ User marker làm điểm nhấn
  if (userMarkerInnerEl.value) {
    userMarkerInnerEl.value.classList.add('is-user-focus')
  }

  // Xử lý các dịch vụ
  for (const svc of SERVICES) {
    const elGroup = svcElements[svc.id]
    if (!elGroup) continue

    if (svc.isTarget) {
      // Phóng to Bánh mì bơ + mở Popover trên đầu
      elGroup.inner.classList.add('is-target-focus')
      elGroup.labelEl.classList.add('is-target-label')
      if (elGroup.popoverWrap) {
        elGroup.popoverWrap.classList.add('is-open')
      }
    } else {
      // Mờ đi các marker còn lại
      elGroup.inner.classList.add('is-dimmed')
    }
  }

  // Giữ để người dùng đọc thông tin trên popover
  await waitMs(2200)

  // ═════════════════════════════════════════════════════════════
  // PHA 3: Các marker khác lần lượt biến mất,
  //        sau đó nối đường đi từ User đến Bánh mì bơ.
  // ═════════════════════════════════════════════════════════════
  if (!isAlive) return

  // Lần lượt biến mất 3 marker khác
  for (const svc of SERVICES) {
    if (!isAlive) return
    if (!svc.isTarget) {
      const elGroup = svcElements[svc.id]
      if (elGroup) {
        elGroup.inner.classList.remove('is-dimmed')
        elGroup.inner.classList.add('is-dismissed')
      }
      await waitMs(120)
    }
  }

  await waitMs(300)

  // Nối đường đi từ user đến service
  const { dist, dur } = await fetchAndAnimateRoute(map)

  // ═════════════════════════════════════════════════════════════
  // PHA 4: Zoom map ôm trọn 2 tọa độ (User & Bánh mì bơ),
  //        hiển thị thẻ ETA Card góc trên.
  // ═════════════════════════════════════════════════════════════
  if (!isAlive) return

  // FitBounds mượt mà bao bọc vừa vặn User và Bánh mì bơ
  // Chừa padding phía trên 125px để không chạm vào thẻ ETA
  map.fitBounds([USER_COORD, TARGET_COORD], {
    padding: { top: 125, bottom: 65, left: 65, right: 65 },
    maxZoom: 17.0,
    duration: 1200,
  })

  await waitMs(450)

  // Hiển thị thẻ ETA Card góc trên
  etaData.value = { dist, dur }
  etaVisible.value = true

  // Giữ lại 5.5 giây để người dùng quan sát kết quả trọn vẹn
  await waitMs(5500)

  // Đóng popover trước khi lặp lại kịch bản
  const targetGroup = svcElements['banhmi']
  if (targetGroup?.popoverWrap) {
    targetGroup.popoverWrap.classList.remove('is-open')
  }

  // Lặp lại chu kỳ kịch bản
  if (isAlive) {
    runScenarioLoop(map)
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
      center: WIDE_CENTER,
      zoom: WIDE_ZOOM,
      interactive: false,
      attributionControl: false,
    })
    mapInstance.value = map

    // Tắt tương tác thủ công
    ;['scrollZoom', 'boxZoom', 'dragRotate', 'dragPan', 'keyboard', 'doubleClickZoom', 'touchZoomRotate']
      .forEach(ctrl => { try { (map as any)[ctrl].disable() } catch {} })

    map.on('error', (e: any) => {
      const msg = String(e?.error?.message || '')
      if (msg.includes('abort') || msg.includes('cancel') || msg.includes('fetch')) return
    })

    // Khôi phục route layer khi đổi theme style
    map.on('style.load', () => {
      if (currentActiveRoute.length > 0) {
        ensureRouteLayers(map)
        try {
          ;(map.getSource(SRC) as any)?.setData({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: currentActiveRoute },
          })
        } catch {}
      }
    })

    map.on('load', () => {
      runScenarioLoop(map)
    })
  } catch (err) {
    console.error('[AuthMapPanel] Error mounting map:', err)
  }
})

onUnmounted(() => {
  isAlive = false
  activeTimers.forEach(clearTimeout)
  Object.values(svcMarkerInstances).forEach(m => { try { m.remove() } catch {} })
  if (userMarkerInstance.value) { try { userMarkerInstance.value.remove() } catch {} }
  if (mapInstance.value) { try { mapInstance.value.remove() } catch {} }
})
</script>

<template>
  <div :class="['amp-root', themeStore.isDark ? 'amp-dark' : 'amp-light']">
    <!-- Map Canvas Container -->
    <div ref="mapContainer" class="amp-map" />

    <!-- ================= THẺ ETA THỜI GIAN & KHOẢNG CÁCH (GÓC TRÊN CÙNG) ================= -->
    <Transition name="eta-slide">
      <div v-if="etaVisible" class="amp-eta-card" role="status" aria-live="polite">
        <!-- Phương tiện: Icon xe máy SVG chuẩn Lucide (không dùng emoji) -->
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
   THẺ ETA TRÊN CÙNG ĐỒNG BỘ THEME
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

/* Transition hiệu ứng thẻ ETA */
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
  opacity: 1; /* Mặc định hiển thị sẵn */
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

/* Pha 1: Xuất hiện tuần tự */
.loca-svc-marker-inner.is-visible {
  opacity: 1;
  transform: translateY(0) scale(1);
}

/* Pha 2: Bánh mì bơ được target phóng to nhẹ */
.loca-svc-marker-inner.is-target-focus {
  opacity: 1 !important;
  transform: scale(1.15) translateY(-3px) !important;
  z-index: 35 !important;
}

/* Pha 2: Các marker khác bị mờ đi */
.loca-svc-marker-inner.is-dimmed {
  opacity: 0.25 !important;
  transform: scale(0.9) !important;
}

/* Pha 3: Các marker khác bay lên và biến mất */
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

/* Dark theme cho pin thường: Nền Slate 800 thanh lịch, viền mờ */
.amp-dark .amp-norm-pin-body {
  fill: #1E293B;
  stroke: #475569;
}
.amp-dark .amp-norm-pin-icon {
  color: #E2E8F0;
}

/* Light theme cho pin thường: Nền trắng thanh lịch, viền Slate 300 */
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
  bottom: 48px; /* Đặt ngay phía trên đỉnh của pin ghim */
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

/* Tiêu đề & Trạng thái */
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
  color: #10B981; /* Emerald 500 */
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

/* Đánh giá & Khoảng cách */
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
  color: #0F6E56; /* Teal 600 */
}

/* Caret tip trỏ xuống mũi ghim */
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
