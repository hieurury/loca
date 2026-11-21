<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { MapPin, Pause, Play, RefreshCw, Square, Users } from "lucide-vue-next";
import { adminApi, ApiError } from "../services/api";
import { simulationPointFromFields } from "../services/simulation-point";
import { useAdminAuthStore } from "../store/auth";
import { hideBasemapPois } from "../../../../packages/map-ui/src/basemap";
import "@goongmaps/goong-js/dist/goong-js.css";

type Point = { lat: number; lng: number };
type ConfiguredRoute = { waypoints: Point[]; vehicle: "bike" | "car" | "boat" };
type Person = {
  id: string;
  name: string;
  role: string;
  status: string;
  lat?: number;
  lng?: number;
  locationSource?: string;
};
type Service = Point & {
  id: string;
  ownerId: string;
  name: string;
  isMobile: boolean;
  approvalStatus: string;
  status: string;
  online: boolean;
  locationSource?: string;
  configuredRoute?: ConfiguredRoute | null;
  routeGeometry?: { coordinates: number[][] };
  motion?: {
    mode?: "configured" | "manual" | "published";
    status: string;
    speedKmh: number;
    progress: number;
    route: Point[];
    error?: string;
  };
};
type State = {
  available: boolean;
  active: boolean;
  adminId: string | null;
  expiresAt: number | null;
  users: Person[];
  services: Service[];
  accountPoints: Record<string, Point>;
  servicePoints: Record<string, Point>;
  configuredRoutesError?: string | null;
  positionRetryAfterMs?: number;
};
const auth = useAdminAuthStore(),
  state = ref<State>(),
  loading = ref(true),
  busy = ref(false),
  error = ref(""),
  notice = ref(""),
  search = ref(""),
  pickerOpen = ref(true),
  selected = ref("");
const lat = ref(""),
  lng = ref(""),
  speed = ref(12),
  vehicle = ref("bike"),
  movementMode = ref<"configured" | "manual">("configured"),
  container = ref<HTMLElement>(),
  mapError = ref("");
const positionAvailableAt = ref(0),
  now = ref(Date.now()),
  pendingPosition = ref<{ key: string; point: Point }>();
let map: any,
  sdk: any,
  marker: any,
  destinationMarker: any,
  timer: ReturnType<typeof setInterval> | undefined,
  heart: ReturnType<typeof setInterval> | undefined,
  positionClock: ReturnType<typeof setInterval> | undefined,
  alive = true,
  polling = false;
let lastLoadError = "";
let stateVersion = 0,
  focusedSelection = "";
const control = computed(
  () => state.value?.active === true && state.value.adminId === auth.user?.id,
);
const kind = computed(() =>
  selected.value.startsWith("service:") ? "services" : "users",
);
const id = computed(() => selected.value.split(":")[1] ?? "");
const service = computed(() =>
  kind.value === "services"
    ? state.value?.services.find((s) => s.id === id.value)
    : undefined,
);
const person = computed(() =>
  kind.value === "users"
    ? state.value?.users.find((u) => u.id === id.value)
    : state.value?.users.find((u) => u.id === service.value?.ownerId),
);
const target = computed(() => service.value ?? person.value);
const positionWaitSeconds = computed(() =>
  Math.max(0, Math.ceil((positionAvailableAt.value - now.value) / 1000)),
);
const positionLocked = computed(
  () => !control.value || busy.value || positionWaitSeconds.value > 0,
);
const displayPoint = computed(() =>
  pendingPosition.value?.key === selected.value
    ? pendingPosition.value.point
    : simulationPointFromFields(target.value?.lat, target.value?.lng),
);
const locationSourceLabels: Record<string, string> = {
  gps: "GPS mới của thiết bị",
  admin_simulation: "Điểm do Admin giả lập",
  configuration: "Điểm cấu hình giả lập · chưa có GPS mới",
  registered: "Vị trí đăng ký của dịch vụ",
  last_reported: "Vị trí dịch vụ báo gần nhất",
};
const locationSourceLabel = computed(
  () =>
    locationSourceLabels[target.value?.locationSource ?? ""] ??
    "Vị trí hiện có",
);
const normalize = (value: string) =>
  value
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
const users = computed(
  () =>
    state.value?.users.filter((u) =>
      normalize(
        [
          u.name,
          ...(state.value?.services
            .filter((s) => s.ownerId === u.id)
            .map((s) => s.name) ?? []),
        ].join(" "),
      ).includes(normalize(search.value)),
    ) ?? [],
);
const labels: Record<string, string> = {
  ACTIVE: "Hoạt động",
  LOCKED: "Đã khóa",
  DEACTIVATED: "Vô hiệu hóa",
  PENDING_VERIFICATION: "Chờ xác thực",
  AVAILABLE: "Có thể tiếp nhận",
  BUSY: "Đang bận / Đông đúc",
  PAUSED: "Tạm dừng",
  OFFLINE: "Ngoại tuyến",
  APPROVED: "Đã duyệt",
  PENDING: "Chờ duyệt",
  REJECTED: "Từ chối",
  SUSPENDED: "Đình chỉ",
};
const pointValid = (p: any): p is Point =>
  p &&
  typeof p.lat === "number" &&
  typeof p.lng === "number" &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lng) <= 180;
const draft = computed(() => simulationPointFromFields(lat.value, lng.value));
function adoptState(data: State) {
  state.value = data;
  now.value = Date.now();
  positionAvailableAt.value = data.active
    ? Math.max(
        positionAvailableAt.value,
        now.value + (data.positionRetryAfterMs ?? 0),
      )
    : 0;
  syncMap();
}
async function load() {
  if (polling || busy.value) return;
  polling = true;
  const version = stateVersion;
  try {
    const data = await adminApi.get<State>("/simulation");
    if (alive && version === stateVersion && !busy.value) {
      if (error.value === lastLoadError) error.value = "";
      lastLoadError = "";
      if (state.value?.active && !data.active)
        notice.value = "Phiên giả lập đã dừng; đang dùng nguồn vị trí thật";
      adoptState(data);
    }
  } catch (e) {
    if (alive && version === stateVersion && !busy.value)
      error.value = e instanceof Error ? e.message : "Chưa tải được bộ giả lập";
    lastLoadError = error.value;
  } finally {
    loading.value = false;
    polling = false;
  }
}
async function command(path: string, body?: unknown, message = "Đã cập nhật") {
  if (busy.value) return false;
  busy.value = true;
  stateVersion++;
  error.value = "";
  notice.value = "";
  try {
    const result = await adminApi.post<State>("/simulation/" + path, body);
    if (alive) {
      adoptState(result);
      notice.value = message;
      syncMap();
    }
    return true;
  } catch (e) {
    if (
      e instanceof ApiError &&
      e.statusCode === 429 &&
      typeof e.raw === "object" &&
      e.raw !== null
    ) {
      const retry = Number((e.raw as { retryAfterMs?: unknown }).retryAfterMs);
      if (Number.isFinite(retry))
        positionAvailableAt.value = Date.now() + Math.max(0, retry);
    }
    if (alive)
      error.value = e instanceof Error ? e.message : "Thao tác chưa hoàn tất";
    return false;
  } finally {
    busy.value = false;
  }
}
function select(key: string) {
  selected.value = key;
  focusedSelection = "";
  movementMode.value =
    service.value?.motion?.mode === "manual"
      ? "manual"
      : service.value?.configuredRoute
        ? "configured"
        : "manual";
  vehicle.value = service.value?.configuredRoute?.vehicle ?? "bike";
  pickerOpen.value = false;
  nextTick(() => {
    const p = displayPoint.value;
    if (pointValid(p)) {
      lat.value = p.lat.toFixed(6);
      lng.value = p.lng.toFixed(6);
    } else {
      lat.value = "";
      lng.value = "";
    }
    syncMap();
  });
}
async function applyPoint(point: Point | null = draft.value) {
  if (positionLocked.value) return false;
  if (!point || !pointValid(point)) {
    error.value = "Nhập vĩ độ từ −90 đến 90 và kinh độ từ −180 đến 180.";
    return false;
  }
  const key = selected.value;
  pendingPosition.value = { key, point };
  now.value = Date.now();
  positionAvailableAt.value = now.value + 3000;
  syncMap();
  const accepted = await command(
    `${kind.value}/${id.value}/position`,
    point,
    "Đang dùng điểm do Admin điều khiển",
  );
  if (alive) {
    pendingPosition.value = undefined;
    now.value = Date.now();
    positionAvailableAt.value = Math.max(
      positionAvailableAt.value,
      now.value + 3000,
    );
    syncMap();
  }
  return accepted;
}
async function reset() {
  await command(
    `${kind.value}/${id.value}/reset`,
    {},
    "Đã trả về nguồn vị trí thật",
  );
}
async function status(value: string) {
  await command(
    `${kind.value}/${id.value}/status`,
    { status: value },
    "Đã lưu trạng thái quản trị",
  );
}
async function chooseMovementMode(mode: "configured" | "manual") {
  if (mode === movementMode.value) return;
  if (
    service.value?.motion?.status === "running" &&
    !(await motionAction("pause"))
  )
    return;
  movementMode.value = mode;
  if (mode === "configured" && service.value?.configuredRoute)
    vehicle.value = service.value.configuredRoute.vehicle;
  syncMap();
}
async function motion(published = false) {
  if (!service.value) return;
  let waypoints: Point[] | undefined;
  if (!published && movementMode.value === "manual") {
    if (
      !pointValid(service.value) ||
      !draft.value ||
      !pointValid(draft.value)
    ) {
      error.value = "Chọn điểm đến trên bản đồ hoặc nhập tọa độ.";
      return;
    }
    waypoints = [
      { lat: service.value.lat, lng: service.value.lng },
      draft.value,
    ];
  }
  await command(
    `services/${id.value}/motion`,
    {
      speedKmh: speed.value,
      vehicle: vehicle.value,
      mode: published ? "published" : movementMode.value,
      ...(waypoints ? { waypoints } : {}),
    },
    "Đã bắt đầu di chuyển",
  );
}
async function motionAction(action: string) {
  return command(`services/${id.value}/motion/action`, {
    action,
    speedKmh: speed.value,
  });
}
function syncMap() {
  if (!map?.isStyleLoaded()) return;
  const p = displayPoint.value;
  if (pointValid(p)) {
    if (!marker) {
      marker = new sdk.Marker({
        color: "#0f6e56",
        draggable:
          !positionLocked.value &&
          (!service.value || movementMode.value === "manual"),
      });
      marker.on("dragend", () => {
        if (positionLocked.value) {
          syncMap();
          return;
        }
        const p = marker.getLngLat();
        lat.value = p.lat.toFixed(6);
        lng.value = p.lng.toFixed(6);
        void applyPoint({ lat: p.lat, lng: p.lng });
      });
    }
    marker
      .setLngLat([p.lng, p.lat])
      .setDraggable(
        !positionLocked.value &&
          (!service.value || movementMode.value === "manual"),
      )
      .addTo(map);
    if (focusedSelection !== selected.value) {
      focusedSelection = selected.value;
      map.easeTo({ center: [p.lng, p.lat], zoom: 16, duration: 400 });
    }
  } else {
    marker?.remove();
    marker = undefined;
    focusedSelection = "";
  }
  if (
    movementMode.value === "manual" &&
    service.value &&
    draft.value &&
    (!p ||
      Math.abs(draft.value.lat - p.lat) > 1e-6 ||
      Math.abs(draft.value.lng - p.lng) > 1e-6)
  ) {
    destinationMarker ??= new sdk.Marker({ color: "#b27a2b" });
    destinationMarker.setLngLat([draft.value.lng, draft.value.lat]).addTo(map);
  } else {
    destinationMarker?.remove();
    destinationMarker = undefined;
  }
  const points = service.value?.motion?.route ?? [];
  const data = {
    type: "FeatureCollection",
    features:
      points.length > 1
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates: points.map((p) => [p.lng, p.lat]),
              },
            },
          ]
        : [],
  };
  map.getSource("simulation-route")?.setData(data);
}
watch([control, busy, positionWaitSeconds], () => syncMap());
watch([lat, lng], () => syncMap());
onMounted(async () => {
  positionClock = setInterval(() => {
    now.value = Date.now();
  }, 250);
  await load();
  try {
    const [lib, config] = await Promise.all([
      import("@goongmaps/goong-js"),
      adminApi.get<{ mapTilesKey: string; styleUrl: string }>("/map", {
        adminPrefix: false,
      }),
    ]);
    if (!alive || !container.value) return;
    sdk = lib.default;
    sdk.accessToken = config.mapTilesKey;
    map = new sdk.Map({
      container: container.value,
      style: config.styleUrl,
      center: [105.7824, 10.0342],
      zoom: 13,
    });
    map.addControl(new sdk.NavigationControl(), "top-right");
    map.on("load", () => {
      hideBasemapPois(map);
      map.addSource("simulation-route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "simulation-route-line",
        type: "line",
        source: "simulation-route",
        paint: { "line-color": "#0f6e56", "line-width": 4 },
      });
      syncMap();
    });
    map.on("click", (e: any) => {
      if (positionLocked.value || !id.value) return;
      if (service.value && movementMode.value !== "manual") return;
      lat.value = e.lngLat.lat.toFixed(6);
      lng.value = e.lngLat.lng.toFixed(6);
      void applyPoint({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });
    map.on("error", () => {
      mapError.value =
        "Bản đồ chưa tải đủ. Vẫn có thể nhập tọa độ để điều khiển.";
    });
  } catch {
    mapError.value = "Chưa mở được bản đồ. Có thể nhập tọa độ bên dưới.";
  }
  timer = setInterval(() => void load(), 3000);
  heart = setInterval(() => {
    if (control.value)
      void adminApi.post("/simulation/heartbeat", {}).catch(() => {
        error.value = "Phiên điều khiển đã gián đoạn";
        void load();
      });
  }, 15000);
});
onBeforeUnmount(() => {
  alive = false;
  clearInterval(timer);
  clearInterval(heart);
  clearInterval(positionClock);
  marker?.remove();
  destinationMarker?.remove();
  map?.remove();
  if (control.value) void adminApi.post("/simulation/stop", {}).catch(() => {});
});
</script>
<template>
  <section class="simulation-page" data-ui="admin-simulation">
    <header class="simulation-header">
      <div>
        <h1>Giả lập thực tế</h1>
        <p>Kiểm thử bằng tài khoản hiện có, điều khiển với quyền Admin.</p>
      </div>
      <button
        class="simulation-primary"
        :disabled="
          busy || loading || !state?.available || (state.active && !control)
        "
        @click="
          command(
            control ? 'stop' : 'start',
            {},
            control
              ? 'Đã dừng giả lập, trả về vị trí thật'
              : 'Đã bật chế độ giả lập',
          )
        "
      >
        {{
          busy
            ? "Đang xử lý…"
            : control
              ? "Dừng chế độ giả lập"
              : "Bật chế độ giả lập"
        }}
      </button>
    </header>
    <p
      v-if="!loading && !state?.available"
      class="simulation-message"
      role="status"
    >
      Môi trường này chưa bật công cụ giả lập quản trị.
    </p>
    <p v-else class="simulation-session" role="status">
      <span :class="{ 'is-active': control }" />{{
        control
          ? "Admin đang điều khiển"
          : state?.active
            ? "Đang được một phiên Admin khác điều khiển"
            : "Chế độ giả lập đang tắt"
      }}<span v-if="control" class="simulation-session-detail"
        >Điểm tạm trở về nguồn thật khi dừng. Thay đổi trạng thái được
        lưu.</span
      >
    </p>
    <p v-if="error" role="alert" class="simulation-error">{{ error }}</p>
    <p v-if="notice" role="status" class="simulation-notice">{{ notice }}</p>
    <button
      v-if="selected"
      class="simulation-mobile-picker"
      @click="pickerOpen = !pickerOpen"
    >
      {{ pickerOpen ? "Ẩn danh sách" : "Đổi tài khoản / dịch vụ" }}
    </button>
    <div class="simulation-workspace">
      <aside
        class="simulation-roster"
        :class="{ 'mobile-collapsed': selected && !pickerOpen }"
        aria-label="Tài khoản và dịch vụ"
      >
        <div class="simulation-list-header">
          <h2>Tài khoản & dịch vụ</h2>
          <button
            aria-label="Tải lại danh sách"
            :disabled="busy || loading"
            @click="load"
          >
            <RefreshCw :size="17" />
          </button>
        </div>
        <label class="simulation-search"
          ><span>Tìm tài khoản hoặc dịch vụ</span
          ><input
            v-model="search"
            type="search"
            placeholder="Tên tài khoản, dịch vụ"
        /></label>
        <p v-if="loading" class="simulation-muted">
          Đang đọc dữ liệu hệ thống…
        </p>
        <p v-else-if="!users.length" class="simulation-muted">
          Không có tài khoản phù hợp.
        </p>
        <div
          v-for="user in users"
          :key="user.id"
          class="simulation-person"
          :class="{
            'has-selection':
              selected === 'user:' + user.id || person?.id === user.id,
          }"
        >
          <button
            class="simulation-account"
            :class="{ 'is-selected': selected === 'user:' + user.id }"
            @click="select('user:' + user.id)"
          >
            <Users :size="18" /><span
              ><strong>{{ user.name || "Chưa cập nhật tên" }}</strong
              ><small
                >{{ user.role === "ADMIN" ? "Quản trị viên" : "Người dùng" }} ·
                {{ labels[user.status] || user.status }}</small
              ></span
            >
          </button>
          <button
            v-for="s in state?.services.filter((s) => s.ownerId === user.id)"
            :key="s.id"
            class="simulation-service"
            :class="{ 'is-selected': selected === 'service:' + s.id }"
            @click="select('service:' + s.id)"
          >
            <MapPin :size="16" /><span
              ><strong>{{ s.name }}</strong
              ><small
                >{{ s.isMobile ? "Di động" : "Cố định" }} ·
                {{
                  s.online ? labels[s.status] || s.status : "Ngoại tuyến"
                }}</small
              ></span
            >
          </button>
        </div>
      </aside>
      <main class="simulation-stage">
        <div
          ref="container"
          class="simulation-map"
          aria-label="Bản đồ giả lập: bấm hoặc kéo marker để áp dụng vị trí ngay"
        />
        <p v-if="mapError" class="simulation-muted">{{ mapError }}</p>
        <p v-if="target" class="simulation-location-status" role="status">
          <template v-if="pendingPosition?.key === selected"
            >Đang áp dụng vị trí…</template
          >
          <template v-else-if="positionWaitSeconds > 0 && control"
            >Chờ {{ positionWaitSeconds }} giây để đặt vị trí tiếp
            theo.</template
          >
          <template v-else-if="!displayPoint"
            >Chưa có GPS mới hoặc điểm cấu hình.
            {{
              control
                ? "Bấm bản đồ để đặt vị trí giả lập."
                : "Bật giả lập rồi bấm bản đồ để đặt vị trí."
            }}</template
          >
          <template v-else
            >{{ locationSourceLabel
            }}<template
              v-if="control && (!service || movementMode === 'manual')"
            >
              · Bấm bản đồ để áp dụng vị trí ngay.</template
            ></template
          >
        </p>
        <div v-if="!target" class="simulation-empty">
          <h2>Chọn một tài khoản hoặc dịch vụ</h2>
          <p>
            Danh sách bên trái gồm toàn bộ đối tượng hiện có. Công cụ không tạo
            tài khoản mới.
          </p>
        </div>
        <section
          v-else
          class="simulation-controls"
          :aria-label="'Điều khiển ' + target.name"
        >
          <div class="simulation-target">
            <div>
              <h2>{{ target.name }}</h2>
              <p>
                {{
                  service
                    ? service.isMobile
                      ? "Vị trí di động đồng bộ với tài khoản chủ"
                      : "Điểm giả lập tạm, không sửa địa chỉ đăng ký"
                    : person?.role === "ADMIN"
                      ? "Tài khoản quản trị"
                      : "Vị trí tài khoản và dịch vụ di động cùng chủ"
                }}
              </p>
            </div>
            <RouterLink :to="`/${kind}/${id}`">Mở quản lý</RouterLink>
          </div>
          <fieldset :disabled="!control || busy">
            <legend>Trạng thái</legend>
            <div v-if="service" class="simulation-status-actions">
              <button
                v-for="value in ['AVAILABLE', 'BUSY', 'PAUSED', 'OFFLINE']"
                :key="value"
                :aria-pressed="
                  service.online
                    ? service.status === value
                    : value === 'OFFLINE'
                "
                @click="status(value)"
              >
                {{ labels[value] }}
              </button>
            </div>
            <div v-else class="simulation-status-actions">
              <button
                :disabled="person?.status === 'ACTIVE'"
                @click="status('ACTIVE')"
              >
                Mở khóa tài khoản</button
              ><button
                :disabled="
                  person?.status === 'LOCKED' || person?.id === auth.user?.id
                "
                @click="status('LOCKED')"
              >
                Khóa tài khoản
              </button>
            </div>
          </fieldset>
          <fieldset v-if="service" class="simulation-mode" :disabled="busy">
            <legend>Cách di chuyển</legend>
            <div class="simulation-mode-options">
              <label :class="{ 'is-active': movementMode === 'configured' }">
                <input
                  type="radio"
                  name="movement-mode"
                  value="configured"
                  :checked="movementMode === 'configured'"
                  @change="chooseMovementMode('configured')"
                />
                <span
                  ><strong>Theo cấu hình</strong
                  ><small>Chạy lần lượt các điểm bạn đã cung cấp</small></span
                >
              </label>
              <label :class="{ 'is-active': movementMode === 'manual' }">
                <input
                  type="radio"
                  name="movement-mode"
                  value="manual"
                  :checked="movementMode === 'manual'"
                  @change="chooseMovementMode('manual')"
                />
                <span
                  ><strong>Thủ công trên bản đồ</strong
                  ><small>Chọn vị trí hoặc điểm đến để di chuyển</small></span
                >
              </label>
            </div>
            <template v-if="movementMode === 'configured'">
              <p v-if="state?.configuredRoutesError" class="simulation-muted">
                {{ state.configuredRoutesError }}
              </p>
              <details
                v-else-if="service.configuredRoute"
                class="simulation-configured-points"
              >
                <summary>
                  {{ service.configuredRoute.waypoints.length }} điểm theo thứ
                  tự đã cấu hình
                </summary>
                <ol>
                  <li
                    v-for="(p, index) in service.configuredRoute.waypoints"
                    :key="index"
                  >
                    {{ p.lat }}, {{ p.lng }}
                  </li>
                </ol>
              </details>
              <p v-else class="simulation-muted">
                Tài khoản này chưa có cấu hình di chuyển từ hai điểm. Bạn có thể
                chọn Thủ công trên bản đồ.
              </p>
            </template>
            <p v-else class="simulation-help">
              Bấm bản đồ để áp dụng vị trí ngay. Để di chuyển theo đường đi,
              nhập tọa độ đích bên dưới.
            </p>
          </fieldset>
          <fieldset
            v-if="!service || movementMode === 'manual'"
            :disabled="positionLocked"
          >
            <legend>Điểm thử nghiệm</legend>
            <div class="simulation-coordinate-row">
              <label
                >Vĩ độ<input
                  v-model="lat"
                  type="number"
                  step="0.000001"
                  min="-90"
                  max="90" /></label
              ><label
                >Kinh độ<input
                  v-model="lng"
                  type="number"
                  step="0.000001"
                  min="-180"
                  max="180" /></label
              ><button class="simulation-primary" @click="applyPoint()">
                Áp dụng điểm</button
              ><button @click="reset">Dùng vị trí thật</button>
            </div>
            <p class="simulation-help">
              Bấm bản đồ hoặc kéo marker để áp dụng ngay; mỗi lần cách nhau ít
              nhất 3 giây.
            </p>
          </fieldset>
          <fieldset
            v-if="service"
            :disabled="!control || busy || !service.online"
          >
            <legend>Di chuyển</legend>
            <div class="simulation-motion-row">
              <label
                >Tốc độ (km/h)<input
                  v-model.number="speed"
                  type="number"
                  min="1"
                  max="100" /></label
              ><label
                >Phương tiện<select
                  v-model="vehicle"
                  :disabled="movementMode === 'configured'"
                >
                  <option value="bike">Xe máy / xe đạp</option>
                  <option value="car">Ô tô</option>
                  <option value="boat">Tàu thuyền</option>
                </select></label
              ><button
                :disabled="
                  !service.isMobile || (movementMode === 'configured' && !service.configuredRoute)
                "
                @click="motion(false)"
              >
                <Play :size="16" />{{
                  movementMode === "configured"
                    ? "Chạy theo cấu hình"
                    : "Đi tới điểm chọn"
                }}</button
              ><button
                v-if="service.isMobile && movementMode === 'configured' && service.routeGeometry"
                @click="motion(true)"
              >
                Chạy đường đã khai báo
              </button>
            </div>
            <div v-if="service.motion" class="simulation-motion-progress">
              <span
                >{{
                  service.motion.status === "running"
                    ? "Đang chạy"
                    : service.motion.status === "completed"
                      ? "Đã hết tuyến"
                      : service.motion.status === "paused"
                        ? "Đã tạm dừng"
                        : "Đã dừng"
                }}
                · {{ service.motion.progress }}%</span
              ><button
                @click="
                  motionAction(
                    service.motion.status === 'running' ? 'pause' : 'resume',
                  )
                "
              >
                <Pause
                  v-if="service.motion.status === 'running'"
                  :size="16"
                /><Play v-else :size="16" />{{
                  service.motion.status === "running" ? "Tạm dừng" : "Tiếp tục"
                }}</button
              ><button @click="motionAction('stop')">
                <Square :size="16" />Dừng
              </button>
            </div>
            <p
              v-if="service.motion?.error"
              role="alert"
              class="simulation-error"
            >
              {{ service.motion.error }}
            </p>
          </fieldset>
        </section>
      </main>
    </div>
  </section>
</template>
<style scoped>
.simulation-page {
  padding: 24px;
  max-width: 1600px;
  margin: auto;
  color: var(--text-main);
}
.simulation-header,
.simulation-list-header,
.simulation-target {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.simulation-header h1 {
  font-size: 26px;
  font-weight: 600;
  margin: 0;
}
.simulation-header p,
.simulation-target p {
  color: var(--text-muted);
  font-size: 14px;
  margin: 6px 0 0;
}
.simulation-page button,
.simulation-page input,
.simulation-page select {
  font: inherit;
}
.simulation-page button {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  border-radius: 8px;
  padding: 10px 12px;
  cursor: pointer;
  color: var(--text-main);
}
.simulation-page button:hover:not(:disabled) {
  background: var(--bg-surface-subtle);
}
.simulation-page button:focus-visible,
.simulation-page input:focus-visible,
.simulation-page select:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.simulation-page button:disabled {
  opacity: 0.5;
  cursor: default;
}
.simulation-page .simulation-primary {
  background: var(--color-primary);
  color: white;
  border-color: var(--color-primary);
}
.simulation-page .simulation-primary:hover:not(:disabled) {
  background: var(--color-primary);
}
.simulation-session {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  margin: 20px 0;
}
.simulation-session > span:first-child {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-muted);
}
.simulation-session > span.is-active {
  background: var(--color-primary);
}
.simulation-session-detail {
  margin-left: auto;
  color: var(--text-muted);
}
.simulation-workspace {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.simulation-roster {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 16px;
  max-height: calc(100vh - 230px);
  overflow: auto;
}
.simulation-list-header h2,
.simulation-target h2,
.simulation-empty h2 {
  font-size: 18px;
  font-weight: 600;
  margin: 0;
}
.simulation-list-header > button {
  border: 0;
  padding: 8px;
}
.simulation-search {
  display: block;
  margin: 14px 0;
}
.simulation-search span,
.simulation-coordinate-row label,
.simulation-motion-row label {
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 13px;
}
.simulation-page input,
.simulation-page select {
  display: block;
  background: var(--bg-surface);
  color: var(--text-main);
  width: 100%;
  border: 1px solid var(--border-subtle);
  border-radius: 7px;
  padding: 10px;
  min-width: 0;
}
.simulation-search input {
  margin-top: 8px;
}
.simulation-person {
  margin-top: 12px;
  padding: 4px;
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  background: var(--bg-app, var(--bg-surface-subtle));
  overflow: hidden;
}
.simulation-person.has-selection {
  border-color: var(--color-primary);
}
.simulation-person .simulation-account {
  background: var(--bg-surface-subtle);
}
.simulation-person > button {
  width: 100%;
  border: 0;
  justify-content: flex-start;
  text-align: left;
  gap: 10px;
  padding: 11px 8px;
}
.simulation-person > button > span {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 4px;
}
.simulation-person strong {
  font-size: 13px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.simulation-person small {
  font-size: 12px;
  color: var(--text-muted);
}
.simulation-person .simulation-service {
  padding-left: 25px;
  border-top: 1px solid var(--border-subtle);
  border-radius: 0;
  background: var(--bg-surface);
}
.simulation-person .is-selected {
  background: var(--bg-surface-subtle);
  font-weight: 600;
  box-shadow: inset 3px 0 var(--color-primary);
}
.simulation-mode-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.simulation-mode-options label {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  cursor: pointer;
}
.simulation-mode-options label.is-active {
  border-color: var(--color-primary);
  background: var(--bg-surface-subtle);
}
.simulation-mode-options input {
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
  margin-top: 3px;
  accent-color: var(--color-primary);
}
.simulation-mode-options span {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.simulation-mode-options strong {
  font-size: 13px;
  font-weight: 600;
}
.simulation-mode-options small {
  font-size: 12px;
  color: var(--text-muted);
}
.simulation-configured-points {
  margin-top: 12px;
  font-size: 13px;
}
.simulation-configured-points summary {
  cursor: pointer;
}
.simulation-configured-points ol {
  margin-top: 10px;
  padding-left: 25px;
  max-height: 160px;
  overflow-y: auto;
  font-variant-numeric: tabular-nums;
}
.simulation-configured-points li {
  padding: 4px 0;
}
@media (max-width: 760px) {
  .simulation-mode-options {
    grid-template-columns: 1fr;
  }
}
.simulation-stage {
  min-width: 0;
}
.simulation-map {
  height: 360px;
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  overflow: hidden;
}
.simulation-controls,
.simulation-empty {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  margin-top: 16px;
  padding: 20px;
}
.simulation-empty p {
  font-size: 14px;
  color: var(--text-muted);
  margin: 10px 0 0;
}
.simulation-target a {
  font-size: 13px;
  color: var(--color-primary);
  white-space: nowrap;
}
.simulation-controls fieldset {
  border: 0;
  border-top: 1px solid var(--border-subtle);
  margin: 18px 0 0;
  padding: 14px 0 0;
  min-width: 0;
}
.simulation-controls legend {
  font-size: 14px;
  font-weight: 500;
  padding-right: 10px;
}
.simulation-status-actions,
.simulation-coordinate-row,
.simulation-motion-row,
.simulation-motion-progress {
  display: flex;
  align-items: end;
  gap: 10px;
  flex-wrap: wrap;
}
.simulation-status-actions button[aria-pressed="true"] {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.simulation-coordinate-row label {
  flex: 1;
  min-width: 110px;
  max-width: 200px;
}
.simulation-motion-row label {
  min-width: 110px;
  max-width: 190px;
}
.simulation-motion-progress {
  margin-top: 14px;
  align-items: center;
  font-size: 13px;
}
.simulation-help,
.simulation-muted {
  font-size: 13px;
  color: var(--text-muted);
  margin-top: 10px;
}
.simulation-location-status {
  font-size: 13px;
  margin: 10px 0 0;
  padding: 10px 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-surface);
  color: var(--text-main);
}
.simulation-error {
  font-size: 14px;
  color: var(--color-error, #a4262c);
  margin: 12px 0;
}
.simulation-notice,
.simulation-message {
  font-size: 14px;
  color: var(--text-main);
  margin: 12px 0;
}
@media (max-width: 1100px) {
  .simulation-workspace {
    grid-template-columns: 250px minmax(0, 1fr);
  }
  .simulation-coordinate-row label {
    max-width: none;
  }
}
@media (max-width: 760px) {
  .simulation-page {
    padding: 16px;
  }
  .simulation-header {
    align-items: start;
    flex-direction: column;
  }
  .simulation-header h1 {
    font-size: 24px;
  }
  .simulation-session {
    flex-wrap: wrap;
  }
  .simulation-session-detail {
    margin-left: 0;
    width: 100%;
  }
  .simulation-workspace {
    grid-template-columns: 1fr;
  }
  .simulation-roster {
    max-height: 280px;
  }
  .simulation-map {
    height: 300px;
  }
  .simulation-controls {
    padding: 16px;
  }
  .simulation-target {
    align-items: start;
  }
  .simulation-target p {
    font-size: 13px;
  }
  .simulation-coordinate-row {
    align-items: stretch;
  }
  .simulation-coordinate-row button {
    flex: 1;
  }
  .simulation-motion-row label {
    flex: 1;
    max-width: none;
  }
  .simulation-status-actions button {
    flex: 1;
    min-width: 130px;
  }
  .simulation-motion-row > button {
    width: 100%;
  }
}
.simulation-mobile-picker {
  display: none !important;
}
.simulation-target a {
  text-decoration: underline;
  color: var(--text-main);
}
.simulation-status-actions button[aria-pressed="true"] {
  color: var(--text-main);
  font-weight: 600;
}
@media (max-width: 760px) {
  .simulation-page .simulation-mobile-picker {
    display: flex !important;
    margin-bottom: 12px;
    width: 100%;
  }
  .simulation-roster.mobile-collapsed {
    display: none;
  }
  .simulation-map {
    height: 180px;
  }
}
</style>
