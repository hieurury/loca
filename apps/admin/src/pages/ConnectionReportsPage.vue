<script setup lang="ts">
import { ref, onMounted, computed, watch, onBeforeUnmount } from "vue";
import {
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  RotateCcw,
  MessageSquareText,
  Paperclip,
  Clock,
  History,
} from "lucide-vue-next";
import FeedbackMedia from "../ui/components/FeedbackMedia.vue";
import ReportSanctionSelector from "../ui/components/ReportSanctionSelector.vue";
import StatusBadge from "../ui/components/StatusBadge.vue";
import ReportContextMap, {
  type ReportMapPoint,
} from "../ui/components/ReportContextMap.vue";
import { adminApi, ApiError } from "../services/api";
import { adminService } from "../services/admin.service";
import { useAdminAuthStore } from "../store/auth";
import {
  isAppealAcceptedEntry,
  outcomeOptionLabels,
  resolveReportTarget,
  resolveResolutionMode,
  targetDisplayLabel,
} from "../utils/report-sanctions";
import {
  connectionStatus,
  connectionLabel,
  connectionTitle,
  localDate,
  outcomeLabels,
  type ConnectionReport,
  type LocalConnection,
  type ConnectionEvent,
} from "../../../../packages/connections/src/model";

type ReportRow = ConnectionReport & {
  createdAt?: string;
  reporterName?: string;
  subjectName?: string;
  serviceName?: string;
  sessionKind?: string;
  sessionStatus?: string;
  target?: string;
  reason?: string;
  reasonLabel?: string;
};

const auth = useAdminAuthStore();
const reports = ref<ReportRow[]>([]),
  selected = ref<ReportRow | null>(null);
const session = ref<LocalConnection | null>(null),
  events = ref<ConnectionEvent[]>([]),
  serviceCoords = ref<{ lat: number; lng: number; address?: string } | null>(
    null,
  );
const loading = ref(true),
  detailLoading = ref(false),
  busy = ref(false),
  available = ref(false);
const listError = ref(""),
  detailError = ref(""),
  actionError = ref(""),
  success = ref("");
const statement = ref(""),
  sanction = ref(""),
  sanctionIncomplete = ref(false),
  outcome = ref("INSUFFICIENT_EVIDENCE"),
  search = ref(""),
  scope = ref("pending"),
  kind = ref(""),
  page = ref(1),
  detailTab = ref<"case" | "connection">("case"),
  copiedId = ref("");
const updatedAt = ref(""),
  total = ref(0),
  pageSize = 20;

let filterTimer: ReturnType<typeof setTimeout> | undefined;
const drafts = new Map<string, string>();
let selectionEpoch = 0,
  loadEpoch = 0;

onBeforeUnmount(() => {
  selectionEpoch++;
  loadEpoch++;
  if (filterTimer) clearTimeout(filterTimer);
});

const actionable = (r: ReportRow) =>
  ["OPEN", "RESPONDED", "APPEALED"].includes(r.status);
const pages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));
const rows = computed(() => reports.value);
const isParty = computed(
  () =>
    !!selected.value &&
    [selected.value.reporterId, selected.value.subjectId].includes(
      auth.user?.id || "",
    ),
);
const isAppealReview = computed(
  () => selected.value?.status === "APPEALED",
);
const initialDecision = computed(
  () =>
    selected.value?.history?.find((entry) => entry.type === "decide") ?? null,
);
const resolutionMode = computed(() =>
  resolveResolutionMode(isAppealReview.value, outcome.value),
);
const outcomeOptions = computed(() =>
  outcomeOptionLabels(isAppealReview.value),
);
const selectedTarget = computed(() =>
  resolveReportTarget({
    target: selected.value?.target,
    serviceName: selected.value?.serviceName,
    subjectId: selected.value?.subjectId,
    sessionCustomerId: session.value?.customerId,
    sessionProviderId: session.value?.providerId,
    sessionServiceId: session.value?.serviceId,
  }),
);
const sanctionRequired = computed(() => {
  if (
    resolutionMode.value === "SANCTION" ||
    resolutionMode.value === "APPEAL_UPHOLD"
  ) {
    return Boolean(selected.value?.target);
  }
  if (resolutionMode.value === "APPEAL_RESTORE") {
    return Boolean(initialDecision.value?.sanction);
  }
  return false;
});
const canSubmitDecision = computed(
  () =>
    !busy.value &&
    !isParty.value &&
    statement.value.trim().length >= 10 &&
    (!sanctionRequired.value || Boolean(sanction.value.trim())) &&
    !sanctionIncomplete.value,
);
watch(resolutionMode, () => {
  sanction.value = "";
  sanctionIncomplete.value = false;
});

const targetServiceStatus = ref<string | null>(null),
  targetUserStatus = ref<string | null>(null),
  confirmRestoreAction = ref<"unsuspend" | "unlock" | null>(null),
  restoreBusy = ref(false);
let statusEpoch = 0;

const serviceStatusLabels: Record<string, string> = {
  APPROVED: "Đang hoạt động",
  PENDING: "Chờ duyệt",
  REJECTED: "Bị từ chối",
  SUSPENDED: "Đang bị đình chỉ",
};
const userStatusLabels: Record<string, string> = {
  ACTIVE: "Hoạt động",
  LOCKED: "Đang bị khóa",
  PENDING_VERIFICATION: "Chờ xác thực",
  DEACTIVATED: "Vô hiệu hóa",
};

const shortId = (id?: string) => (id ? id.slice(0, 8) : "—");

function scheduleLoad() {
  if (filterTimer) clearTimeout(filterTimer);
  filterTimer = setTimeout(() => {
    void load();
  }, 250);
}

watch([search, scope, kind], () => {
  page.value = 1;
  scheduleLoad();
});
watch(page, scheduleLoad);

function message(e: unknown) {
  return e instanceof Error ? e.message : "Không thể tải báo cáo.";
}

const reasonLabels: Record<string, string> = {
  SERVICE_QUALITY: "Chất lượng dịch vụ",
  NO_SHOW: "Không có mặt / không thực hiện",
  MISLEADING_INFORMATION: "Thông tin không đúng",
  INAPPROPRIATE_BEHAVIOR: "Ứng xử không phù hợp",
  SAFETY: "An toàn",
  PRICE_MISMATCH: "Sai lệch giá / phụ phí",
  FOOD_NOT_PREPARED: "Chưa chuẩn bị món / sai món",
  FOOD_NOT_COLLECTED: "Khách không đến lấy món",
  DELIVERY_NOT_PERFORMED: "Không thực hiện giao hàng",
  DELIVERY_REFUSED: "Từ chối nhận / giao hàng",
  TRAFFIC_VIOLATION: "Vi phạm an toàn giao thông",
  LATE: "Chậm trễ nghiêm trọng",
  OTHER: "Vấn đề khác",
};

function reportReasonText(row?: ReportRow | null) {
  if (!row) return "";
  return row.reasonLabel || (row.reason ? reasonLabels[row.reason] || row.reason : "");
}

function actorName(id: string, name?: string) {
  if (id === selected.value?.reporterId)
    return `${selected.value.reporterName || "Người báo cáo"} (Người báo cáo)`;
  if (id === selected.value?.subjectId)
    return `${selected.value.subjectName || "Bên bị báo cáo"} (Bên bị báo cáo)`;
  return name ? `${name} (Quản trị viên)` : `Quản trị viên · ${shortId(id)}`;
}

function connectionActorName(event: ConnectionEvent & { actorName?: string }) {
  const id = event.actorId;
  if (id === selected.value?.reporterId)
    return `${selected.value.reporterName || "Người báo cáo"} (Người báo cáo)`;
  if (id === selected.value?.subjectId)
    return `${selected.value.subjectName || "Bên bị báo cáo"} (Bên bị báo cáo)`;
  if (session.value && id === session.value.customerId) return "Khách hàng";
  if (session.value && id === session.value.providerId) return "Nhà cung cấp";
  const isOfferProvider = session.value?.offers?.some((o) => o.providerId === id);
  if (isOfferProvider || ["offer", "withdrawOffer"].includes(event.type)) {
    return event.actorName
      ? `${event.actorName} (Nhà cung cấp đề nghị)`
      : `Nhà cung cấp đề nghị · ${shortId(id)}`;
  }
  return event.actorName || `Người dùng · ${shortId(id)}`;
}

const eventLabels: Record<string, string> = {
  createPreorder: "Tạo đặt trước",
  createCollection: "Tạo yêu cầu lấy hộ",
  accept: "Đồng ý kết nối",
  reject: "Từ chối",
  cancel: "Hủy kết nối",
  ready: "Đã chuẩn bị xong",
  preparing: "Bắt đầu chuẩn bị",
  pickedUp: "Báo đã lấy hàng",
  delivered: "Báo đã giao hàng",
  confirmReceived: "Xác nhận nhận hàng",
  autoComplete: "Tự động hoàn tất",
  expired: "Hết hạn phản hồi",
  resolve: "Ghi nhận xử lý",
  offer: "Gửi đề nghị",
  selectOffer: "Chọn đề nghị",
  withdrawOffer: "Rút đề nghị",
  message: "Tin nhắn",
  respond: "Giải trình của bên bị báo cáo",
  decide: "Quyết định xử lý",
  appeal: "Yêu cầu kháng cáo",
  reviewAppeal: "Kết quả xem xét kháng cáo",
};

function eventStatement(event: ConnectionEvent) {
  const data = event.data as Record<string, unknown> | undefined;
  return [data?.text, data?.reason, data?.statement].find(
    (v) => typeof v === "string",
  ) as string | undefined;
}

function kindLabel(sessionKind?: string) {
  if (sessionKind === "PREORDER") return "Đặt trước";
  if (sessionKind === "COLLECTION") return "Lấy–giao hộ";
  return "Kết nối";
}

const mapPoints = computed<ReportMapPoint[]>(() => {
  const s = session.value;
  const r = selected.value;
  if (!s || !r) return [];
  const pts: ReportMapPoint[] = [];
  const findEvent = (types: string[]) =>
    events.value.find((e) => types.includes(e.type));
  const pickedEv = findEvent(["pickedUp"]);
  const deliveredEv = findEvent(["delivered"]);
  const completedEv = findEvent(["confirmReceived", "autoComplete"]);
  const cancelEv = findEvent(["cancel", "reject"]);
  const readyEv = findEvent(["ready"]);
  const reportIsOpen = actionable(r);

  if (s.details?.pickup) {
    const picked =
      !!pickedEv ||
      ["PICKED_UP", "DELIVERED", "COMPLETED"].includes(s.status);
    pts.push({
      id: "pickup",
      step: "1",
      title: "Điểm lấy hàng",
      stageLabel: "Giai đoạn 1 · Tiếp nhận & lấy hàng",
      statusText: picked
        ? "Đã báo lấy hàng"
        : cancelEv
          ? "Dừng trước khi lấy hàng"
          : reportIsOpen
            ? "Phát sinh vấn đề ở khâu lấy hàng"
            : connectionStatus[s.status] || s.status,
      tone: picked ? "done" : cancelEv || reportIsOpen ? "issue" : "active",
      lat: s.details.pickup.lat,
      lng: s.details.pickup.lng,
      timestamp: localDate(pickedEv?.at || pickedEv?.createdAt || s.createdAt),
      detail: s.details.note || undefined,
    });
  }

  if (s.details?.dropoff) {
    const done = !!completedEv || s.status === "COMPLETED";
    const delivered = !!deliveredEv || s.status === "DELIVERED";
    const dispute = s.status === "NEEDS_RESOLUTION" || reportIsOpen;
    pts.push({
      id: "dropoff",
      step: dispute && !done ? "!" : "2",
      title: "Điểm giao hàng",
      stageLabel: "Giai đoạn 2 · Giao nhận & xác nhận",
      statusText: done
        ? "Đã xác nhận nhận hàng"
        : delivered
          ? "Đã báo giao · chờ xác nhận"
          : s.status === "NEEDS_RESOLUTION"
            ? "Cần trao đổi xử lý"
            : reportIsOpen
              ? "Có báo cáo phát sinh"
              : "Chưa hoàn tất giao hàng",
      tone: done ? "done" : dispute ? "issue" : delivered ? "active" : "neutral",
      lat: s.details.dropoff.lat,
      lng: s.details.dropoff.lng,
      timestamp: localDate(
        completedEv?.at ||
          completedEv?.createdAt ||
          deliveredEv?.at ||
          deliveredEv?.createdAt ||
          s.updatedAt,
      ),
      detail: r.statement.slice(0, 120),
    });
  }

  if (
    serviceCoords.value &&
    (s.kind === "PREORDER" || !pts.length)
  ) {
    const ready = !!readyEv || s.status === "READY" || s.status === "COMPLETED";
    pts.push({
      id: "service",
      step: reportIsOpen ? "!" : "S",
      title: r.serviceName || "Vị trí dịch vụ",
      stageLabel:
        s.kind === "PREORDER"
          ? "Điểm đặt trước tại dịch vụ"
          : "Vị trí dịch vụ liên quan",
      statusText: connectionStatus[s.status] || s.status,
      tone: reportIsOpen ? "issue" : ready ? "done" : "active",
      lat: serviceCoords.value.lat,
      lng: serviceCoords.value.lng,
      timestamp: localDate(readyEv?.at || readyEv?.createdAt || s.updatedAt),
      detail: serviceCoords.value.address || r.statement.slice(0, 120),
    });
  }

  return pts;
});

async function copyId(value?: string) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    copiedId.value = value;
    setTimeout(() => {
      if (copiedId.value === value) copiedId.value = "";
    }, 1500);
  } catch {
    // Ignore clipboard failure
  }
}

function resetFilters() {
  search.value = "";
  scope.value = "pending";
  kind.value = "";
}

async function load() {
  const epoch = ++loadEpoch;
  loading.value = true;
  listError.value = "";
  try {
    const capability = await adminApi.get<{ schemaReady: boolean }>(
      "/service-connections/capabilities",
      { adminPrefix: false },
    );
    if (epoch !== loadEpoch) return;
    available.value = capability.schemaReady;
    if (!available.value) return;
    const query = new URLSearchParams({
      page: String(page.value),
      status: scope.value,
      kind: kind.value,
      search: search.value.trim(),
    });
    const result = await adminApi.get<{ reports: ReportRow[]; total: number }>(
      "/service-connections/admin/reports?" + query,
      { adminPrefix: false },
    );
    if (epoch !== loadEpoch) return;
    total.value = result.total;
    if (page.value > Math.max(1, Math.ceil(result.total / pageSize))) {
      page.value = Math.max(1, Math.ceil(result.total / pageSize));
      return;
    }
    reports.value = result.reports;
    updatedAt.value = new Date().toISOString();
    if (selected.value) {
      const fresh = reports.value.find((r) => r.id === selected.value?.id);
      if (fresh) {
        selected.value = fresh;
        void loadTargetLiveStatus(fresh, session.value?.serviceId);
      } else {
        selected.value = null;
        selectionEpoch++;
        statusEpoch++;
        targetServiceStatus.value = null;
        targetUserStatus.value = null;
        confirmRestoreAction.value = null;
      }
    }
  } catch (e) {
    if (epoch !== loadEpoch) return;
    if (e instanceof ApiError && e.statusCode === 503) available.value = false;
    listError.value = message(e);
  } finally {
    if (epoch === loadEpoch) loading.value = false;
  }
}

async function loadTargetLiveStatus(
  report: ReportRow | null,
  serviceId?: string | null,
) {
  const current = ++statusEpoch;
  targetServiceStatus.value = null;
  targetUserStatus.value = null;
  confirmRestoreAction.value = null;
  if (!report) return;
  const jobs: Promise<void>[] = [];
  if (serviceId) {
    jobs.push(
      adminApi
        .get<any>(`/services/${serviceId}`)
        .then((svc) => {
          if (current === statusEpoch) {
            targetServiceStatus.value = svc?.approvalStatus ?? null;
          }
        })
        .catch(() => {}),
    );
  }
  if (report.subjectId) {
    jobs.push(
      adminService
        .getUser(report.subjectId)
        .then((user) => {
          if (current === statusEpoch) {
            targetUserStatus.value = user?.status ?? null;
          }
        })
        .catch(() => {}),
    );
  }
  await Promise.allSettled(jobs);
}

async function executeRestoreAction(kind: "unsuspend" | "unlock") {
  if (restoreBusy.value || !selected.value) return;
  const serviceId = session.value?.serviceId;
  const subjectId = selected.value.subjectId;
  restoreBusy.value = true;
  actionError.value = "";
  success.value = "";
  try {
    if (kind === "unsuspend" && serviceId) {
      await adminService.unsuspendService(serviceId);
      targetServiceStatus.value = "APPROVED";
      confirmRestoreAction.value = null;
      success.value = "Đã gỡ đình chỉ và mở lại hoạt động dịch vụ.";
    } else if (kind === "unlock" && subjectId) {
      await adminService.unlockUser(subjectId);
      targetUserStatus.value = "ACTIVE";
      confirmRestoreAction.value = null;
      success.value = "Đã mở khóa tài khoản người dùng.";
    }
  } catch (e) {
    actionError.value = message(e);
  } finally {
    restoreBusy.value = false;
  }
}

async function selectReport(report: ReportRow) {
  if (busy.value) return;
  const epoch = ++selectionEpoch;
  selected.value = report;
  detailTab.value = "case";
  session.value = null;
  events.value = [];
  serviceCoords.value = null;
  targetServiceStatus.value = null;
  targetUserStatus.value = null;
  confirmRestoreAction.value = null;
  statement.value = "";
  sanction.value = "";
  sanctionIncomplete.value = false;
  outcome.value = "INSUFFICIENT_EVIDENCE";
  detailError.value = "";
  actionError.value = "";
  success.value = "";
  detailLoading.value = true;
  if (report.subjectId) {
    const curStatus = ++statusEpoch;
    void adminService
      .getUser(report.subjectId)
      .then((user) => {
        if (epoch === selectionEpoch && curStatus === statusEpoch) {
          targetUserStatus.value = user?.status ?? null;
        }
      })
      .catch(() => {});
  } else {
    statusEpoch++;
  }
  try {
    const detail = await adminApi.get<{
      session: LocalConnection;
      events: ConnectionEvent[];
    }>(`/service-connections/${report.sessionId}`, { adminPrefix: false });
    if (epoch !== selectionEpoch) return;
    session.value = detail.session;
    events.value = detail.events;
    if (detail.session?.serviceId) {
      try {
        const svc = await adminApi.get<any>(
          `/services/${detail.session.serviceId}`,
        );
        if (epoch !== selectionEpoch) return;
        targetServiceStatus.value = svc?.approvalStatus ?? null;
        const lat = Number(svc?.latitude ?? svc?.location?.coordinates?.[1]);
        const lng = Number(svc?.longitude ?? svc?.location?.coordinates?.[0]);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          serviceCoords.value = { lat, lng, address: svc?.address };
        }
      } catch {
        // Optional service coordinates
      }
    }
  } catch (e) {
    if (epoch === selectionEpoch) detailError.value = message(e);
  } finally {
    if (epoch === selectionEpoch) detailLoading.value = false;
  }
}

function closeDetail() {
  if (!busy.value) {
    selected.value = null;
    selectionEpoch++;
    statusEpoch++;
    targetServiceStatus.value = null;
    targetUserStatus.value = null;
    confirmRestoreAction.value = null;
  }
}

async function decide() {
  const report = selected.value;
  if (!report || !canSubmitDecision.value) return;
  busy.value = true;
  actionError.value = "";
  success.value = "";
  const body = {
    type: report.status === "APPEALED" ? "reviewAppeal" : "decide",
    expectedVersion: report.version,
    statement: statement.value.trim(),
    outcome: outcome.value,
    ...(resolutionMode.value && sanction.value.trim()
      ? { sanction: sanction.value.trim() }
      : {}),
  };
  const payload = JSON.stringify({ id: report.id, ...body });
  if (!drafts.has(payload)) drafts.set(payload, crypto.randomUUID());
  try {
    await adminApi.post(
      `/service-connections/reports/${report.id}/actions`,
      body,
      {
        adminPrefix: false,
        headers: { "idempotency-key": drafts.get(payload)! },
      },
    );
    drafts.delete(payload);
    statement.value = "";
    sanction.value = "";
    sanctionIncomplete.value = false;
    success.value = "Đã lưu kết quả xử lý báo cáo kết nối.";
    await load();
  } catch (e) {
    const conflict = e instanceof ApiError && e.statusCode === 409;
    if (conflict) await load();
    actionError.value = conflict
      ? `${message(e)} Nội dung đã được tải lại; kiểm tra phiên bản mới trước khi gửi.`
      : message(e);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="admin-page cr-page">
    <!-- CHẾ ĐỘ 1: DANH SÁCH DẠNG BẢNG -->
    <template v-if="!selected">
      <header class="admin-heading cr-heading">
        <div>
          <h1>Báo cáo kết nối</h1>
          <p>
            Đối chiếu bằng chứng, giải trình và toàn bộ lịch sử phiên đặt trước,
            lấy–giao hộ.
          </p>
        </div>
        <div class="cr-head-actions">
          <span v-if="updatedAt" class="cr-updated num"
            >Cập nhật {{ localDate(updatedAt) }}</span
          >
          <RouterLink to="/feedback" class="admin-button cr-link-btn">
            Báo cáo dịch vụ & đánh giá <ExternalLink :size="14" />
          </RouterLink>
          <RouterLink
            to="/tourism?tab=reports"
            class="admin-button cr-link-btn"
          >
            Báo cáo địa điểm <ExternalLink :size="14" />
          </RouterLink>
          <button
            type="button"
            class="admin-button"
            :disabled="loading || busy"
            @click="load"
          >
            <RefreshCw :size="15" />
            {{ loading ? "Đang tải…" : "Làm mới" }}
          </button>
        </div>
      </header>

      <p v-if="success" role="status" class="admin-notice admin-notice--success">
        {{ success }}
      </p>
      <p v-if="listError" class="admin-notice admin-error" role="alert">
        {{ listError }}
        <button
          type="button"
          class="admin-button"
          style="margin-left: 10px"
          :disabled="loading"
          @click="load"
        >
          Thử lại
        </button>
      </p>

      <section
        v-if="!loading && !available && !listError"
        class="admin-panel cr-unavailable"
      >
        <h2>Báo cáo kết nối chưa khả dụng</h2>
        <p class="admin-muted">
          Chưa có dữ liệu đặt trước và lấy–giao hộ trên môi trường này.
        </p>
      </section>

      <template v-if="available">
        <div class="admin-filterbar cr-filterbar" role="search">
          <label class="admin-filter admin-filter--search">
            Tìm báo cáo
            <input
              v-model="search"
              class="admin-input"
              type="search"
              placeholder="Dịch vụ, người gửi, nội dung, mã hồ sơ…"
            />
          </label>
          <label class="admin-filter">
            Trạng thái
            <select v-model="scope" class="admin-input">
              <option value="pending">Cần xem xét</option>
              <option value="APPEALED">Đang kháng cáo</option>
              <option value="DECIDED">Đã có quyết định</option>
              <option value="CLOSED">Đã kết thúc</option>
              <option value="all">Tất cả trạng thái</option>
            </select>
          </label>
          <label class="admin-filter">
            Hình thức kết nối
            <select
              v-model="kind"
              class="admin-input"
              aria-label="Hình thức kết nối"
            >
              <option value="">Tất cả hình thức</option>
              <option value="PREORDER">Đặt trước</option>
              <option value="COLLECTION">Lấy–giao hộ</option>
            </select>
          </label>
          <button type="button" class="admin-button" @click="resetFilters">
            Đặt lại
          </button>
        </div>

        <div class="admin-list-summary">
          <p class="admin-muted num">
            {{ total.toLocaleString("vi-VN") }} hồ sơ phù hợp
          </p>
        </div>

        <p v-if="loading && !rows.length" class="admin-empty" role="status">
          Đang tải danh sách báo cáo…
        </p>
        <p v-else-if="!loading && !total" class="admin-empty">
          {{
            search || scope !== "all" || kind
              ? "Không có báo cáo phù hợp bộ lọc."
              : "Chưa có báo cáo đặt trước hoặc lấy–giao hộ."
          }}
        </p>

        <div v-else class="admin-table-wrap">
          <table class="admin-table cr-table">
            <thead>
              <tr>
                <th>Dịch vụ / Hình thức</th>
                <th>Nội dung phản ánh</th>
                <th>Các bên liên quan</th>
                <th>Trạng thái phiên</th>
                <th>Trạng thái báo cáo</th>
                <th>Thời gian</th>
                <th class="actions"></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="report in rows"
                :key="report.id"
                class="cr-clickable-row"
                @click="selectReport(report)"
              >
                <td>
                  <strong>{{
                    report.serviceName || kindLabel(report.sessionKind)
                  }}</strong>
                  <div class="cr-cell-tags">
                    <span class="cr-chip">{{
                      kindLabel(report.sessionKind)
                    }}</span>
                    <span
                      v-if="report.evidence?.length"
                      class="cr-chip cr-chip--muted"
                    >
                      <Paperclip :size="11" aria-hidden="true" />
                      {{ report.evidence.length }}
                    </span>
                  </div>
                </td>
                <td>
                  <p class="cr-cell-excerpt">{{ report.statement }}</p>
                </td>
                <td>
                  <div>{{ report.reporterName || "Người dùng" }}</div>
                  <small v-if="report.subjectName"
                    >Bị báo cáo: {{ report.subjectName }}</small
                  >
                </td>
                <td>
                  <span class="cr-muted-text">
                    {{
                      report.sessionStatus
                        ? connectionStatus[report.sessionStatus] ||
                          report.sessionStatus
                        : "—"
                    }}
                  </span>
                </td>
                <td>
                  <StatusBadge
                    :status="report.status"
                    :label="connectionStatus[report.status] || report.status"
                  />
                </td>
                <td class="num cr-time-cell">
                  {{ localDate(report.createdAt) }}
                </td>
                <td class="actions">
                  <button
                    type="button"
                    class="admin-button"
                    :disabled="busy"
                    @click.stop="selectReport(report)"
                  >
                    Chi tiết <ArrowRight :size="14" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer v-if="total > pageSize" class="admin-pagination">
          <span class="num">
            {{ (page - 1) * pageSize + 1 }}–{{
              Math.min(page * pageSize, total)
            }}
            / {{ total }}
          </span>
          <div class="admin-pagination-actions">
            <button
              type="button"
              class="admin-button"
              :disabled="page === 1"
              @click="page--"
            >
              Trước
            </button>
            <button
              type="button"
              class="admin-button"
              :disabled="page === pages"
              @click="page++"
            >
              Tiếp
            </button>
          </div>
        </footer>
      </template>
    </template>

    <!-- CHẾ ĐỘ 2: CHI TIẾT BÁO CÁO KẾT NỐI (Toàn trang) -->
    <template v-else>
      <div class="cr-detail-topbar">
        <button
          type="button"
          class="admin-button"
          :disabled="busy"
          @click="closeDetail"
        >
          <ArrowLeft :size="15" /> Quay lại danh sách báo cáo
        </button>
        <button
          type="button"
          class="admin-button"
          :disabled="loading || busy"
          @click="load"
        >
          <RefreshCw :size="15" /> Làm mới
        </button>
      </div>

      <p v-if="success" role="status" class="admin-notice admin-notice--success">
        {{ success }}
      </p>
      <p v-if="actionError" class="admin-notice admin-error" role="alert">
        {{ actionError }}
      </p>

      <header class="cr-detail-hero">
        <div class="cr-detail-title-row">
          <h1>
            {{ selected.serviceName || kindLabel(selected.sessionKind) }}
          </h1>
          <StatusBadge
            :status="selected.status"
            :label="connectionStatus[selected.status] || selected.status"
            size="md"
          />
        </div>
        <p class="cr-detail-sub">
          {{ kindLabel(selected.sessionKind) }}
          <template v-if="selected.sessionStatus">
            · Trạng thái phiên:
            {{
              (session
                ? connectionLabel(session)
                : connectionStatus[selected.sessionStatus]) ||
              selected.sessionStatus
            }}
          </template>
          <template v-if="reportReasonText(selected)">
            · Lý do: {{ reportReasonText(selected) }}
          </template>
          <template v-if="selected.target">
            · Đối tượng: {{ targetDisplayLabel(selectedTarget) }}
          </template>
          · Gửi lúc {{ localDate(selected.createdAt) }}
        </p>
      </header>

      <div class="cr-detail-layout">
        <div class="cr-detail-main">
          <section class="admin-card">
            <dl class="cr-meta-grid">
              <div class="cr-meta-cell">
                <dt>Người báo cáo</dt>
                <dd>
                  <RouterLink
                    :to="'/users/' + selected.reporterId"
                    class="cr-entity-link"
                  >
                    {{ selected.reporterName || "Chưa có tên" }}
                  </RouterLink>
                  <button
                    type="button"
                    class="cr-copy-id"
                    :title="selected.reporterId"
                    @click="copyId(selected.reporterId)"
                  >
                    <code>{{ shortId(selected.reporterId) }}</code>
                    <Check
                      v-if="copiedId === selected.reporterId"
                      :size="12"
                    />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div class="cr-meta-cell">
                <dt>Bên bị báo cáo</dt>
                <dd>
                  <RouterLink
                    :to="'/users/' + selected.subjectId"
                    class="cr-entity-link"
                  >
                    {{ selected.subjectName || "Chưa có tên" }}
                  </RouterLink>
                  <button
                    type="button"
                    class="cr-copy-id"
                    :title="selected.subjectId"
                    @click="copyId(selected.subjectId)"
                  >
                    <code>{{ shortId(selected.subjectId) }}</code>
                    <Check v-if="copiedId === selected.subjectId" :size="12" />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div class="cr-meta-cell">
                <dt>Mã hồ sơ</dt>
                <dd>
                  <button
                    type="button"
                    class="cr-copy-id"
                    :title="selected.id"
                    @click="copyId(selected.id)"
                  >
                    <code>{{ selected.id }}</code>
                    <Check v-if="copiedId === selected.id" :size="12" />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div class="cr-meta-cell">
                <dt>Mã phiên kết nối</dt>
                <dd>
                  <button
                    v-if="selected.sessionId"
                    type="button"
                    class="cr-copy-id"
                    :title="selected.sessionId"
                    @click="copyId(selected.sessionId)"
                  >
                    <code>{{ shortId(selected.sessionId) }}</code>
                    <Check v-if="copiedId === selected.sessionId" :size="12" />
                    <Copy v-else :size="12" />
                  </button>
                  <span v-else>—</span>
                </dd>
              </div>
            </dl>
          </section>

          <ReportContextMap
            :points="mapPoints"
            title="Bản đồ vị trí & trạng thái từng giai đoạn"
            empty-text="Phiên kết nối này chưa có dữ liệu tọa độ điểm lấy, điểm giao hoặc vị trí dịch vụ."
          />

          <section class="admin-card">
            <nav class="admin-tabs cr-subtabs" aria-label="Nội dung đối chiếu">
              <button
                type="button"
                :aria-current="detailTab === 'case' ? 'page' : undefined"
                @click="detailTab = 'case'"
              >
                Hồ sơ & giải trình
                <span class="cr-tab-count">{{ selected.history.length }}</span>
              </button>
              <button
                type="button"
                :aria-current="detailTab === 'connection' ? 'page' : undefined"
                @click="detailTab = 'connection'"
              >
                Lịch sử kết nối
                <span class="cr-tab-count">{{
                  detailLoading ? "…" : events.length
                }}</span>
              </button>
            </nav>

            <!-- SUB-TAB 1: Hồ sơ & giải trình -->
            <template v-if="detailTab === 'case'">
              <div class="cr-detail-section">
                <h2 class="cr-card-title">
                  <MessageSquareText :size="15" /> Nội dung phản ánh
                </h2>
                <div class="cr-statement-box">{{ selected.statement }}</div>
              </div>

              <div class="cr-detail-section">
                <h2 class="cr-card-title">
                  <Paperclip :size="15" /> Bằng chứng đính kèm
                  <span class="cr-sec-count">{{
                    selected.evidence.length
                  }}</span>
                </h2>
                <p v-if="!selected.evidence.length" class="cr-muted-line">
                  Chưa có bằng chứng bổ sung.
                </p>
                <div v-else class="cr-evidence-list">
                  <div
                    v-for="(evidence, index) in selected.evidence"
                    :key="index"
                    class="cr-evidence-item"
                  >
                    <FeedbackMedia :reference="evidence" :index="index" />
                  </div>
                </div>
              </div>

              <div class="cr-detail-section">
                <h2 class="cr-card-title">
                  <Clock :size="15" /> Giải trình & quyết định
                  <span class="cr-sec-count">{{
                    selected.history.length
                  }}</span>
                </h2>
                <p v-if="!selected.history.length" class="cr-muted-line">
                  Chưa có giải trình hoặc quyết định nào được ghi nhận.
                </p>
                <ol v-else class="cr-timeline">
                  <li v-for="(entry, index) in selected.history" :key="index">
                    <div class="cr-tl-head">
                      <strong>{{
                        eventLabels[entry.type] || entry.type
                      }}</strong>
                      <StatusBadge
                        v-if="entry.outcome"
                        :status="entry.outcome"
                        :label="outcomeLabels[entry.outcome] || entry.outcome"
                      />
                      <time class="num">{{ localDate(entry.at) }}</time>
                    </div>
                    <p class="cr-prose">{{ entry.statement }}</p>
                    <p
                      v-if="entry.sanction"
                      :class="
                        isAppealAcceptedEntry(entry)
                          ? 'cr-restore-note'
                          : 'cr-sanction-note'
                      "
                    >
                      <strong>{{
                        isAppealAcceptedEntry(entry)
                          ? "Hình thức mở khóa / khôi phục:"
                          : "Biện pháp xử lý:"
                      }}</strong>
                      {{ entry.sanction }}
                    </p>
                    <small class="cr-tl-actor">{{
                      actorName(entry.actorId)
                    }}</small>
                  </li>
                </ol>
              </div>
            </template>

            <!-- SUB-TAB 2: Lịch sử kết nối -->
            <template v-else>
              <p v-if="detailLoading" class="cr-muted-line" role="status">
                Đang tải lịch sử phiên kết nối…
              </p>
              <p
                v-else-if="detailError"
                class="admin-notice admin-error"
                role="alert"
              >
                {{ detailError }}
                <button
                  type="button"
                  class="admin-button"
                  style="margin-left: 8px"
                  @click="selectReport(selected)"
                >
                  Thử lại
                </button>
              </p>
              <template v-else-if="session">
                <div class="cr-session-summary">
                  <h2 class="cr-card-title">
                    <History :size="15" /> {{ connectionTitle(session) }}
                  </h2>
                  <div v-if="session.details.note" class="cr-session-note">
                    <span>Ghi chú phiên:</span>
                    <p class="cr-prose">{{ session.details.note }}</p>
                  </div>
                  <div
                    v-if="session.acceptedTerms || session.details.terms"
                    class="cr-session-note"
                  >
                    <span>Điều kiện / thỏa thuận:</span>
                    <p class="cr-prose">
                      {{ session.acceptedTerms || session.details.terms }}
                    </p>
                  </div>
                </div>

                <p v-if="!events.length" class="cr-muted-line">
                  Chưa có sự kiện nào trong phiên kết nối này.
                </p>
                <ol v-else class="cr-timeline" style="margin-top: 14px">
                  <li v-for="(event, index) in events" :key="event.id || index">
                    <div class="cr-tl-head">
                      <strong>{{
                        eventLabels[event.type] || event.type
                      }}</strong>
                      <time class="num">{{
                        localDate(event.at || event.createdAt)
                      }}</time>
                    </div>
                    <p v-if="eventStatement(event)" class="cr-prose">
                      {{ eventStatement(event) }}
                    </p>
                    <small class="cr-tl-actor">{{
                      connectionActorName(event as any)
                    }}</small>
                  </li>
                </ol>
              </template>
            </template>
          </section>
        </div>

        <aside class="cr-detail-side">
          <div class="admin-card">
            <h2 class="cr-card-title">
              {{
                selected.status === "APPEALED"
                  ? "Xem xét kháng cáo"
                  : "Xử lý hồ sơ"
              }}
            </h2>
            <p class="cr-policy-note">
              <ShieldAlert :size="15" aria-hidden="true" />
              Lịch sử ghi nhận hành động của các bên, không tự chứng minh giao
              nhận hay thanh toán. Quyết định không tự áp dụng hay tự gỡ chế tài.
            </p>

            <div
              v-if="targetServiceStatus || targetUserStatus"
              class="cr-live-status-card"
            >
              <strong class="cr-live-title">Trạng thái thực tế hiện tại</strong>
              <div v-if="targetServiceStatus" class="cr-live-row">
                <span>Dịch vụ:</span>
                <strong>{{
                  serviceStatusLabels[targetServiceStatus] || targetServiceStatus
                }}</strong>
              </div>
              <div v-if="targetUserStatus" class="cr-live-row">
                <span>Tài khoản:</span>
                <strong>{{
                  userStatusLabels[targetUserStatus] || targetUserStatus
                }}</strong>
              </div>

              <div
                v-if="
                  targetServiceStatus === 'SUSPENDED' && session?.serviceId
                "
                class="cr-live-action"
              >
                <button
                  v-if="confirmRestoreAction !== 'unsuspend'"
                  type="button"
                  class="admin-button cr-restore-btn"
                  :disabled="restoreBusy || busy"
                  @click="confirmRestoreAction = 'unsuspend'"
                >
                  <RotateCcw :size="14" /> Gỡ đình chỉ dịch vụ
                </button>
                <div v-else class="cr-confirm-strip">
                  <p>Xác nhận gỡ đình chỉ và mở lại hoạt động dịch vụ này?</p>
                  <div class="cr-confirm-actions">
                    <button
                      type="button"
                      class="admin-button primary"
                      :disabled="restoreBusy"
                      @click="executeRestoreAction('unsuspend')"
                    >
                      Xác nhận gỡ đình chỉ
                    </button>
                    <button
                      type="button"
                      class="admin-button"
                      :disabled="restoreBusy"
                      @click="confirmRestoreAction = null"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              </div>

              <div
                v-if="targetUserStatus === 'LOCKED' && selected.subjectId"
                class="cr-live-action"
              >
                <button
                  v-if="confirmRestoreAction !== 'unlock'"
                  type="button"
                  class="admin-button cr-restore-btn"
                  :disabled="restoreBusy || busy"
                  @click="confirmRestoreAction = 'unlock'"
                >
                  <ShieldCheck :size="14" /> Mở khóa tài khoản
                </button>
                <div v-else class="cr-confirm-strip">
                  <p>Xác nhận mở khóa tài khoản bị báo cáo này?</p>
                  <div class="cr-confirm-actions">
                    <button
                      type="button"
                      class="admin-button primary"
                      :disabled="restoreBusy"
                      @click="executeRestoreAction('unlock')"
                    >
                      Xác nhận mở khóa
                    </button>
                    <button
                      type="button"
                      class="admin-button"
                      :disabled="restoreBusy"
                      @click="confirmRestoreAction = null"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div
              v-if="session?.serviceId || selected.subjectId"
              class="cr-side-links"
            >
              <RouterLink
                v-if="session?.serviceId"
                :to="'/services/' + session.serviceId"
                class="admin-button cr-side-link"
              >
                {{
                  selectedTarget === "SERVICE"
                    ? "Mở hồ sơ dịch vụ bị báo cáo"
                    : "Mở hồ sơ dịch vụ liên quan"
                }}
                <ExternalLink :size="14" />
              </RouterLink>
              <RouterLink
                v-if="selected.subjectId"
                :to="'/users/' + selected.subjectId"
                class="admin-button cr-side-link"
              >
                {{
                  selectedTarget === "SERVICE"
                    ? "Mở tài khoản chủ dịch vụ"
                    : "Mở tài khoản bị báo cáo"
                }}
                <ExternalLink :size="14" />
              </RouterLink>
            </div>

            <div
              v-if="isAppealReview && initialDecision"
              class="cr-initial-callout"
            >
              <strong>Quyết định ban đầu đang bị kháng cáo</strong>
              <p v-if="initialDecision.outcome">
                Kết quả:
                {{
                  outcomeLabels[initialDecision.outcome] ||
                  initialDecision.outcome
                }}
              </p>
              <p v-if="initialDecision.sanction">
                Biện pháp đã ghi: {{ initialDecision.sanction }}
              </p>
            </div>

            <p v-if="isParty" class="admin-notice admin-notice--warning">
              Bạn là bên liên quan trong hồ sơ này. Cần quản trị viên khác xem
              xét và ra quyết định.
            </p>

            <form
              v-else-if="actionable(selected)"
              class="cr-decision-form"
              @submit.prevent="decide"
            >
              <label class="cr-field">
                <span>Kết quả xem xét *</span>
                <select v-model="outcome" class="admin-input" :disabled="busy">
                  <option
                    v-for="(label, value) in outcomeOptions"
                    :key="value"
                    :value="value"
                  >
                    {{ label }}
                  </option>
                </select>
              </label>

              <label class="cr-field">
                <span class="cr-field-label-row">
                  <span>Căn cứ và lý do *</span>
                  <small
                    class="num"
                    :class="{ 'is-ready': statement.trim().length >= 10 }"
                  >
                    {{ statement.trim().length }} / 10+
                  </small>
                </span>
                <textarea
                  v-model="statement"
                  class="admin-input"
                  required
                  minlength="10"
                  maxlength="4000"
                  rows="4"
                  placeholder="Nêu rõ căn cứ từ bằng chứng, giải trình hoặc lịch sử kết nối…"
                  :disabled="busy"
                />
              </label>

              <ReportSanctionSelector
                v-if="resolutionMode"
                v-model="sanction"
                :mode="resolutionMode"
                :target="selectedTarget"
                :target-name="
                  selectedTarget === 'SERVICE'
                    ? selected.serviceName
                    : selected.subjectName
                "
                :required="sanctionRequired"
                :disabled="busy"
                :reset-key="`${selected.id}:${resolutionMode}`"
                @incomplete-change="sanctionIncomplete = $event"
              />

              <button
                type="submit"
                class="admin-button primary cr-submit-btn"
                :disabled="!canSubmitDecision"
              >
                {{
                  busy
                    ? "Đang lưu…"
                    : selected.status === "APPEALED"
                      ? "Lưu kết quả kháng cáo"
                      : "Lưu quyết định"
                }}
              </button>
            </form>

            <p v-else class="cr-muted-line" style="margin-top: 12px">
              Hồ sơ này đã có quyết định hoặc đã kết thúc.
            </p>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cr-heading {
  margin-bottom: 18px;
}
.cr-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.cr-updated {
  font-size: 12px;
  color: var(--text-muted);
  margin-right: 4px;
}
.cr-link-btn {
  font-size: 13px;
  color: var(--color-primary-ink);
}
.cr-unavailable h2 {
  font-size: 16px;
  font-weight: 600;
  margin: 0 0 6px;
}
.cr-filterbar {
  margin: 0 0 12px;
}

/* Table */
.cr-clickable-row {
  cursor: pointer;
}
.cr-cell-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 6px;
}
.cr-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}
.cr-chip--muted {
  color: var(--text-muted);
}
.cr-cell-excerpt {
  margin: 0;
  max-width: 340px;
  font-size: 13px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.cr-muted-text {
  font-size: 13px;
  color: var(--text-muted);
}
.cr-time-cell {
  white-space: nowrap;
  color: var(--text-muted);
  font-size: 13px;
}

/* Full-page detail view */
.cr-detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}
.cr-detail-hero {
  margin-bottom: 20px;
}
.cr-detail-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.cr-detail-title-row h1 {
  font-size: 22px;
  font-weight: 600;
  margin: 0;
  line-height: 1.35;
}
.cr-detail-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}
.cr-detail-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 20px;
  align-items: start;
}
.cr-detail-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.cr-detail-side {
  min-width: 0;
  position: sticky;
  top: 16px;
}
.cr-card-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 12px;
}
.cr-sec-count {
  font-weight: 500;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}
.cr-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
  margin: 0;
}
.cr-meta-cell dt {
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.cr-meta-cell dd {
  margin: 0;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.cr-entity-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-primary-ink);
  font-weight: 500;
  text-decoration: none;
}
.cr-entity-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.cr-copy-id {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  font-size: 11px;
  cursor: pointer;
}
.cr-copy-id code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.cr-subtabs {
  margin: 0 0 18px;
}
.cr-subtabs button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
}
.cr-tab-count {
  font-size: 11px;
  font-weight: 500;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.cr-detail-section {
  margin-top: 20px;
}
.cr-detail-section:first-of-type {
  margin-top: 0;
}
.cr-statement-box {
  padding: 14px 16px;
  border-radius: 6px;
  background: var(--bg-surface-subtle);
  font-size: 13.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.cr-muted-line {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}
.cr-evidence-list {
  display: grid;
  gap: 10px;
}
.cr-evidence-item {
  padding: 10px 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-app);
}
.cr-session-summary {
  padding: 14px 16px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface-subtle);
}
.cr-session-note {
  margin-top: 10px;
}
.cr-session-note > span {
  display: block;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.cr-timeline {
  list-style: none;
  margin: 0;
  padding: 0 0 0 16px;
  border-left: 2px solid var(--border-subtle);
  display: grid;
  gap: 12px;
}
.cr-timeline li {
  padding: 12px 14px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
}
.cr-tl-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.cr-tl-head strong {
  font-size: 13px;
  font-weight: 600;
}
.cr-tl-head time {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-muted);
}
.cr-prose {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.cr-sanction-note {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--color-warning-subtle);
  color: var(--color-warning);
  font-size: 12.5px;
}
.cr-restore-note {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
  font-size: 12.5px;
}
.cr-live-status-card,
.cr-initial-callout {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
  padding: 11px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  font-size: 12.5px;
}
.cr-live-title {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
}
.cr-live-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cr-live-action {
  display: grid;
  gap: 6px;
  padding-top: 4px;
}
.cr-restore-btn {
  width: 100%;
  color: var(--color-primary-ink);
  border-color: rgba(17, 105, 93, 0.35);
}
.cr-confirm-strip {
  display: grid;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 6px;
  background: var(--bg-surface);
  border: 1px solid var(--border-hover);
}
.cr-confirm-strip p,
.cr-initial-callout p {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.45;
}
.cr-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.cr-tl-actor {
  display: block;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-muted);
}
.cr-policy-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  font-size: 12.5px;
  color: var(--text-muted);
  line-height: 1.5;
}
.cr-policy-note svg {
  flex-shrink: 0;
  margin-top: 2px;
}
.cr-side-links {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
}
.cr-side-links .cr-side-link {
  margin-bottom: 0;
}
.cr-side-link {
  width: 100%;
  margin-bottom: 14px;
  font-size: 13px;
  color: var(--color-primary-ink);
}
.cr-decision-form {
  display: grid;
  gap: 14px;
}
.cr-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
}
.cr-field-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cr-field-label-row small {
  font-size: 11.5px;
  font-weight: 400;
  color: var(--text-muted);
}
.cr-field-label-row small.is-ready {
  color: var(--color-success);
}
.cr-submit-btn {
  width: 100%;
}
.num {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1024px) {
  .cr-detail-layout {
    grid-template-columns: 1fr;
  }
  .cr-detail-side {
    position: static;
  }
}
@media (max-width: 640px) {
  .cr-meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
