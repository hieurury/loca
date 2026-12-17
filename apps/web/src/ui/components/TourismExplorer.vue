<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from "vue";
import { useRouter } from "vue-router";
import { MapPin, X, RefreshCw, LayoutGrid, MapPinned, Trees, Landmark, Theater, Search, Navigation } from "lucide-vue-next";
import MapCategorySelect from './MapCategorySelect.vue';
import TourismPlaceDetail from "./TourismPlaceDetail.vue";
import { distanceM } from "../../utils/map-markers";
import { computeSpiderOffsets } from "../../utils/marker-spiderfy";

import { api } from "../../services/api";
import { useAuthStore } from "../../store/auth";

const props = defineProps<{
  map: any;
  mapApi: any;
  active: boolean;
  suppressMarkers?: boolean;
  showFilters: boolean;
  compactFilters: boolean;
  filterHost: HTMLElement | null;
  searchKeyword: string;
  userLocation?: [number, number] | null;
  radarRadiusKm?: number | null;
  stagedPlaces?: Array<{
    id: string;
    name: string;
    address?: string | null;
    categoryName?: string | null;
    coordinates?: [number, number] | null;
  }>;
}>();
const emit = defineEmits<{
  (e: "select"): void;
  (e: "close"): void;
  (e: "navigate-place", payload: { feature: any; origin?: [number, number] }): void;
  (e: "add-to-tour", feature: any): void;
  (e: "update:search-keyword", value: string): void;
  (e: "change-radius", radiusKm: number): void;
  (e: "state-change", state: { count: number; hasSelection: boolean; listOpen: boolean }): void;
}>();
const router = useRouter(),
  auth = useAuthStore();
const pickingOrigin = ref(false);
const mapRef = computed(() => props.mapApi),
  map = computed(() => props.map),
  features = ref<any[]>([]),
  selected = ref<any>(null),
  categories = ref<any[]>([]);
const q = computed(() => props.searchKeyword),
  category = ref(""),
  loading = ref(false),
  error = ref(""),
  listOpen = ref(false),
  routeMessage = ref(""),
  reportOpen = ref(false),
  reportReason = ref("WRONG_LOCATION"),
  reportText = ref(""),
  reportPoint = ref<number[] | null>(null),
  picking = ref(false),
  sending = ref(false),
  notice = ref(""),
  mine = ref<any[] | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined,
  sequence = 0;
let loaded: { key: string; at: number } | null = null;
let inflightKey = "";
let attachedMap: any = null;
const effectiveRadiusKm = computed(() => props.radarRadiusKm ?? 3.0);

function getFeatureDistanceMeters(feature: any): number | null {
  const fromApi = feature?.properties?.distance_meters;
  if (typeof fromApi === "number" && Number.isFinite(fromApi)) return fromApi;
  const origin = props.userLocation;
  const coords = feature?.geometry?.coordinates;
  if (
    origin &&
    Array.isArray(coords) &&
    coords.length >= 2 &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  ) {
    return distanceM(origin, [coords[0], coords[1]]);
  }
  return null;
}

function isFeatureOutOfRadar(feature: any): boolean {
  if (!q.value.trim() && !feature?.properties?._aiStaged) return false;
  const meters = getFeatureDistanceMeters(feature);
  if (meters === null) return false;
  return meters > effectiveRadiusKm.value * 1000;
}

function formatDistance(meters: number | null): string {
  if (meters === null || !Number.isFinite(meters)) return "";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function drawLandmarkIcon(strokeColor: string, fillColor: string) {
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 58;
  const x = c.getContext("2d")!;
  x.fillStyle = fillColor;
  x.strokeStyle = strokeColor;
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(8, 4);
  x.lineTo(40, 4);
  x.quadraticCurveTo(44, 4, 44, 8);
  x.lineTo(44, 39);
  x.quadraticCurveTo(44, 43, 40, 43);
  x.lineTo(29, 43);
  x.lineTo(24, 52);
  x.lineTo(19, 43);
  x.lineTo(8, 43);
  x.quadraticCurveTo(4, 43, 4, 39);
  x.lineTo(4, 8);
  x.quadraticCurveTo(4, 4, 8, 4);
  x.fill();
  x.stroke();
  x.lineWidth = 2.5;
  x.beginPath();
  x.moveTo(12, 20);
  x.lineTo(24, 12);
  x.lineTo(36, 20);
  x.closePath();
  x.stroke();
  for (const p of [15, 24, 33]) {
    x.moveTo(p, 23);
    x.lineTo(p, 33);
  }
  x.moveTo(11, 36);
  x.lineTo(37, 36);
  x.stroke();
  return x.getImageData(0, 0, 48, 58);
}
const tourismFilters = [
  {code:'khu-du-lich',name:'Khu du lịch',icon:MapPinned},
  {code:'khu-sinh-thai',name:'Khu sinh thái',icon:Trees},
  {code:'di-tich-lich-su',name:'Di tích lịch sử',icon:Landmark},
  {code:'khu-vuc-van-hoa',name:'Khu vực văn hóa',icon:Theater},
];
function categoryId(code:string):string {return categories.value.find(c=>c.code===code)?.id || ''}
const reasons: any = {
  WRONG_LOCATION: "Vị trí không chính xác",
  WRONG_INFORMATION: "Thông tin chưa đúng",
  CLOSED: "Địa điểm đã đóng cửa",
  DUPLICATE: "Địa điểm bị trùng",
  INAPPROPRIATE_MEDIA: "Hình ảnh không phù hợp",
  OTHER: "Vấn đề khác",
};
const states: any = {
  PENDING: "Đã tiếp nhận",
  IN_REVIEW: "Đang xác minh",
  RESOLVED: "Đã xử lý",
  DISMISSED: "Không đủ căn cứ",
};
const spiderCluster = ref<{
  center: [number, number];
  leaves: any[];
  hiddenIds: Set<string>;
} | null>(null);

function clearSpiderfy() {
  if (!spiderCluster.value) return;
  spiderCluster.value = null;
  install();
}

function buildTourismGeoJson() {
  const hiddenIds = spiderCluster.value?.hiddenIds;
  const stagedIds = new Set(
    (props.stagedPlaces ?? []).map((p) => p.id).filter(Boolean),
  );
  const mergedFeatures = features.value.map((f) =>
    stagedIds.has(f.id)
      ? { ...f, properties: { ...f.properties, _aiStaged: true } }
      : f,
  );
  const seenIds = new Set(mergedFeatures.map((f) => f.id));
  for (const place of props.stagedPlaces ?? []) {
    if (
      !place?.id ||
      seenIds.has(place.id) ||
      !Array.isArray(place.coordinates) ||
      place.coordinates.length < 2 ||
      !Number.isFinite(place.coordinates[0]) ||
      !Number.isFinite(place.coordinates[1])
    ) {
      continue;
    }
    seenIds.add(place.id);
    mergedFeatures.push({
      type: "Feature",
      id: place.id,
      geometry: {
        type: "Point",
        coordinates: [place.coordinates[0], place.coordinates[1]],
      },
      properties: {
        name: place.name || "",
        address: place.address || "",
        categories: place.categoryName ? [{ name: place.categoryName }] : [],
        _aiStaged: true,
      },
    });
  }
  const baseFeatures =
    selected.value && !mergedFeatures.some((f) => f.id === selected.value.id)
      ? [...mergedFeatures, selected.value]
      : mergedFeatures;
  const visibleFeatures =
    hiddenIds && !selected.value
      ? baseFeatures.filter((f) => !hiddenIds.has(f.id))
      : baseFeatures;
  return {
    type: "FeatureCollection",
    features: visibleFeatures.map((f) => {
      const outOfRadar = isFeatureOutOfRadar(f);
      const name = f.properties?.name || "";
      const aiStaged = Boolean(f.properties?._aiStaged);
      return {
        ...f,
        properties: {
          name,
          label: outOfRadar ? `${name}\nNgoài phạm vi của bạn` : name,
          place_id: f.id,
          out_of_radar: outOfRadar,
          ai_staged: aiStaged,
        },
      };
    }),
  };
}

function buildSelectedTourismGeoJson() {
  const f = selected.value;
  const coords = f?.geometry?.coordinates;
  if (
    !f?.id ||
    !Array.isArray(coords) ||
    coords.length < 2 ||
    !Number.isFinite(coords[0]) ||
    !Number.isFinite(coords[1])
  ) {
    return { type: "FeatureCollection", features: [] };
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: f.id,
        geometry: f.geometry,
        properties: {
          name: f.properties?.name || "",
          place_id: f.id,
          out_of_radar: isFeatureOutOfRadar(f),
        },
      },
    ],
  };
}

function buildSpiderGeoJson() {
  const empty = {
    legs: { type: "FeatureCollection", features: [] as any[] },
    points: { type: "FeatureCollection", features: [] as any[] },
  };
  const m = map.value;
  const spider = spiderCluster.value;
  if (!m || !spider || selected.value || !spider.leaves.length || !m.project || !m.unproject) {
    return empty;
  }
  const centerPx = m.project(spider.center);
  const offsets = computeSpiderOffsets(spider.leaves.length, 54);
  const legs: any[] = [];
  const points: any[] = [];
  spider.leaves.forEach((f, idx) => {
    const off = offsets[idx] || { dx: 0, dy: 0 };
    const lngLat = m.unproject([centerPx.x + off.dx, centerPx.y + off.dy]);
    const targetCoord: [number, number] = [lngLat.lng, lngLat.lat];
    legs.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [spider.center, targetCoord],
      },
      properties: {},
    });
    points.push({
      type: "Feature",
      id: f.id,
      geometry: {
        type: "Point",
        coordinates: targetCoord,
      },
      properties: {
        name: f.properties.name,
        place_id: f.id,
        out_of_radar: isFeatureOutOfRadar(f),
      },
    });
  });
  return {
    legs: { type: "FeatureCollection", features: legs },
    points: { type: "FeatureCollection", features: points },
  };
}

function syncTourismLayerStates(m: any) {
  const browseVisible =
    props.active && !props.suppressMarkers && !selected.value ? "visible" : "none";
  const selectedVisible =
    props.active && !props.suppressMarkers && Boolean(selected.value) ? "visible" : "none";
  for (const id of [
    "tourism-clusters",
    "tourism-cluster-count",
    "tourism-spider-legs",
    "tourism-spider-markers",
    "tourism-landmarks",
  ]) {
    if (m.getLayer?.(id)) {
      m.setLayoutProperty(id, "visibility", browseVisible);
    }
  }
  if (m.getLayer?.("tourism-landmarks")) {
    m.setFilter("tourism-landmarks", ["!", ["has", "point_count"]]);
  }
  if (m.getLayer?.("tourism-selected-marker")) {
    m.setLayoutProperty("tourism-selected-marker", "visibility", selectedVisible);
  }
}

function install() {
  const m = map.value;
  if (!m) return;
  const existingSource = m.getSource?.("tourism");
  if (existingSource) {
    existingSource.setData(buildTourismGeoJson());
  }
  m.getSource?.("tourism-selected")?.setData(buildSelectedTourismGeoJson());
  const spiderData = buildSpiderGeoJson();
  m.getSource?.("tourism-spider-legs")?.setData(spiderData.legs);
  m.getSource?.("tourism-spider-points")?.setData(spiderData.points);
  syncTourismLayerStates(m);

  if (
    existingSource &&
    m.getSource?.("tourism-selected") &&
    m.getLayer?.("tourism-landmarks") &&
    m.getLayer?.("tourism-clusters") &&
    m.getLayer?.("tourism-spider-markers") &&
    m.getLayer?.("tourism-selected-marker")
  ) {
    return;
  }
  if (!m.isStyleLoaded?.() && !m.getStyle?.()) {
    m.once?.("style.load", install);
    m.once?.("idle", install);
    return;
  }
  try {
    if (!m.hasImage("tourism-landmark")) {
      m.addImage("tourism-landmark", drawLandmarkIcon("#234b43", "#fffdf8"), {
        pixelRatio: 1,
      });
    }
    if (!m.hasImage("tourism-landmark-outside")) {
      m.addImage("tourism-landmark-outside", drawLandmarkIcon("#b45309", "#fffbeb"), {
        pixelRatio: 1,
      });
    }
    if (!m.hasImage("tourism-landmark-selected")) {
      m.addImage("tourism-landmark-selected", drawLandmarkIcon("#ffffff", "#0f6e56"), {
        pixelRatio: 1,
      });
    }
    if (!m.getSource("tourism")) {
      m.addSource("tourism", {
        type: "geojson",
        data: buildTourismGeoJson(),
        cluster: true,
        clusterRadius: 44,
        clusterMaxZoom: 17,
      });
    }
    if (!m.getSource("tourism-selected")) {
      m.addSource("tourism-selected", {
        type: "geojson",
        data: buildSelectedTourismGeoJson(),
      });
    }
    if (!m.getSource("tourism-spider-legs")) {
      m.addSource("tourism-spider-legs", {
        type: "geojson",
        data: spiderData.legs,
      });
    }
    if (!m.getSource("tourism-spider-points")) {
      m.addSource("tourism-spider-points", {
        type: "geojson",
        data: spiderData.points,
      });
    }
    if (!m.getLayer("tourism-spider-legs")) {
      m.addLayer({
        id: "tourism-spider-legs",
        type: "line",
        source: "tourism-spider-legs",
        paint: {
          "line-color": "#0f6e56",
          "line-width": 1.8,
          "line-opacity": 0.72,
          "line-dasharray": [2, 2],
        },
      });
    }
    if (!m.getLayer("tourism-clusters")) {
      m.addLayer({
        id: "tourism-clusters",
        type: "circle",
        source: "tourism",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#0f6e56",
          "circle-radius": ["step", ["get", "point_count"], 17, 5, 20, 10, 24],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#ffffff",
        },
      });
    }
    if (!m.getLayer("tourism-cluster-count")) {
      m.addLayer({
        id: "tourism-cluster-count",
        type: "symbol",
        source: "tourism",
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 13,
          "text-allow-overlap": true,
        },
        paint: {
          "text-color": "#ffffff",
        },
      });
    }
    if (!m.getLayer("tourism-landmarks")) {
      m.addLayer({
        id: "tourism-landmarks",
        type: "symbol",
        source: "tourism",
        filter: ["!", ["has", "point_count"]],
        layout: {
          "icon-image": [
            "case",
            ["boolean", ["get", "out_of_radar"], false],
            "tourism-landmark-outside",
            "tourism-landmark",
          ],
          "icon-size": 0.72,
          "icon-anchor": "bottom",
          // Basemap POI labels must not suppress an actual LOCA destination.
          "icon-allow-overlap": true,
          "text-field": [
            "step",
            ["zoom"],
            ["case", ["boolean", ["get", "ai_staged"], false], ["get", "label"], ""],
            14,
            ["get", "label"],
          ],
          "text-size": 12,
          "text-anchor": "top",
          "text-offset": [0, 0.4],
          "text-optional": true,
        },
        paint: {
          "text-color": [
            "case",
            ["boolean", ["get", "out_of_radar"], false],
            "#92400e",
            "#24463f",
          ],
          "text-halo-color": "#fff",
          "text-halo-width": 2,
        },
      });
    }
    if (!m.getLayer("tourism-spider-markers")) {
      m.addLayer({
        id: "tourism-spider-markers",
        type: "symbol",
        source: "tourism-spider-points",
        layout: {
          "icon-image": [
            "case",
            ["boolean", ["get", "out_of_radar"], false],
            "tourism-landmark-outside",
            "tourism-landmark",
          ],
          "icon-size": 0.74,
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "text-field": ["get", "name"],
          "text-size": 11.5,
          "text-anchor": "top",
          "text-offset": [0, 0.35],
          "text-optional": true,
        },
        paint: {
          "text-color": [
            "case",
            ["boolean", ["get", "out_of_radar"], false],
            "#92400e",
            "#134e4a",
          ],
          "text-halo-color": "#ffffff",
          "text-halo-width": 2,
        },
      });
    }
    if (!m.getLayer("tourism-selected-marker")) {
      m.addLayer({
        id: "tourism-selected-marker",
        type: "symbol",
        source: "tourism-selected",
        layout: {
          "icon-image": "tourism-landmark-selected",
          "icon-size": 0.92,
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "text-field": ["get", "name"],
          "text-size": 13,
          "text-anchor": "top",
          "text-offset": [0, 0.45],
          "text-allow-overlap": true,
          "text-ignore-placement": true,
        },
        paint: {
          "text-color": "#0b4f43",
          "text-halo-color": "#ffffff",
          "text-halo-width": 2.5,
        },
      });
    }
  } catch {
    m.once?.("style.load", install);
    m.once?.("idle", install);
    return;
  }
  syncTourismLayerStates(m);
  m.getSource("tourism")?.setData(buildTourismGeoJson());
  m.getSource("tourism-selected")?.setData(buildSelectedTourismGeoJson());
  m.getSource("tourism-spider-legs")?.setData(spiderData.legs);
  m.getSource("tourism-spider-points")?.setData(spiderData.points);
}
async function load(force = false) {
  if (!props.active || !map.value) return;
  const origin = props.userLocation;
  if (!origin || !Number.isFinite(origin[0]) || !Number.isFinite(origin[1])) return;
  const trimmedQ = q.value.trim();
  const isGlobalSearch = trimmedQ.length > 0;
  const radiusKm = effectiveRadiusKm.value;
  const originKey = `${origin[0].toFixed(4)},${origin[1].toFixed(4)}`;
  const key = JSON.stringify([trimmedQ, category.value, originKey, isGlobalSearch ? "global" : radiusKm]);
  if (
    !force &&
    loaded &&
    loaded.key === key &&
    Date.now() - loaded.at < 90000
  )
    return;
  if (inflightKey === key) return;
  inflightKey = key;
  const n = ++sequence;
  loading.value = true;
  error.value = "";
  try {
    const data = await api.get<any>("/tourism/places", {
      params: {
        limit: 100,
        q: trimmedQ || undefined,
        category_id: category.value || undefined,
        lat: origin[1],
        lng: origin[0],
        radius_km: isGlobalSearch ? undefined : radiusKm,
      },
    });
    if (n !== sequence) return;
    const rawFeatures = Array.isArray(data.features) ? data.features : [];
    features.value = isGlobalSearch
      ? rawFeatures
      : rawFeatures.filter((f: any) => {
          const d = getFeatureDistanceMeters(f);
          return d === null || d <= radiusKm * 1000 + 1;
        });
    spiderCluster.value = null;
    loaded = { key, at: Date.now() };
    install();
  } catch (e) {
    if (n === sequence)
      error.value = e instanceof Error ? e.message : "Chưa tải được địa điểm";
  } finally {
    if (n === sequence) {
      loading.value = false;
      inflightKey = "";
    }
  }
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(load, 300);
}
function selectMarker(e: any) {
  if (picking.value || pickingOrigin.value) return;
  const hit = map.value.queryRenderedFeatures(e.point, {
    layers: ["tourism-landmarks", "tourism-spider-markers"].filter((id) =>
      Boolean(map.value?.getLayer?.(id)),
    ),
  })[0];
  const feature = features.value.find((f) => f.id === hit?.properties?.place_id);
  if (feature) {
    spiderCluster.value = null;
    choose(feature);
  }
}

async function resolveClusterLeaves(source: any, clusterId: number, clusterCoords: [number, number]): Promise<any[]> {
  let rawLeaves: any[] = [];
  if (source?.getClusterLeaves) {
    try {
      rawLeaves = await new Promise<any[]>((resolve) => {
        const maybePromise = source.getClusterLeaves(
          clusterId,
          50,
          0,
          (err: any, leaves: any[]) => resolve(err ? [] : leaves || []),
        );
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then((res: any[]) => resolve(res || [])).catch(() => resolve([]));
        }
      });
    } catch {
      rawLeaves = [];
    }
  }
  const ids = new Set(rawLeaves.map((l) => l?.properties?.place_id).filter(Boolean));
  if (ids.size) {
    return features.value.filter((f) => ids.has(f.id));
  }
  const m = map.value;
  if (!m?.project) return [];
  const cPx = m.project(clusterCoords);
  return features.value.filter((f) => {
    const p = m.project(f.geometry.coordinates);
    return Math.hypot(p.x - cPx.x, p.y - cPx.y) <= 56;
  });
}

async function selectCluster(e: any) {
  if (picking.value || pickingOrigin.value || !map.value) return;
  const m = map.value;
  const hit = m.queryRenderedFeatures(e.point, {
    layers: ["tourism-clusters"],
  })[0];
  if (!hit) return;
  const clusterId = hit.properties?.cluster_id;
  const center = hit.geometry?.coordinates as [number, number];
  const leaves = await resolveClusterLeaves(m.getSource("tourism"), clusterId, center);
  if (!leaves.length) return;
  if (leaves.length === 1) {
    choose(leaves[0]);
    return;
  }

  // Tính khoảng cách địa lý lớn nhất trong cụm
  let maxDistM = 0;
  for (let i = 0; i < leaves.length; i++) {
    for (let j = i + 1; j < leaves.length; j++) {
      const d = distanceM(leaves[i].geometry.coordinates, leaves[j].geometry.coordinates);
      if (d > maxDistM) maxDistM = d;
    }
  }

  // Nếu còn zoom xa và các điểm cách nhau > 45m -> phóng to mượt để tách tự nhiên
  if (maxDistM > 45 && m.getZoom() < 16) {
    let minLng = Infinity,
      minLat = Infinity,
      maxLng = -Infinity,
      maxLat = -Infinity;
    for (const f of leaves) {
      const [lng, lat] = f.geometry.coordinates;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    spiderCluster.value = null;
    m.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      { padding: 110, maxZoom: 16.5, duration: 480 },
    );
    return;
  }

  // Bung Spiderfy (cánh quạt marker thật kèm tia nối)
  spiderCluster.value = {
    center,
    leaves,
    hiddenIds: new Set(leaves.map((f) => f.id)),
  };
  install();
}

function handleMapBlankClick(e: any) {
  if (!spiderCluster.value || !map.value) return;
  const activeLayers = ["tourism-clusters", "tourism-landmarks", "tourism-spider-markers"].filter(
    (id) => Boolean(map.value?.getLayer?.(id)),
  );
  if (!activeLayers.length) return;
  const hits = map.value.queryRenderedFeatures?.(e.point, { layers: activeLayers }) || [];
  if (!hits.length) {
    clearSpiderfy();
  }
}

function enterMarker() {
  map.value.getCanvas().style.cursor = "pointer";
}
function leaveMarker() {
  map.value.getCanvas().style.cursor = "";
}
function detach() {
  if (!attachedMap) return;
  attachedMap.off("style.load", install);
  attachedMap.off("zoomstart", clearSpiderfy);
  attachedMap.off("click", handleMapBlankClick);
  attachedMap.off("click", "tourism-landmarks", selectMarker);
  attachedMap.off("click", "tourism-spider-markers", selectMarker);
  attachedMap.off("click", "tourism-clusters", selectCluster);
  attachedMap.off("mouseenter", "tourism-landmarks", enterMarker);
  attachedMap.off("mouseleave", "tourism-landmarks", leaveMarker);
  attachedMap.off("mouseenter", "tourism-spider-markers", enterMarker);
  attachedMap.off("mouseleave", "tourism-spider-markers", leaveMarker);
  attachedMap.off("mouseenter", "tourism-clusters", enterMarker);
  attachedMap.off("mouseleave", "tourism-clusters", leaveMarker);
  attachedMap = null;
}
watch(
  () => props.map,
  (m) => {
    detach();
    if (!m) return;
    attachedMap = m;
    install();
    m.on("style.load", install);
    m.on("zoomstart", clearSpiderfy);
    m.on("click", handleMapBlankClick);
    m.on("click", "tourism-landmarks", selectMarker);
    m.on("click", "tourism-spider-markers", selectMarker);
    m.on("click", "tourism-clusters", selectCluster);
    m.on("mouseenter", "tourism-landmarks", enterMarker);
    m.on("mouseleave", "tourism-landmarks", leaveMarker);
    m.on("mouseenter", "tourism-spider-markers", enterMarker);
    m.on("mouseleave", "tourism-spider-markers", leaveMarker);
    m.on("mouseenter", "tourism-clusters", enterMarker);
    m.on("mouseleave", "tourism-clusters", leaveMarker);
    load();
  },
  { immediate: true },
);
watch(
  [
    () => props.userLocation?.[0],
    () => props.userLocation?.[1],
    effectiveRadiusKm,
  ],
  () => {
    if (props.active) {
      load(true);
    }
  },
);
watch(
  () => props.active,
  (active) => {
    install();
    if (active) load();
    else {
      selected.value = null;
      reportOpen.value = false;
      mine.value = null;
      picking.value = false;
      pickingOrigin.value = false;
    }
  },
);
watch(
  () => props.suppressMarkers,
  () => {
    install();
  },
);
watch(selected, install);
watch(
  () => [props.stagedPlaces, props.userLocation, props.radarRadiusKm],
  install,
  { deep: true },
);
let placeSequence=0
async function openPlace(id:string){
  const n=++placeSequence
  try{
    const feature=await api.get<any>("/tourism/places/"+encodeURIComponent(id))
    if(n===placeSequence)await choose(feature)
  }catch{if(n===placeSequence){error.value="Chưa mở được địa điểm. Địa điểm có thể đã được ẩn.";listOpen.value=true}}
}
async function choose(f: any) {
  placeSequence++
  emit("select");
  selected.value = f;
  mine.value = null;
  reportOpen.value = false;
  routeMessage.value = "";
  notice.value = "";
  listOpen.value = false;
  install();
  const hasWin = typeof window !== "undefined";
  const rightSidebar =
    hasWin && window.innerWidth >= 768 && typeof document !== "undefined"
      ? Array.from(document.querySelectorAll('.ai-sidebar')).find(
          (el) => el.getClientRects().length > 0 && el.getBoundingClientRect().left > window.innerWidth / 2,
        )
      : null;
  let offset: [number, number] =
    hasWin && window.innerWidth < 640 ? [0, -window.innerHeight * 0.2] : [140, 0];
  if (hasWin && rightSidebar) {
    const sidebarLeft = rightSidebar.getBoundingClientRect().left;
    const leftBound = 404;
    const rightBound = Math.max(leftBound + 40, sidebarLeft - 24);
    offset = [(leftBound + rightBound) / 2 - window.innerWidth / 2, 0];
  }
  const coords = f?.geometry?.coordinates;
  if (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  ) {
    map.value?.flyTo({
      center: coords,
      zoom: 15,
      offset,
    });
  }
}
async function directions() {
  if (!selected.value) return;
  emit("navigate-place", { feature: selected.value });
}
function openReport() {
  if (!auth.isAuthenticated) {
    router.push("/login");
    return;
  }
  reportOpen.value = true;
  reportKey = "";
  reportText.value = "";
  reportPoint.value = null;
  notice.value = "";
}
function pick(e: any) {
  if (pickingOrigin.value) {
    pickingOrigin.value = false;
    if (selected.value) {
      emit("navigate-place", { feature: selected.value, origin: [e.lng, e.lat] });
    }
    return;
  }
  if (!picking.value) return;
  reportPoint.value = [e.lng, e.lat];
  picking.value = false;
  reportOpen.value = true;
  notice.value = "Đã chọn vị trí đề xuất.";
}
let reportKey = "";
async function submitReport() {
  if (!selected.value) return;
  sending.value = true;
  notice.value = "";
  try {
    reportKey ||= crypto.randomUUID();
    await api.post("/tourism/places/" + selected.value.id + "/reports", {
      id: reportKey,
      reason: reportReason.value,
      description: reportText.value,
      suggested_location:
        reportReason.value === "WRONG_LOCATION" && reportPoint.value
          ? { type: "Point", coordinates: reportPoint.value }
          : null,
    });
    reportKey = "";
    reportOpen.value = false;
    notice.value = "Đã gửi báo cáo. Quản trị viên sẽ xác minh thông tin.";
  } catch (e) {
    notice.value = e instanceof Error ? e.message : "Chưa gửi được báo cáo";
  } finally {
    sending.value = false;
  }
}
watch([q, category], ([newQ, newCat], [oldQ, oldCat]) => {
  const queryChanged = newQ.trim() !== (oldQ || "").trim();
  const categoryChanged = newCat !== oldCat;
  if (props.active && (queryChanged || categoryChanged)) {
    if ((categoryChanged && newCat) || (!props.compactFilters && newQ.trim())) {
      selected.value = null;
      listOpen.value = true;
    }
  }
  schedule();
});
watch(
  [() => features.value.length, () => Boolean(selected.value), listOpen],
  ([count, hasSelection, isListOpen]) => {
    emit("state-change", { count, hasSelection, listOpen: isListOpen });
  },
  { immediate: true },
);
onMounted(async () => {
  try {
    categories.value = await api.get("/tourism/categories");
  } catch {}
  load();
});
onUnmounted(() => {
  placeSequence++;
  sequence++;
  clearTimeout(timer);
  detach();
});
defineExpose({
  pick,
  openPlace,
  syncMap: install,
  clearSelection: () => {
    placeSequence++
    selected.value = null;
    mine.value = null;
    listOpen.value = false;
  },
  openList: () => {
    listOpen.value = true;
    selected.value = null;
  },
  closeList: () => {
    listOpen.value = false;
  },
  features,
  listOpen,
  selected,
});
</script>
<template>
  <div v-show="active" class="tourism-explorer tourism-map">
    <Teleport v-if="filterHost" :to="filterHost">
    <MapCategorySelect v-if="compactFilters && showFilters" label="Danh mục du lịch" v-model="category" :options="[{value:'',label:'Tất cả',icon:LayoutGrid},...tourismFilters.map(c=>({value:categoryId(c.code),label:c.name,icon:c.icon}))]" />
    <nav v-else v-show="showFilters" class="tourism-filters tourism-category-buttons" aria-label="Bộ lọc danh mục du lịch">
      <button type="button" :aria-pressed="category===''" @click="category=''">
        <LayoutGrid :size="15"/><span>Tất cả</span>
      </button>
      <button v-for="item in tourismFilters" :key="item.code" type="button" :aria-pressed="category!=='' && category===categoryId(item.code)" @click="category=categoryId(item.code)">
        <component :is="item.icon" :size="15"/><span>{{item.name}}</span>
      </button>
    </nav>
    </Teleport>
    <div v-if="picking || pickingOrigin" class="tourism-pick" role="status">
      {{
        pickingOrigin
          ? "Chọn điểm xuất phát trên bản đồ."
          : "Chạm vào vị trí đúng trên bản đồ."
      }}<button
        @click="
          pickingOrigin = false;
          picking = false;
        "
      >
        Hủy
      </button>
    </div>
    <TourismPlaceDetail
      v-if="!picking && !pickingOrigin"
      :feature="selected"
      :is-open="!!selected"
      :navigation-message="routeMessage"
      :notice="notice"
      :can-add-to-tour="auth.isAuthenticated"
      @back="
        selected = null;
        listOpen = true;
        mapRef?.clearRoute();
      "
      @close="
        selected = null;
        mapRef?.clearRoute();
        emit('close');
      "
      @navigate="directions"
      @report="openReport"
      @pick-origin="pickingOrigin = true"
      @add-to-tour="emit('add-to-tour', $event)"
    />
    <aside
      v-if="(listOpen || mine) && !selected && !picking && !pickingOrigin"
      class="tourism-panel"
      aria-label="Khám phá du lịch"
    >
      <header>
        <div>
          <span class="tourism-eyebrow">DU LỊCH LOCA</span>
          <h1>
            {{
              selected
                ? selected.properties.name
                : mine
                  ? "Báo cáo của tôi"
                  : "Khám phá địa điểm"
            }}
          </h1>
        </div>
        <button
          aria-label="Đóng bảng"
          @click="
            listOpen = false;
            selected = null;
            mine = null;
            mapRef?.clearRoute();
          "
        >
          <X :size="20" />
        </button>
      </header>
      <div v-if="!mine" class="tourism-sidebar-search">
        <Search :size="15" class="tourism-search-icon" aria-hidden="true" />
        <input
          type="search"
          :value="q"
          maxlength="200"
          placeholder="Tìm địa điểm du lịch..."
          aria-label="Tìm địa điểm du lịch"
          @input="emit('update:search-keyword', ($event.target as HTMLInputElement).value)"
        />
        <button
          v-if="q.trim()"
          type="button"
          class="tourism-search-clear"
          aria-label="Xóa từ khóa tìm kiếm"
          @click="emit('update:search-keyword', '')"
        >
          <X :size="14" />
        </button>
      </div>
      <div class="tourism-scroll">
        <template v-if="mine"
          ><p v-if="!mine.length">Bạn chưa gửi báo cáo địa điểm nào.</p>
          <article v-for="r in mine" :key="r.id" class="tourism-result">
            <h2>{{ r.name }}</h2>
            <p>{{ reasons[r.reason] }} · {{ states[r.status] }}</p>
            <p>{{ r.description }}</p>
            <p v-if="r.resolution_note">Kết quả: {{ r.resolution_note }}</p>
          </article></template
        >
        <template v-else
          ><p class="tourism-meta">
            {{
              q.trim()
                ? `Kết quả tìm kiếm (${features.length} địa điểm)`
                : `Địa điểm trong phạm vi radar ${effectiveRadiusKm} km (${features.length})`
            }}
          </p>
          <p v-if="loading" role="status">Đang tải địa điểm…</p>
          <div v-else-if="error" role="alert">
            <p>{{ error }}</p>
            <button @click="load(true)"><RefreshCw :size="16" />Thử lại</button>
          </div>
          <div v-else-if="!features.length" class="tourism-empty">
            <p>
              {{
                q.trim()
                  ? "Không tìm thấy địa điểm nào khớp từ khóa."
                  : `Chưa có địa điểm du lịch nào trong bán kính ${effectiveRadiusKm} km quanh bạn.`
              }}
            </p>
            <div v-if="!q.trim() && effectiveRadiusKm < 10" class="tourism-radius-actions">
              <button v-if="effectiveRadiusKm < 5" type="button" @click="emit('change-radius', 5)">
                Mở rộng 5 km
              </button>
              <button type="button" class="primary" @click="emit('change-radius', 10)">
                Mở rộng 10 km
              </button>
            </div>
          </div>
          <button
            v-for="f in features"
            :key="f.id"
            class="tourism-result"
            @click="choose(f)"
          >
            <img
              v-if="f.properties.media?.[0]"
              :src="f.properties.media[0].url"
              alt=""
            />
            <div>
              <h2>{{ f.properties.name }}</h2>
              <div class="tourism-result-badges">
                <span v-if="getFeatureDistanceMeters(f) !== null" class="tourism-distance-pill">
                  <Navigation :size="11" aria-hidden="true" />
                  {{ formatDistance(getFeatureDistanceMeters(f)) }}
                </span>
                <span v-if="isFeatureOutOfRadar(f)" class="tourism-out-of-radar-badge">
                  Ngoài phạm vi của bạn
                </span>
              </div>
              <p>
                {{
                  f.properties.categories.map((c: any) => c.name).join(" · ")
                }}
              </p>
              <p>{{ f.properties.address || "Xem vị trí trên bản đồ" }}</p>
            </div>
            <MapPin :size="18" /></button
        ></template>
      </div>
    </aside>
    <div
      v-if="reportOpen && !picking"
      class="tourism-modal"
      @click.self="reportOpen = false"
    >
      <form class="tourism-dialog" @submit.prevent="submitReport">
        <header>
          <h2>Báo cáo địa điểm</h2>
          <button type="button" aria-label="Đóng" @click="reportOpen = false">
            <X :size="20" />
          </button>
        </header>
        <p>{{ selected?.properties.name }}</p>
        <label
          >Vấn đề<select v-model="reportReason">
            <option v-for="(label, key) in reasons" :key="key" :value="key">
              {{ label }}
            </option>
          </select></label
        ><label
          >Mô tả<textarea
            v-model="reportText"
            required
            maxlength="4000"
            rows="4"
            placeholder="Hãy mô tả điều cần xác minh tại địa điểm này."
          /></label
        ><button
          v-if="reportReason === 'WRONG_LOCATION'"
          type="button"
          @click="
            picking = true;
            reportOpen = false;
          "
        >
          {{
            reportPoint
              ? "Chọn lại vị trí đề xuất"
              : "Ghim vị trí đúng trên bản đồ"
          }}
        </button>
        <p v-if="notice" role="status">{{ notice }}</p>
        <button class="primary" :disabled="sending">
          {{ sending ? "Đang gửi…" : "Gửi báo cáo" }}
        </button>
      </form>
    </div>
  </div>
</template>
<style>
.tourism-map-controls {
  position: absolute;
  right: 20px;
  top: 160px;
  z-index: 32;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tourism-map-controls button {
  background: var(--bg-surface);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
  padding: 10px;
  border-radius: 50%;
}
.tourism-map {
  height: 100dvh;
  width: 100%;
  position: relative;
  background: var(--bg-app);
  color: var(--text-main);
}
.tourism-top {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
.tourism-filters {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
}
.tourism-map button,
.tourism-map select {
  font: inherit;
}
.tourism-filters > *,
.tourism-actions button,
.tourism-back,
.tourism-pick {
  background: var(--bg-surface);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
  border-radius: 22px;
  padding: 9px 14px;
}
.tourism-map button {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.tourism-panel {
  position: absolute;
  z-index: 35;
  left: 24px;
  top: 150px;
  bottom: 24px;
  width: 380px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.tourism-panel header,
.tourism-dialog header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 15px;
  padding: 20px;
}
.tourism-panel header button,
.tourism-dialog header button {
  padding: 4px;
  background: none;
  border: 0;
  color: inherit;
}
.tourism-eyebrow {
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}
.tourism-panel h1 {
  font-size: 23px;
  font-weight: 700;
  margin: 5px 0 0;
  line-height: 1.25;
}
.tourism-sidebar-search {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 20px 10px;
  padding: 0 12px;
  height: 40px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-app);
}
.tourism-sidebar-search:focus-within {
  border-color: var(--color-primary, #0f6e56);
}
.tourism-search-icon {
  color: var(--text-muted);
  flex: none;
}
.tourism-sidebar-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--text-main);
  font: inherit;
  font-size: 13.5px;
  outline: none;
}
.tourism-search-clear {
  padding: 4px !important;
  border: 0 !important;
  background: transparent !important;
  color: var(--text-muted) !important;
}
.tourism-empty {
  padding: 12px 0;
  font-size: 13.5px;
  color: var(--text-muted);
}
.tourism-radius-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.tourism-radius-actions button {
  padding: 7px 12px;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 600;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}
.tourism-result-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 4px 0 6px;
}
.tourism-distance-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-main);
}
.tourism-out-of-radar-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 650;
  background: rgba(217, 119, 6, 0.12);
  color: #b45309;
  border: 1px solid rgba(217, 119, 6, 0.28);
}
.tourism-scroll {
  padding: 0 20px 24px;
  overflow: auto;
  overscroll-behavior: contain;
  line-height: 1.55;
}
.tourism-meta {
  font-size: 13px;
  color: var(--text-muted);
  margin: 12px 0;
}
.tourism-result {
  width: 100%;
  text-align: left;
  display: flex;
  padding: 18px 0;
  background: none;
  border: 0;
  border-bottom: 1px solid var(--border-subtle);
  color: inherit;
  gap: 12px;
}
.tourism-result div {
  flex: 1;
}
.tourism-result img {
  width: 64px;
  height: 64px;
  object-fit: cover;
  border-radius: 8px;
}
.tourism-result h2 {
  font-size: 16px;
  font-weight: 650;
  margin: 0 0 5px;
}
.tourism-result p {
  font-size: 13px;
  line-height: 1.45;
  margin: 3px 0;
  color: var(--text-muted);
}
.tourism-cover {
  width: 100%;
  height: 200px;
  object-fit: cover;
  border-radius: 10px;
  margin-top: 15px;
}
.tourism-back {
  font-size: 13px;
}
.tourism-prose {
  white-space: pre-line;
}
.tourism-summary {
  font-weight: 600;
}
.tourism-inline {
  display: inline;
  vertical-align: middle;
}
.tourism-facts dt {
  font-size: 13px;
  font-weight: 650;
  margin-top: 15px;
}
.tourism-facts dd {
  margin: 4px 0;
  font-size: 14px;
}
.tourism-actions {
  display: flex;
  gap: 8px;
  margin-top: 20px;
  flex-wrap: wrap;
}
.tourism-map .primary {
  background: #0d766e;
  color: white;
  border: 0;
  border-radius: 22px;
  padding: 11px 17px;
  justify-content: center;
}
.tourism-notice {
  background: var(--bg-app);
  padding: 12px;
  border-radius: 8px;
}
.tourism-modal {
  position: fixed;
  inset: 0;
  background: #0005;
  z-index: 110;
  display: grid;
  place-items: center;
  padding: 20px;
}
.tourism-dialog {
  background: var(--bg-surface);
  border-radius: 16px;
  padding: 20px;
  width: min(460px, 100%);
  max-height: 90dvh;
  overflow: auto;
}
.tourism-dialog header {
  padding: 0;
}
.tourism-dialog h2 {
  font-size: 20px;
  font-weight: 700;
}
.tourism-dialog label {
  display: block;
  margin: 18px 0;
}
.tourism-dialog select,
.tourism-dialog textarea {
  display: block;
  width: 100%;
  padding: 10px;
  background: var(--bg-app);
  color: inherit;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  margin-top: 7px;
}
.tourism-dialog > button {
  margin: 8px 8px 0 0;
}
.tourism-pick {
  position: absolute;
  z-index: 45;
  top: 155px;
  left: 50%;
  transform: translateX(-50%);
}
@media (max-width: 640px) {
  .tourism-panel {
    left: 10px;
    right: 10px;
    bottom: 10px;
    top: auto;
    width: auto;
    max-height: 58dvh;
  }
  .tourism-filters {
    gap: 5px;
    padding: 0 10px;
  }
  .tourism-filters > * {
    font-size: 12px;
    padding: 7px 10px;
  }
  .tourism-panel header {
    padding: 15px;
  }
  .tourism-panel h1 {
    font-size: 20px;
  }
  .tourism-scroll {
    padding: 0 15px 18px;
  }
  .tourism-cover {
    height: 160px;
  }
  .tourism-pick {
    width: 90%;
    top: 160px;
  }
  .tourism-modal {
    padding: 10px;
  }
}

.tourism-explorer.tourism-map {
  position: absolute;
  inset: 0;
  background: transparent;
  pointer-events: none;
  z-index: 33;
}
.tourism-explorer > * {
  pointer-events: auto;
}
.tourism-explorer > .tourism-filters {
  position: absolute;
  top: 92px;
  left: 24px;
  z-index: 34;
  justify-content: flex-start;
}
.tourism-route-feedback {
  position: absolute;
  bottom: 18px;
  left: 430px;
  right: 90px;
  z-index: 36;
  display: flex;
  gap: 12px;
  align-items: center;
  pointer-events: none;
}
.tourism-route-feedback p {
  background: var(--bg-surface);
  padding: 10px 15px;
  border-radius: 10px;
}
.tourism-route-feedback button {
  pointer-events: auto;
  background: var(--bg-surface);
  padding: 9px 14px;
  border-radius: 20px;
  font-size: 12px;
}
@media (max-width: 640px) {
  .tourism-explorer > .tourism-filters {
    left: 0;
    right: 0;
    top: 86px;
    justify-content: center;
  }
  .tourism-route-feedback {
    left: 14px;
    right: 14px;
    bottom: 8px;
  }
  .tourism-route-feedback button {
    display: none;
  }
}
</style>


<style>.tourism-explorer>.tourism-filters{top:146px}@media(max-width:767px){.tourism-explorer>.tourism-filters{top:190px}}</style>
