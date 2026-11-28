import { defineStore } from "pinia";
import { computed, onScopeDispose, ref, watch } from "vue";
import { adminApi, ApiError } from "../services/api";
import { useAdminAuthStore } from "./auth";

export type SimulationPoint = { lat: number; lng: number };
export type ConfiguredRoute = {
  waypoints: SimulationPoint[];
  vehicle: "bike" | "car" | "boat";
};
export type SimulationPerson = {
  id: string;
  name: string;
  role: string;
  status: string;
  lat?: number;
  lng?: number;
  locationSource?: string;
};
export type SimulationService = SimulationPoint & {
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
    route: SimulationPoint[];
    error?: string;
  };
};
export type SimulationStateDto = {
  available: boolean;
  active: boolean;
  adminId: string | null;
  expiresAt: number | null;
  users: SimulationPerson[];
  services: SimulationService[];
  accountPoints: Record<string, SimulationPoint>;
  servicePoints: Record<string, SimulationPoint>;
  configuredRoutesError?: string | null;
  positionRetryAfterMs?: number;
};

const HEARTBEAT_INTERVAL_MS = 15_000;

/**
 * Pinia store giữ phiên giả lập Admin sống liên tục khi chuyển trang trong dashboard.
 * Chỉ dừng giả lập khi Admin bấm Dừng hoặc Đăng xuất (hoặc phiên đăng nhập hết hạn).
 */
export const useAdminSimulationStore = defineStore("adminSimulation", () => {
  const auth = useAdminAuthStore();

  const state = ref<SimulationStateDto>();
  const loading = ref(true);
  const busy = ref(false);
  const error = ref("");
  const notice = ref("");
  const search = ref("");
  const pickerOpen = ref(true);
  const selected = ref("");
  const lat = ref("");
  const lng = ref("");
  const speed = ref(12);
  const vehicle = ref("bike");
  const movementMode = ref<"configured" | "manual">("configured");
  const positionAvailableAt = ref(0);
  const pendingPosition = ref<{ key: string; point: SimulationPoint }>();

  let polling = false;
  let lastLoadError = "";
  let stateVersion = 0;
  let activeOwnerId = auth.user?.id ?? "";
  let heartTimer: ReturnType<typeof setInterval> | undefined;

  const control = computed(
    () =>
      Boolean(auth.isAuthenticated && auth.isAdmin) &&
      state.value?.active === true &&
      state.value.adminId === auth.user?.id,
  );

  const activeMotionCount = computed(
    () =>
      state.value?.services.filter((s) => s.motion?.status === "running")
        .length ?? 0,
  );

  function stopHeartbeat() {
    if (heartTimer !== undefined) {
      clearInterval(heartTimer);
      heartTimer = undefined;
    }
  }

  function startHeartbeat() {
    if (heartTimer !== undefined) return;
    heartTimer = setInterval(() => {
      if (!control.value) {
        stopHeartbeat();
        return;
      }
      void adminApi.post("/simulation/heartbeat", {}).catch(() => {
        error.value = "Phiên điều khiển đã gián đoạn";
        void load();
      });
    }, HEARTBEAT_INTERVAL_MS);
  }

  watch(
    control,
    (active) => {
      if (active) startHeartbeat();
      else stopHeartbeat();
    },
    { immediate: true, flush: "sync" },
  );

  onScopeDispose(() => {
    stopHeartbeat();
  });

  function clearLocalState() {
    stopHeartbeat();
    stateVersion++;
    lastLoadError = "";
    state.value = undefined;
    loading.value = true;
    busy.value = false;
    error.value = "";
    notice.value = "";
    search.value = "";
    pickerOpen.value = true;
    selected.value = "";
    lat.value = "";
    lng.value = "";
    speed.value = 12;
    vehicle.value = "bike";
    movementMode.value = "configured";
    positionAvailableAt.value = 0;
    pendingPosition.value = undefined;
  }

  watch(
    () => [auth.isAuthenticated, auth.isAdmin, auth.user?.id ?? ""] as const,
    ([authenticated, isAdmin, userId]) => {
      if (!authenticated || !isAdmin) {
        activeOwnerId = "";
        clearLocalState();
        return;
      }
      if (activeOwnerId && activeOwnerId !== userId) {
        clearLocalState();
      }
      activeOwnerId = userId;
    },
    { flush: "sync" },
  );

  function adoptState(data: SimulationStateDto) {
    state.value = data;
    const currentNow = Date.now();
    positionAvailableAt.value = data.active
      ? Math.max(
          positionAvailableAt.value,
          currentNow + (data.positionRetryAfterMs ?? 0),
        )
      : 0;
  }

  async function load() {
    if (!auth.isAuthenticated || !auth.isAdmin) return;
    if (polling || busy.value) return;
    polling = true;
    const version = stateVersion;
    const ownerAtStart = auth.user?.id ?? "";
    try {
      const data = await adminApi.get<SimulationStateDto>("/simulation");
      if (
        version === stateVersion &&
        !busy.value &&
        auth.isAuthenticated &&
        auth.isAdmin &&
        (auth.user?.id ?? "") === ownerAtStart
      ) {
        if (error.value === lastLoadError) error.value = "";
        lastLoadError = "";
        if (state.value?.active && !data.active) {
          notice.value =
            "Phiên giả lập đã dừng; đang dùng nguồn vị trí thật";
        }
        adoptState(data);
      }
    } catch (e) {
      if (
        version === stateVersion &&
        !busy.value &&
        auth.isAuthenticated &&
        auth.isAdmin
      ) {
        error.value =
          e instanceof Error ? e.message : "Chưa tải được bộ giả lập";
        lastLoadError = error.value;
      }
    } finally {
      loading.value = false;
      polling = false;
    }
  }

  function syncStatus() {
    if (!auth.isAuthenticated || !auth.isAdmin) return Promise.resolve();
    return load();
  }

  async function command(
    path: string,
    body?: unknown,
    message = "Đã cập nhật",
  ) {
    if (busy.value) return false;
    busy.value = true;
    stateVersion++;
    const version = stateVersion;
    error.value = "";
    notice.value = "";
    try {
      const result = await adminApi.post<SimulationStateDto>(
        "/simulation/" + path,
        body,
      );
      if (version === stateVersion) {
        adoptState(result);
        notice.value = message;
      }
      return true;
    } catch (e) {
      if (
        e instanceof ApiError &&
        e.statusCode === 429 &&
        typeof e.raw === "object" &&
        e.raw !== null
      ) {
        const retry = Number(
          (e.raw as { retryAfterMs?: unknown }).retryAfterMs,
        );
        if (Number.isFinite(retry)) {
          positionAvailableAt.value = Date.now() + Math.max(0, retry);
        }
      }
      if (version === stateVersion) {
        error.value =
          e instanceof Error ? e.message : "Thao tác chưa hoàn tất";
      }
      return false;
    } finally {
      busy.value = false;
    }
  }

  function stopSimulation() {
    return command("stop", {}, "Đã dừng giả lập, trả về vị trí thật");
  }

  async function stopForLogout() {
    const shouldStop = control.value;
    stopHeartbeat();
    stateVersion++;
    if (shouldStop) {
      await adminApi.post("/simulation/stop", {}).catch(() => {});
    }
    clearLocalState();
  }

  return {
    state,
    loading,
    busy,
    error,
    notice,
    search,
    pickerOpen,
    selected,
    lat,
    lng,
    speed,
    vehicle,
    movementMode,
    positionAvailableAt,
    pendingPosition,
    control,
    activeMotionCount,
    adoptState,
    clearLocalState,
    load,
    syncStatus,
    command,
    stopSimulation,
    stopForLogout,
  };
});
