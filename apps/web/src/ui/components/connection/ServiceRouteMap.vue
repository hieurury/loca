<script setup lang="ts">
import { hideBasemapPois } from "../../../utils/basemap";
import "@goongmaps/goong-js/dist/goong-js.css";
import {
  ref,
  computed,
  onMounted,
  onBeforeUnmount,
  watch,
  nextTick,
} from "vue";
import { serviceApiService } from "../../../services/service.service";
import { api, API_BASE_URL } from "../../../services/api";
import RouteStopDetails from "./RouteStopDetails.vue";
import { Search, LocateFixed } from "lucide-vue-next";
import { mapService } from "../../../services/map.service";
import {
  changeRouteStop,
  stopsForPoints,
  pointId,
  routeWithPoints,
  routeMarkers,
  type DeclaredRouteStop,
} from "../../../utils/service-route-stops";
import {
  ensureWaterwayChevronImage,
  isWaterwayRoute,
  WATERWAY_CHEVRON_IMAGE_ID,
} from "../../../utils/waterway-route-chevron";
const props = defineProps<{
  modelValue?: Record<string, any>;
  readonly?: boolean;
  movementPattern?: string;
  waterway?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [Record<string, any> | undefined];
  busy: [boolean];
}>();
const container = ref<HTMLElement | null>(null),
  error = ref(""),
  loading = ref(false),
  ready = ref(false);
let map: any,
  goong: any,
  markers: any[] = [];
let generation = 0,
  alive = true;
let routeTimer: ReturnType<typeof setTimeout> | undefined;
const legCache = new Map<string, ReturnType<typeof mapService.getDirections>>();
function roadLeg(
  a: [number, number],
  b: [number, number],
  mode: "bike" | "car",
) {
  const key = JSON.stringify([a, b, mode]);
  const cached = legCache.get(key);
  if (cached) return cached;
  const result = mapService
    .getDirections(a, b, mode)
    .then((value) => {
      if (!value) legCache.delete(key);
      return value;
    })
    .catch((e) => {
      legCache.delete(key);
      throw e;
    });
  if (legCache.size >= 32) legCache.delete(legCache.keys().next().value!);
  legCache.set(key, result);
  return result;
}
const query = ref(""),
  suggestions = ref<any[]>([]),
  searching = ref(false),
  locating = ref(false),
  locationError = ref(""),
  lookupMessage = ref("");
const selectedLocation = ref<{ point: [number, number]; label: string } | null>(
  null,
);
let lookupVersion = 0,
  searchTimer: ReturnType<typeof setTimeout> | undefined,
  locationMarker: any;
function focusLocation(point: [number, number], label: string) {
  if (!alive || !map) return;
  selectedLocation.value = { point, label };
  locationError.value = "";
  suggestions.value = [];
  map.flyTo({ center: point, zoom: 16 });
  locationMarker?.remove();
  const el = document.createElement("div");
  el.style.cssText =
    "width:18px;height:18px;background:#2563eb;border:3px solid white;border-radius:50%;box-shadow:0 0 0 2px #2563eb;pointer-events:none";
  el.setAttribute("aria-label", "Vị trí đang chọn");
  locationMarker = new goong.Marker({ element: el })
    .setLngLat(point)
    .addTo(map);
}
function searchInput() {
  selectedLocation.value = null;
  locationMarker?.remove();
  const version = ++lookupVersion;
  clearTimeout(searchTimer);
  suggestions.value = [];
  lookupMessage.value = "";
  locationError.value = "";
  searching.value = false;
  if (query.value.trim().length < 2) return;
  searchTimer = setTimeout(async () => {
    searching.value = true;
    try {
      const center = map?.getCenter();
      const list = await serviceApiService.placeAutocomplete(
        query.value.trim(),
        center ? `${center.lat},${center.lng}` : undefined,
      );
      if (!alive || version !== lookupVersion) return;
      suggestions.value = list || [];
      if (!suggestions.value.length)
        lookupMessage.value = "Không tìm thấy địa chỉ phù hợp.";
    } catch {
      if (alive && version === lookupVersion)
        locationError.value = "Chưa tìm được địa chỉ. Vui lòng thử lại.";
    } finally {
      if (alive && version === lookupVersion) searching.value = false;
    }
  }, 350);
}
async function pickAddress(item: any) {
  const version = ++lookupVersion;
  clearTimeout(searchTimer);
  suggestions.value = [];
  query.value = item.description || item.name;
  searching.value = true;
  locationError.value = "";
  try {
    const data = await serviceApiService.placeDetail(item.place_id);
    if (!alive || version !== lookupVersion) return;
    const loc = (data?.result || data)?.geometry?.location;
    if (!Number.isFinite(loc?.lng) || !Number.isFinite(loc?.lat)) throw Error();
    focusLocation([loc.lng, loc.lat], query.value);
  } catch {
    if (alive && version === lookupVersion)
      locationError.value =
        "Không xác định được địa chỉ này. Hãy chọn địa chỉ khác.";
  } finally {
    if (alive && version === lookupVersion) searching.value = false;
  }
}
function locate() {
  if (locating.value || !ready.value) return;
  ++lookupVersion;
  clearTimeout(searchTimer);
  suggestions.value = [];
  searching.value = false;
  locationError.value = "";
  lookupMessage.value = "";
  if (!navigator.geolocation) {
    locationError.value = "Thiết bị chưa hỗ trợ GPS.";
    return;
  }
  selectedLocation.value = null;
  locationMarker?.remove();
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (!alive) return;
      locating.value = false;
      const { latitude, longitude } = pos.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        locationError.value = "GPS không hợp lệ. Vui lòng thử lại.";
        return;
      }
      focusLocation([longitude, latitude], "Vị trí GPS của bạn");
    },
    () => {
      if (alive) {
        locating.value = false;
        locationError.value =
          "Không lấy được GPS. Hãy cho phép định vị và thử lại.";
      }
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
  );
}
function addSelected() {
  if (!selectedLocation.value) return;
  if (points.value.length >= 64) {
    locationError.value = "Tối đa 64 điểm. Xóa điểm cuối để chọn lại.";
    return;
  }
  const p = selectedLocation.value.point,
    last = points.value.at(-1);
  if (last && last[0] === p[0] && last[1] === p[1]) {
    locationError.value = "Điểm này đã là điểm cuối tuyến.";
    return;
  }
  changed([...points.value, p]);
  selectedLocation.value = null;
  locationMarker?.remove();
}
const points = computed<[number, number][]>(
  () => props.modelValue?.waypoints || [],
);
const vehicle = computed<"bike" | "car" | "boat">(
  () => props.modelValue?.vehicle || (props.waterway ? "boat" : "car"),
);
const uploadIndex = ref<number | null>(null);
const ids = () =>
  props.modelValue?.waypointIds ?? points.value.map(() => pointId());
const declaredStops = computed(() =>
  stopsForPoints(props.modelValue?.stops, points.value.length),
);
function stopAt(index: number) {
  return declaredStops.value.find((stop) => stop.waypointIndex === index);
}
function updateStop(
  index: number,
  value?: Omit<DeclaredRouteStop, "waypointIndex">,
) {
  if (props.readonly) return;
  const waypointIds = ids();
  const route = {
    ...props.modelValue,
    waypoints: points.value,
    waypointIds,
    vehicle: vehicle.value,
  };
  emit(
    "update:modelValue",
    changeRouteStop(
      route,
      index,
      value
        ? {
            ...value,
            id: value.id ?? pointId(),
            waypointId: waypointIds[index],
          }
        : undefined,
    ),
  );
}
function patchStop(
  index: number,
  patch: Partial<Omit<DeclaredRouteStop, "waypointIndex">>,
) {
  const stop = stopAt(index);
  if (stop) updateStop(index, { ...stop, ...patch });
}

function changed(
  waypoints: [number, number][],
  mode: string = vehicle.value,
  waypointIds?: string[],
) {
  generation++;
  clearTimeout(routeTimer);
  error.value = "";
  const currentIds = ids();
  const nextIds =
    waypointIds ?? waypoints.map((_, i) => currentIds[i] ?? pointId());
  const next = routeWithPoints(
    { ...props.modelValue, waypointIds: currentIds },
    waypoints,
    nextIds,
  );
  delete next.geometry;
  delete next.distanceMeters;
  delete next.durationSeconds;
  emit("update:modelValue", { ...next, vehicle: mode });
  const pending = waypoints.length >= 2;
  loading.value = pending;
  emit("busy", pending);
  nextTick(() => {
    if (!alive) return;
    draw();
    if (pending) routeTimer = setTimeout(() => build(false), 200);
  });
}
function draw() {
  if (!map || !ready.value) return;
  markers.forEach((m) => m.remove());
  markers = [];
  const visible = props.readonly
    ? routeMarkers(props.modelValue ?? {}, props.movementPattern)
    : points.value.map((p, i) => ({
        point: p,
        label: stopAt(i)?.label || `Điểm ${i + 1}`,
        number: String(i + 1),
        color: "#0f766e",
      }));
  visible.forEach((m) => {
    const el = document.createElement("div");
    el.textContent = m.number;
    el.style.cssText = `display:grid;place-items:center;min-width:30px;height:30px;border-radius:4px;background:${m.color};border:2px solid white;color:white;font-weight:700;font-size:13px`;
    if (props.readonly)
      el.style.cssText +=
        ";width:34px;height:34px;padding-bottom:8px;clip-path:polygon(0 0,100% 0,79% 35%,100% 70%,55% 70%,55% 100%,45% 100%,45% 70%,0 70%)";
    el.setAttribute("aria-label", m.label);
    el.title = m.label;
    markers.push(
      new goong.Marker({
        element: el,
        anchor: "bottom",
        offset: m.number === "B" ? [16, 0] : [0, 0],
      })
        .setLngLat(m.point)
        .addTo(map),
    );
  });
  const geometry = props.modelValue?.geometry;
  const waterway = vehicle.value === "boat" || isWaterwayRoute(props.modelValue);
  const data = {
    type: "Feature",
    properties: {},
    geometry:
      geometry?.type === "LineString"
        ? geometry
        : { type: "LineString", coordinates: [] },
  };
  if (map.getSource("service-area-route"))
    map.getSource("service-area-route").setData(data);
  else {
    map.addSource("service-area-route", { type: "geojson", data });
    map.addLayer({
      id: "service-area-route",
      type: "line",
      source: "service-area-route",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#0f766e", "line-width": 5 },
    });
  }
  if (waterway) {
    ensureWaterwayChevronImage(map);
    if (!map.getLayer("service-area-route-waterway-arrows")) {
      map.addLayer({
        id: "service-area-route-waterway-arrows",
        type: "symbol",
        source: "service-area-route",
        layout: {
          "symbol-placement": "line",
          "symbol-spacing": 22,
          "icon-image": WATERWAY_CHEVRON_IMAGE_ID,
          "icon-size": 1,
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-rotation-alignment": "map",
          "icon-pitch-alignment": "map",
          "icon-keep-upright": false,
        },
      });
    }
  }
  if (map.getLayer("service-area-route")) {
    map.setLayoutProperty(
      "service-area-route",
      "visibility",
      waterway ? "none" : "visible",
    );
  }
  if (map.getLayer("service-area-route-waterway-arrows")) {
    map.setLayoutProperty(
      "service-area-route-waterway-arrows",
      "visibility",
      waterway ? "visible" : "none",
    );
  }
}
function fit() {
  if (map && points.value.length) {
    const bounds = new goong.LngLatBounds();
    points.value.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, { padding: 40, maxZoom: 15, duration: 0 });
  }
}
async function build(fitResult = false) {
  if (points.value.length < 2 || props.readonly) return;
  clearTimeout(routeTimer);
  const version = ++generation,
    stops = points.value.map((p) => [...p] as [number, number]),
    mode = vehicle.value;
  loading.value = true;
  emit("busy", true);
  error.value = "";
  try {
    const coordinates: [number, number][] = [];
    let distanceMeters = 0,
      durationSeconds = 0;
    if (mode === "boat") {
      coordinates.push(...stops);
      for (let i = 1; i < stops.length; i++) {
        const a = stops[i - 1]!,
          b = stops[i]!;
        const rad = Math.PI / 180,
          h =
            Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
            Math.cos(a[1] * rad) *
              Math.cos(b[1] * rad) *
              Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
        distanceMeters +=
          6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
      }
    } else
      for (let i = 1; i < stops.length; i++) {
        if (i > 1) await new Promise((resolve) => setTimeout(resolve, 250));
        if (!alive || version !== generation) return;
        const result = await roadLeg(stops[i - 1]!, stops[i]!, mode);
        if (!alive || version !== generation) return;
        if (!result || result.coordinates.length < 2)
          throw new Error(
            "Không tìm thấy đường cho chặng đã chọn. Hãy chọn điểm gần đường giao thông.",
          );
        coordinates.push(...result.coordinates);
        distanceMeters += result.distanceMeters;
        durationSeconds += result.durationSeconds;
        if (coordinates.length > 30000 || distanceMeters > 3000000)
          throw new Error("Tuyến quá dài, hãy chọn phạm vi ngắn hơn.");
      }
    emit("update:modelValue", {
      ...props.modelValue,
      waypoints: stops,
      waypointIds: ids(),
      vehicle: mode,
      stops: stopsForPoints(props.modelValue?.stops, stops.length),
      geometry: { type: "LineString", coordinates },
      distanceMeters,
      ...(mode === "boat"
        ? { pathSource: "provider_waterway" }
        : { durationSeconds, pathSource: "road_directions" }),
    });
    await nextTick();
    if (alive && version === generation) {
      draw();
      if (fitResult) fit();
    }
  } catch (e: any) {
    if (alive && version === generation)
      error.value = e.message || "Không dựng được tuyến. Vui lòng thử lại.";
  } finally {
    if (alive && version === generation) {
      loading.value = false;
      emit("busy", false);
    }
  }
}
function editPoint(index: number, direction: number) {
  const order = points.value.map((_, i) => i);
  if (direction === 0) order.splice(index, 1);
  else {
    const j = index + direction;
    if (j < 0 || j >= order.length) return;
    [order[index], order[j]] = [order[j]!, order[index]!];
  }
  const currentIds = ids();
  changed(
    order.map((i) => points.value[i]!),
    vehicle.value,
    order.map((i) => currentIds[i]!),
  );
}
async function uploadStop(event: Event, index: number) {
  const input = event.target as HTMLInputElement,
    file = input.files?.[0];
  if (!file) return;
  if (
    file.size > 5 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  ) {
    error.value = "Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.";
    input.value = "";
    return;
  }
  const identity = ids()[index];
  uploadIndex.value = index;
  emit("busy", true);
  try {
    const data = new FormData();
    data.append("file", file);
    const result = await api.upload<{ url: string }>("/upload/image", data);
    if (!alive) return;
    const target = (props.modelValue?.waypointIds ?? []).indexOf(identity);
    if (target >= 0) {
      const stop = stopAt(target);
      if (stop)
        patchStop(target, {
          imageUrls: [
            ...(stop.imageUrls ?? []),
            new URL(result.url, API_BASE_URL).href,
          ].slice(0, 5),
        });
    }
  } catch {
    error.value = "Chưa tải được ảnh điểm đón. Vui lòng thử lại.";
  } finally {
    uploadIndex.value = null;
    emit("busy", loading.value);
    input.value = "";
  }
}
async function init() {
  error.value = "";
  try {
    const config = await mapService.getMap();
    const lib = await import("@goongmaps/goong-js");
    if (!alive || !container.value) return;
    goong = lib.default || lib;
    goong.accessToken = config.mapTilesKey;
    map = new goong.Map({
      container: container.value,
      style: config.styleUrl,
      center: points.value[0] || config.defaultCenter,
      zoom: config.defaultZoom || 13,
    });
    map.addControl(new goong.NavigationControl(), "top-right");
    map.on("load", () => {
      hideBasemapPois(map);
      if (!alive) return;
      ready.value = true;
      draw();
      fit();
      if (
        !props.readonly &&
        points.value.length >= 2 &&
        !props.modelValue?.geometry
      )
        void build(false);
    });
    map.on("click", (e: any) => {
      if (props.readonly) return;
      if (points.value.length >= 64) {
        error.value = "Tối đa 64 điểm. Xóa điểm cuối để chọn lại.";
        return;
      }
      const p: [number, number] = [
        Number(e.lngLat.lng.toFixed(6)),
        Number(e.lngLat.lat.toFixed(6)),
      ];
      const last = points.value.at(-1);
      if (last && last[0] === p[0] && last[1] === p[1]) return;
      changed([...points.value, p]);
    });
    map.on("error", () => {
      error.value =
        "Bản đồ chưa tải được đầy đủ. Kiểm tra kết nối hoặc thử mở lại.";
    });
  } catch {
    error.value = "Không tải được bản đồ. Vui lòng thử lại.";
  }
}
watch(
  () => [props.modelValue, props.movementPattern],
  () => {
    draw();
  },
  { deep: true },
);
onMounted(init);
onBeforeUnmount(() => {
  alive = false;
  lookupVersion++;
  clearTimeout(searchTimer);
  clearTimeout(routeTimer);
  locationMarker?.remove();
  generation++;
  markers.forEach((m) => m.remove());
  map?.remove();
  emit("busy", false);
});
</script>
<template>
  <section class="service-route-map" aria-label="Tuyến phục vụ">
    <template v-if="!readonly"
      ><p>
        Chọn 2–64 điểm theo thứ tự đi qua.
        {{
          vehicle === "boat"
            ? "Đường thủy hiển thị mũi tên hướng di chuyển giữa các điểm bạn chọn (chỉ cần chọn điểm đầu, điểm cuối hoặc các bến chính)."
            : "Đường tự cập nhật theo đường giao thông sau mỗi thay đổi."
        }}
      </p>
      <label
        >Phương tiện tính tuyến<select
          :value="vehicle"
          @change="changed(points, ($event.target as HTMLSelectElement).value)"
        >
          <option v-if="!waterway" value="bike">Xe máy</option>
          <option v-if="!waterway" value="car">Ô tô</option>
          <option
            v-if="waterway || modelValue?.vehicle === 'boat'"
            value="boat"
          >
            Đường thủy · hướng di chuyển
          </option>
        </select></label
      >
    </template>
    <div v-if="!readonly" class="route-location-tools">
      <label for="route-address">Tìm địa chỉ</label>
      <div class="route-search-row">
        <div class="route-search-input">
          <Search :size="18" aria-hidden="true" /><input
            id="route-address"
            v-model="query"
            type="search"
            autocomplete="off"
            placeholder="Nhập địa chỉ hoặc địa điểm"
            :disabled="!ready || locating"
            @input="searchInput"
            @keydown.esc="suggestions = []"
          />
        </div>
        <button
          type="button"
          class="route-gps"
          :disabled="!ready || locating || searching"
          @click="locate"
        >
          <LocateFixed :size="18" />{{ locating ? "Đang định vị…" : "GPS" }}
        </button>
      </div>
      <p v-if="searching" role="status">Đang tìm địa chỉ…</p>
      <ul
        v-if="suggestions.length"
        class="route-suggestions"
        aria-label="Gợi ý địa chỉ"
      >
        <li v-for="item in suggestions" :key="item.place_id">
          <button type="button" @click="pickAddress(item)">
            {{ item.description || item.name }}
          </button>
        </li>
      </ul>
      <p v-if="locationError" role="alert" class="route-error">
        {{ locationError }}
      </p>
      <p v-else-if="lookupMessage" role="status">{{ lookupMessage }}</p>
      <div v-if="selectedLocation" class="route-selected-location">
        <span>{{ selectedLocation.label }}</span
        ><button
          type="button"
          :disabled="points.length >= 64"
          @click="addSelected"
        >
          Thêm vào tuyến
        </button>
      </div>
    </div>
    <div
      ref="container"
      class="route-map-canvas"
      :aria-label="
        readonly ? 'Bản đồ tuyến đã duyệt' : 'Bản đồ chọn các điểm tuyến'
      "
    />
    <p v-if="error" role="alert" class="route-error">{{ error }}</p>
    <template v-if="!readonly"
      ><div class="route-actions">
        <button
          v-if="error"
          type="button"
          :disabled="loading || points.length < 2 || !ready"
          @click="build(false)"
        >
          Thử tính lại tuyến</button
        ><button
          type="button"
          :disabled="!points.length || uploadIndex !== null"
          @click="changed(points.slice(0, -1))"
        >
          Xóa điểm cuối</button
        ><button
          type="button"
          :disabled="!points.length || uploadIndex !== null"
          @click="changed([])"
        >
          Xóa tất cả
        </button>
      </div>
      <p aria-live="polite">
        {{ points.length }}/64 điểm
        <span v-if="loading" role="status">· Đang cập nhật tuyến…</span
        ><span v-else-if="points.length === 1"
          >· Chọn thêm điểm để hiện tuyến</span
        ><span v-else-if="points.length > 1 && !modelValue?.geometry"
          >· Chưa tính được tuyến</span
        >
      </p></template
    >
    <section
      v-if="points.length && !readonly"
      class="route-stop-editor"
      aria-label="Đánh dấu điểm dừng"
    >
      <h4>
        {{
          movementPattern === "itinerary"
            ? "Điểm định hướng lộ trình"
            : "Điểm đi qua và điểm dừng"
        }}
      </h4>
      <p v-if="movementPattern !== 'itinerary'">
        Chỉ đánh dấu nơi xe có dừng đón, trả khách. Đây là thông tin tự khai
        báo, chưa xác minh trạm thực tế.
      </p>
      <ol class="route-point-list">
        <li
          v-for="(point, index) in points"
          :key="modelValue?.waypointIds?.[index] || index"
        >
          <div class="route-point-heading">
            <span>Điểm {{ index + 1 }}</span
            ><span class="route-coordinates"
              >{{ point[1].toFixed(6) }}, {{ point[0].toFixed(6) }}</span
            ><label
              v-if="movementPattern !== 'itinerary'"
              class="route-stop-toggle"
              ><input
                type="checkbox"
                :disabled="uploadIndex !== null"
                :checked="!!stopAt(index)"
                @change="
                  updateStop(
                    index,
                    ($event.target as HTMLInputElement).checked
                      ? {
                          activities: ['pickup', 'dropoff'],
                          dwellSeconds: null,
                        }
                      : undefined,
                  )
                "
              />Điểm dừng</label
            >
          </div>
          <div class="route-actions">
            <button
              type="button"
              :disabled="index === 0 || uploadIndex !== null"
              @click="editPoint(index, -1)"
            >
              Đưa điểm {{ index + 1 }} lên</button
            ><button
              type="button"
              :disabled="index === points.length - 1 || uploadIndex !== null"
              @click="editPoint(index, 1)"
            >
              Đưa xuống</button
            ><button
              type="button"
              :disabled="uploadIndex !== null"
              @click="editPoint(index, 0)"
            >
              Xóa điểm {{ index + 1 }}
            </button>
          </div>
          <div v-if="stopAt(index)" class="route-stop-fields">
            <label
              >Tên điểm dừng<input
                type="text"
                maxlength="120"
                :value="stopAt(index)?.label || ''"
                @input="
                  patchStop(index, {
                    label: ($event.target as HTMLInputElement).value,
                  })
                " /></label
            ><label
              >Thời gian dừng (giây)<input
                type="number"
                min="0"
                max="600"
                step="1"
                :value="stopAt(index)?.dwellSeconds ?? ''"
                placeholder="Chưa khai báo"
                @change="
                  patchStop(index, {
                    dwellSeconds:
                      ($event.target as HTMLInputElement).value === ''
                        ? null
                        : Number(($event.target as HTMLInputElement).value),
                  })
                " /></label
            ><label
              >Hướng dẫn tìm điểm đón<textarea
                maxlength="1000"
                rows="2"
                :value="stopAt(index)?.description || ''"
                @input="
                  patchStop(index, {
                    description: ($event.target as HTMLTextAreaElement).value,
                  })
                "
              /></label
            ><label
              >Hoạt động tại điểm<select
                :value="
                  (stopAt(index)?.activities || ['pickup', 'dropoff']).join(',')
                "
                @change="
                  patchStop(index, {
                    activities: (
                      $event.target as HTMLSelectElement
                    ).value.split(','),
                  })
                "
              >
                <option value="pickup,dropoff">Đón và trả khách</option>
                <option value="pickup">Đón khách</option>
                <option value="dropoff">Trả khách</option>
                <option value="rest">Dừng nghỉ</option>
              </select></label
            ><label
              >Ảnh nhận diện · tối đa 5 ảnh<input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                :disabled="
                  uploadIndex !== null ||
                  (stopAt(index)?.imageUrls?.length || 0) >= 5
                "
                @change="uploadStop($event, index)"
            /></label>
            <div
              v-for="(url, imageIndex) in stopAt(index)?.imageUrls || []"
              :key="url"
              class="stop-photo"
            >
              <img
                :src="url"
                alt="Ảnh điểm đón"
                @error="($event.target as HTMLImageElement).hidden = true"
              /><button
                type="button"
                @click="
                  patchStop(index, {
                    imageUrls: stopAt(index)?.imageUrls?.filter(
                      (_, i) => i !== imageIndex,
                    ),
                  })
                "
              >
                Bỏ ảnh {{ imageIndex + 1 }}
              </button>
            </div>
          </div>
        </li>
      </ol>
    </section>
    <RouteStopDetails
      v-if="readonly && movementPattern !== 'itinerary'"
      :route="modelValue"
    />
    <p v-if="readonly && movementPattern === 'itinerary'">
      Cờ xanh: Xuất phát · Cờ đỏ: Kết thúc
    </p>
    <p v-if="modelValue?.geometry" class="route-summary">
      Tuyến
      {{
        ((modelValue.distanceMeters || 0) / 1000).toLocaleString("vi-VN", {
          maximumFractionDigits: 1,
        })
      }}
      km <span v-if="!readonly"> · {{ points.length }} điểm định hướng</span> ·
      {{ vehicle === "boat" ? "Đường thủy do đơn vị khai báo" : "Đường bộ" }}
    </p>
    <p v-if="!readonly && vehicle !== 'boat'" class="route-guidance">
      Định tuyến đường đi dựa trên hệ thống đường đi trên bản đồ, nếu hành trình
      của bạn có đi qua những điểm mà bản đồ không thể hỗ trợ đến xin vui lòng
      ghi chú rõ ràng hoặc sử dụng hình thức địa chỉ bằng văn bản để tránh những
      vi phạm không đáng có trong tương lai.
    </p>
  </section>
</template>
<style scoped>
.service-route-map {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.route-map-canvas {
  height: 300px;
  width: 100%;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  overflow: hidden;
}
.service-route-map p {
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-muted);
}
.service-route-map label {
  display: grid;
  gap: 8px;
  font-size: 14px;
}
.service-route-map select {
  min-height: 44px;
  background: var(--bg-surface);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  padding: 8px;
}
.route-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.route-actions button {
  min-height: 44px;
  padding: 8px 12px;
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
}
.route-actions button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.service-route-map .route-error {
  color: var(--color-danger);
}
.service-route-map .route-summary {
  color: var(--text-main);
  font-weight: 600;
}
button:focus-visible,
select:focus-visible {
  outline: 2px solid #0f766e;
  outline-offset: 2px;
}
@media (max-width: 600px) {
  .route-map-canvas {
    height: 260px;
  }
}
.route-location-tools {
  display: grid;
  gap: 8px;
}
.route-search-row {
  display: flex;
  gap: 8px;
  align-items: stretch;
}
.route-search-input {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding-left: 10px;
  background: var(--bg-surface);
}
.route-search-input svg {
  flex-shrink: 0;
  color: var(--text-muted);
}
.route-search-input input {
  min-width: 0;
  width: 100%;
  border: 0 !important;
  background: transparent !important;
  min-height: 44px;
  padding: 8px !important;
  color: var(--text-main);
  font-size: 14px;
}
.route-gps,
.route-selected-location button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 8px 12px;
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  color: var(--text-main);
  cursor: pointer;
  font-size: 13px;
}
.route-gps:disabled,
.route-selected-location button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.route-suggestions {
  list-style: none;
  padding: 0;
  margin: 0;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  max-height: 220px;
  overflow-y: auto;
  background: var(--bg-surface);
}
.route-suggestions button {
  display: block;
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  text-align: left;
  font-size: 13px;
  color: var(--text-main);
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--border-subtle);
  cursor: pointer;
}
.route-suggestions button:hover {
  background: var(--bg-surface-subtle);
}
.route-selected-location {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
.route-selected-location span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.route-stop-editor,
.route-declared-stops {
  display: grid;
  gap: 8px;
}
.route-stop-editor h4,
.route-declared-stops h4 {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-main);
  margin: 0;
}
.route-point-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 320px;
  overflow: auto;
}
.route-point-list > li {
  padding: 12px 0;
  border-bottom: 1px solid var(--border-subtle);
}
.route-point-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.route-coordinates {
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}
.service-route-map .route-stop-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 13px;
  min-height: 44px;
}
.route-stop-toggle input {
  width: 16px;
  height: 16px;
  accent-color: #0f766e;
}
.route-stop-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 180px;
  gap: 12px;
  margin-top: 8px;
}
.route-stop-fields input {
  min-height: 44px;
  min-width: 0;
  width: 100%;
  padding: 8px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
  color: var(--text-main);
  box-sizing: border-box;
}
.route-declared-stops ol {
  padding-left: 22px;
  margin: 0;
  font-size: 13px;
  color: var(--text-main);
}
@media (max-width: 600px) {
  .route-stop-fields {
    grid-template-columns: 1fr;
  }
  .service-route-map .route-stop-toggle {
    margin-left: 0;
  }
}
</style>

<style scoped>
.route-stop-fields textarea {
  min-width: 0;
  width: 100%;
  padding: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  border-radius: 6px;
}
.stop-photo img {
  width: 100%;
  max-width: 160px;
  height: 90px;
  object-fit: cover;
  border-radius: 6px;
}
.route-point-list {
  max-height: 560px;
}
</style>

<style scoped>
.service-route-map .route-stop-toggle input[type="checkbox"]{width:18px!important;min-width:18px!important;height:18px!important;min-height:18px!important;padding:0;flex:none}
</style>
