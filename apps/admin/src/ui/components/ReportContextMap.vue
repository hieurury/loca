<script setup lang="ts">
import "@goongmaps/goong-js/dist/goong-js.css";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { MapPin, Navigation, Route } from "lucide-vue-next";
import { API_BASE_URL } from "@/services/api";

export interface ReportMapPoint {
  id: string;
  step: string;
  title: string;
  stageLabel: string;
  statusText: string;
  tone: "done" | "active" | "issue" | "neutral";
  lat: number;
  lng: number;
  timestamp?: string;
  detail?: string;
}

interface RouteSummary {
  coordinates: [number, number][];
  distanceText: string;
  durationText: string;
  degraded: boolean;
}

const routeCache = new Map<string, RouteSummary>();

const props = withDefaults(
  defineProps<{
    points: ReportMapPoint[];
    title?: string;
    caption?: string;
    emptyText?: string;
    vehicle?: "bike" | "car";
  }>(),
  {
    title: "Bản đồ các điểm & giai đoạn",
    caption:
      "Tuyến đường hiển thị theo định tuyến đường bộ giữa các mốc của phiên (tham chiếu lộ trình, không phải lịch sử GPS thực tế).",
    emptyText: "Phiên này không có dữ liệu tọa độ để hiển thị trên bản đồ.",
    vehicle: "bike",
  },
);

const container = ref<HTMLElement | null>(null);
const error = ref("");
const routeLoading = ref(false);
const routeInfo = ref<RouteSummary | null>(null);
const activePointId = ref<string | null>(null);

let map: any = null;
let lib: any = null;
let ready = false;
let alive = true;
let routeEpoch = 0;
let routeAbort: AbortController | null = null;
let markers: { id: string; marker: any; popup: any }[] = [];

const validPoints = computed(() =>
  props.points.filter(
    (p) =>
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lng) &&
      Math.abs(p.lat) <= 90 &&
      Math.abs(p.lng) <= 180,
  ),
);

const toneColor: Record<ReportMapPoint["tone"], string> = {
  done: "#176047",
  active: "#075F83",
  issue: "#A33831",
  neutral: "#485C52",
};

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPopupHtml(p: ReportMapPoint) {
  const parts = [
    `<div style="font-family:inherit;font-size:12.5px;line-height:1.45;color:#1b2a24;max-width:240px">`,
    `<div style="font-size:11px;color:#52665b;margin-bottom:2px">${escapeHtml(p.stageLabel)}</div>`,
    `<strong style="display:block;font-size:13px;margin-bottom:4px">${escapeHtml(p.title)}</strong>`,
    `<div style="display:inline-block;padding:2px 7px;border-radius:4px;font-size:11px;font-weight:600;background:${toneColor[p.tone]}18;color:${toneColor[p.tone]};margin-bottom:4px">${escapeHtml(p.statusText)}</div>`,
  ];
  if (p.detail) {
    parts.push(
      `<div style="margin-top:4px;color:#33413b">${escapeHtml(p.detail)}</div>`,
    );
  }
  if (p.timestamp) {
    parts.push(
      `<div style="margin-top:4px;font-size:11px;color:#52665b;font-variant-numeric:tabular-nums">${escapeHtml(p.timestamp)}</div>`,
    );
  }
  parts.push(
    `<div style="margin-top:4px;font-size:11px;color:#64748b;font-family:monospace">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div>`,
  );
  parts.push(`</div>`);
  return parts.join("");
}

function clearMarkers() {
  for (const item of markers) {
    item.marker.remove();
  }
  markers = [];
}

async function fetchRoadRoute(pts: ReportMapPoint[]) {
  if (routeAbort) {
    routeAbort.abort();
    routeAbort = null;
  }
  const current = ++routeEpoch;
  if (pts.length < 2) {
    routeInfo.value = null;
    routeLoading.value = false;
    return;
  }

  const cacheKey = `${props.vehicle}|${pts.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(";")}`;
  const cached = routeCache.get(cacheKey);
  if (cached) {
    routeInfo.value = cached;
    if (ready) updateRouteLayer();
    return;
  }

  routeLoading.value = true;
  routeAbort = new AbortController();
  try {
    const res = await fetch(`${API_BASE_URL}/directions/multi`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        points: pts.map((p) => ({ lat: p.lat, lng: p.lng })),
        vehicle: props.vehicle,
      }),
      signal: routeAbort.signal,
    });
    if (!res.ok) throw new Error("Không tải được tuyến đường.");
    const data = await res.json();
    if (!alive || current !== routeEpoch) return;

    const coords: [number, number][] = [];
    if (Array.isArray(data?.legs)) {
      for (const leg of data.legs) {
        if (Array.isArray(leg.coordinates)) {
          for (const c of leg.coordinates) {
            if (
              Array.isArray(c) &&
              c.length >= 2 &&
              Number.isFinite(c[0]) &&
              Number.isFinite(c[1])
            ) {
              const last = coords[coords.length - 1];
              if (!last || last[0] !== c[0] || last[1] !== c[1]) {
                coords.push([c[0], c[1]]);
              }
            }
          }
        }
      }
    }

    const summary: RouteSummary = {
      coordinates: coords,
      distanceText: data?.totalDistanceText || "",
      durationText: data?.totalDurationText || "",
      degraded: Boolean(data?.degraded),
    };
    if (!summary.degraded && coords.length >= 2) {
      routeCache.set(cacheKey, summary);
    }
    routeInfo.value = summary;
  } catch (e: any) {
    if (e?.name === "AbortError" || !alive || current !== routeEpoch) return;
    routeInfo.value = null;
  } finally {
    if (alive && current === routeEpoch) {
      routeLoading.value = false;
      if (ready) updateRouteLayer(true);
    }
  }
}

function updateRouteLayer(refit = false) {
  if (!ready || !map || !lib) return;
  const coords = routeInfo.value?.coordinates ?? [];
  const lineData = {
    type: "Feature",
    properties: {},
    geometry: {
      type: "LineString",
      coordinates: coords.length >= 2 ? coords : [],
    },
  };

  if (map.getSource("report-context-route")) {
    map.getSource("report-context-route").setData(lineData);
  } else {
    map.addSource("report-context-route", { type: "geojson", data: lineData });
    map.addLayer({
      id: "report-context-route-casing",
      type: "line",
      source: "report-context-route",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": "#ffffff",
        "line-width": 7,
        "line-opacity": 0.9,
      },
    });
    map.addLayer({
      id: "report-context-route-line",
      type: "line",
      source: "report-context-route",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": "#11695D",
        "line-width": 4,
        "line-opacity": 0.95,
      },
    });
  }

  if (refit && coords.length >= 2) {
    fitAll(0);
  }
}

function fitAll(duration = 0) {
  if (!map || !ready || !lib || !validPoints.value.length) return;
  const pts = validPoints.value;
  const routeCoords = routeInfo.value?.coordinates ?? [];
  if (pts.length === 1 && routeCoords.length < 2) {
    map.flyTo({ center: [pts[0].lng, pts[0].lat], zoom: 15, duration });
    return;
  }
  const bounds = new lib.LngLatBounds();
  pts.forEach((p) => bounds.extend([p.lng, p.lat]));
  routeCoords.forEach((c) => bounds.extend(c));
  map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration });
}

function draw() {
  if (!ready || !map || !lib) return;
  clearMarkers();
  updateRouteLayer(false);

  const pts = validPoints.value;
  if (!pts.length) return;

  for (const p of pts) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = p.step;
    el.setAttribute("aria-label", `${p.title} - ${p.statusText}`);
    el.style.cssText = [
      "min-width:28px",
      "height:28px",
      "padding:0 7px",
      "border:2px solid #ffffff",
      "border-radius:999px",
      `background:${toneColor[p.tone]}`,
      "color:#ffffff",
      "font-size:12px",
      "font-weight:700",
      "cursor:pointer",
      "box-shadow:0 2px 6px rgba(0,0,0,0.22)",
      "display:inline-flex",
      "align-items:center",
      "justify-content:center",
    ].join(";");

    const popup = new lib.Popup({ offset: 18, closeButton: true }).setHTML(
      buildPopupHtml(p),
    );
    const marker = new lib.Marker({ element: el })
      .setLngLat([p.lng, p.lat])
      .setPopup(popup)
      .addTo(map);

    el.addEventListener("click", () => {
      activePointId.value = p.id;
    });

    markers.push({ id: p.id, marker, popup });
  }

  fitAll(0);
}

function focusPoint(p: ReportMapPoint) {
  activePointId.value = p.id;
  if (!map || !ready) return;
  map.flyTo({
    center: [p.lng, p.lat],
    zoom: Math.max(map.getZoom(), 15),
    duration: 450,
  });
  for (const item of markers) {
    if (item.id === p.id) {
      if (!item.popup.isOpen()) item.marker.togglePopup();
    } else if (item.popup.isOpen()) {
      item.marker.togglePopup();
    }
  }
}

function resetView() {
  activePointId.value = null;
  for (const item of markers) {
    if (item.popup.isOpen()) item.marker.togglePopup();
  }
  fitAll(400);
}

async function initMap() {
  if (!container.value || !validPoints.value.length || map) return;
  error.value = "";
  try {
    const res = await fetch(API_BASE_URL + "/map");
    if (!res.ok) throw new Error("Không tải được cấu hình bản đồ.");
    const cfg = await res.json();
    const mod = await import("@goongmaps/goong-js");
    if (!alive || !container.value) return;
    lib = mod.default || mod;
    lib.accessToken = cfg.mapTilesKey;
    const first = validPoints.value[0];
    map = new lib.Map({
      container: container.value,
      style:
        cfg.styleUrl || "https://tiles.goong.io/assets/goong_map_web.json",
      center: [first.lng, first.lat],
      zoom: 14,
    });
    map.addControl(new lib.NavigationControl(), "top-right");
    map.on("load", () => {
      ready = true;
      draw();
    });
    map.on("error", () => {
      error.value =
        "Chưa tải được nền bản đồ. Bạn vẫn có thể xem tọa độ từng giai đoạn bên dưới.";
    });
  } catch {
    error.value =
      "Chưa tải được bản đồ trực quan. Bạn vẫn có thể đối chiếu tọa độ từng giai đoạn bên dưới.";
  }
}

onMounted(() => {
  if (validPoints.value.length) {
    void fetchRoadRoute(validPoints.value);
    void initMap();
  }
});

watch(
  validPoints,
  (pts) => {
    void fetchRoadRoute(pts);
    if (!pts.length) {
      clearMarkers();
      return;
    }
    if (!map) {
      void initMap();
    } else if (ready) {
      draw();
    }
  },
  { deep: true },
);

onBeforeUnmount(() => {
  alive = false;
  if (routeAbort) routeAbort.abort();
  clearMarkers();
  map?.remove();
  map = null;
});
</script>

<template>
  <section class="rcm-card admin-card" aria-label="Bản đồ vị trí và giai đoạn">
    <header class="rcm-head">
      <div class="rcm-head-left">
        <h2><MapPin :size="15" /> {{ title }}</h2>
        <span
          v-if="routeInfo?.distanceText && !routeInfo.degraded"
          class="rcm-route-badge num"
        >
          <Route :size="13" aria-hidden="true" />
          {{ routeInfo.distanceText }}
          <template v-if="routeInfo.durationText">
            · {{ routeInfo.durationText }}
          </template>
        </span>
        <span v-else-if="routeLoading" class="rcm-route-badge">
          Đang định tuyến đường bộ…
        </span>
      </div>
      <button
        v-if="validPoints.length > 1"
        type="button"
        class="admin-button rcm-fit-btn"
        @click="resetView"
      >
        <Navigation :size="13" /> Xem toàn bộ điểm
      </button>
    </header>

    <p v-if="!validPoints.length" class="rcm-empty">{{ emptyText }}</p>

    <template v-else>
      <div ref="container" class="rcm-canvas" />
      <p v-if="error" class="rcm-error" role="alert">{{ error }}</p>

      <ol class="rcm-stages" aria-label="Các điểm mốc theo giai đoạn">
        <li v-for="p in validPoints" :key="p.id">
          <button
            type="button"
            class="rcm-stage-btn"
            :class="{ 'is-active': activePointId === p.id }"
            @click="focusPoint(p)"
          >
            <span class="rcm-dot" :data-tone="p.tone">{{ p.step }}</span>
            <div class="rcm-stage-body">
              <div class="rcm-stage-top">
                <strong>{{ p.title }}</strong>
                <span class="rcm-status-pill" :data-tone="p.tone">{{
                  p.statusText
                }}</span>
              </div>
              <span class="rcm-stage-sub">{{ p.stageLabel }}</span>
              <p v-if="p.detail" class="rcm-stage-detail">{{ p.detail }}</p>
              <div class="rcm-stage-meta">
                <code>{{ p.lat.toFixed(5) }}, {{ p.lng.toFixed(5) }}</code>
                <time v-if="p.timestamp">{{ p.timestamp }}</time>
              </div>
            </div>
          </button>
        </li>
      </ol>

      <p class="rcm-caption">{{ caption }}</p>
    </template>
  </section>
</template>

<style scoped>
.rcm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.rcm-head-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.rcm-head h2 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  margin: 0;
}
.rcm-route-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
  font-size: 12px;
  font-weight: 500;
}
.rcm-fit-btn {
  min-height: 30px;
  padding: 4px 10px;
  font-size: 12px;
}
.rcm-empty {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}
.rcm-canvas {
  width: 100%;
  height: 270px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  overflow: hidden;
  background: var(--bg-surface-subtle);
}
.rcm-error {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--color-danger);
}

/* Đồng bộ chiều cao & căn đáy hàng tọa độ cho tất cả các thẻ giai đoạn */
.rcm-stages {
  list-style: none;
  margin: 12px 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
  align-items: stretch;
}
.rcm-stages li {
  display: flex;
  min-width: 0;
}
.rcm-stage-btn {
  width: 100%;
  height: 100%;
  text-align: left;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
  cursor: pointer;
  transition: border-color 0.12s ease, background-color 0.12s ease;
}
.rcm-stage-btn:hover {
  border-color: var(--border-hover);
  background: var(--bg-table-row-hover);
}
.rcm-stage-btn.is-active {
  border-color: var(--color-primary);
  background: var(--color-primary-subtle);
}
.rcm-dot {
  flex: none;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
}
.rcm-dot[data-tone="done"] {
  background: var(--color-success);
}
.rcm-dot[data-tone="active"] {
  background: var(--color-info);
}
.rcm-dot[data-tone="issue"] {
  background: var(--color-danger);
}
.rcm-dot[data-tone="neutral"] {
  background: var(--text-muted);
}
.rcm-stage-body {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
}
.rcm-stage-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
.rcm-stage-top strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-main);
}
.rcm-status-pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 7px;
  border-radius: 4px;
  white-space: nowrap;
}
.rcm-status-pill[data-tone="done"] {
  background: var(--color-success-subtle);
  color: var(--color-success);
}
.rcm-status-pill[data-tone="active"] {
  background: var(--color-info-subtle);
  color: var(--color-info);
}
.rcm-status-pill[data-tone="issue"] {
  background: var(--color-danger-subtle);
  color: var(--color-danger);
}
.rcm-status-pill[data-tone="neutral"] {
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}
.rcm-stage-sub {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 3px;
}
.rcm-stage-detail {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: var(--text-main);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.rcm-stage-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
  padding-top: 8px;
  font-size: 11.5px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.rcm-stage-meta code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.rcm-caption {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.5;
}
.num {
  font-variant-numeric: tabular-nums;
}
</style>
