<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Star,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  ShieldCheck,
  RotateCcw,
  MessageSquareText,
  Clock,
  Paperclip,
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
} from "../utils/report-sanctions";

const auth = useAdminAuthStore();
const loading = ref(false),
  busy = ref(false),
  ready = ref(false),
  error = ref(""),
  success = ref(""),
  tab = ref<"reports" | "reviews">("reports"),
  status = ref(""),
  reportTarget = ref(""),
  search = ref(""),
  rating = ref(""),
  reviewSource = ref(""),
  page = ref(1);

const pagination = ref({ reportsTotal: 0, reviewsTotal: 0 }),
  applied = ref({ q: "", status: "", target: "", rating: "", reviewSource: "" });

const reports = ref<any[]>([]),
  reviews = ref<any[]>([]),
  selectedReport = ref<any>(null),
  selectedReview = ref<any>(null),
  statement = ref(""),
  sanction = ref(""),
  sanctionIncomplete = ref(false),
  outcome = ref("INSUFFICIENT_EVIDENCE"),
  moderationReason = ref(""),
  copiedId = ref("");

const isAppealReview = computed(
  () => selectedReport.value?.status === "APPEALED",
);
const initialDecision = computed(
  () =>
    selectedReport.value?.history?.find((h: any) => h.type === "decide") ??
    null,
);
const resolutionMode = computed(() =>
  resolveResolutionMode(isAppealReview.value, outcome.value),
);
const outcomeOptions = computed(() =>
  outcomeOptionLabels(isAppealReview.value),
);
const selectedReportTarget = computed(() =>
  resolveReportTarget({
    target: selectedReport.value?.target,
    serviceId: selectedReport.value?.serviceId,
    serviceName: selectedReport.value?.serviceName,
    subjectId: selectedReport.value?.subjectId,
  }),
);
const sanctionRequired = computed(() => {
  if (
    resolutionMode.value === "SANCTION" ||
    resolutionMode.value === "APPEAL_UPHOLD"
  ) {
    return Boolean(selectedReport.value?.target);
  }
  if (resolutionMode.value === "APPEAL_RESTORE") {
    return Boolean(initialDecision.value?.sanction);
  }
  return false;
});
const canSubmitDecision = computed(
  () =>
    !busy.value &&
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

const reportMapPoints = ref<ReportMapPoint[]>([]);
let mapContextEpoch = 0;

const keys = new Map<string, string>();
let epoch = 0;

const states: Record<string, string> = {
  OPEN: "Chờ xem xét",
  APPEALED: "Chờ xét kháng cáo",
  DECIDED: "Đã quyết định",
  CLOSED: "Đã kết thúc",
};

const outcomes: Record<string, string> = {
  SUBSTANTIATED: "Có căn cứ",
  UNSUBSTANTIATED: "Không có căn cứ",
  INSUFFICIENT_EVIDENCE: "Chưa đủ căn cứ",
};

const eventLabels: Record<string, string> = {
  respond: "Giải trình của bên bị báo cáo",
  appeal: "Yêu cầu kháng cáo",
  decide: "Quyết định xử lý",
  reviewAppeal: "Kết quả xem xét kháng cáo",
};

const reasons: Record<string, string> = {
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

const sourceStates: Record<string, string> = {
  COMPLETED: "Đã hoàn tất",
  READY: "Đã chuẩn bị xong",
  ACCEPTED: "Đang thực hiện",
  PENDING: "Chờ phản hồi",
  PREPARING: "Đang chuẩn bị",
  CANCELLED: "Đã hủy",
  REJECTED: "Đã từ chối",
  EXPIRED: "Đã hết hạn",
  PENDING_ACCEPTANCE: "Chờ tiếp nhận",
  PENDING_OFFERS: "Chờ đề nghị",
  PICKED_UP: "Đã lấy hàng",
  DELIVERED: "Đã giao",
};

const reviewSourceLabels: Record<string, string> = {
  SERVICE: "Từ trang dịch vụ",
  REQUEST: "Yêu cầu kết nối",
  CONNECTION: "Đặt trước / lấy–giao hộ",
};

const date = (x?: string) => (x ? new Date(x).toLocaleString("vi-VN") : "—");
const shortId = (id?: string) => (id ? id.slice(0, 8) : "—");

const rows = computed(() =>
  tab.value === "reports" ? reports.value : reviews.value,
);
const total = computed(() =>
  tab.value === "reports"
    ? pagination.value.reportsTotal
    : pagination.value.reviewsTotal,
);

const isDetailOpen = computed(
  () =>
    (tab.value === "reports" && !!selectedReport.value) ||
    (tab.value === "reviews" && !!selectedReview.value),
);

const isReportParty = computed(
  () =>
    selectedReport.value &&
    [selectedReport.value.reporterId, selectedReport.value.subjectId].includes(
      auth.user?.id,
    ),
);

const isReviewParty = computed(
  () =>
    selectedReview.value &&
    [selectedReview.value.reviewerId, selectedReview.value.providerId].includes(
      auth.user?.id,
    ),
);

function actorLabel(report: any, actorId?: string, actorName?: string) {
  if (!actorId) return "Hệ thống";
  if (actorId === report?.reporterId)
    return `${report.reporterName || "Người gửi"} (Người báo cáo)`;
  if (actorId === report?.subjectId)
    return `${report.subjectName || "Bên bị báo cáo"} (Bên bị báo cáo)`;
  return actorName ? `${actorName} (Quản trị viên)` : `Quản trị viên · ${shortId(actorId)}`;
}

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

async function load() {
  const current = ++epoch;
  loading.value = true;
  error.value = "";
  try {
    const c = await adminApi.get<any>("/feedback/capabilities", {
      adminPrefix: false,
    });
    if (current !== epoch) return;
    ready.value = c.schemaReady;
    if (!ready.value) return;
    const query = new URLSearchParams({
      page: String(page.value),
      limit: "20",
      q: applied.value.q,
    });
    if (tab.value === "reports" && applied.value.status)
      query.set("status", applied.value.status);
    if (tab.value === "reports" && applied.value.target)
      query.set("target", applied.value.target);
    if (tab.value === "reviews" && applied.value.status)
      query.set("hidden", String(applied.value.status === "hidden"));
    if (tab.value === "reviews") {
      if (applied.value.rating) query.set("rating", applied.value.rating);
      if (applied.value.reviewSource)
        query.set("reviewSource", applied.value.reviewSource);
    }
    const d = await adminApi.get<any>("/feedback/admin?" + query, {
      adminPrefix: false,
    });
    if (current !== epoch) return;
    reports.value = d.reports;
    reviews.value = d.reviews;
    pagination.value = d.pagination;
    if (selectedReport.value) {
      selectedReport.value =
        reports.value.find((r) => r.id === selectedReport.value.id) || null;
      if (selectedReport.value) void loadTargetLiveStatus(selectedReport.value);
    }
    if (selectedReview.value) {
      selectedReview.value =
        reviews.value.find((r) => r.id === selectedReview.value.id) || null;
    }
  } catch (e) {
    if (current === epoch)
      error.value = e instanceof Error ? e.message : "Không thể tải phản hồi.";
  } finally {
    if (current === epoch) loading.value = false;
  }
}

function applyFilters() {
  page.value = 1;
  applied.value = {
    q: search.value.trim(),
    status: status.value,
    target: reportTarget.value,
    rating: rating.value,
    reviewSource: reviewSource.value,
  };
  selectedReport.value = null;
  selectedReview.value = null;
  void load();
}

function resetFilters() {
  search.value = "";
  status.value = "";
  reportTarget.value = "";
  rating.value = "";
  reviewSource.value = "";
  applyFilters();
}

function switchTab(value: "reports" | "reviews") {
  if (tab.value === value) return;
  tab.value = value;
  status.value = "";
  search.value = "";
  rating.value = "";
  reviewSource.value = "";
  success.value = "";
  error.value = "";
  applyFilters();
}

function changePage(delta: number) {
  page.value += delta;
  selectedReport.value = null;
  selectedReview.value = null;
  void load();
}

async function loadReportMapContext(r: any) {
  const current = ++mapContextEpoch;
  reportMapPoints.value = [];
  const pts: ReportMapPoint[] = [];
  const isOpen = ["OPEN", "APPEALED"].includes(r.status);
  const reasonText = r.reasonLabel || reasons[r.reason] || r.reason || "Phản ánh dịch vụ";

  const requestDetail = ref<any>(null);
  if (r.sourceKind === "REQUEST" && r.sourceId) {
    try {
      const detail = await adminApi.get<any>(
        `/connections/admin/history/request/${r.sourceId}`,
        { adminPrefix: false },
      );
      if (current !== mapContextEpoch) return;
      requestDetail.value = detail?.request || detail || null;
      const req = requestDetail.value;
      if (req?.pickup?.lat && req?.pickup?.lng) {
        pts.push({
          id: "pickup",
          step: "1",
          title: "Điểm đón / điểm yêu cầu",
          stageLabel: "Điểm bắt đầu phiên yêu cầu",
          statusText: sourceStates[r.sourceStatus] || r.sourceStatus || "Đã ghi nhận",
          tone: "done",
          lat: Number(req.pickup.lat),
          lng: Number(req.pickup.lng),
          timestamp: req.createdAt ? date(new Date(req.createdAt).toISOString()) : date(r.createdAt),
          detail: req.requirement || undefined,
        });
      }
      if (req?.destination?.lat && req?.destination?.lng) {
        pts.push({
          id: "destination",
          step: isOpen ? "!" : "2",
          title: "Điểm đến",
          stageLabel: `Điểm kết thúc · ${reasonText}`,
          statusText: states[r.status] || r.status,
          tone: isOpen ? "issue" : "done",
          lat: Number(req.destination.lat),
          lng: Number(req.destination.lng),
          timestamp: date(r.createdAt),
          detail: r.statement?.slice(0, 120),
        });
      }
    } catch {
      // Optional request history context
    }
  }

  if (r.sourceKind === "CONNECTION" && r.sourceId) {
    try {
      const detail = await adminApi.get<any>(`/service-connections/${r.sourceId}`, {
        adminPrefix: false,
      });
      if (current !== mapContextEpoch) return;
      const s = detail?.session;
      if (s?.details?.pickup) {
        pts.push({
          id: "pickup",
          step: "1",
          title: "Điểm lấy hàng",
          stageLabel: "Giai đoạn 1 · Tiếp nhận & lấy hàng",
          statusText: ["PICKED_UP", "DELIVERED", "COMPLETED"].includes(s.status)
            ? "Đã lấy hàng"
            : sourceStates[s.status] || s.status || "Chưa lấy hàng",
          tone: ["PICKED_UP", "DELIVERED", "COMPLETED"].includes(s.status)
            ? "done"
            : isOpen
              ? "issue"
              : "active",
          lat: s.details.pickup.lat,
          lng: s.details.pickup.lng,
          timestamp: date(s.createdAt),
        });
      }
      if (s?.details?.dropoff) {
        const done = s.status === "COMPLETED";
        pts.push({
          id: "dropoff",
          step: isOpen && !done ? "!" : "2",
          title: "Điểm giao hàng",
          stageLabel: "Giai đoạn 2 · Giao nhận & phản ánh",
          statusText: done
            ? "Đã hoàn tất"
            : isOpen
              ? reasonText
              : sourceStates[s.status] || s.status || "Đang xử lý",
          tone: done ? "done" : isOpen ? "issue" : "active",
          lat: s.details.dropoff.lat,
          lng: s.details.dropoff.lng,
          timestamp: date(r.createdAt),
          detail: r.statement?.slice(0, 120),
        });
      }
    } catch {
      // Optional connection details
    }
  }

  if (r.serviceId) {
    try {
      const svc = await adminApi.get<any>(`/services/${r.serviceId}`);
      if (current !== mapContextEpoch) return;
      const lat = Number(svc?.latitude ?? svc?.location?.coordinates?.[1]);
      const lng = Number(svc?.longitude ?? svc?.location?.coordinates?.[0]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        pts.push({
          id: "service",
          step: isOpen ? "!" : "S",
          title: r.serviceName || svc?.name || "Vị trí dịch vụ",
          stageLabel: `Vị trí dịch vụ · ${reasonText}`,
          statusText: states[r.status] || r.status,
          tone: isOpen ? "issue" : "done",
          lat,
          lng,
          timestamp: date(r.createdAt),
          detail: svc?.address || r.statement?.slice(0, 120),
        });
      }
    } catch {
      // Optional service coordinates
    }
  }

  if (current === mapContextEpoch) {
    reportMapPoints.value = pts;
  }
}

async function loadTargetLiveStatus(r: any) {
  const current = ++statusEpoch;
  targetServiceStatus.value = null;
  targetUserStatus.value = null;
  confirmRestoreAction.value = null;
  if (!r) return;
  const jobs: Promise<void>[] = [];
  if (r.serviceId) {
    jobs.push(
      adminApi
        .get<any>(`/services/${r.serviceId}`)
        .then((svc) => {
          if (current === statusEpoch) {
            targetServiceStatus.value = svc?.approvalStatus ?? null;
          }
        })
        .catch(() => {}),
    );
  }
  if (r.subjectId) {
    jobs.push(
      adminService
        .getUser(r.subjectId)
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
  if (restoreBusy.value || !selectedReport.value) return;
  const serviceId = selectedReport.value.serviceId;
  const subjectId = selectedReport.value.subjectId;
  restoreBusy.value = true;
  error.value = "";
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
    error.value =
      e instanceof Error ? e.message : "Không thể thực hiện mở khóa.";
  } finally {
    restoreBusy.value = false;
  }
}

function chooseReport(r: any) {
  selectedReport.value = r;
  statement.value = "";
  sanction.value = "";
  sanctionIncomplete.value = false;
  outcome.value = "INSUFFICIENT_EVIDENCE";
  success.value = "";
  error.value = "";
  void loadReportMapContext(r);
  void loadTargetLiveStatus(r);
}

function chooseReview(r: any) {
  selectedReview.value = r;
  moderationReason.value = "";
  success.value = "";
  error.value = "";
}

function backToList() {
  selectedReport.value = null;
  selectedReview.value = null;
  statusEpoch++;
  targetServiceStatus.value = null;
  targetUserStatus.value = null;
  confirmRestoreAction.value = null;
  error.value = "";
}

async function decide() {
  if (!selectedReport.value || !canSubmitDecision.value) return;
  busy.value = true;
  error.value = "";
  success.value = "";
  const body = {
    type:
      selectedReport.value.status === "APPEALED" ? "reviewAppeal" : "decide",
    expectedVersion: selectedReport.value.version,
    statement: statement.value.trim(),
    outcome: outcome.value,
    ...(resolutionMode.value && sanction.value.trim()
      ? { sanction: sanction.value.trim() }
      : {}),
  };
  const payload = JSON.stringify({ id: selectedReport.value.id, ...body });
  if (!keys.has(payload)) keys.set(payload, crypto.randomUUID());
  try {
    await adminApi.post(
      `/feedback/reports/${selectedReport.value.id}/actions`,
      body,
      {
        adminPrefix: false,
        headers: { "idempotency-key": keys.get(payload)! },
      },
    );
    keys.delete(payload);
    statement.value = "";
    sanction.value = "";
    sanctionIncomplete.value = false;
    await load();
    success.value = "Đã ghi nhận quyết định xử lý báo cáo.";
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Không thể lưu quyết định.";
    if (e instanceof ApiError && e.statusCode === 409) await load();
    error.value = msg;
  } finally {
    busy.value = false;
  }
}

async function moderate(r: any) {
  if (busy.value || moderationReason.value.trim().length < 10) return;
  busy.value = true;
  error.value = "";
  success.value = "";
  try {
    await adminApi.post(
      `/feedback/reviews/${r.id}/moderation`,
      {
        hidden: !r.hidden,
        expectedHidden: r.hidden,
        reason: moderationReason.value.trim(),
      },
      { adminPrefix: false },
    );
    moderationReason.value = "";
    await load();
    success.value = r.hidden
      ? "Đã hiển thị lại đánh giá."
      : "Đã ẩn đánh giá khỏi công khai.";
  } catch (e) {
    const failure = e instanceof Error ? e.message : "Không thể kiểm duyệt.";
    if (e instanceof ApiError && e.statusCode === 409) await load();
    error.value = failure;
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="admin-page fb-page">
    <!-- CHẾ ĐỘ 1: DANH SÁCH DẠNG BẢNG -->
    <template v-if="!isDetailOpen">
      <header class="admin-heading fb-heading">
        <div>
          <h1>Báo cáo & đánh giá</h1>
          <p>
            Đối chiếu phiên dịch vụ, xem bằng chứng các bên và kiểm duyệt đánh
            giá công khai.
          </p>
        </div>
        <div class="fb-head-actions">
          <RouterLink to="/connection-reports" class="admin-button fb-link-btn">
            Báo cáo kết nối <ExternalLink :size="14" />
          </RouterLink>
          <RouterLink
            to="/tourism?tab=reports"
            class="admin-button fb-link-btn"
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

      <p v-if="error" class="admin-notice admin-error" role="alert">
        {{ error }}
      </p>
      <p v-if="success" class="admin-notice admin-notice--success" role="status">
        {{ success }}
      </p>
      <p v-if="!loading && !ready && !error" class="admin-empty">
        Chức năng phản hồi chưa được kích hoạt trên môi trường này.
      </p>

      <template v-if="ready">
        <nav class="admin-tabs fb-tabs" aria-label="Loại phản hồi">
          <button
            type="button"
            :aria-current="tab === 'reports' ? 'page' : undefined"
            :disabled="busy"
            @click="switchTab('reports')"
          >
            Báo cáo dịch vụ
            <span class="fb-tab-count">{{ pagination.reportsTotal }}</span>
          </button>
          <button
            type="button"
            :aria-current="tab === 'reviews' ? 'page' : undefined"
            :disabled="busy"
            @click="switchTab('reviews')"
          >
            Đánh giá
            <span class="fb-tab-count">{{ pagination.reviewsTotal }}</span>
          </button>
        </nav>

        <form class="admin-filterbar fb-filterbar" @submit.prevent="applyFilters">
          <label class="admin-filter admin-filter--search">
            Tìm kiếm
            <input
              v-model="search"
              class="admin-input"
              type="search"
              placeholder="Dịch vụ, người gửi, nội dung…"
            />
          </label>
          <label class="admin-filter">
            Trạng thái
            <select v-model="status" class="admin-input">
              <option value="">Tất cả trạng thái</option>
              <template v-if="tab === 'reports'">
                <option
                  v-for="(label, value) in states"
                  :key="value"
                  :value="value"
                >
                  {{ label }}
                </option>
              </template>
              <template v-else>
                <option value="visible">Đang hiển thị</option>
                <option value="hidden">Đã ẩn</option>
              </template>
            </select>
          </label>
          <label v-if="tab === 'reports'" class="admin-filter">
            Đối tượng
            <select
              v-model="reportTarget"
              class="admin-input"
              aria-label="Lọc theo đối tượng bị báo cáo"
            >
              <option value="">Tất cả đối tượng</option>
              <option value="SERVICE">Dịch vụ</option>
              <option value="ACCOUNT">Tài khoản</option>
            </select>
          </label>
          <label v-if="tab === 'reviews'" class="admin-filter">
            Số sao
            <select
              v-model="rating"
              class="admin-input"
              aria-label="Lọc đánh giá theo số sao"
            >
              <option value="">Tất cả số sao</option>
              <option v-for="n in 5" :key="n" :value="String(n)">
                {{ n }} sao
              </option>
            </select>
          </label>
          <label v-if="tab === 'reviews'" class="admin-filter">
            Nguồn đánh giá
            <select
              v-model="reviewSource"
              class="admin-input"
              aria-label="Nguồn đánh giá"
            >
              <option value="">Tất cả nguồn</option>
              <option value="SERVICE">Từ trang dịch vụ</option>
              <option value="REQUEST">Yêu cầu kết nối</option>
              <option value="CONNECTION">Đặt trước / lấy–giao hộ</option>
            </select>
          </label>
          <div class="fb-filter-actions">
            <button
              type="submit"
              class="admin-button primary"
              :disabled="loading"
            >
              Lọc
            </button>
            <button
              type="button"
              class="admin-button"
              :disabled="loading"
              @click="resetFilters"
            >
              Đặt lại
            </button>
          </div>
        </form>

        <div class="admin-list-summary">
          <p class="admin-muted num">
            {{ total.toLocaleString("vi-VN") }}
            {{ tab === "reports" ? "hồ sơ báo cáo" : "đánh giá" }} phù hợp
          </p>
        </div>

        <!-- BẢNG 1: BÁO CÁO DỊCH VỤ -->
        <template v-if="tab === 'reports'">
          <p v-if="loading && !reports.length" class="admin-empty" role="status">
            Đang tải danh sách báo cáo…
          </p>
          <p v-else-if="!reports.length" class="admin-empty">
            Không có báo cáo phù hợp bộ lọc hiện tại.
          </p>
          <div v-else class="admin-table-wrap">
            <table class="admin-table fb-table">
              <thead>
                <tr>
                  <th>Dịch vụ / Lý do</th>
                  <th>Nội dung phản ánh</th>
                  <th>Các bên liên quan</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th class="actions"></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in reports"
                  :key="r.id"
                  class="fb-clickable-row"
                  @click="chooseReport(r)"
                >
                  <td>
                    <strong>{{ r.serviceName || "Phiên dịch vụ" }}</strong>
                    <div class="fb-cell-tags">
                      <span class="fb-chip">{{
                        r.reasonLabel || reasons[r.reason] || r.reason || "Phản ánh"
                      }}</span>
                      <span
                        v-if="r.evidence?.length"
                        class="fb-chip fb-chip--muted"
                      >
                        <Paperclip :size="11" aria-hidden="true" />
                        {{ r.evidence.length }}
                      </span>
                    </div>
                  </td>
                  <td>
                    <p class="fb-cell-excerpt">{{ r.statement }}</p>
                  </td>
                  <td>
                    <div>{{ r.reporterName || "Người gửi" }}</div>
                    <small v-if="r.subjectName"
                      >Bị báo cáo: {{ r.subjectName }}</small
                    >
                  </td>
                  <td>
                    <StatusBadge
                      :status="r.status"
                      :label="states[r.status] || r.status"
                    />
                  </td>
                  <td class="num fb-time-cell">{{ date(r.createdAt) }}</td>
                  <td class="actions">
                    <button
                      type="button"
                      class="admin-button"
                      @click.stop="chooseReport(r)"
                    >
                      Chi tiết <ArrowRight :size="14" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <!-- BẢNG 2: ĐÁNH GIÁ -->
        <template v-else>
          <p v-if="loading && !reviews.length" class="admin-empty" role="status">
            Đang tải danh sách đánh giá…
          </p>
          <p v-else-if="!reviews.length" class="admin-empty">
            Không có đánh giá phù hợp bộ lọc hiện tại.
          </p>
          <div v-else class="admin-table-wrap">
            <table class="admin-table fb-table">
              <thead>
                <tr>
                  <th>Dịch vụ / Nguồn</th>
                  <th>Đánh giá</th>
                  <th>Nội dung nhận xét</th>
                  <th>Người đánh giá</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th class="actions"></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in reviews"
                  :key="r.id"
                  class="fb-clickable-row"
                  @click="chooseReview(r)"
                >
                  <td>
                    <strong>{{ r.serviceName || "Dịch vụ" }}</strong>
                    <small>{{
                      reviewSourceLabels[r.sourceKind] ||
                      r.sourceKind ||
                      "Đánh giá"
                    }}</small>
                  </td>
                  <td>
                    <div class="fb-rating-line">
                      <span
                        class="fb-stars"
                        :aria-label="`${r.rating} trên 5 sao`"
                      >
                        <Star
                          v-for="n in 5"
                          :key="n"
                          :size="13"
                          :class="n <= r.rating ? 'is-filled' : 'is-empty'"
                        />
                      </span>
                      <strong class="num fb-rating-num">{{ r.rating }}/5</strong>
                    </div>
                  </td>
                  <td>
                    <p class="fb-cell-excerpt">
                      {{ r.comment || "Không có nhận xét bằng chữ." }}
                    </p>
                    <small v-if="r.media?.length">
                      Có {{ r.media.length }} tệp đính kèm
                    </small>
                  </td>
                  <td>
                    {{
                      r.reviewerName ||
                      `Người dùng · ${shortId(r.reviewerId)}`
                    }}
                  </td>
                  <td>
                    <StatusBadge :status="r.hidden ? 'hidden' : 'visible'" />
                  </td>
                  <td class="num fb-time-cell">{{ date(r.createdAt) }}</td>
                  <td class="actions">
                    <button
                      type="button"
                      class="admin-button"
                      @click.stop="chooseReview(r)"
                    >
                      Chi tiết <ArrowRight :size="14" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <footer v-if="total > 20" class="admin-pagination">
          <span class="num">
            {{ rows.length ? (page - 1) * 20 + 1 : 0 }}–{{
              Math.min(page * 20, total)
            }}
            / {{ total }}
          </span>
          <div class="admin-pagination-actions">
            <button
              type="button"
              class="admin-button"
              :disabled="page === 1 || loading"
              @click="changePage(-1)"
            >
              Trước
            </button>
            <button
              type="button"
              class="admin-button"
              :disabled="page * 20 >= total || loading"
              @click="changePage(1)"
            >
              Tiếp
            </button>
          </div>
        </footer>
      </template>
    </template>

    <!-- CHẾ ĐỘ 2A: CHI TIẾT BÁO CÁO DỊCH VỤ (Toàn trang) -->
    <template v-else-if="tab === 'reports' && selectedReport">
      <div class="fb-detail-topbar">
        <button type="button" class="admin-button" @click="backToList">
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

      <p v-if="error" class="admin-notice admin-error" role="alert">
        {{ error }}
      </p>
      <p v-if="success" class="admin-notice admin-notice--success" role="status">
        {{ success }}
      </p>

      <header class="fb-detail-hero">
        <div class="fb-detail-title-row">
          <h1>{{ selectedReport.serviceName || "Phiên dịch vụ" }}</h1>
          <StatusBadge
            :status="selectedReport.status"
            :label="states[selectedReport.status] || selectedReport.status"
            size="md"
          />
        </div>
        <p class="fb-detail-sub">
          {{
            selectedReport.reasonLabel ||
            reasons[selectedReport.reason] ||
            selectedReport.reason
          }}
          <template v-if="selectedReport.target">
            · Đối tượng:
            {{ selectedReport.target === "SERVICE" ? "Dịch vụ" : "Tài khoản" }}
          </template>
          · Gửi lúc {{ date(selectedReport.createdAt) }}
        </p>
      </header>

      <div class="fb-detail-layout">
        <div class="fb-detail-main">
          <section class="admin-card">
            <dl class="fb-meta-grid">
              <div class="fb-meta-cell">
                <dt>Người báo cáo</dt>
                <dd>
                  <RouterLink
                    :to="'/users/' + selectedReport.reporterId"
                    class="fb-entity-link"
                  >
                    {{
                      selectedReport.reporterName ||
                      shortId(selectedReport.reporterId)
                    }}
                  </RouterLink>
                </dd>
              </div>
              <div class="fb-meta-cell">
                <dt>Bên bị báo cáo</dt>
                <dd>
                  <RouterLink
                    :to="'/users/' + selectedReport.subjectId"
                    class="fb-entity-link"
                  >
                    {{
                      selectedReport.subjectName ||
                      shortId(selectedReport.subjectId)
                    }}
                  </RouterLink>
                </dd>
              </div>
              <div class="fb-meta-cell">
                <dt>Phiên liên quan</dt>
                <dd>
                  <span>
                    {{
                      selectedReport.sourceKind === "REQUEST"
                        ? "Yêu cầu dịch vụ"
                        : "Đặt trước / lấy hộ"
                    }}
                    ·
                    {{
                      sourceStates[selectedReport.sourceStatus] ||
                      selectedReport.sourceStatus ||
                      "—"
                    }}
                  </span>
                  <button
                    v-if="selectedReport.sourceId"
                    type="button"
                    class="fb-copy-id"
                    :title="selectedReport.sourceId"
                    @click="copyId(selectedReport.sourceId)"
                  >
                    <code>{{ shortId(selectedReport.sourceId) }}</code>
                    <Check
                      v-if="copiedId === selectedReport.sourceId"
                      :size="12"
                    />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div class="fb-meta-cell">
                <dt>Mã hồ sơ</dt>
                <dd>
                  <button
                    type="button"
                    class="fb-copy-id"
                    :title="selectedReport.id"
                    @click="copyId(selectedReport.id)"
                  >
                    <code>{{ selectedReport.id }}</code>
                    <Check v-if="copiedId === selectedReport.id" :size="12" />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
            </dl>
          </section>

          <ReportContextMap
            :points="reportMapPoints"
            title="Bản đồ vị trí & giai đoạn liên quan"
            empty-text="Báo cáo này chưa có dữ liệu tọa độ dịch vụ hoặc điểm kết nối để hiển thị."
          />

          <section class="admin-card">
            <h2 class="fb-card-title">
              <MessageSquareText :size="15" /> Nội dung phản ánh
            </h2>
            <div class="fb-statement-box">{{ selectedReport.statement }}</div>
          </section>

          <section class="admin-card">
            <h2 class="fb-card-title">
              <Paperclip :size="15" /> Bằng chứng đính kèm
              <span class="fb-sec-count">{{
                selectedReport.evidence?.length || 0
              }}</span>
            </h2>
            <p v-if="!selectedReport.evidence?.length" class="fb-muted-line">
              Không có tệp hoặc bằng chứng bổ sung.
            </p>
            <div v-else class="fb-evidence-list">
              <div
                v-for="(e, i) in selectedReport.evidence"
                :key="i"
                class="fb-evidence-item"
              >
                <FeedbackMedia :reference="e" :index="Number(i)" />
              </div>
            </div>
          </section>

          <section class="admin-card">
            <h2 class="fb-card-title">
              <Clock :size="15" /> Diễn biến giải trình & xử lý
              <span class="fb-sec-count">{{
                selectedReport.history?.length || 0
              }}</span>
            </h2>
            <p v-if="!selectedReport.history?.length" class="fb-muted-line">
              Chưa có giải trình hoặc quyết định nào được ghi nhận.
            </p>
            <ol v-else class="fb-timeline">
              <li v-for="(h, i) in selectedReport.history" :key="i">
                <div class="fb-tl-head">
                  <strong>{{
                    eventLabels[h.type] || "Cập nhật hồ sơ"
                  }}</strong>
                  <StatusBadge
                    v-if="h.outcome"
                    :status="h.outcome"
                    :label="outcomes[h.outcome] || h.outcome"
                  />
                  <time class="num">{{ date(h.at) }}</time>
                </div>
                <p class="fb-prose">{{ h.statement }}</p>
                <p
                  v-if="h.sanction"
                  :class="
                    isAppealAcceptedEntry(h)
                      ? 'fb-restore-note'
                      : 'fb-sanction-note'
                  "
                >
                  <strong>{{
                    isAppealAcceptedEntry(h)
                      ? "Hình thức mở khóa / khôi phục:"
                      : "Biện pháp xử lý:"
                  }}</strong>
                  {{ h.sanction }}
                </p>
                <small class="fb-tl-actor">{{
                  actorLabel(selectedReport, h.actorId)
                }}</small>
              </li>
            </ol>
          </section>
        </div>

        <aside class="fb-detail-side">
          <div class="admin-card">
            <h2 class="fb-card-title">
              {{ isAppealReview ? "Xem xét kháng cáo" : "Xử lý hồ sơ" }}
            </h2>
            <p class="fb-policy-note">
              <ShieldAlert :size="15" aria-hidden="true" />
              Lịch sử chỉ ghi nhận thao tác và xác nhận trong hệ thống. Quyết định
              không tự áp dụng hay tự gỡ chế tài tài khoản / đình chỉ dịch vụ.
            </p>

            <div
              v-if="targetServiceStatus || targetUserStatus"
              class="fb-live-status-card"
            >
              <strong class="fb-live-title">Trạng thái thực tế hiện tại</strong>
              <div v-if="targetServiceStatus" class="fb-live-row">
                <span>Dịch vụ:</span>
                <strong>{{
                  serviceStatusLabels[targetServiceStatus] || targetServiceStatus
                }}</strong>
              </div>
              <div v-if="targetUserStatus" class="fb-live-row">
                <span>Tài khoản:</span>
                <strong>{{
                  userStatusLabels[targetUserStatus] || targetUserStatus
                }}</strong>
              </div>

              <div
                v-if="
                  targetServiceStatus === 'SUSPENDED' &&
                  selectedReport.serviceId
                "
                class="fb-live-action"
              >
                <button
                  v-if="confirmRestoreAction !== 'unsuspend'"
                  type="button"
                  class="admin-button fb-restore-btn"
                  :disabled="restoreBusy || busy"
                  @click="confirmRestoreAction = 'unsuspend'"
                >
                  <RotateCcw :size="14" /> Gỡ đình chỉ dịch vụ
                </button>
                <div v-else class="fb-confirm-strip">
                  <p>Xác nhận gỡ đình chỉ và mở lại hoạt động dịch vụ này?</p>
                  <div class="fb-confirm-actions">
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
                v-if="targetUserStatus === 'LOCKED' && selectedReport.subjectId"
                class="fb-live-action"
              >
                <button
                  v-if="confirmRestoreAction !== 'unlock'"
                  type="button"
                  class="admin-button fb-restore-btn"
                  :disabled="restoreBusy || busy"
                  @click="confirmRestoreAction = 'unlock'"
                >
                  <ShieldCheck :size="14" /> Mở khóa tài khoản
                </button>
                <div v-else class="fb-confirm-strip">
                  <p>Xác nhận mở khóa tài khoản bị báo cáo này?</p>
                  <div class="fb-confirm-actions">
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
              v-if="selectedReport.serviceId || selectedReport.subjectId"
              class="fb-side-links"
            >
              <RouterLink
                v-if="selectedReport.serviceId"
                :to="'/services/' + selectedReport.serviceId"
                class="admin-button fb-side-link"
              >
                {{
                  selectedReportTarget === "SERVICE"
                    ? "Mở hồ sơ dịch vụ bị báo cáo"
                    : "Mở hồ sơ dịch vụ liên quan"
                }}
                <ExternalLink :size="14" />
              </RouterLink>
              <RouterLink
                v-if="selectedReport.subjectId"
                :to="'/users/' + selectedReport.subjectId"
                class="admin-button fb-side-link"
              >
                {{
                  selectedReportTarget === "SERVICE"
                    ? "Mở tài khoản chủ dịch vụ"
                    : "Mở hồ sơ tài khoản bị báo cáo"
                }}
                <ExternalLink :size="14" />
              </RouterLink>
            </div>

            <div
              v-if="isAppealReview && initialDecision"
              class="fb-initial-callout"
            >
              <strong>Quyết định ban đầu đang bị kháng cáo</strong>
              <p v-if="initialDecision.outcome">
                Kết quả:
                {{ outcomes[initialDecision.outcome] || initialDecision.outcome }}
              </p>
              <p v-if="initialDecision.sanction">
                Biện pháp đã ghi: {{ initialDecision.sanction }}
              </p>
            </div>

            <p v-if="isReportParty" class="admin-notice admin-notice--warning">
              Bạn là bên liên quan trong hồ sơ này. Một quản trị viên khác phải
              xem xét và ra quyết định.
            </p>

            <form
              v-else-if="['OPEN', 'APPEALED'].includes(selectedReport.status)"
              class="fb-decision-form"
              @submit.prevent="decide"
            >
              <label class="fb-field">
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

              <label class="fb-field">
                <span class="fb-field-label-row">
                  <span>Căn cứ và lý do quyết định *</span>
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
                  rows="4"
                  required
                  minlength="10"
                  maxlength="4000"
                  placeholder="Nêu rõ bằng chứng đã đối chiếu và lý do…"
                  :disabled="busy"
                />
              </label>

              <ReportSanctionSelector
                v-if="resolutionMode"
                v-model="sanction"
                :mode="resolutionMode"
                :target="selectedReportTarget"
                :target-name="
                  selectedReportTarget === 'SERVICE'
                    ? selectedReport.serviceName
                    : selectedReport.subjectName
                "
                :required="sanctionRequired"
                :disabled="busy"
                :reset-key="`${selectedReport.id}:${resolutionMode}`"
                @incomplete-change="sanctionIncomplete = $event"
              />

              <button
                type="submit"
                class="admin-button primary fb-submit-btn"
                :disabled="!canSubmitDecision"
              >
                {{
                  busy
                    ? "Đang lưu…"
                    : selectedReport.status === "APPEALED"
                      ? "Ghi kết quả kháng cáo"
                      : "Ghi quyết định"
                }}
              </button>
            </form>

            <p v-else class="fb-muted-line" style="margin-top: 12px">
              Hồ sơ này đã được quyết định hoặc kết thúc.
            </p>
          </div>
        </aside>
      </div>
    </template>

    <!-- CHẾ ĐỘ 2B: CHI TIẾT & KIỂM DUYỆT ĐÁNH GIÁ (Toàn trang) -->
    <template v-else-if="tab === 'reviews' && selectedReview">
      <div class="fb-detail-topbar">
        <button type="button" class="admin-button" @click="backToList">
          <ArrowLeft :size="15" /> Quay lại danh sách đánh giá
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

      <p v-if="error" class="admin-notice admin-error" role="alert">
        {{ error }}
      </p>
      <p v-if="success" class="admin-notice admin-notice--success" role="status">
        {{ success }}
      </p>

      <header class="fb-detail-hero">
        <div class="fb-detail-title-row">
          <h1>
            <RouterLink
              :to="'/services/' + selectedReview.serviceId"
              class="fb-entity-link"
            >
              {{ selectedReview.serviceName || "Dịch vụ" }}
            </RouterLink>
          </h1>
          <StatusBadge
            :status="selectedReview.hidden ? 'hidden' : 'visible'"
            size="md"
          />
        </div>
        <div class="fb-rating-line fb-rating-line--lg">
          <span
            class="fb-stars"
            :aria-label="`${selectedReview.rating} trên 5 sao`"
          >
            <Star
              v-for="n in 5"
              :key="n"
              :size="16"
              :class="n <= selectedReview.rating ? 'is-filled' : 'is-empty'"
            />
          </span>
          <strong class="num">{{ selectedReview.rating }} / 5</strong>
          <span class="fb-detail-sub">
            ·
            {{
              reviewSourceLabels[selectedReview.sourceKind] ||
              selectedReview.sourceKind
            }}
            · {{ date(selectedReview.createdAt) }}
          </span>
        </div>
      </header>

      <div class="fb-detail-layout">
        <div class="fb-detail-main">
          <section class="admin-card">
            <dl class="fb-meta-grid">
              <div class="fb-meta-cell">
                <dt>Người đánh giá</dt>
                <dd>
                  <RouterLink
                    v-if="selectedReview.reviewerId"
                    :to="'/users/' + selectedReview.reviewerId"
                    class="fb-entity-link"
                  >
                    {{
                      selectedReview.reviewerName ||
                      shortId(selectedReview.reviewerId)
                    }}
                  </RouterLink>
                  <span v-else>—</span>
                </dd>
              </div>
              <div class="fb-meta-cell">
                <dt>Nguồn phát sinh</dt>
                <dd>
                  <span>{{
                    reviewSourceLabels[selectedReview.sourceKind] ||
                    selectedReview.sourceKind ||
                    "—"
                  }}</span>
                  <button
                    v-if="
                      selectedReview.sourceId &&
                      selectedReview.sourceKind !== 'SERVICE'
                    "
                    type="button"
                    class="fb-copy-id"
                    :title="selectedReview.sourceId"
                    @click="copyId(selectedReview.sourceId)"
                  >
                    <code>{{ shortId(selectedReview.sourceId) }}</code>
                    <Check
                      v-if="copiedId === selectedReview.sourceId"
                      :size="12"
                    />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div class="fb-meta-cell">
                <dt>Mã đánh giá</dt>
                <dd>
                  <button
                    type="button"
                    class="fb-copy-id"
                    :title="selectedReview.id"
                    @click="copyId(selectedReview.id)"
                  >
                    <code>{{ selectedReview.id }}</code>
                    <Check v-if="copiedId === selectedReview.id" :size="12" />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
            </dl>
          </section>

          <section class="admin-card">
            <h2 class="fb-card-title">
              <MessageSquareText :size="15" /> Nội dung nhận xét
            </h2>
            <div class="fb-statement-box">
              {{
                selectedReview.comment ||
                "Người dùng chỉ chấm sao, không để lại nhận xét bằng chữ."
              }}
            </div>
          </section>

          <section v-if="selectedReview.media?.length" class="admin-card">
            <h2 class="fb-card-title">
              <Paperclip :size="15" /> Ảnh / tệp đính kèm
              <span class="fb-sec-count">{{
                selectedReview.media.length
              }}</span>
            </h2>
            <div class="fb-evidence-list">
              <div
                v-for="(item, i) in selectedReview.media"
                :key="item"
                class="fb-evidence-item"
              >
                <FeedbackMedia :reference="item" :index="Number(i)" />
              </div>
            </div>
          </section>

          <section class="admin-card">
            <h2 class="fb-card-title">
              <Clock :size="15" /> Lịch sử kiểm duyệt
              <span class="fb-sec-count">{{
                selectedReview.moderationHistory?.length || 0
              }}</span>
            </h2>
            <p
              v-if="!selectedReview.moderationHistory?.length"
              class="fb-muted-line"
            >
              Đánh giá này chưa từng bị ẩn hoặc chỉnh sửa trạng thái kiểm duyệt.
            </p>
            <ol v-else class="fb-timeline">
              <li
                v-for="(h, idx) in selectedReview.moderationHistory"
                :key="(h.createdAt || h.at || idx) + h.actorId"
              >
                <div class="fb-tl-head">
                  <StatusBadge
                    :status="h.hidden ? 'hidden' : 'visible'"
                    :label="h.hidden ? 'Đã ẩn đánh giá' : 'Hiển thị lại'"
                  />
                  <time class="num">{{ date(h.at || h.createdAt) }}</time>
                </div>
                <p class="fb-prose">{{ h.reason }}</p>
                <small class="fb-tl-actor"
                  >Quản trị viên · {{ shortId(h.actorId) }}</small
                >
              </li>
            </ol>
          </section>
        </div>

        <aside class="fb-detail-side">
          <div class="admin-card">
            <h2 class="fb-card-title">
              {{
                selectedReview.hidden
                  ? "Khôi phục hiển thị"
                  : "Kiểm duyệt đánh giá"
              }}
            </h2>
            <p class="fb-policy-note">
              <ShieldAlert :size="15" aria-hidden="true" />
              Điểm và nội dung gốc luôn được lưu giữ khi ẩn. Mọi thay đổi đều
              được ghi vào lịch sử kiểm duyệt.
            </p>

            <p v-if="isReviewParty" class="admin-notice admin-notice--warning">
              Bạn là bên liên quan đến đánh giá này nên không thể tự kiểm duyệt.
            </p>

            <form
              v-else
              class="fb-decision-form"
              @submit.prevent="moderate(selectedReview)"
            >
              <label class="fb-field">
                <span class="fb-field-label-row">
                  <span>Lý do kiểm duyệt *</span>
                  <small
                    class="num"
                    :class="{ 'is-ready': moderationReason.trim().length >= 10 }"
                  >
                    {{ moderationReason.trim().length }} / 10+
                  </small>
                </span>
                <textarea
                  v-model="moderationReason"
                  class="admin-input"
                  rows="4"
                  required
                  minlength="10"
                  maxlength="1000"
                  placeholder="Nhập căn cứ cụ thể trước khi ẩn hoặc hiển thị lại đánh giá này…"
                  :disabled="busy"
                />
              </label>

              <button
                type="submit"
                class="admin-button fb-submit-btn"
                :class="selectedReview.hidden ? 'primary' : 'danger'"
                :disabled="busy || moderationReason.trim().length < 10"
              >
                {{
                  busy
                    ? "Đang cập nhật…"
                    : selectedReview.hidden
                      ? "Hiển thị lại đánh giá"
                      : "Xác nhận ẩn đánh giá"
                }}
              </button>
            </form>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
.fb-heading {
  margin-bottom: 18px;
}
.fb-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fb-link-btn {
  font-size: 13px;
  color: var(--color-primary-ink);
}
.fb-tabs {
  margin-bottom: 16px;
}
.fb-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.fb-tab-count {
  font-size: 11px;
  font-weight: 500;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.fb-filterbar {
  margin: 0 0 12px;
}
.fb-filter-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Table */
.fb-clickable-row {
  cursor: pointer;
}
.fb-cell-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 6px;
}
.fb-chip {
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
.fb-chip--muted {
  color: var(--text-muted);
}
.fb-cell-excerpt {
  margin: 0;
  max-width: 360px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-main);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.fb-time-cell {
  white-space: nowrap;
  color: var(--text-muted);
  font-size: 13px;
}

.fb-rating-line {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.fb-rating-line--lg {
  margin-top: 8px;
  flex-wrap: wrap;
}
.fb-stars {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.fb-stars .is-filled {
  color: var(--color-warning);
  fill: var(--color-warning);
}
.fb-stars .is-empty {
  color: var(--border-hover);
}
.fb-rating-num {
  font-size: 12.5px;
}

/* Full-page detail view */
.fb-detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}
.fb-detail-hero {
  margin-bottom: 20px;
}
.fb-detail-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.fb-detail-title-row h1 {
  font-size: 22px;
  font-weight: 600;
  margin: 0;
  line-height: 1.35;
}
.fb-detail-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}
.fb-detail-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 20px;
  align-items: start;
}
.fb-detail-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.fb-detail-side {
  min-width: 0;
  position: sticky;
  top: 16px;
}
.fb-card-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 12px;
}
.fb-sec-count {
  font-weight: 500;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}
.fb-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
  margin: 0;
}
.fb-meta-cell dt {
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.fb-meta-cell dd {
  margin: 0;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fb-entity-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-primary-ink);
  font-weight: 500;
  text-decoration: none;
}
.fb-entity-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.fb-copy-id {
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
.fb-copy-id code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.fb-statement-box {
  padding: 14px 16px;
  border-radius: 6px;
  background: var(--bg-surface-subtle);
  font-size: 13.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.fb-muted-line {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}
.fb-evidence-list {
  display: grid;
  gap: 10px;
}
.fb-evidence-item {
  padding: 10px 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-app);
}
.fb-timeline {
  list-style: none;
  margin: 0;
  padding: 0 0 0 16px;
  border-left: 2px solid var(--border-subtle);
  display: grid;
  gap: 12px;
}
.fb-timeline li {
  padding: 12px 14px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
}
.fb-tl-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.fb-tl-head strong {
  font-size: 13px;
  font-weight: 600;
}
.fb-tl-head time {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-muted);
}
.fb-prose {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.fb-sanction-note {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--color-warning-subtle);
  color: var(--color-warning);
  font-size: 12.5px;
}
.fb-restore-note {
  margin: 8px 0 0;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
  font-size: 12.5px;
}
.fb-live-status-card,
.fb-initial-callout {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
  padding: 11px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  font-size: 12.5px;
}
.fb-live-title {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
}
.fb-live-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.fb-live-action {
  display: grid;
  gap: 6px;
  padding-top: 4px;
}
.fb-restore-btn {
  width: 100%;
  color: var(--color-primary-ink);
  border-color: rgba(17, 105, 93, 0.35);
}
.fb-confirm-strip {
  display: grid;
  gap: 8px;
  padding: 9px 10px;
  border-radius: 6px;
  background: var(--bg-surface);
  border: 1px solid var(--border-hover);
}
.fb-confirm-strip p,
.fb-initial-callout p {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.45;
}
.fb-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.fb-tl-actor {
  display: block;
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-muted);
}
.fb-policy-note {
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
.fb-policy-note svg {
  flex-shrink: 0;
  margin-top: 2px;
}
.fb-side-links {
  display: grid;
  gap: 8px;
  margin-bottom: 14px;
}
.fb-side-links .fb-side-link {
  margin-bottom: 0;
}
.fb-side-link {
  width: 100%;
  margin-bottom: 14px;
  font-size: 13px;
  color: var(--color-primary-ink);
}
.fb-decision-form {
  display: grid;
  gap: 14px;
}
.fb-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
}
.fb-field-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.fb-field-label-row small {
  font-size: 11.5px;
  font-weight: 400;
  color: var(--text-muted);
}
.fb-field-label-row small.is-ready {
  color: var(--color-success);
}
.fb-submit-btn {
  width: 100%;
}
.num {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1024px) {
  .fb-detail-layout {
    grid-template-columns: 1fr;
  }
  .fb-detail-side {
    position: static;
  }
}
@media (max-width: 640px) {
  .fb-meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
