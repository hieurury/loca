<script setup lang="ts">
import ConnectionFeedback from "./ConnectionFeedback.vue";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  MessageCircle,
} from "lucide-vue-next";
import ConnectionChatRoom from "./ConnectionChatRoom.vue";
import { useAuthStore } from "../../store/auth";
import { localConnections as client } from "../../services/local-connections";
import { ApiError } from "../../services/api";
import { localRequestStatus, type HubRequest } from "../../utils/request-hub";
import RequestCountdown from "./RequestCountdown.vue";
import { responseDuration, responseSeconds } from "../../utils/delivery-presentation";
import MenuDishList from "./MenuDishList.vue";
import FieldHelp from "./FieldHelp.vue";
import DeliveryReasonDialog from "./DeliveryReasonDialog.vue";
import ActionModal from "./ActionModal.vue";
import {
  menuDishes,
  requestDishes,
  type MenuDish,
} from "../../utils/menu-display";
import {
  serviceApiService,
  type NearbyServiceItem,
} from "../../services/service.service";
import {
  buildLinkedDeliveryPrefill,
  type LinkedDeliveryPrefill,
} from "../../utils/linked-delivery";
import {
  connectionTitle,
  localDate,
  type LocalConnection,
  type AvailableConnectionService,
  type ConnectionEvent,
} from "../../../../../packages/connections/src/model";
import { toastError } from "../../utils/toast";
import { toFallbackMapService, type ConnectionMapFocus } from "../../utils/connection-map-focus";
const responseSecondsLimit = ref(300);
const panelBody = ref<HTMLElement | null>(null);
const props = defineProps<{ now: number }>();
const emit = defineEmits<{
  (e: "panel-state", open: boolean): void;
  (e: "hub-requests", requests: HubRequest[]): void;
  (e: "hub-focus", status: string): void;
  (e: "hub-list"): void;
  (e: "back"): void;
  (e: "request-delivery", payload: LinkedDeliveryPrefill): void;
  (e: "map-focus", value: ConnectionMapFocus | null): void;
}>();
const auth = useAuthStore(),
  route = useRoute(),
  router = useRouter();
const opened = ref(false),
  busy = ref(false),
  error = ref(""),
  showValidation = ref(false);
watch(error, (msg) => {
  if (msg) toastError(msg);
});
const services = ref<AvailableConnectionService[]>([]),
  sessions = ref<LocalConnection[]>([]),
  selected = ref<LocalConnection | null>(null),
  events = ref<ConnectionEvent[]>([]);
const serviceMeta = ref<
  Record<
    string,
    {
      name?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
    }
  >
>({});
const draft = ref<NearbyServiceItem | null>(null),
  quantities = ref<Record<number, number>>({}),
  readyAt = ref(""),
  note = ref("");
const settings = ref(false);
const step = ref<"menu" | "review">("menu");
const reasonAction = ref<"reject" | "cancel" | null>(null);
const cancelConfirmation = ref(false);
watch(
  [
    opened,
    () => selected.value?.id,
    () => selected.value?.status,
    () => selected.value?.version,
    () => auth.user?.id,
  ],
  () => {
    cancelConfirmation.value = false;
  },
);
watch([() => selected.value?.id, () => selected.value && localRequestStatus(selected.value)], ([, status]) => {
  if (!status) return;
  reasonAction.value = null;
  emit("hub-focus", status);
});
function serviceNameFor(s?: LocalConnection | null) {
  if (!s) return "";
  const fromCatalog = services.value.find((v) => v.id === s.serviceId)?.name;
  const fromMeta = s.serviceId ? serviceMeta.value[s.serviceId]?.name : undefined;
  const fromDetails =
    typeof s.details?.serviceName === "string" ? s.details.serviceName.trim() : "";
  return fromCatalog || fromMeta || fromDetails || "Yêu cầu đặt món";
}
const missingMetaInFlight = new Set<string>();
function hydrateMissingServiceNames(list: LocalConnection[]) {
  const generation = epoch;
  for (const s of list) {
    const id = s.serviceId;
    if (
      !id ||
      services.value.some((v) => v.id === id) ||
      serviceMeta.value[id]?.name ||
      missingMetaInFlight.has(id)
    ) {
      continue;
    }
    missingMetaInFlight.add(id);
    void serviceApiService
      .getServiceById(id)
      .then((svc) => {
        if (generation !== epoch) return;
        serviceMeta.value = {
          ...serviceMeta.value,
          [id]: {
            name: svc.name,
            address: svc.address,
            latitude: svc.latitude,
            longitude: svc.longitude,
          },
        };
      })
      .catch(() => {
        /* Fallback title remains readable if service metadata is unavailable. */
      })
      .finally(() => {
        missingMetaInFlight.delete(id);
      });
  }
}
watch([sessions, services, serviceMeta], () => {
  emit("hub-requests", sessions.value.map(s => ({
    id: s.id,
    kind: "food",
    customerId: s.customerId,
    providerOwned: s.providerId === auth.user?.id,
    status: localRequestStatus(s),
    autoCompleted: s.details.completionMethod === "AUTO",
    title: serviceNameFor(s),
    summary: connectionTitle(s),
    createdAt: Date.parse(s.createdAt),
    expiresAt: s.expiresAt,
  })));
}, { immediate: true, deep: true });
async function openHubRequest(id: string) {
  const session = sessions.value.find(s => s.id === id);
  if (!session) return;
  settings.value = false;
  const detail = choose(session);
  open();
  await detail;
}
const profileMenus = ref<Record<string, MenuDish[]>>({});
const menuLoading = ref(false);
const chatOpen = ref(false);
const chatDraft = ref("");
const preorderChatMessages = computed(() =>
  events.value.filter((e) => e.type === "message"),
);
const preorderCanChat = computed(
  () => Boolean(selected.value && selected.value.status === "ACCEPTED"),
);
const preorderChatPeer = computed(() =>
  provider.value
    ? "Khách hàng"
    : selected.value
      ? serviceName(selected.value.serviceId)
      : "Cửa hàng",
);
watch(
  () => [selected.value?.id, selected.value?.status],
  () => {
    if (!preorderCanChat.value) {
      chatOpen.value = false;
      chatDraft.value = "";
    }
  },
);
async function sendPreorderMessage(text: string) {
  if (!preorderCanChat.value || busy.value) return;
  chatDraft.value = "";
  await act("message", { text });
}
const displayStatus = (s: string) =>
  ({
    PENDING: "Chờ xác nhận",
    ACCEPTED: "Đang chuẩn bị",
    READY: "Đã làm xong",
    REJECTED: "Đã từ chối",
    CANCELLED: "Đã hủy",
  })[s] || s;
const selectedDishes = computed(() =>
  requestDishes(
    selected.value?.details.items || [],
    profileMenus.value[selected.value?.serviceId || ""] || [],
  ),
);
const formatTerminationTime = (value?: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};
const terminationBanner = computed(() => {
  const conn = selected.value;
  if (!conn) return null;
  const expired = Boolean(conn.expiredAt) || conn.status === "EXPIRED";
  if (!expired && conn.status !== "REJECTED" && conn.status !== "CANCELLED") {
    return null;
  }
  const ev = [...events.value]
    .reverse()
    .find((e) => e.type === "reject" || e.type === "cancel");
  const details = (conn.details ?? {}) as Record<string, any>;
  const data = ((ev?.data ?? {}) as Record<string, any>);
  const rawReason = String(
    conn.cancellationReason ||
      details.cancellationReason ||
      details.rejectionReason ||
      data.reason ||
      "",
  ).trim();
  const timeText = formatTerminationTime(
    ev?.createdAt || conn.expiredAt || conn.updatedAt,
  );
  if (expired) {
    return {
      tone: "warning" as const,
      title: "Yêu cầu đã hết hạn",
      actor: "Hệ thống (quá thời hạn)",
      stage: "Hết hạn tự động",
      time: timeText,
      reason: rawReason || "Quá thời gian phản hồi hoặc hoàn tất theo quy định.",
    };
  }
  if (conn.status === "REJECTED") {
    const rejActorId = String(
      details.rejectedBy || data.rejectedBy || ev?.actorId || conn.providerId || "",
    );
    const isMe =
      provider.value || (Boolean(rejActorId) && rejActorId === auth.user?.id);
    return {
      tone: "danger" as const,
      title: "Yêu cầu bị từ chối",
      actor: isMe ? "Bạn (Cơ sở cung cấp)" : "Cơ sở cung cấp",
      stage: "Từ chối trước khi nhận đơn",
      time: timeText,
      reason: rawReason || "Cơ sở cung cấp không thể tiếp nhận yêu cầu này.",
    };
  }
  const afterConn =
    typeof details.cancelledAfterConnection === "boolean"
      ? details.cancelledAfterConnection
      : typeof data.afterConnection === "boolean"
        ? data.afterConnection
        : events.value.some((e) => e.type === "accept" || e.type === "ready");
  const actorId = String(
    details.cancelledBy || data.cancelledBy || ev?.actorId || "",
  );
  const byProvider =
    actorId === "provider" ||
    actorId === "owner" ||
    (Boolean(conn.providerId) && actorId === conn.providerId);
  const isMe =
    (Boolean(actorId) && actorId === auth.user?.id) ||
    (byProvider ? provider.value : !actorId && conn.customerId === auth.user?.id);
  return {
    tone: "danger" as const,
    title: "Yêu cầu đã hủy",
    actor: byProvider
      ? isMe
        ? "Bạn (Cơ sở cung cấp)"
        : "Cơ sở cung cấp"
      : isMe
        ? "Bạn (Khách hàng)"
        : "Khách hàng",
    stage: afterConn ? "Hủy sau khi quán đã nhận" : "Hủy trước khi quán nhận",
    time: timeText,
    reason:
      rawReason ||
      (afterConn
        ? "Hủy sau khi hai bên đã kết nối"
        : "Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)"),
  };
});
const own = computed(() =>
  services.value.filter(
    (s) => s.ownerId === auth.user?.id && s.modules.includes("order_food"),
  ),
);
const provider = computed(() => selected.value?.providerId === auth.user?.id);
const secondsLeft = computed(() => {
  const request = selected.value;
  return request?.status === "PENDING" && request.expiresAt
    ? responseSeconds(request.createdAt, request.expiresAt, props.now)
    : null;
});
watch(secondsLeft, seconds => {
  if (seconds === 0) {
    reasonAction.value = null;
    cancelConfirmation.value = false;
  }
});
function back() {
  if (busy.value) return;
  if (draft.value && step.value === "review") {
    step.value = "menu";
    return;
  }
  emit("back");
}
const menu = computed(() => menuDishes(draft.value?.connectionDetails?.menu));
const items = computed(() =>
  menu.value.flatMap((m, i) =>
    quantities.value[i]
      ? [{ name: m.name, quantity: quantities.value[i]! }]
      : [],
  ),
);
const totalQuantity = computed(() =>
  items.value.reduce((sum, i) => sum + i.quantity, 0),
);
const reviewDishes = computed(() => requestDishes(items.value, menu.value));
const minReadyAt = computed(() => {
  const base = props.now || Date.now();
  return new Date(base - new Date(base).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
});
const isReadyAtPast = computed(() => {
  const parsed = Date.parse(readyAt.value);
  return Number.isFinite(parsed) && parsed < (props.now || Date.now()) - 60_000;
});
const valid = computed(
  () =>
    items.value.length > 0 &&
    items.value.every(
      (i) => i.name.trim() && Number.isInteger(i.quantity) && i.quantity > 0,
    ) &&
    Number.isFinite(Date.parse(readyAt.value)) &&
    !isReadyAtPast.value,
);
watch(
  () => [step.value, selected.value?.id, draft.value?.id],
  async () => {
    await nextTick();
    if (panelBody.value) panelBody.value.scrollTop = 0;
  },
);
const keys = new Map<string, string>();
let epoch = 0,
  syncing: Promise<void> | null = null,
  timer: ReturnType<typeof setInterval> | undefined;
function text(e: unknown) {
  return e instanceof Error
    ? e.message
    : "Chưa kết nối được. Vui lòng thử lại.";
}
async function sync() {
  if (syncing) return syncing;
  syncing = load();
  try {
    await syncing;
  } finally {
    syncing = null;
  }
}
async function load() {
  if (!auth.isAuthenticated) return;
  const actor = auth.user?.id,
    generation = epoch;
  try {
    const [list, catalog] = await Promise.all([
      client.mine(),
      client.services(),
    ]);
    if (generation !== epoch || actor !== auth.user?.id) return;
    sessions.value = list.sessions.filter((s) => s.kind === "PREORDER");
    services.value = catalog.services;
    hydrateMissingServiceNames(sessions.value);
    responseSecondsLimit.value = catalog.policies?.order_food.responseSeconds ?? 300;
    if (selected.value) {
      const id = selected.value.id;
      const detail = await client.detail(id);
      if (generation === epoch && selected.value?.id === id) {
        selected.value = detail.session;
        events.value = detail.events;
      }
    }
  } catch (e) {
    if (generation === epoch && opened.value) error.value = text(e);
  }
}
async function choose(s: LocalConnection) {
  if (route.query.preorder !== s.id)
    void router.replace({ query: { ...route.query, preorder: s.id } });
  selected.value = s;
  draft.value = null;
  reasonAction.value = null;
  error.value = "";
  const generation = epoch;
  menuLoading.value = true;
  if (s.serviceId && (!profileMenus.value[s.serviceId] || !serviceMeta.value[s.serviceId])) {
    try {
      const service = await serviceApiService.getServiceById(s.serviceId);
      if (generation === epoch) {
        profileMenus.value[s.serviceId] = menuDishes(
          service.connectionDetails?.menu,
        );
        serviceMeta.value[s.serviceId] = {
          name: service.name,
          address: service.address,
          latitude: service.latitude,
          longitude: service.longitude,
        };
      }
    } catch {
      /* Request snapshot remains readable if the published menu is unavailable. */
    }
  }
  menuLoading.value = false;
  try {
    const d = await client.detail(s.id);
    if (generation === epoch && selected.value?.id === s.id) {
      selected.value = d.session;
      events.value = d.events;
    }
  } catch (e) {
    error.value = text(e);
  }
}
function open() {
  opened.value = true;
  emit("panel-state", true);
  void sync();
}
function openSettings() {
  selected.value = null;
  draft.value = null;
  error.value = "";
  settings.value = true;
  open();
}
function close(clearLink = true) {
  opened.value = false;
  selected.value = null;
  events.value = [];
  emit("panel-state", false);
  if (clearLink && route.query.preorder)
    void router.replace({ query: { ...route.query, preorder: undefined } });
}
async function start(service: NearbyServiceItem) {
  settings.value = false;
  draft.value = service;
  selected.value = null;
  quantities.value = {};
  step.value = "menu";
  note.value = "";
  error.value = "";
  showValidation.value = false;
  readyAt.value = new Date(
    Date.now() + 1800000 - new Date().getTimezoneOffset() * 60000,
  )
    .toISOString()
    .slice(0, 16);
  open();
}
async function execute(body: Record<string, unknown>) {
  if (busy.value) return false;
  const generation = epoch,
    payload = JSON.stringify(body);
  if (!keys.has(payload)) keys.set(payload, crypto.randomUUID());
  busy.value = true;
  error.value = "";
  try {
    const saved = (await client.command(
      body,
      keys.get(payload)!,
    )) as LocalConnection;
    if (generation !== epoch) return false;
    keys.delete(payload);
    if (saved?.kind === "PREORDER" && saved.id) {
      selected.value = saved;
      if (body.type === "createPreorder") {
        draft.value = null;
        void router.replace({ query: { ...route.query, preorder: saved.id } });
      }
    }
    if (syncing) await syncing;
    await sync();
    return true;
  } catch (e) {
    if (generation === epoch) {
      const serverMsg = e instanceof ApiError ? e.message?.trim() : "";
      error.value =
        e instanceof ApiError && e.statusCode === 409
          ? serverMsg ||
            "Phiên vừa được cập nhật. Hãy xem thông tin mới và thử lại."
          : text(e);
      if (e instanceof ApiError && e.statusCode === 409) await sync();
    }
    return false;
  } finally {
    if (generation === epoch) busy.value = false;
  }
}
async function create() {
  if (!draft.value) return;
  showValidation.value = true;
  if (!Number.isFinite(Date.parse(readyAt.value))) {
    error.value = "Vui lòng chọn thời gian mong muốn nhận hợp lệ.";
    return;
  }
  if (isReadyAtPast.value) {
    error.value = "Thời gian mong muốn nhận phải từ hiện tại trở đi.";
    return;
  }
  if (!valid.value) {
    error.value = "Vui lòng chọn ít nhất một món hợp lệ để đặt trước.";
    return;
  }
  const result = await execute({
    type: "createPreorder",
    serviceId: draft.value.id,
    items: items.value.map((i) => ({
      name: i.name.trim(),
      quantity: i.quantity,
    })),
    readyAt: new Date(readyAt.value).toISOString(),
    ...(note.value.trim() ? { note: note.value.trim() } : {}),
  });
  if (result && selected.value) await choose(selected.value);
}
async function requestDeliveryForSelected() {
  const session = selected.value;
  if (!session || session.kind !== "PREORDER" || busy.value) return;
  let meta = session.serviceId ? serviceMeta.value[session.serviceId] : undefined;
  if (!meta && session.serviceId) {
    try {
      const fetched = await serviceApiService.getServiceById(session.serviceId);
      meta = {
        name: fetched.name,
        address: fetched.address,
        latitude: fetched.latitude,
        longitude: fetched.longitude,
      };
      serviceMeta.value[session.serviceId] = meta;
    } catch {
      /* Fallback to local catalog service name if full detail is temporarily unavailable. */
    }
  }
  const catalogMatch = services.value.find((svc) => svc.id === session.serviceId);
  emit(
    "request-delivery",
    buildLinkedDeliveryPrefill({
      preorderId: session.id,
      serviceName: meta?.name || catalogMatch?.name || null,
      serviceAddress: meta?.address || null,
      latitude: meta?.latitude ?? catalogMatch?.latitude ?? null,
      longitude: meta?.longitude ?? catalogMatch?.longitude ?? null,
      items: Array.isArray(session.details?.items)
        ? (session.details.items as Array<{ name?: string; quantity?: number }>)
        : [],
    }),
  );
}
async function act(type: string, extra: Record<string, unknown> = {}) {
  if (!selected.value || secondsLeft.value === 0) return false;
  return execute({
    type,
    sessionId: selected.value.id,
    expectedVersion: selected.value.version,
    ...extra,
  });
}
async function submitReason(reason: string) {
  if (reasonAction.value && await act(reasonAction.value, { reason })) {
    reasonAction.value = null;
  }
}
function openReason(action: "reject" | "cancel") {
  error.value = "";
  reasonAction.value = action;
}
function requestCancellation() {
  if (!selected.value || busy.value) return;
  if (
    selected.value.customerId === auth.user?.id &&
    selected.value.status === "PENDING"
  ) {
    reasonAction.value = null;
    cancelConfirmation.value = true;
  } else {
    openReason("cancel");
  }
}
async function confirmPendingCancellation() {
  if (
    !cancelConfirmation.value ||
    selected.value?.status !== "PENDING" ||
    selected.value.customerId !== auth.user?.id
  ) return;
  cancelConfirmation.value = false;
  await act("cancel");
}
async function configure(s: AvailableConnectionService) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await client.module(
      s.id,
      "order_food",
      !s.enabledModules.includes("order_food"),
      crypto.randomUUID(),
    );
    await sync();
  } catch (e) {
    error.value = text(e);
  } finally {
    busy.value = false;
  }
}
async function fromRoute() {
  const id = route.query.preorder;
  if (typeof id !== "string" || !auth.isAuthenticated ||
      (opened.value && selected.value?.id === id)) return;
  if (id === "1") {
    emit("hub-list");
    return;
  }
  await sync();
  if (route.query.preorder === id) await openHubRequest(id);
}
watch(() => route.query.preorder, fromRoute);
watch(
  () => auth.user?.id,
  () => {
    epoch++;
    sessions.value = [];
    services.value = [];
    selected.value = null;
    draft.value = null;
    events.value = [];
    profileMenus.value = {};
    serviceMeta.value = {};
    keys.clear();
    busy.value = false;
    error.value = "";
    close(!auth.isAuthenticated);
    void sync().then(fromRoute);
  },
);
function poll() {
  if (document.visibilityState === "visible" && navigator.onLine) void sync();
}
onMounted(() => {
  void sync().then(fromRoute);
  timer = setInterval(poll, 5000);
  window.addEventListener("online", poll);
});
const preorderMapFocus = computed<ConnectionMapFocus | null>(() => {
  if (!opened.value || settings.value) return null;
  if (selected.value) {
    const targetId = selected.value.serviceId || "";
    if (!targetId) return { active: true, serviceIds: [], fallbackServices: [] };
    const meta = serviceMeta.value[targetId];
    const svc = services.value.find((s) => s.id === targetId);
    const fallback = toFallbackMapService({
      id: targetId,
      name: serviceNameFor(selected.value),
      address: meta?.address,
      latitude:
        typeof meta?.latitude === "number" ? meta.latitude : svc?.latitude,
      longitude:
        typeof meta?.longitude === "number" ? meta.longitude : svc?.longitude,
      categorySlug: "an-uong",
      operatingStatus: svc?.busy ? "BUSY" : "AVAILABLE",
    });
    return {
      active: true,
      serviceIds: [targetId],
      fallbackServices: fallback ? [fallback] : [],
    };
  }
  if (draft.value) {
    return {
      active: true,
      serviceIds: [draft.value.id],
      fallbackServices: [draft.value],
    };
  }
  return null;
});
let lastPreorderMapFocusKey = "";
watch(
  preorderMapFocus,
  (focus) => {
    const key = focus
      ? JSON.stringify([
          focus.active,
          focus.serviceIds,
          (focus.fallbackServices ?? []).map((s) => [s.id, s.latitude, s.longitude]),
        ])
      : "null";
    if (key === lastPreorderMapFocusKey) return;
    lastPreorderMapFocusKey = key;
    emit("map-focus", focus);
  },
  { immediate: true },
);
onUnmounted(() => {
  lastPreorderMapFocusKey = "";
  emit("map-focus", null);
  epoch++;
  if (timer) clearInterval(timer);
  window.removeEventListener("online", poll);
});
defineExpose({ start, close, openSettings, openHubRequest, own });
</script>

<template>
  <Transition name="preorder"
    ><aside
      v-if="opened"
      class="preorder-panel"
      aria-label="Đặt trước trên bản đồ"
      @keydown.esc.stop="back()"
    >
      <header>
        <button type="button" class="icon" :disabled="busy"
          :aria-label="draft && step === 'review' ? 'Quay lại chọn món' : 'Quay lại danh sách yêu cầu'"
          @click="back">
          <ArrowLeft :size="20" aria-hidden="true" />
        </button>
        <div>
          <span v-if="draft || selected" class="eyebrow">{{
            draft?.name || serviceNameFor(selected)
          }}</span>
          <h2>
            {{
              draft
                ? step === "menu"
                  ? "Chọn món"
                  : "Kiểm tra yêu cầu"
                : selected
                  ? "Chi tiết đặt món"
                  : "Tiếp nhận đặt món"
            }}
          </h2>
        </div>
      </header>
      <p v-if="error && !reasonAction" class="error" role="alert">{{ error }}</p>
      <div ref="panelBody" class="panel-body" :class="{ 'is-chat-open': selected && chatOpen && preorderCanChat }">
        <template v-if="draft && step === 'menu'">
          <div class="section-heading">
            <h3>Thực đơn</h3>
            <FieldHelp
              label="Giá thực đơn"
              text="Giá menu là tham khảo. Cửa hàng xem yêu cầu rồi xác nhận; vị trí của bạn không được chia sẻ."
            />
          </div>
          <MenuDishList
            :dishes="menu"
            selectable
            :quantities="quantities"
            :disabled="busy"
            @quantity="(i, q) => (quantities[i] = q)"
          />
          <p v-if="!menu.length" class="empty">
            Cửa hàng chưa có thực đơn để đặt trước.
          </p>
        </template>
        <template v-else-if="draft">
          <MenuDishList :dishes="reviewDishes" />
          <p class="muted">Quán có {{ responseSecondsLimit % 60 === 0 ? responseSecondsLimit / 60 + " phút" : responseSecondsLimit + " giây" }} để phản hồi.</p>
          <form id="preorder-confirm" novalidate @submit.prevent="create">
            <label
              >Thời gian mong muốn nhận<input
                v-model="readyAt"
                type="datetime-local"
                :min="minReadyAt"
                :aria-invalid="showValidation && (!Number.isFinite(Date.parse(readyAt)) || isReadyAtPast)"
                required /></label
            ><label
              >Ghi chú cho cửa hàng<textarea
                v-model="note"
                rows="3"
                maxlength="2000"
                placeholder="Yêu cầu riêng, cách liên hệ hoặc thỏa thuận…"
              />
            </label>
          </form>
        </template>
        <template v-else-if="selected && chatOpen && preorderCanChat">
          <ConnectionChatRoom
            :peer="preorderChatPeer"
            :title="connectionTitle(selected)"
            :actor-id="auth.user?.id || ''"
            :messages="preorderChatMessages"
            :draft="chatDraft"
            :verified="preorderCanChat"
            :busy="busy"
            :refreshing="false"
            :error="error"
            @update:draft="chatDraft = $event"
            @back="chatOpen = false"
            @refresh="refresh()"
            @send="sendPreorderMessage"
          />
        </template>
        <template v-else-if="selected">
          <div class="request-summary">
            <span class="status" :class="selected.status.toLowerCase()">{{
              selected.details.completionMethod === "AUTO"
                ? "Tự động hoàn tất"
                : selected.details.receivedAt
                ? "Đã lấy món"
                : selected.expiredAt
                ? "Đã hết hạn"
                : displayStatus(selected.status)
            }}</span
            ><span class="request-code">#{{ selected.id.slice(0, 8) }}</span>
          </div>
          <button
            v-if="preorderCanChat"
            type="button"
            class="preorder-chat-btn"
            @click="chatOpen = true"
          >
            <MessageCircle :size="16" />
            <span>Mở kênh chat với {{ provider ? "khách hàng" : "cửa hàng" }}</span>
            <b v-if="preorderChatMessages.length">{{ preorderChatMessages.length }}</b>
          </button>
          <div class="receive-time">
            <span>Hẹn nhận</span
            ><strong>{{ localDate(selected.details.readyAt) }}</strong>
          </div>
          <RequestCountdown v-if="secondsLeft !== null" class="preorder-deadline"
            :seconds="secondsLeft" :duration="responseDuration(selected.createdAt, selected.expiresAt)"
            label="Thời gian quán xác nhận" />
          <MenuDishList :dishes="selectedDishes" />
          <p v-if="menuLoading" class="muted" role="status">
            Đang tải thông tin món…
          </p>
          <section v-if="selected.details.note" class="note">
            <h3>Ghi chú của khách</h3>
            <p>{{ selected.details.note }}</p>
          </section>
          <section
            v-if="terminationBanner"
            class="termination-callout"
            :class="`is-${terminationBanner.tone}`"
            aria-label="Thông tin hủy hoặc từ chối yêu cầu"
          >
            <div class="termination-head">
              <strong>{{ terminationBanner.title }}</strong>
              <span v-if="terminationBanner.time" class="termination-time">
                {{ terminationBanner.time }}
              </span>
            </div>
            <div class="termination-meta">
              <span><strong>Bên thực hiện:</strong> {{ terminationBanner.actor }}</span>
              <span><strong>Giai đoạn:</strong> {{ terminationBanner.stage }}</span>
            </div>
            <p class="termination-reason">
              <strong>Lý do:</strong> {{ terminationBanner.reason }}
            </p>
          </section>
          <div v-if="selected.status === 'READY' || selected.status === 'COMPLETED'" class="result">
            <Check :size="18" /><span>{{
              selected.details.completionMethod === "AUTO"
                ? "Đơn đặt món tự hoàn tất sau thời hạn xác nhận."
                : selected.details.receivedAt
                ? "Khách đã xác nhận lấy món."
                : provider
                ? "Món đã sẵn sàng. Đang chờ khách lấy món."
                : "Cửa hàng đã chuẩn bị xong."
            }}</span>
          </div>
          <ConnectionFeedback v-if="selected.details.receivedAt && (provider || selected.customerId === auth.user?.id)"
            :key="selected.id" :source-id="selected.id" source-kind="CONNECTION" :customer="selected.customerId === auth.user?.id" />
        </template>
        <template v-else-if="settings">
          <div v-for="s in own" :key="s.id" class="setting">
            <span>{{ s.name }}</span>
            <button type="button" role="switch" :aria-label="s.name"
              :aria-checked="s.enabledModules.includes('order_food')"
              :disabled="busy" @click="configure(s)">
              {{ s.enabledModules.includes("order_food") ? "Đang nhận" : "Đang tắt" }}
            </button>
          </div>
        </template>
      </div>
      <footer v-if="draft" class="panel-footer">
        <div class="selection-count">
          <strong>{{ totalQuantity }}</strong
          ><span>phần đã chọn</span>
        </div>
        <button
          v-if="step === 'menu'"
          class="primary"
          :disabled="!totalQuantity || busy"
          @click="step = 'review'"
        >
          Kiểm tra yêu cầu <ChevronRight :size="18" /></button
        ><button
          v-else
          class="primary"
          type="submit"
          form="preorder-confirm"
          :disabled="!totalQuantity || busy"
        >
          {{ busy ? "Đang gửi…" : "Gửi đặt trước" }}
        </button>
      </footer>
      <footer v-else-if="selected?.status === 'READY' && !selected.details.receivedAt && selected.customerId === auth.user?.id"
        class="panel-footer request-actions">
        <button type="button" class="secondary" :disabled="busy" @click="requestDeliveryForSelected">Nhờ giao hộ</button>
        <button type="button" class="primary" :disabled="busy" @click="act('confirmReceived')">Xác nhận đã lấy món</button>
      </footer>
      <footer
        v-else-if="
          selected &&
          ['PENDING', 'ACCEPTED'].includes(selected.status) && secondsLeft !== 0
        "
        class="panel-footer request-actions"
      >
        <template v-if="provider && selected.status === 'PENDING'"
          ><button
            class="danger-outline"
            :disabled="busy"
            @click="openReason('reject')"
          >
            Từ chối</button
          ><button class="primary" :disabled="busy" @click="act('accept')">
            Nhận yêu cầu
          </button></template
        ><template v-else-if="provider && selected.status === 'ACCEPTED'"
          ><button
            class="danger-outline"
            :disabled="busy"
            @click="openReason('cancel')"
          >
            Hủy</button
          ><button class="primary" :disabled="busy" @click="act('ready')">
            Đã làm xong
          </button></template
        ><button
          v-else
          class="danger-outline"
          :disabled="busy"
          @click="requestCancellation"
        >
          Hủy yêu cầu
        </button>
      </footer>
    </aside></Transition
  >
  <Teleport to="body">
    <DeliveryReasonDialog v-if="opened && reasonAction" :action="reasonAction"
      :busy="busy" :error="error" :max-length="2000" cancel-title="Hủy yêu cầu đặt món"
      @close="reasonAction = null; error = ''" @confirm="submitReason" />
    <ActionModal
      :is-open="cancelConfirmation"
      type="danger"
      title="Hủy yêu cầu đặt trước?"
      message="Cửa hàng chưa xác nhận yêu cầu này. Anh/chị có muốn hủy không?"
      confirm-text="Hủy yêu cầu"
      cancel-text="Giữ yêu cầu"
      @confirm="confirmPendingCancellation"
      @cancel="cancelConfirmation = false"
      @close="cancelConfirmation = false"
    />
  </Teleport>
</template>
<style scoped>
.preorder-panel {
  position: absolute;
  left: 16px;
  top: 144px;
  bottom: 24px;
  width: min(420px, calc(100vw - 32px));
  z-index: 46;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius-lg);
  background: var(--bg-surface);
  color: var(--text-main);
  box-shadow: var(--shadow-dropdown);
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-subtle);
}
h2 {
  font-size: 20px;
  font-weight: 600;
  line-height: 1.4;
}
h3 {
  font-size: 15px;
  font-weight: 600;
}
.eyebrow {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 3px;
  overflow-wrap: anywhere;
}
.panel-body {
  padding: 16px 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
  flex: 1;
  min-height: 0;
  font-size: 14px;
  line-height: 1.5;
}
button {
  cursor: pointer;
  min-height: 44px;
  color: inherit;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.icon {
  display: grid;
  place-items: center;
  min-width: 44px;
  flex-shrink: 0;
  background: transparent;
}
.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.help {
  color: var(--text-muted);
}
.panel-footer {
  padding: 16px 20px;
  display: flex;
  align-items: center;
  gap: 16px;
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  flex-shrink: 0;
}
.primary {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-radius: 8px;
  background: var(--color-primary);
  color: white;
  font-size: 14px;
  font-weight: 600;
  flex: 1;
}
.selection-count {
  display: flex;
  flex-direction: column;
  white-space: nowrap;
}
.selection-count strong {
  font-size: 20px;
  line-height: 1.2;
}
.selection-count span {
  font-size: 12px;
  color: var(--text-muted);
}
label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  margin: 16px 0;
}
input,
textarea {
  width: 100%;
  min-width: 0;
  min-height: 48px;
  padding: 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-app);
  color: var(--text-main);
  font: inherit;
}
textarea {
  resize: vertical;
}
.error {
  padding: 12px 20px;
  color: var(--request-danger, #b73535);
  background: var(--bg-surface-subtle);
  font-size: 13px;
}
.request-code {
  font-size: 12px;
  color: var(--text-muted);
}
.status {
  display: inline-flex;
  font-size: 12px;
  font-weight: 600;
  align-items: center;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}
.status.pending {
  color: var(--request-warning, #94600a);
  background: #94600a14;
}
.status.accepted,
.status.ready {
  color: var(--color-primary-ink);
  background: var(--color-primary-soft, #15716612);
}
.status.rejected {
  color: var(--request-danger, #b73535);
  background: #b7353510;
}
.request-summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.receive-time {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid var(--border-subtle);
  font-size: 13px;
}
.receive-time > span {
  color: var(--text-muted);
}
.receive-time strong {
  font-weight: 600;
}
.note {
  margin: 20px 0;
  padding: 14px;
  background: var(--bg-surface-subtle);
  border-radius: 8px;
}
.note h3 {
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 6px;
}
.note p {
  font-size: 14px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.danger-outline {
  padding: 12px 16px;
  border: 1px solid var(--request-danger, #b73535);
  border-radius: 8px;
  color: var(--request-danger, #b73535);
  background: transparent;
  font-weight: 600;
}
.secondary {
  padding: 12px 16px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font-weight: 600;
}
.result {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--color-primary-ink);
  font-size: 13px;
  padding: 16px 0;
}
.history-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  width: 100%;
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 16px;
}
.setting {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 0;
}
.setting button {
  white-space: nowrap;
  color: var(--color-primary-ink);
}
.muted {
  font-size: 12px;
  color: var(--text-muted);
}
button:focus-visible,
a:focus-visible {
  outline: 3px solid var(--color-primary-ink);
  outline-offset: 2px;
}
.preorder-enter-active,
.preorder-leave-active {
  transition:
    transform 0.18s ease,
    opacity 0.18s ease;
}
.preorder-enter-from,
.preorder-leave-to {
  opacity: 0;
  transform: translateX(-12px);
}
@media (max-width: 767px) {
  .preorder-panel {
    left: 8px;
    right: 8px;
    top: 128px;
    bottom: 8px;
    width: auto;
  }
  .panel-body {
    padding: 12px 16px;
  }
  .panel-footer,
  header {
    padding: 14px 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .preorder-enter-active,
  .preorder-leave-active {
    transition: none;
  }
}
:global(.dark) .preorder-panel {
  --request-danger: #f38b83;
  --request-warning: #efbf65;
}
.termination-callout {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(198, 40, 40, 0.28);
  border-left-width: 4px;
  background: rgba(198, 40, 40, 0.06);
  display: grid;
  gap: 6px;
}
.termination-callout.is-warning {
  border-color: rgba(180, 83, 9, 0.34);
  background: rgba(180, 83, 9, 0.08);
}
.termination-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
.termination-callout.is-danger .termination-head strong {
  color: var(--request-danger, #b71c1c);
}
.termination-callout.is-warning .termination-head strong {
  color: var(--request-warning, #9a3412);
}
.termination-time {
  font-size: 11px;
  color: var(--text-muted, #64748b);
}
.termination-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-size: 12px;
  color: var(--text-secondary, #475569);
}
.termination-reason {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-primary, #1e293b);
}
:global(.dark) .termination-callout {
  border-color: rgba(243, 139, 131, 0.36);
  background: rgba(243, 139, 131, 0.12);
}
:global(.dark) .termination-callout.is-warning {
  border-color: rgba(239, 191, 101, 0.36);
  background: rgba(239, 191, 101, 0.12);
}
:global(.dark) .termination-meta {
  color: #cbd5e1;
}
:global(.dark) .termination-reason {
  color: #f1f5f9;
}
.preorder-deadline { margin: 12px 0 16px; }
form :is(input, textarea, select)[aria-invalid="true"] {
  border-color: var(--request-danger, #dc2626) !important;
  box-shadow: 0 0 0 2px rgba(220, 38, 38, 0.22);
}
.preorder-chat-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  margin: 10px 0 4px;
  padding: 10px 14px;
  min-height: 44px;
  border-radius: 10px;
  border: 1.5px solid color-mix(in srgb, var(--color-primary, #0f766e) 35%, transparent);
  background: color-mix(in srgb, var(--color-primary, #0f766e) 10%, var(--bg-surface, #ffffff));
  color: var(--map-primary-text, #0f6e56);
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}
.preorder-chat-btn b {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-primary, #0f766e);
  color: #fff;
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.panel-body.is-chat-open {
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
</style>
