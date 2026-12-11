<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  Clock,
  SlidersHorizontal,
} from "lucide-vue-next";
import { adminApi } from "@/services/api";
import { useAdminAuthStore } from "@/store/auth";
import StatusBadge from "@/ui/components/StatusBadge.vue";
import ConfirmDialog from "@/ui/components/ConfirmDialog.vue";
import ReportContextMap, {
  type ReportMapPoint,
} from "@/ui/components/ReportContextMap.vue";

const route = useRoute();
const auth = useAdminAuthStore();
const data = ref<any>(null),
  error = ref(""),
  notice = ref(""),
  busy = ref(false),
  loading = ref(false);

const incidentMode = computed(() => route.name === "AdminBookingIncidents");
const incidentTab = ref<"cancellations" | "restrictions">("cancellations");

const policyModule = ref<"ride_hailing" | "order_food" | "delivery">(
  "ride_hailing",
);
const policyTabs: Record<"ride_hailing" | "order_food" | "delivery", string> = {
  ride_hailing: "Đặt xe & Hỗ trợ",
  order_food: "Đặt món",
  delivery: "Giao hàng",
};

interface PolicyGroup {
  title: string;
  description: string;
  fields: [string, string, string][];
}

const ridePolicyGroups: PolicyGroup[] = [
  {
    title: "Thời gian phản hồi",
    description:
      "Giới hạn thời gian chờ nhà cung cấp tiếp nhận yêu cầu trực tiếp hoặc chờ khách chọn đề nghị.",
    fields: [
      ["directSeconds", "Phản hồi yêu cầu trực tiếp", "giây"],
      ["offerSeconds", "Thời gian chọn đề nghị", "giây"],
    ],
  },
  {
    title: "Thời hạn yêu cầu công khai",
    description:
      "Khoảng thời gian hợp lệ cho yêu cầu phát công khai; mức mặc định phải nằm giữa tối thiểu và tối đa.",
    fields: [
      ["publicMinSeconds", "Tối thiểu", "giây"],
      ["publicDefaultSeconds", "Mặc định", "giây"],
      ["publicMaxSeconds", "Tối đa", "giây"],
    ],
  },
  {
    title: "Xét hạn chế kết nối",
    description:
      "Ngưỡng vi phạm hủy sau ghép nối trong cửa sổ thống kê để xét áp dụng hạn chế tạm thời.",
    fields: [
      ["violationThreshold", "Số vi phạm để xét hạn chế", "lần"],
      ["violationWindowDays", "Khoảng thống kê vi phạm", "ngày"],
      ["restrictionMinutes", "Thời gian hạn chế", "phút"],
    ],
  },
];

const policyGroups = computed<PolicyGroup[]>(() => {
  if (policyModule.value === "ride_hailing") return ridePolicyGroups;
  if (policyModule.value === "order_food")
    return [
      {
        title: "Xác nhận đặt món",
        description:
          "Thời hạn tính từ lúc khách gửi đơn để quán xác nhận tiếp nhận hoặc từ chối.",
        fields: [
          ["responseSeconds", "Thời gian quán nhận hoặc từ chối đơn", "giây"],
        ],
      },
      {
        title: "Sau khi món sẵn sàng",
        description:
          "Đơn món đã sẵn sàng sẽ tự động hoàn tất khi hết hạn nếu khách chưa gửi phản ánh.",
        fields: [
          ["confirmHours", "Thời gian chờ khách xác nhận đã lấy món", "giờ"],
        ],
      },
    ];
  return [
    {
      title: "Gửi yêu cầu giao hàng",
      description:
        "Thời gian phản hồi trực tiếp và ba mức thời hạn công khai tăng dần (ngắn < trung bình < dài).",
      fields: [
        ["directSeconds", "Thời gian phản hồi yêu cầu trực tiếp", "giây"],
        ["publicShortMinutes", "Thời hạn công khai ngắn (mặc định)", "phút"],
        ["publicMediumMinutes", "Thời hạn công khai trung bình", "phút"],
        ["publicLongMinutes", "Thời hạn công khai dài", "phút"],
      ],
    },
    {
      title: "Sau khi giao hàng",
      description:
        "Đơn giao hàng sẽ tự động hoàn tất khi hết hạn xác nhận nếu khách chưa gửi phản ánh.",
      fields: [
        ["confirmHours", "Thời gian chờ khách xác nhận đã nhận", "giờ"],
      ],
    },
  ];
});

const currentPolicy = computed(() =>
  policyModule.value === "ride_hailing"
    ? data.value?.policy
    : data.value?.policies?.[policyModule.value],
);

const invalidPublicDuration = computed(
  () =>
    data.value &&
    (data.value.policy.publicMinSeconds >
      data.value.policy.publicDefaultSeconds ||
      data.value.policy.publicDefaultSeconds >
        data.value.policy.publicMaxSeconds),
);

const invalidDeliveryDurations = computed(() => {
  const policy = data.value?.policies?.delivery;
  return (
    policy &&
    !(
      policy.publicShortMinutes < policy.publicMediumMinutes &&
      policy.publicMediumMinutes < policy.publicLongMinutes
    )
  );
});

const invalidPolicy = computed(() =>
  policyModule.value === "ride_hailing"
    ? invalidPublicDuration.value
    : policyModule.value === "delivery" && invalidDeliveryDurations.value,
);

function savePolicy() {
  if (!currentPolicy.value || invalidPolicy.value) return;
  const module = policyModule.value;
  const endpoint =
    module === "ride_hailing"
      ? "/connections/admin/policy"
      : "/service-connections/admin/policies/" + module;
  void save(
    endpoint,
    { policy: currentPolicy.value },
    "Đã lưu chính sách " + policyTabs[module].toLowerCase() + ".",
  );
}

// Incident mode states
const cancellationFilter = ref("pending");
const cancellationSearch = ref("");
const restrictionFilter = ref("active");
const restrictionSearch = ref("");
const selectedCancellationId = ref<string | null>(null);
const assessForm = ref({
  responsibleId: "",
  qualified: false,
  applyRestriction: false,
  reviewReason: "",
});
const revokeTarget = ref<any>(null);
const revokeReason = ref("");
const copiedId = ref("");

const short = (id?: string) => (id ? id.slice(0, 8) : "—");
const time = (v: any) => (v ? new Date(v).toLocaleString("vi-VN") : "—");

function assessmentsFor(requestId: string) {
  return (
    data.value?.assessments?.filter((a: any) => a.request_id === requestId) ??
    []
  );
}

function isReviewed(requestId: string) {
  return assessmentsFor(requestId).length > 0;
}

function restrictionStatus(r: any): "active" | "expired" | "revoked" {
  if (r.revoked_at) return "revoked";
  return new Date(r.expires_at) > new Date() ? "active" : "expired";
}

const allCancellations = computed<any[]>(
  () => data.value?.cancellations?.filter((c: any) => c.afterMatching) ?? [],
);

const allRestrictions = computed<any[]>(() => data.value?.restrictions ?? []);

const cancellations = computed(() => {
  const q = cancellationSearch.value.trim().toLowerCase();
  return allCancellations.value.filter((c: any) => {
    const reviewed = isReviewed(c.requestId);
    if (cancellationFilter.value === "pending" && reviewed) return false;
    if (cancellationFilter.value === "reviewed" && !reviewed) return false;
    if (!q) return true;
    return [c.requestId, c.reason, c.customerId, c.providerId]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });
});

const selectedCancellation = computed(
  () =>
    allCancellations.value.find(
      (c) => c.requestId === selectedCancellationId.value,
    ) || null,
);

const cancellationMapPoints = computed<ReportMapPoint[]>(() => {
  const c = selectedCancellation.value;
  if (!c) return [];
  const pts: ReportMapPoint[] = [];
  const reviewed = isReviewed(c.requestId);

  if (c.servicePoint) {
    pts.push({
      id: "service-point",
      step: "S",
      title: "Vị trí dịch vụ tiếp nhận",
      stageLabel: "Giai đoạn 1 · Ghép nối thành công",
      statusText: "Đã nhận yêu cầu",
      tone: "done",
      lat: c.servicePoint.lat,
      lng: c.servicePoint.lng,
    });
  }

  if (c.pickup) {
    const arrived = c.progress === "ARRIVED";
    pts.push({
      id: "pickup",
      step: reviewed ? "1" : "!",
      title: "Điểm đón / hỗ trợ",
      stageLabel: arrived
        ? "Giai đoạn 2 · Đã báo đến điểm đón"
        : "Giai đoạn 2 · Di chuyển đón / phát sinh hủy",
      statusText: arrived
        ? "Đã đến điểm đón · Hủy sau ghép nối"
        : "Hủy sau ghép nối",
      tone: "issue",
      lat: c.pickup.lat,
      lng: c.pickup.lng,
      timestamp: c.at ? time(c.at) : undefined,
      detail: c.reason || "Không có lý do hủy chi tiết.",
    });
  }

  if (c.destination) {
    pts.push({
      id: "destination",
      step: "2",
      title: "Điểm đến dự kiến",
      stageLabel: "Giai đoạn 3 · Hoàn thành chuyến",
      statusText: "Chưa thực hiện do hủy chuyến",
      tone: "neutral",
      lat: c.destination.lat,
      lng: c.destination.lng,
    });
  }

  return pts;
});

const restrictions = computed(() => {
  const q = restrictionSearch.value.trim().toLowerCase();
  return allRestrictions.value.filter((r: any) => {
    const st = restrictionStatus(r);
    if (restrictionFilter.value && st !== restrictionFilter.value) return false;
    if (!q) return true;
    return [r.user_id, r.reason, r.module_code]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });
});

function selectCancellation(c: any) {
  selectedCancellationId.value = c.requestId;
  assessForm.value = {
    responsibleId: "",
    qualified: false,
    applyRestriction: false,
    reviewReason: "",
  };
  notice.value = "";
  error.value = "";
}

function openRevokeDialog(r: any) {
  revokeTarget.value = r;
  revokeReason.value = "";
  error.value = "";
}

async function confirmRevoke() {
  if (!revokeTarget.value || !revokeReason.value.trim()) return;
  const targetId = revokeTarget.value.id;
  await save(
    `/connections/admin/restrictions/${targetId}/revoke`,
    { reason: revokeReason.value.trim() },
    "Đã gỡ hạn chế dịch vụ.",
  );
  if (!error.value) {
    revokeTarget.value = null;
    revokeReason.value = "";
  }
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
  loading.value = true;
  error.value = "";
  try {
    const next = await adminApi.get<any>("/connections/configuration", {
      adminPrefix: false,
    });
    if (!next.admin) throw Error("Cần quyền quản trị");
    data.value = next;
    if (!incidentMode.value) {
      const capabilities = await adminApi.get<any>(
        "/service-connections/capabilities",
        { adminPrefix: false },
      );
      data.value = { ...next, policies: capabilities.policies };
    }
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : "Không thể tải cấu hình kết nối.";
  } finally {
    loading.value = false;
  }
}

async function save(path: string, body: any, message: string) {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  notice.value = "";
  try {
    await adminApi.post(path, body, {
      adminPrefix: false,
      headers: { "Idempotency-Key": crypto.randomUUID() },
    });
    notice.value = message;
    await load();
  } catch (e: any) {
    error.value = e?.message || "Không thể lưu thao tác.";
  } finally {
    busy.value = false;
  }
}

async function submitAssess() {
  const c = selectedCancellation.value;
  if (
    !c ||
    !assessForm.value.responsibleId ||
    !assessForm.value.reviewReason.trim()
  )
    return;
  await save(
    "/connections/admin/assess",
    {
      requestId: c.requestId,
      responsibleId: assessForm.value.responsibleId,
      qualified: !!assessForm.value.qualified,
      applyRestriction: !!assessForm.value.applyRestriction,
      reason: assessForm.value.reviewReason.trim(),
    },
    "Đã lưu quyết định xét duyệt hủy sau ghép nối.",
  );
  if (!error.value) {
    assessForm.value = {
      responsibleId: "",
      qualified: false,
      applyRestriction: false,
      reviewReason: "",
    };
  }
}

watch(
  () => assessForm.value.qualified,
  (val) => {
    if (!val) assessForm.value.applyRestriction = false;
  },
);

watch(incidentMode, () => {
  selectedCancellationId.value = null;
  void load();
}, { immediate: true });
</script>

<template>
  <div class="admin-page bc-page">
    <!-- CHẾ ĐỘ CHI TIẾT CA HỦY (Toàn trang) -->
    <template v-if="incidentMode && selectedCancellation">
      <div class="bc-detail-topbar">
        <button
          type="button"
          class="admin-button"
          @click="selectedCancellationId = null"
        >
          <ArrowLeft :size="15" /> Quay lại danh sách ca hủy
        </button>
        <button
          class="admin-button"
          type="button"
          :disabled="busy || loading"
          @click="load"
        >
          <RefreshCw :size="15" /> Làm mới
        </button>
      </div>

      <p v-if="error" role="alert" class="admin-notice admin-error">
        {{ error }}
      </p>
      <p v-if="notice" role="status" class="admin-notice admin-notice--success">
        {{ notice }}
      </p>

      <header class="bc-detail-hero">
        <div class="bc-detail-title-row">
          <h1 class="num">
            Yêu cầu #{{ short(selectedCancellation.requestId) }}
          </h1>
          <StatusBadge
            :status="
              isReviewed(selectedCancellation.requestId) ? 'decided' : 'open'
            "
            :label="
              isReviewed(selectedCancellation.requestId)
                ? 'Đã quyết định'
                : 'Chưa xét duyệt'
            "
            size="md"
          />
        </div>
        <p class="bc-detail-sub">
          Hủy sau ghép nối · Xác minh đúng bên chịu trách nhiệm trước khi tính
          vi phạm.
        </p>
      </header>

      <div class="bc-detail-layout">
        <div class="bc-detail-main">
          <section class="admin-card">
            <dl class="bc-meta-grid">
              <div class="bc-meta-cell">
                <dt>Tài khoản khách</dt>
                <dd>
                  <RouterLink
                    v-if="selectedCancellation.customerId"
                    :to="'/users/' + selectedCancellation.customerId"
                    class="bc-entity-link"
                  >
                    Mở hồ sơ khách <ExternalLink :size="13" />
                  </RouterLink>
                  <button
                    v-if="selectedCancellation.customerId"
                    type="button"
                    class="bc-copy-id"
                    :title="selectedCancellation.customerId"
                    @click="copyId(selectedCancellation.customerId)"
                  >
                    <code>{{ short(selectedCancellation.customerId) }}</code>
                    <Check
                      v-if="copiedId === selectedCancellation.customerId"
                      :size="12"
                    />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div class="bc-meta-cell">
                <dt>Tài khoản chủ dịch vụ</dt>
                <dd>
                  <template v-if="selectedCancellation.providerId">
                    <RouterLink
                      :to="'/users/' + selectedCancellation.providerId"
                      class="bc-entity-link"
                    >
                      Mở hồ sơ chủ dịch vụ <ExternalLink :size="13" />
                    </RouterLink>
                    <button
                      type="button"
                      class="bc-copy-id"
                      :title="selectedCancellation.providerId"
                      @click="copyId(selectedCancellation.providerId)"
                    >
                      <code>{{ short(selectedCancellation.providerId) }}</code>
                      <Check
                        v-if="copiedId === selectedCancellation.providerId"
                        :size="12"
                      />
                      <Copy v-else :size="12" />
                    </button>
                  </template>
                  <span v-else class="bc-muted-line">Chưa xác định</span>
                </dd>
              </div>
              <div class="bc-meta-cell">
                <dt>Mã yêu cầu đầy đủ</dt>
                <dd>
                  <button
                    type="button"
                    class="bc-copy-id"
                    :title="selectedCancellation.requestId"
                    @click="copyId(selectedCancellation.requestId)"
                  >
                    <code>{{ selectedCancellation.requestId }}</code>
                    <Check
                      v-if="copiedId === selectedCancellation.requestId"
                      :size="12"
                    />
                    <Copy v-else :size="12" />
                  </button>
                </dd>
              </div>
              <div v-if="selectedCancellation.at" class="bc-meta-cell">
                <dt>Thời điểm hủy</dt>
                <dd class="num">{{ time(selectedCancellation.at) }}</dd>
              </div>
            </dl>
          </section>

          <ReportContextMap
            :points="cancellationMapPoints"
            title="Bản đồ điểm đón, điểm đến & giai đoạn phát sinh hủy"
            empty-text="Yêu cầu hủy này chưa có dữ liệu tọa độ điểm đón hoặc điểm đến."
          />

          <section class="admin-card">
            <h2 class="bc-card-title">Lý do hủy được ghi nhận</h2>
            <div class="bc-statement-box">
              {{ selectedCancellation.reason || "Không có lý do hủy chi tiết." }}
            </div>
          </section>

          <section class="admin-card">
            <h2 class="bc-card-title">
              <Clock :size="15" /> Quyết định đã ghi nhận
              <span class="bc-sec-count">{{
                assessmentsFor(selectedCancellation.requestId).length
              }}</span>
            </h2>
            <p
              v-if="!assessmentsFor(selectedCancellation.requestId).length"
              class="bc-muted-line"
            >
              Chưa có quyết định xét duyệt nào cho yêu cầu này.
            </p>
            <ol v-else class="bc-timeline">
              <li
                v-for="a in assessmentsFor(selectedCancellation.requestId)"
                :key="a.responsible_id + (a.reviewed_at || '')"
              >
                <div class="bc-tl-head">
                  <strong>
                    {{
                      a.responsible_id === selectedCancellation.customerId
                        ? "Khách hàng"
                        : a.responsible_id === selectedCancellation.providerId
                          ? "Chủ dịch vụ"
                          : "Tài khoản"
                    }}
                    · #{{ short(a.responsible_id) }}
                  </strong>
                  <StatusBadge
                    :status="a.qualified ? 'substantiated' : 'unsubstantiated'"
                    :label="
                      a.qualified ? 'Tính vi phạm' : 'Không tính vi phạm'
                    "
                  />
                  <time v-if="a.reviewed_at" class="num">{{
                    time(a.reviewed_at)
                  }}</time>
                </div>
                <p class="bc-prose">{{ a.reason }}</p>
              </li>
            </ol>
          </section>
        </div>

        <aside class="bc-detail-side">
          <div class="admin-card">
            <h2 class="bc-card-title">Ghi nhận xét duyệt</h2>
            <p class="bc-policy-note">
              <ShieldAlert :size="15" aria-hidden="true" />
              Người bấm hủy không mặc nhiên là bên chịu trách nhiệm. Hãy xác minh
              đúng bên có lỗi trước khi tính vi phạm.
            </p>

            <p
              v-if="
                auth.user?.id &&
                [selectedCancellation.customerId, selectedCancellation.providerId].includes(
                  auth.user.id,
                )
              "
              class="admin-notice admin-notice--warning"
              role="status"
            >
              Bạn là bên liên quan trong phiên hủy này. Vui lòng để quản trị viên khác xét duyệt để tránh xung đột lợi ích.
            </p>
            <form v-else class="bc-decision-form" @submit.prevent="submitAssess">
              <label class="bc-field">
                <span>Bên chịu trách nhiệm *</span>
                <select
                  v-model="assessForm.responsibleId"
                  class="admin-input"
                  required
                  :disabled="busy"
                >
                  <option disabled value="">Chọn bên đã xác minh</option>
                  <option :value="selectedCancellation.customerId">
                    Khách · #{{ short(selectedCancellation.customerId) }}
                  </option>
                  <option
                    v-if="selectedCancellation.providerId"
                    :value="selectedCancellation.providerId"
                  >
                    Chủ dịch vụ · #{{ short(selectedCancellation.providerId) }}
                  </option>
                </select>
              </label>

              <div class="bc-checks">
                <label class="bc-check-row">
                  <input
                    v-model="assessForm.qualified"
                    type="checkbox"
                    :disabled="busy"
                  />
                  <span>
                    <strong>Xác nhận vi phạm hợp lệ</strong>
                    <small>Cộng 1 lần vi phạm vào hồ sơ bên chịu trách nhiệm.</small>
                  </span>
                </label>
                <label
                  class="bc-check-row"
                  :class="{ 'is-disabled': !assessForm.qualified }"
                >
                  <input
                    v-model="assessForm.applyRestriction"
                    type="checkbox"
                    :disabled="!assessForm.qualified || busy"
                  />
                  <span>
                    <strong>Phê duyệt hạn chế nếu đủ ngưỡng</strong>
                    <small>Áp dụng hạn chế kết nối tạm thời nếu đạt ngưỡng chính sách.</small>
                  </span>
                </label>
              </div>

              <label class="bc-field">
                <span>Lý do quyết định *</span>
                <textarea
                  v-model="assessForm.reviewReason"
                  class="admin-input"
                  rows="3"
                  required
                  maxlength="1000"
                  placeholder="Ghi rõ căn cứ xác minh trách nhiệm hủy chuyến…"
                  :disabled="busy"
                />
              </label>

              <button
                type="submit"
                class="admin-button primary bc-submit-btn"
                :disabled="
                  busy ||
                  !assessForm.responsibleId ||
                  !assessForm.reviewReason.trim() ||
                  (assessForm.applyRestriction && !assessForm.qualified)
                "
              >
                {{ busy ? "Đang lưu…" : "Ghi quyết định" }}
              </button>
            </form>
          </div>
        </aside>
      </div>
    </template>

    <!-- CHẾ ĐỘ DANH SÁCH / CHÍNH SÁCH -->
    <template v-else>
      <header class="admin-heading bc-heading">
        <div>
          <h1>
            {{ incidentMode ? "Hủy & hạn chế đặt xe" : "Chính sách dịch vụ" }}
          </h1>
          <p>
            {{
              incidentMode
                ? "Xác minh trách nhiệm các ca hủy sau ghép nối và kiểm soát hạn chế kết nối tài khoản."
                : "Thiết lập thời hạn phản hồi, thời hạn công khai và ngưỡng xét hạn chế theo từng chức năng."
            }}
          </p>
        </div>
        <div class="bc-head-actions">
          <RouterLink
            v-if="incidentMode"
            to="/booking"
            class="admin-button bc-link-btn"
          >
            <SlidersHorizontal :size="14" /> Chính sách dịch vụ
          </RouterLink>
          <RouterLink
            v-else
            to="/booking-incidents"
            class="admin-button bc-link-btn"
          >
            Hủy & hạn chế đặt xe <ExternalLink :size="14" />
          </RouterLink>
          <button
            class="admin-button"
            type="button"
            :disabled="busy || loading"
            @click="load"
          >
            <RefreshCw :size="15" />
            {{ loading ? "Đang tải…" : "Làm mới" }}
          </button>
        </div>
      </header>

      <p v-if="error" role="alert" class="admin-notice admin-error">
        {{ error }}
      </p>
      <p v-if="notice" role="status" class="admin-notice admin-notice--success">
        {{ notice }}
      </p>
      <p v-if="loading && !data" role="status" class="admin-empty">
        Đang tải dữ liệu…
      </p>

      <template v-if="data">
        <!-- CHẾ ĐỘ 1: CHÍNH SÁCH DỊCH VỤ (/booking) -->
        <template v-if="!incidentMode">
          <nav class="admin-tabs bc-tabs" aria-label="Chọn chính sách dịch vụ">
            <button
              v-for="(label, module) in policyTabs"
              :key="module"
              type="button"
              :aria-current="policyModule === module ? 'page' : undefined"
              :disabled="busy || loading"
              @click="
                policyModule = module;
                notice = '';
              "
            >
              {{ label }}
            </button>
          </nav>

          <form
            v-if="currentPolicy"
            :key="policyModule"
            class="bc-policy-form"
            @submit.prevent="savePolicy"
          >
            <section
              v-for="group in policyGroups"
              :key="group.title"
              class="bc-policy-row"
            >
              <div class="bc-policy-info">
                <h2>{{ group.title }}</h2>
                <p>{{ group.description }}</p>
              </div>
              <div class="bc-policy-panel">
                <div class="bc-policy-fields">
                  <label
                    v-for="[key, label, unit] in group.fields"
                    :key="key"
                    class="bc-policy-field"
                  >
                    <span>{{ label }}</span>
                    <div class="bc-unit-input">
                      <input
                        v-model.number="currentPolicy[key]"
                        type="number"
                        min="1"
                        step="1"
                        required
                        :disabled="busy"
                      />
                      <span class="bc-unit">{{ unit }}</span>
                    </div>
                  </label>
                </div>
              </div>
            </section>

            <p
              v-if="policyModule === 'ride_hailing' && invalidPublicDuration"
              role="alert"
              class="admin-notice admin-error"
            >
              Thời hạn mặc định phải nằm giữa mức tối thiểu và tối đa.
            </p>
            <p
              v-if="policyModule === 'delivery' && invalidDeliveryDurations"
              role="alert"
              class="admin-notice admin-error"
            >
              Ba thời hạn công khai phải tăng dần (ngắn &lt; trung bình &lt; dài).
            </p>

            <footer class="bc-policy-footer">
              <button
                type="submit"
                class="admin-button primary"
                :disabled="busy || loading || invalidPolicy"
              >
                {{
                  busy
                    ? "Đang lưu…"
                    : `Lưu chính sách ${policyTabs[policyModule].toLowerCase()}`
                }}
              </button>
            </footer>
          </form>

          <p v-else-if="!loading" class="admin-empty">
            Chưa tải được chính sách cho nhóm chức năng này.
          </p>
        </template>

        <!-- CHẾ ĐỘ 2: HỦY & HẠN CHẾ ĐẶT XE (/booking-incidents) -->
        <template v-else>
          <nav class="admin-tabs bc-tabs" aria-label="Khu vực xử lý sự cố đặt xe">
            <button
              type="button"
              :aria-current="
                incidentTab === 'cancellations' ? 'page' : undefined
              "
              @click="incidentTab = 'cancellations'"
            >
              Xét duyệt hủy sau ghép nối
              <span class="bc-tab-count">{{ allCancellations.length }}</span>
            </button>
            <button
              type="button"
              :aria-current="
                incidentTab === 'restrictions' ? 'page' : undefined
              "
              @click="incidentTab = 'restrictions'"
            >
              Hạn chế dịch vụ
              <span class="bc-tab-count">{{ allRestrictions.length }}</span>
            </button>
          </nav>

          <!-- BẢNG 1: Xét duyệt hủy sau ghép nối -->
          <template v-if="incidentTab === 'cancellations'">
            <div class="admin-filterbar bc-filterbar">
              <label class="admin-filter admin-filter--search">
                Tìm ca hủy
                <input
                  v-model="cancellationSearch"
                  class="admin-input"
                  type="search"
                  placeholder="Mã yêu cầu, lý do hủy, mã tài khoản…"
                />
              </label>
              <label class="admin-filter">
                Trạng thái xét duyệt
                <select v-model="cancellationFilter" class="admin-input">
                  <option value="pending">Chưa xét duyệt</option>
                  <option value="reviewed">Đã có quyết định</option>
                  <option value="">Tất cả sự kiện</option>
                </select>
              </label>
              <button
                type="button"
                class="admin-button"
                @click="
                  cancellationSearch = '';
                  cancellationFilter = 'pending';
                "
              >
                Đặt lại
              </button>
            </div>

            <div class="admin-list-summary">
              <p class="admin-muted num">
                {{ cancellations.length.toLocaleString("vi-VN") }} ca hủy phù hợp
              </p>
            </div>

            <p v-if="!cancellations.length" class="admin-empty">
              Không có trường hợp hủy phù hợp bộ lọc.
            </p>

            <div v-else class="admin-table-wrap">
              <table class="admin-table bc-table">
                <thead>
                  <tr>
                    <th>Mã yêu cầu</th>
                    <th>Lý do hủy</th>
                    <th>Các bên liên quan</th>
                    <th>Quyết định</th>
                    <th>Trạng thái</th>
                    <th class="actions"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="c in cancellations"
                    :key="c.requestId"
                    class="bc-clickable-row"
                    @click="selectCancellation(c)"
                  >
                    <td class="num">
                      <strong>#{{ short(c.requestId) }}</strong>
                    </td>
                    <td>
                      <p class="bc-cell-excerpt">
                        {{ c.reason || "Không ghi rõ lý do hủy." }}
                      </p>
                    </td>
                    <td>
                      <div class="bc-parties-cell">
                        <RouterLink
                          v-if="c.customerId"
                          :to="'/users/' + c.customerId"
                          class="bc-entity-link"
                          @click.stop
                        >
                          Khách #{{ short(c.customerId) }}
                        </RouterLink>
                        <RouterLink
                          v-if="c.providerId"
                          :to="'/users/' + c.providerId"
                          class="bc-entity-link"
                          @click.stop
                        >
                          Chủ dịch vụ #{{ short(c.providerId) }}
                        </RouterLink>
                      </div>
                    </td>
                    <td class="num">
                      {{ assessmentsFor(c.requestId).length }} quyết định
                    </td>
                    <td>
                      <StatusBadge
                        :status="isReviewed(c.requestId) ? 'decided' : 'open'"
                        :label="
                          isReviewed(c.requestId)
                            ? 'Đã quyết định'
                            : 'Chưa xét duyệt'
                        "
                      />
                    </td>
                    <td class="actions">
                      <button
                        type="button"
                        class="admin-button"
                        @click.stop="selectCancellation(c)"
                      >
                        Chi tiết <ArrowRight :size="14" />
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <!-- BẢNG 2: Hạn chế dịch vụ -->
          <template v-else>
            <div class="admin-filterbar bc-filterbar">
              <label class="admin-filter admin-filter--search">
                Tìm hạn chế
                <input
                  v-model="restrictionSearch"
                  class="admin-input"
                  type="search"
                  placeholder="Mã tài khoản, lý do hạn chế…"
                />
              </label>
              <label class="admin-filter">
                Hiệu lực hạn chế
                <select v-model="restrictionFilter" class="admin-input">
                  <option value="active">Còn hiệu lực</option>
                  <option value="expired">Hết hạn</option>
                  <option value="revoked">Đã gỡ</option>
                  <option value="">Tất cả hạn chế</option>
                </select>
              </label>
              <button
                type="button"
                class="admin-button"
                @click="
                  restrictionSearch = '';
                  restrictionFilter = 'active';
                "
              >
                Đặt lại
              </button>
            </div>

            <div class="admin-list-summary">
              <p class="admin-muted num">
                {{ restrictions.length.toLocaleString("vi-VN") }} bản ghi hạn
                chế phù hợp
              </p>
            </div>

            <p v-if="!restrictions.length" class="admin-empty">
              Không có bản ghi hạn chế phù hợp bộ lọc.
            </p>

            <div v-else class="admin-table-wrap">
              <table class="admin-table bc-table">
                <thead>
                  <tr>
                    <th>Chức năng</th>
                    <th>Tài khoản bị hạn chế</th>
                    <th>Lý do áp dụng</th>
                    <th>Hiệu lực đến</th>
                    <th>Trạng thái</th>
                    <th class="actions">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="r in restrictions" :key="r.id">
                    <td>
                      <strong>{{
                        r.module_code === "technical_assistance"
                          ? "Hỗ trợ kỹ thuật"
                          : "Đặt xe"
                      }}</strong>
                    </td>
                    <td>
                      <div class="bc-user-cell">
                        <RouterLink
                          :to="'/users/' + r.user_id"
                          class="bc-entity-link"
                        >
                          Mở tài khoản <ExternalLink :size="12" />
                        </RouterLink>
                        <button
                          type="button"
                          class="bc-copy-id"
                          :title="r.user_id"
                          @click="copyId(r.user_id)"
                        >
                          <code>{{ short(r.user_id) }}</code>
                          <Check v-if="copiedId === r.user_id" :size="11" />
                          <Copy v-else :size="11" />
                        </button>
                      </div>
                    </td>
                    <td class="bc-reason-cell">{{ r.reason || "—" }}</td>
                    <td class="num bc-time-cell">{{ time(r.expires_at) }}</td>
                    <td>
                      <StatusBadge
                        :status="restrictionStatus(r)"
                        :label="
                          restrictionStatus(r) === 'active'
                            ? 'Còn hiệu lực'
                            : restrictionStatus(r) === 'revoked'
                              ? 'Đã gỡ'
                              : 'Hết hạn'
                        "
                      />
                    </td>
                    <td class="actions">
                      <button
                        v-if="restrictionStatus(r) === 'active'"
                        type="button"
                        class="admin-button danger"
                        :disabled="busy"
                        @click="openRevokeDialog(r)"
                      >
                        Gỡ hạn chế
                      </button>
                      <span v-else class="bc-muted-line">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </template>
      </template>
    </template>

    <!-- Dialog gỡ hạn chế riêng cho từng bản ghi -->
    <ConfirmDialog
      :open="!!revokeTarget"
      title="Gỡ hạn chế kết nối"
      :message="
        revokeTarget
          ? `Xác nhận gỡ hạn chế ${revokeTarget.module_code === 'technical_assistance' ? 'Hỗ trợ kỹ thuật' : 'Đặt xe'} cho tài khoản #${short(revokeTarget.user_id)}?`
          : ''
      "
      confirm-label="Xác nhận gỡ hạn chế"
      :loading="busy"
      :confirm-disabled="!revokeReason.trim()"
      @confirm="confirmRevoke"
      @cancel="revokeTarget = null"
    >
      <label class="bc-field" style="margin-top: 12px">
        <span>Lý do gỡ hạn chế *</span>
        <textarea
          v-model="revokeReason"
          class="admin-input"
          rows="3"
          maxlength="1000"
          required
          placeholder="Nêu rõ căn cứ gỡ hạn chế trước thời hạn…"
          :disabled="busy"
        />
      </label>
    </ConfirmDialog>
  </div>
</template>

<style scoped>
.bc-heading {
  margin-bottom: 18px;
}
.bc-head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bc-link-btn {
  font-size: 13px;
  color: var(--color-primary-ink);
}
.bc-tabs {
  margin-bottom: 16px;
}
.bc-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.bc-tab-count {
  font-size: 11px;
  font-weight: 500;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.bc-filterbar {
  margin: 0 0 12px;
}

/* Settings Layout cho Chính sách dịch vụ */
.bc-policy-form {
  display: flex;
  flex-direction: column;
}
.bc-policy-row {
  display: grid;
  grid-template-columns: minmax(240px, 320px) minmax(0, 1fr);
  gap: 24px;
  padding: 22px 0;
  border-bottom: 1px solid var(--border-subtle);
  align-items: start;
}
.bc-policy-row:first-child {
  padding-top: 8px;
}
.bc-policy-info h2 {
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 6px;
}
.bc-policy-info p {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.55;
}
.bc-policy-panel {
  padding: 18px 20px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-surface-subtle);
}
.bc-policy-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 14px 18px;
}
.bc-policy-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
}
.bc-unit-input {
  display: flex;
  align-items: center;
  border: 1px solid var(--border-control);
  border-radius: 6px;
  background: var(--bg-surface);
  overflow: hidden;
}
.bc-unit-input:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.bc-unit-input input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  padding: 9px 12px;
  background: transparent;
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.bc-unit {
  padding: 0 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-muted);
  border-left: 1px solid var(--border-subtle);
  align-self: stretch;
  display: inline-flex;
  align-items: center;
  background: var(--bg-app);
}
.bc-policy-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 20px;
}

/* Table */
.bc-clickable-row {
  cursor: pointer;
}
.bc-cell-excerpt {
  margin: 0;
  max-width: 340px;
  font-size: 13px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.bc-parties-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}
.bc-user-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bc-reason-cell {
  max-width: 340px;
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.bc-time-cell {
  white-space: nowrap;
  color: var(--text-muted);
  font-size: 13px;
}

/* Full-page detail view */
.bc-detail-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}
.bc-detail-hero {
  margin-bottom: 20px;
}
.bc-detail-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.bc-detail-title-row h1 {
  font-size: 22px;
  font-weight: 600;
  margin: 0;
}
.bc-detail-sub {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}
.bc-detail-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 20px;
  align-items: start;
}
.bc-detail-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.bc-detail-side {
  min-width: 0;
  position: sticky;
  top: 16px;
}
.bc-card-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 12px;
}
.bc-sec-count {
  font-weight: 500;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}
.bc-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 20px;
  margin: 0;
}
.bc-meta-cell dt {
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.bc-meta-cell dd {
  margin: 0;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.bc-entity-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-primary-ink);
  font-weight: 500;
  text-decoration: none;
}
.bc-entity-link:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.bc-copy-id {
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
.bc-copy-id code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.bc-statement-box {
  padding: 14px 16px;
  border-radius: 6px;
  background: var(--bg-surface-subtle);
  font-size: 13.5px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.bc-muted-line {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}
.bc-timeline {
  list-style: none;
  margin: 0;
  padding: 0 0 0 16px;
  border-left: 2px solid var(--border-subtle);
  display: grid;
  gap: 12px;
}
.bc-timeline li {
  padding: 12px 14px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
}
.bc-tl-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.bc-tl-head strong {
  font-size: 13px;
  font-weight: 600;
}
.bc-tl-head time {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-muted);
}
.bc-prose {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.bc-policy-note {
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
.bc-policy-note svg {
  flex-shrink: 0;
  margin-top: 2px;
}
.bc-decision-form {
  display: grid;
  gap: 14px;
}
.bc-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
}
.bc-checks {
  display: grid;
  gap: 10px;
}
.bc-check-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
  cursor: pointer;
}
.bc-check-row.is-disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.bc-check-row input[type="checkbox"] {
  margin-top: 2px;
}
.bc-check-row span {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.bc-check-row strong {
  font-size: 13px;
  font-weight: 600;
}
.bc-check-row small {
  font-size: 12px;
  color: var(--text-muted);
}
.bc-submit-btn {
  width: 100%;
}
.num {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1024px) {
  .bc-policy-row,
  .bc-detail-layout {
    grid-template-columns: 1fr;
  }
  .bc-policy-row {
    gap: 12px;
  }
  .bc-detail-side {
    position: static;
  }
}
@media (max-width: 640px) {
  .bc-meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
