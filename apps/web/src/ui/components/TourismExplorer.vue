<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from "vue";
import { useRouter } from "vue-router";
import { MapPin, X, RefreshCw, LayoutGrid, MapPinned, Trees, Landmark, Theater } from "lucide-vue-next";
import MapCategorySelect from './MapCategorySelect.vue';
import TourismPlaceDetail from "./TourismPlaceDetail.vue";
import {
  containsBounds,
  paddedBounds,
  type Bounds,
} from "../../services/map-workspace";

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
}>();
const emit = defineEmits<{
  (e: "select"): void;
  (e: "close"): void;
  (e: "navigate-place", payload: { feature: any; origin?: [number, number] }): void;
  (e: "add-to-tour", feature: any): void;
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
let loaded: { bounds: Bounds; key: string; at: number; global: boolean } | null = null;
let inflightKey = "";
let attachedMap: any = null;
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
function install() {
  const m = map.value;
  if (!m) return;
  // Tile/source loads can make isStyleLoaded() false after the layer already exists.
  // Apply focus immediately; waiting for another style.load would leave stale markers visible.
  if (m.getLayer('tourism-landmarks')) {
    m.setLayoutProperty('tourism-landmarks', 'visibility', props.active && !props.suppressMarkers ? 'visible' : 'none');
    m.setFilter('tourism-landmarks', selected.value ? ['==', ['get', 'place_id'], selected.value.id] : null);
  }
  if (!m.isStyleLoaded()) return;
  if (!m.hasImage("tourism-landmark")) {
    const c = document.createElement("canvas");
    c.width = 48;
    c.height = 58;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fffdf8";
    x.strokeStyle = "#234b43";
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
    m.addImage("tourism-landmark", x.getImageData(0, 0, 48, 58), {
      pixelRatio: 1,
    });
  }
  if (!m.getSource("tourism"))
    m.addSource("tourism", {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  if (!m.getLayer("tourism-landmarks"))
    m.addLayer({
      id: "tourism-landmarks",
      type: "symbol",
      source: "tourism",
      layout: {
        "icon-image": "tourism-landmark",
        "icon-size": 0.72,
        "icon-anchor": "bottom",
        // Basemap POI labels must not suppress an actual LOCA destination.
        "icon-allow-overlap": true,
        "text-field": ["step", ["zoom"], "", 14, ["get", "name"]],
        "text-size": 12,
        "text-anchor": "top",
        "text-offset": [0, 0.4],
        "text-optional": true,
      },
      paint: {
        "text-color": "#24463f",
        "text-halo-color": "#fff",
        "text-halo-width": 2,
      },
    });
  m.setLayoutProperty(
    "tourism-landmarks",
    "visibility",
    props.active && !props.suppressMarkers ? "visible" : "none",
  );
  m.setFilter('tourism-landmarks', selected.value ? ['==', ['get', 'place_id'], selected.value.id] : null);
  const allFeatures =
    selected.value && !features.value.some((f) => f.id === selected.value.id)
      ? [...features.value, selected.value]
      : features.value;
  m.getSource("tourism").setData({
    type: "FeatureCollection",
    features: allFeatures.map((f) => ({
      ...f,
      properties: { name: f.properties.name, place_id: f.id },
    })),
  });
}
async function load(force = false) {
  if (!props.active || !map.value) return;
  const b = map.value.getBounds();
  const viewport: Bounds = [
    Math.max(-180, b.getWest()),
    Math.max(-90, b.getSouth()),
    Math.min(180, b.getEast()),
    Math.min(90, b.getNorth()),
  ];
  const trimmedQ = q.value.trim();
  const isGlobalSearch = trimmedQ.length > 0;
  const key = JSON.stringify([trimmedQ, category.value]);
  if (
    !force &&
    loaded &&
    loaded.key === key &&
    Date.now() - loaded.at < 90000 &&
    (loaded.global || containsBounds(loaded.bounds, viewport))
  )
    return;
  const bbox = paddedBounds(viewport);
  const requestKey = key + (isGlobalSearch ? 'global' : JSON.stringify(bbox));
  if (inflightKey === requestKey) return;
  inflightKey = requestKey;
  const n = ++sequence;
  loading.value = true;
  error.value = "";
  try {
    const data = await api.get<any>("/tourism/places", {
      params: {
        limit: 100,
        q: trimmedQ || undefined,
        category_id: category.value || undefined,
        bbox: isGlobalSearch ? undefined : bbox.join(","),
      },
    });
    if (n !== sequence) return;
    features.value = data.features;
    loaded = { bounds: bbox, key, at: Date.now(), global: isGlobalSearch };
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
    layers: ["tourism-landmarks"],
  })[0];
  const feature = features.value.find((f) => f.id === hit?.properties.place_id);
  if (feature) choose(feature);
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
  attachedMap.off("moveend", schedule);
  attachedMap.off("click", "tourism-landmarks", selectMarker);
  attachedMap.off("mouseenter", "tourism-landmarks", enterMarker);
  attachedMap.off("mouseleave", "tourism-landmarks", leaveMarker);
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
    m.on("moveend", schedule);
    m.on("click", "tourism-landmarks", selectMarker);
    m.on("mouseenter", "tourism-landmarks", enterMarker);
    m.on("mouseleave", "tourism-landmarks", leaveMarker);
    load();
  },
  { immediate: true },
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
  const rightSidebar =
    window.innerWidth >= 768
      ? Array.from(document.querySelectorAll('.ai-sidebar, .tour-sidebar')).find(
          (el) => el.getClientRects().length > 0,
        )
      : null;
  let offset: [number, number] =
    window.innerWidth < 640 ? [0, -window.innerHeight * 0.2] : [140, 0];
  if (rightSidebar) {
    const sidebarLeft = rightSidebar.getBoundingClientRect().left;
    const leftBound = 404;
    const rightBound = Math.max(leftBound + 40, sidebarLeft - 24);
    offset = [(leftBound + rightBound) / 2 - window.innerWidth / 2, 0];
  }
  map.value?.flyTo({
    center: f.geometry.coordinates,
    zoom: 15,
    offset,
  });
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
          ><p class="tourism-meta">{{ q.trim() ? "Kết quả tìm kiếm địa điểm" : "Địa điểm trong khu vực bản đồ đang xem" }}</p>
          <p v-if="loading" role="status">Đang tải địa điểm…</p>
          <div v-else-if="error" role="alert">
            <p>{{ error }}</p>
            <button @click="load(true)"><RefreshCw :size="16" />Thử lại</button>
          </div>
          <p v-else-if="!features.length">
            Chưa có địa điểm phù hợp trong khu vực này. Hãy mở rộng bản đồ hoặc
            đổi bộ lọc.
          </p>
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
