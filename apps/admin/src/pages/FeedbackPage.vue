<script setup lang="ts">
import FeedbackMedia from "../ui/components/FeedbackMedia.vue";
import { computed, onMounted, ref } from "vue";
import { adminApi, ApiError } from "../services/api";
import { useAdminAuthStore } from "../store/auth";
const auth = useAdminAuthStore();
const loading = ref(false),
  busy = ref(false),
  ready = ref(false),
  error = ref(""),
  success = ref(""),
  tab = ref<"reports" | "reviews">("reports"),
  status = ref(""),
  search = ref(""),
  rating=ref(""),reviewSource=ref(""),
  page = ref(1);
const pagination = ref({ reportsTotal: 0, reviewsTotal: 0 }),
  applied = ref({ q: "", status: "",rating:"",reviewSource:"" });
const reports = ref<any[]>([]),
  reviews = ref<any[]>([]),
  selected = ref<any>(null),
  statement = ref(""),
  sanction = ref(""),
  outcome = ref("INSUFFICIENT_EVIDENCE"),
  moderationReason = ref("");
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
  respond: "Giải trình",
  appeal: "Kháng cáo",
};
const reasons: Record<string, string> = {
  SERVICE_QUALITY: "Chất lượng dịch vụ",
  NO_SHOW: "Không có mặt / không thực hiện",
  MISLEADING_INFORMATION: "Thông tin không đúng",
  INAPPROPRIATE_BEHAVIOR: "Ứng xử không phù hợp",
  SAFETY: "An toàn",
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
const date = (x: string) => new Date(x).toLocaleString("vi-VN");
const rows = computed(() =>
  tab.value === "reports" ? reports.value : reviews.value,
);
const total = computed(() =>
  tab.value === "reports"
    ? pagination.value.reportsTotal
    : pagination.value.reviewsTotal,
);
const visible = rows;
const isParty = computed(
  () =>
    selected.value &&
    [selected.value.reporterId, selected.value.subjectId].includes(
      auth.user?.id,
    ),
);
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
    if (tab.value === "reviews" && applied.value.status)
      query.set("hidden", String(applied.value.status === "hidden"));
    if(tab.value==='reviews'){
      if(applied.value.rating)query.set('rating',applied.value.rating)
      if(applied.value.reviewSource)query.set('reviewSource',applied.value.reviewSource)
    }
    const d = await adminApi.get<any>("/feedback/admin?" + query, {
      adminPrefix: false,
    });
    if (current !== epoch) return;
    reports.value = d.reports;
    reviews.value = d.reviews;
    pagination.value = d.pagination;
    if (selected.value) {
      selected.value =
        reports.value.find((r) => r.id === selected.value.id) || null;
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
  applied.value = { q: search.value.trim(), status: status.value,rating:rating.value,reviewSource:reviewSource.value };
  selected.value = null;
  void load();
}
function switchTab(value: "reports" | "reviews") {
  tab.value = value;
  status.value = "";
  search.value = "";rating.value="";reviewSource.value="";
  applyFilters();
}
function changePage(delta: number) {
  page.value += delta;
  void load();
}
function choose(r: any) {
  selected.value = r;
  statement.value = "";
  sanction.value = "";
  outcome.value = "INSUFFICIENT_EVIDENCE";
  success.value = "";
}
async function decide() {
  if (!selected.value || busy.value) return;
  busy.value = true;
  error.value = "";
  success.value = "";
  const body = {
    type: selected.value.status === "APPEALED" ? "reviewAppeal" : "decide",
    expectedVersion: selected.value.version,
    statement: statement.value.trim(),
    outcome: outcome.value,
    ...(outcome.value === "SUBSTANTIATED" && sanction.value.trim() ? { sanction: sanction.value.trim() } : {}),
  };
  const payload = JSON.stringify({ id: selected.value.id, ...body });
  if (!keys.has(payload)) keys.set(payload, crypto.randomUUID());
  try {
    await adminApi.post(
      `/feedback/reports/${selected.value.id}/actions`,
      body,
      {
        adminPrefix: false,
        headers: { "idempotency-key": keys.get(payload)! },
      },
    );
    keys.delete(payload);
    statement.value = "";
  sanction.value = "";
    await load();
    success.value = "Đã ghi nhận quyết định.";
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
    success.value = "Đã cập nhật trạng thái đánh giá.";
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
  <div class="admin-page feedback-admin">
    <header class="admin-heading">
      <div>
        <h1>Báo cáo & đánh giá</h1>
        <p>Đối chiếu phiên dịch vụ, nghe các bên và ghi kết quả có căn cứ.</p>
      </div>
      <button class="admin-button" :disabled="loading || busy" @click="load">
        Làm mới
      </button>
    </header>
    <nav class="feedback-related" aria-label="Các nguồn phản ánh">
      <RouterLink to="/connection-reports"
        >Báo cáo đặt trước & lấy hộ</RouterLink
      ><RouterLink to="/tourism?tab=reports"
        >Báo cáo địa điểm du lịch</RouterLink
      >
    </nav>
    <p v-if="loading" role="status">Đang tải phản hồi…</p>
    <p v-if="error" class="admin-notice admin-error" role="alert">
      {{ error }}
    </p>
    <p v-if="success" class="admin-notice" role="status">{{ success }}</p>
    <p v-if="!loading && !ready && !error" class="admin-empty">
      Chức năng phản hồi chưa được kích hoạt trên môi trường này.
    </p>
    <template v-if="ready"
      ><nav class="admin-tabs" aria-label="Loại phản hồi">
        <button
          class="admin-tab"
          :aria-current="tab === 'reports' ? 'page' : undefined"
          :disabled="busy"
          @click="switchTab('reports')"
        >
          Báo cáo dịch vụ</button
        ><button
          class="admin-tab"
          :aria-current="tab === 'reviews' ? 'page' : undefined"
          :disabled="busy"
          @click="switchTab('reviews')"
        >
          Đánh giá
        </button>
      </nav>
      <form
        class="admin-toolbar admin-filterbar feedback-filters"
        @submit.prevent="applyFilters"
      >
        <label class="admin-filter"
          ><span>Tìm phản hồi</span
          ><input
            v-model="search"
            class="admin-input"
            type="search"
            placeholder="Dịch vụ, người gửi, nội dung…" /></label
        ><label class="admin-filter"
          ><span>Trạng thái</span
          ><select v-model="status" class="admin-input">
            <option value="">Tất cả</option>
            <template v-if="tab === 'reports'"
              ><option
                v-for="(label, value) in states"
                :key="value"
                :value="value"
              >
                {{ label }}
              </option></template
            ><template v-else
              ><option value="visible">Đang hiển thị</option>
              <option value="hidden">Đã ẩn</option></template
            >
          </select></label
        ><label v-if="tab==='reviews'" class="admin-filter">Số sao<select v-model="rating" class="admin-input" aria-label="Lọc đánh giá theo số sao"><option value="">Tất cả số sao</option><option v-for="n in 5" :key="n" :value="String(n)">{{n}} sao</option></select></label><label v-if="tab==='reviews'" class="admin-filter">Nguồn đánh giá<select v-model="reviewSource" class="admin-input" aria-label="Nguồn đánh giá"><option value="">Tất cả nguồn</option><option value="SERVICE">Từ trang dịch vụ</option><option value="REQUEST">Yêu cầu kết nối</option><option value="CONNECTION">Đặt trước / lấy–giao hộ</option></select></label><button class="admin-button" :disabled="loading">Lọc phản hồi</button><button class="admin-button" type="button" @click="search='';status='';rating='';reviewSource='';applyFilters()">Đặt lại</button>
      </form>
      <div
        v-if="tab === 'reports'"
        class="feedback-workspace"
        :class="{ 'has-selection': !!selected }"
      >
        <section class="admin-panel feedback-queue">
          <header>
            <h2>
              Hồ sơ báo cáo <span>{{ total }}</span>
            </h2>
          </header>
          <p v-if="!rows.length && !loading" class="admin-empty">
            Không có báo cáo phù hợp.
          </p>
          <button
            v-for="r in visible"
            :key="r.id"
            class="queue-row"
            :aria-pressed="selected?.id === r.id"
            @click="choose(r)"
          >
            <span class="queue-line"
              ><strong>{{ r.serviceName || "Phiên dịch vụ" }}</strong
              ><span>{{ states[r.status] || r.status }}</span></span
            ><span class="queue-statement">{{ r.statement }}</span
            ><small
              >{{ r.reporterName || "Người gửi" }} ·
              {{ date(r.createdAt) }}</small
            >
          </button>
        </section>
        <section v-if="selected" class="admin-panel feedback-detail">
          <header>
            <div>
              <h2>{{ selected.serviceName || "Phiên dịch vụ" }}</h2>
              <p class="admin-muted">
                {{ reasons[selected.reason] || selected.reason }} ·
                {{ states[selected.status] }}
              </p>
            </div>
            <div class="detail-actions">
              <a
                v-if="
                  !isParty && ['OPEN', 'APPEALED'].includes(selected.status)
                "
                class="admin-button"
                href="#feedback-decision"
                >Xem phần xử lý</a
              >
              <button class="admin-button" @click="selected = null">
                Đóng
              </button>
            </div>
          </header>
          <dl>
            <div>
              <dt>Người gửi</dt>
              <dd>
                <RouterLink :to="'/users/' + selected.reporterId">{{
                  selected.reporterName || selected.reporterId
                }}</RouterLink>
              </dd>
            </div>
            <div>
              <dt>Bên được báo cáo</dt>
              <dd>
                <RouterLink :to="'/users/' + selected.subjectId">{{
                  selected.subjectName || selected.subjectId
                }}</RouterLink>
              </dd>
            </div>
            <div>
              <dt>Phiên liên quan</dt>
              <dd>
                {{
                  selected.sourceKind === "REQUEST"
                    ? "Yêu cầu dịch vụ"
                    : "Đặt trước / lấy hộ"
                }}
                ·
                {{
                  sourceStates[selected.sourceStatus] ||
                  selected.sourceStatus ||
                  "—"
                }}<small>{{ selected.sourceId }}</small>
              </dd>
            </div>
          </dl>
          <h3>Nội dung phản ánh</h3>
          <p v-if="selected.target">{{ selected.target === "SERVICE" ? "Dịch vụ" : "Tài khoản" }} · {{ selected.reasonLabel || reasons[selected.reason] }}</p>
          <p class="feedback-prose">{{ selected.statement }}</p>
          <h3>Bằng chứng cung cấp</h3>
          <p v-if="!selected.evidence?.length" class="admin-muted">
            Chưa có bằng chứng bổ sung.
          </p>
          <p
            v-for="(e, i) in selected.evidence"
            :key="i"
            class="feedback-prose evidence"
          >
            <FeedbackMedia :reference="e" :index="Number(i)" />
          </p>
          <h3>Giải trình & xử lý</h3>
          <p v-if="!selected.history?.length" class="admin-muted">
            Chưa có phản hồi hoặc quyết định.
          </p>
          <ol class="feedback-timeline">
            <li v-for="(h, i) in selected.history" :key="i">
              <strong>{{
                outcomes[h.outcome] || eventLabels[h.type] || "Cập nhật"
              }}</strong>
              <p class="feedback-prose">{{ h.statement }}</p>
              <p v-if="h.sanction">Biện pháp xử lý · {{ h.sanction }}</p>
              <small>{{ date(h.at) }} · {{ h.actorId }}</small>
            </li>
          </ol>
          <p class="admin-notice">
            Lịch sử ghi nhận thao tác và xác nhận trong hệ thống. Quyết định
            không tự áp dụng chế tài.
          </p>
          <p v-if="isParty" class="admin-notice">
            Bạn là bên liên quan. Một quản trị viên khác phải xử lý hồ sơ này.
          </p>
          <form
            v-else-if="['OPEN', 'APPEALED'].includes(selected.status)"
            id="feedback-decision"
            @submit.prevent="decide"
          >
            <label
              >Kết quả xem xét<select
                v-model="outcome"
                class="admin-input"
                :disabled="busy"
              >
                <option
                  v-for="(label, value) in outcomes"
                  :key="value"
                  :value="value"
                >
                  {{ label }}
                </option>
              </select></label
            ><label
              >Căn cứ và lý do quyết định *<textarea
                v-model="statement"
                class="admin-input"
                rows="4"
                required
                minlength="10"
                maxlength="4000"
                :disabled="busy"
              /></label
            ><label v-if="outcome === 'SUBSTANTIATED'">Biện pháp xử lý{{ selected.target ? " *" : "" }}
              <textarea v-model="sanction" maxlength="2000" rows="2" :required="!!selected.target" :disabled="busy" />
            </label><button
              class="admin-button primary"
              :disabled="busy || statement.trim().length < 10"
            >
              {{
                busy
                  ? "Đang lưu…"
                  : selected.status === "APPEALED"
                    ? "Ghi kết quả kháng cáo"
                    : "Ghi quyết định"
              }}
            </button>
          </form>
        </section>
        <section v-else class="admin-panel feedback-detail">
          <h2>Chọn hồ sơ để xử lý</h2>
          <p class="admin-muted">
            Nội dung, các bên liên quan, bằng chứng và lịch sử xử lý sẽ hiển thị
            tại đây.
          </p>
        </section>
      </div>
      <section v-else class="admin-panel">
        <header>
          <h2>
            Đánh giá từ phiên hoàn tất <span>{{ total }}</span>
          </h2>
        </header>
        <p class="admin-muted">
          Điểm và nội dung được giữ lại khi ẩn. Mọi thay đổi kiểm duyệt cần lý
          do.
        </p>
        <label class="moderation-reason"
          >Lý do kiểm duyệt *<textarea
            v-model="moderationReason"
            class="admin-input"
            rows="2"
            minlength="10"
            maxlength="1000"
            placeholder="Nhập căn cứ trước khi ẩn hoặc hiển thị lại đánh giá"
            :disabled="busy"
          />
        </label>
        <p v-if="!rows.length" class="admin-empty">
          Không có đánh giá phù hợp.
        </p>
        <article v-for="r in visible" :key="r.id" class="review-row">
          <div class="queue-line">
            <RouterLink :to="'/services/' + r.serviceId"
              ><strong>{{ r.serviceName }}</strong></RouterLink
            ><span
              >{{ r.rating }} / 5 · {{ r.hidden ? "Đã ẩn" : "Hiển thị" }}</span
            >
          </div>
          <p class="feedback-prose">
            {{ r.comment || "Không có nhận xét thêm." }}
          </p>
          <ul v-if="r.media?.length"><li v-for="(item,i) in r.media" :key="item">
            <FeedbackMedia :reference="item" :index="Number(i)" />
          </li></ul>
          <details v-if="r.moderationHistory?.length">
            <summary>Lịch sử kiểm duyệt</summary>
            <p
              v-for="h in r.moderationHistory"
              :key="h.createdAt + h.actorId"
              class="feedback-prose"
            >
              {{ h.hidden ? "Ẩn" : "Hiển thị lại" }} · {{ h.reason }} ·
              {{ date(h.at) }} · {{ h.actorId }}
            </p>
          </details>
          <div class="queue-line">
            <small>{{ date(r.createdAt) }} · {{ r.sourceKind === "SERVICE" ? "Từ trang dịch vụ" : "Phiên " + r.sourceId }}</small
            ><button
              class="admin-button"
              :disabled="busy || moderationReason.trim().length < 10"
              @click="moderate(r)"
            >
              {{ r.hidden ? "Hiển thị lại" : "Ẩn đánh giá" }}
            </button>
          </div>
        </article>
      </section>
      <footer class="admin-toolbar feedback-pagination">
        <button
          class="admin-button"
          :disabled="page === 1 || loading"
          @click="changePage(-1)"
        >
          Trước</button
        ><span
          >{{ rows.length ? (page - 1) * 20 + 1 : 0 }}–{{
            Math.min(page * 20, total)
          }}
          / {{ total }}</span
        ><button
          class="admin-button"
          :disabled="page * 20 >= total || loading"
          @click="changePage(1)"
        >
          Tiếp
        </button>
      </footer>
    </template>
  </div>
</template>
<style scoped>
.feedback-related {
  display: flex;
  gap: 24px;
  flex-wrap: wrap;
  font-size: 13px;
  margin: 20px 0 28px;
  color: var(--color-primary-ink);
}
.feedback-filters {
  margin: 20px 0;
  align-items: end;
}
.feedback-filters label {
  min-width: 200px;
}
.feedback-filters label span {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 8px;
}
.feedback-workspace {
  display: grid;
  grid-template-columns: minmax(280px, 0.8fr) minmax(0, 1.2fr);
  gap: 24px;
  align-items: start;
}
.feedback-queue {
  padding: 0;
}
.feedback-queue > header {
  padding: 20px;
}
.queue-row {
  display: block;
  text-align: left;
  padding: 18px 20px;
  border: 0;
  border-top: 1px solid var(--border-subtle);
  width: 100%;
  cursor: pointer;
}
.queue-row[aria-pressed="true"] {
  background: var(--color-primary-subtle);
}
.queue-line {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
}
.queue-line > span {
  font-size: 12px;
  color: var(--text-muted);
}
.queue-statement {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin: 10px 0;
  font-size: 13px;
  line-height: 1.6;
}
.feedback-detail {
  min-width: 0;
}
.detail-actions {
  display: flex;
  gap: 8px;
  align-items: start;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.feedback-detail > header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}
.feedback-detail h3 {
  font-size: 13px;
  font-weight: 600;
  margin: 24px 0 10px;
}
.feedback-prose {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  line-height: 1.7;
  font-size: 13px;
}
.evidence {
  padding: 12px;
  background: var(--bg-app);
  border-radius: 6px;
}
.feedback-detail dl {
  margin: 24px 0;
}
.feedback-detail dl > div {
  display: grid;
  grid-template-columns: 140px 1fr;
  padding: 10px 0;
  border-bottom: 1px solid var(--border-subtle);
  gap: 12px;
  font-size: 13px;
}
dt {
  color: var(--text-muted);
}
dd {
  overflow-wrap: anywhere;
}
small {
  display: block;
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 4px;
}
.feedback-detail form label,
.moderation-reason {
  display: grid;
  gap: 8px;
  margin: 20px 0;
  font-size: 13px;
}
.feedback-timeline {
  border-left: 1px solid var(--border-subtle);
  padding-left: 20px;
  margin: 20px 0;
}
.feedback-timeline li {
  margin: 20px 0;
  font-size: 13px;
}
.feedback-pagination {
  margin-top: 20px;
  font-size: 12px;
}
.review-row {
  padding: 20px 0;
  border-top: 1px solid var(--border-subtle);
}
.review-row p {
  margin: 12px 0;
}
h2 span {
  font-weight: 400;
  color: var(--text-muted);
  margin-left: 8px;
}
button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--color-primary-ink);
  outline-offset: 3px;
}
@media (max-width: 1000px) {
  .feedback-workspace {
    grid-template-columns: 1fr;
  }
  .feedback-workspace.has-selection .feedback-queue {
    display: none;
  }
  .feedback-filters label {
    min-width: 0;
    flex: 1;
  }
  .feedback-detail dl > div {
    grid-template-columns: 110px 1fr;
  }
}
@media (max-width: 600px) {
  .queue-line {
    flex-wrap: wrap;
  }
  .feedback-filters {
    display: grid;
    grid-template-columns: 1fr;
  }
  .feedback-related {
    gap: 12px;
  }
  .feedback-admin:has(.has-selection) .feedback-related,
  .feedback-admin:has(.has-selection) .feedback-filters,
  .feedback-admin:has(.has-selection) .admin-tabs {
    display: none;
  }
}
</style>
