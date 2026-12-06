<script setup lang="ts">
import FeedbackMedia from "../ui/components/FeedbackMedia.vue";
import { ref, onMounted, computed, watch, onBeforeUnmount } from "vue";
import { adminApi, ApiError } from "../services/api";
import { useAdminAuthStore } from "../store/auth";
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
};
const auth = useAdminAuthStore();
const reports = ref<ReportRow[]>([]),
  selected = ref<ReportRow | null>(null);
const session = ref<LocalConnection | null>(null),
  events = ref<ConnectionEvent[]>([]);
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
  outcome = ref("INSUFFICIENT_EVIDENCE"),
  search = ref(""),
  scope = ref("pending"),
  kind=ref(""),
  page = ref(1);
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
function scheduleLoad() {
  if (filterTimer) clearTimeout(filterTimer);
  filterTimer = setTimeout(() => {
    void load();
  }, 250);
}
watch([search, scope,kind], () => {
  page.value = 1;
  scheduleLoad();
});
watch(page, scheduleLoad);
function message(e: unknown) {
  return e instanceof Error ? e.message : "Không thể tải báo cáo.";
}
function actorName(id: string) {
  if (id === selected.value?.reporterId)
    return selected.value.reporterName || "Người báo cáo";
  if (id === selected.value?.subjectId)
    return selected.value.subjectName || "Bên bị báo cáo";
  return "Quản trị viên";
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
  respond: "Giải trình",
  decide: "Quyết định",
  appeal: "Kháng cáo",
  reviewAppeal: "Kết quả kháng cáo",
};
function eventStatement(event: ConnectionEvent) {
  const data = event.data as Record<string, unknown> | undefined;
  return [data?.text, data?.reason, data?.statement].find(
    (v) => typeof v === "string",
  ) as string | undefined;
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
      kind:kind.value,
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
      if (fresh) selected.value = fresh;
      else {
        selected.value = null;
        selectionEpoch++;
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
async function selectReport(report: ReportRow) {
  if (busy.value) return;
  const epoch = ++selectionEpoch;
  selected.value = report;
  session.value = null;
  events.value = [];
  statement.value = "";
  sanction.value = "";
  outcome.value = "INSUFFICIENT_EVIDENCE";
  detailError.value = "";
  actionError.value = "";
  success.value = "";
  detailLoading.value = true;
  try {
    const detail = await adminApi.get<{
      session: LocalConnection;
      events: ConnectionEvent[];
    }>(`/service-connections/${report.sessionId}`, { adminPrefix: false });
    if (epoch !== selectionEpoch) return;
    session.value = detail.session;
    events.value = detail.events;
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
  }
}
async function decide() {
  const report = selected.value;
  if (
    !report ||
    busy.value ||
    isParty.value ||
    statement.value.trim().length < 10
  )
    return;
  busy.value = true;
  actionError.value = "";
  success.value = "";
  const body = {
    type: report.status === "APPEALED" ? "reviewAppeal" : "decide",
    expectedVersion: report.version,
    statement: statement.value.trim(),
    outcome: outcome.value,
    ...(outcome.value === "SUBSTANTIATED" && sanction.value.trim() ? { sanction: sanction.value.trim() } : {}),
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
    success.value = "Đã lưu kết quả xử lý.";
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
  <main class="report-workspace" data-ui>
    <header class="report-heading">
      <div>
        <h1>Báo cáo đặt trước & lấy hộ</h1>
        <p>Đối chiếu bằng chứng, giải trình và lịch sử kết nối.</p>
      </div>
      <div class="report-refresh">
        <small v-if="updatedAt">Cập nhật {{ localDate(updatedAt) }}</small
        ><button :disabled="loading || busy" @click="load">
          {{ loading ? "Đang tải…" : "Làm mới" }}
        </button>
      </div>
    </header>
    <nav class="report-related" aria-label="Các loại báo cáo">
      <RouterLink to="/feedback">Báo cáo dịch vụ & đánh giá</RouterLink
      ><RouterLink to="/tourism">Địa điểm & báo cáo du lịch</RouterLink>
    </nav>
    <p v-if="success" role="status" class="report-success">{{ success }}</p>
    <p v-if="actionError" class="report-notice" role="alert">
      {{ actionError }}
    </p>
    <p v-if="listError" class="report-notice" role="alert">
      {{ listError }} <button :disabled="loading" @click="load">Thử lại</button>
    </p>
    <section v-if="!loading && !available && !listError" class="report-empty">
      <h2>Báo cáo chưa khả dụng</h2>
      <p>Chưa có dữ liệu đặt trước và lấy hộ trên môi trường này.</p>
    </section>
    <div
      v-if="available"
      class="report-grid"
      :class="{ 'has-selection': selected }"
    >
      <!-- Queue + detail consume the whole canvas: 340px + 20px gap + remaining width. -->
      <aside
        class="report-queue"
        aria-label="Danh sách báo cáo"
        :aria-busy="loading"
      >
        <div class="report-filters">
          <label
            >Tìm báo cáo<input
              v-model="search"
              type="search"
              placeholder="Dịch vụ, người gửi, nội dung" /></label
          ><label
            >Trạng thái<select v-model="scope">
              <option value="pending">Cần xem xét</option>
              <option value="APPEALED">Đang kháng cáo</option>
              <option value="DECIDED">Đã có quyết định</option>
              <option value="CLOSED">Đã kết thúc</option>
              <option value="all">Tất cả</option>
            </select></label
          >
          <label>Hình thức<select v-model="kind" aria-label="Hình thức kết nối"><option value="">Tất cả hình thức</option><option value="PREORDER">Đặt trước</option><option value="COLLECTION">Lấy–giao hộ</option></select></label>
          <button type="button" class="admin-button" @click="search='';scope='pending';kind=''">Đặt lại</button>
        </div>
        <p class="report-scope">{{ total }} hồ sơ phù hợp</p>
        <p v-if="!loading && !total" class="report-empty">
          {{
            search || scope !== "all"
              ? "Không có báo cáo phù hợp bộ lọc."
              : "Chưa có báo cáo đặt trước hoặc lấy hộ."
          }}
        </p>
        <div class="report-list">
          <button
            v-for="report in rows"
            :key="report.id"
            class="report-row"
            :aria-pressed="selected?.id === report.id"
            :disabled="busy"
            @click="selectReport(report)"
          >
            <span class="report-row-top"
              ><strong>{{
                report.serviceName ||
                (report.sessionKind === "PREORDER"
                  ? "Đặt trước"
                  : "Lấy và giao hộ")
              }}</strong
              ><span
                class="report-status"
                :class="{ 'needs-action': actionable(report) }"
                >{{ connectionStatus[report.status] || report.status }}</span
              ></span
            ><span class="report-excerpt">{{ report.statement }}</span
            ><small
              >{{ report.reporterName || "Người dùng" }} ·
              {{ localDate(report.createdAt) }}</small
            >
          </button>
        </div>
        <footer v-if="total > pageSize" class="report-pagination">
          <button :disabled="page === 1" @click="page--">Trước</button
          ><span
            >{{ (page - 1) * pageSize + 1 }}–{{
              Math.min(page * pageSize, total)
            }}
            / {{ total }}</span
          ><button :disabled="page === pages" @click="page++">Sau</button>
        </footer>
      </aside>
      <section
        v-if="selected"
        class="report-detail"
        aria-label="Chi tiết báo cáo"
        :aria-busy="busy"
      >
        <div class="report-detail-heading">
          <button class="report-back" :disabled="busy" @click="closeDetail">
            ← Danh sách báo cáo</button
          ><span
            class="report-status"
            :class="{ 'needs-action': actionable(selected) }"
            >{{ connectionStatus[selected.status] || selected.status }}</span
          >
        </div>
        <h2>{{ selected.serviceName || "Nội dung báo cáo" }}</h2>
        <p class="report-body">{{ selected.statement }}</p>
        <dl class="report-facts">
          <div>
            <dt>Người báo cáo</dt>
            <dd>
              {{ selected.reporterName || "Chưa có tên"
              }}<small>{{ selected.reporterId }}</small>
            </dd>
          </div>
          <div>
            <dt>Bên bị báo cáo</dt>
            <dd>
              {{ selected.subjectName || "Chưa có tên"
              }}<small>{{ selected.subjectId }}</small>
            </dd>
          </div>
          <div>
            <dt>Ngày gửi</dt>
            <dd>{{ localDate(selected.createdAt) }}</dd>
          </div>
          <div>
            <dt>Mã hồ sơ</dt>
            <dd class="report-id">{{ selected.id }}</dd>
          </div>
        </dl>
        <section class="report-section">
          <h3>Bằng chứng</h3>
          <p v-if="!selected.evidence.length" class="muted">
            Chưa có bằng chứng bổ sung.
          </p>
          <p
            v-for="(evidence, index) in selected.evidence"
            :key="index"
            class="report-body"
          >
            <FeedbackMedia :reference="evidence" :index="index" />
          </p>
        </section>
        <section class="report-section">
          <h3>Giải trình & quyết định</h3>
          <p v-if="!selected.history.length" class="muted">
            Chưa có giải trình hoặc quyết định.
          </p>
          <article
            v-for="(entry, index) in selected.history"
            :key="index"
            class="report-timeline"
          >
            <header>
              <strong>{{ eventLabels[entry.type] || entry.type }}</strong
              ><small>{{ localDate(entry.at) }}</small>
            </header>
            <p class="report-body">{{ entry.statement }}</p>
            <p v-if="entry.sanction">Biện pháp xử lý · {{ entry.sanction }}</p>
            <p v-if="entry.outcome" class="report-outcome">
              {{ outcomeLabels[entry.outcome] || entry.outcome }}
            </p>
            <small>{{ actorName(entry.actorId) }}</small>
          </article>
        </section>
        <details class="report-section">
          <summary>
            Lịch sử kết nối
            <span v-if="selected.sessionStatus"
              >·
              {{
                (session ? connectionLabel(session) : connectionStatus[selected.sessionStatus]) ||
                selected.sessionStatus
              }}</span
            >
          </summary>
          <p v-if="detailLoading" role="status">Đang tải lịch sử…</p>
          <p v-if="detailError" role="alert">
            {{ detailError }}
            <button @click="selectReport(selected)">Thử lại</button>
          </p>
          <template v-if="session"
            ><h3>{{ connectionTitle(session) }}</h3>
            <p v-if="session.details.note" class="report-body">
              {{ session.details.note }}
            </p>
            <p
              v-if="session.acceptedTerms || session.details.terms"
              class="report-body"
            >
              {{ session.acceptedTerms || session.details.terms }}
            </p>
            <article
              v-for="(event, index) in events"
              :key="event.id || index"
              class="report-timeline"
            >
              <header>
                <strong>{{ eventLabels[event.type] || event.type }}</strong
                ><small>{{ localDate(event.at || event.createdAt) }}</small>
              </header>
              <p v-if="eventStatement(event)" class="report-body">
                {{ eventStatement(event) }}
              </p>
              <small>{{ actorName(event.actorId) }}</small>
            </article></template
          >
        </details>
        <p class="report-caution">
          Lịch sử ghi nhận hành động của các bên, không tự chứng minh giao nhận
          hay thanh toán. Quyết định không tự áp dụng chế tài.
        </p>
        <p v-if="isParty" class="report-notice" role="alert">
          Bạn là bên liên quan. Cần quản trị viên khác xem xét hồ sơ này.
        </p>
        <form
          v-else-if="actionable(selected)"
          class="report-decision"
          @submit.prevent="decide"
        >
          <RouterLink v-if="selected.subjectId" :to="'/users/' + selected.subjectId">
            Mở tài khoản bị báo cáo để xem hoặc áp dụng biện pháp quản trị
          </RouterLink>
          <h3>
            {{
              selected.status === "APPEALED"
                ? "Xem xét kháng cáo"
                : "Ghi kết quả xử lý"
            }}
          </h3>
          <label
            >Kết quả *<select v-model="outcome" :disabled="busy">
              <option
                v-for="(label, value) in outcomeLabels"
                :key="value"
                :value="value"
              >
                {{ label }}
              </option>
            </select></label
          ><label
            >Căn cứ và lý do *<textarea
              v-model="statement"
              required
              minlength="10"
              maxlength="4000"
              rows="4"
              :disabled="busy"
            />
          </label>
          <label v-if="outcome === 'SUBSTANTIATED'">Biện pháp xử lý{{ selected.target ? " *" : "" }}
              <textarea v-model="sanction" maxlength="2000" rows="2" :required="!!selected.target" :disabled="busy" />
            </label>
          <p class="muted">
            Tối thiểu 10 ký tự. Nêu rõ căn cứ cho kết quả được chọn.
          </p>
          <button
            type="submit"
            class="report-primary"
            :disabled="busy || statement.trim().length < 10"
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
      </section>
      <section v-else class="report-empty report-detail">
        <h2>Chọn hồ sơ để xem xét</h2>
        <p>
          Nội dung báo cáo, bằng chứng và giải trình được đặt cạnh lịch sử kết
          nối.
        </p>
      </section>
    </div>
  </main>
</template>

<style scoped>
.report-workspace {
  color: var(--text-main);
  font-size: 14px;
  line-height: 1.6;
  max-width: 1440px;
  margin: auto;
}
.report-heading,
.report-refresh,
.report-row-top,
.report-detail-heading,
.report-timeline header,
.report-pagination {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.report-heading {
  align-items: flex-start;
  margin-bottom: 16px;
}
h1 {
  font-size: 24px;
  line-height: 1.35;
  font-weight: 600;
  margin: 0 0 6px;
}
h2 {
  font-size: 18px;
  font-weight: 600;
  margin: 16px 0 12px;
}
h3 {
  font-size: 14px;
  font-weight: 600;
  margin: 0 0 12px;
}
p {
  margin: 6px 0;
}
.report-heading p,
.muted,
small,
dt,
.report-scope,
.report-caution {
  color: var(--text-muted);
}
small,
.report-scope {
  font-size: 12px;
}
.report-related {
  display: flex;
  gap: 20px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}
.report-related a {
  font-size: 13px;
  color: var(--color-primary-ink, var(--color-primary));
  text-decoration: underline;
  text-underline-offset: 4px;
}
.report-grid {
  display: grid;
  grid-template-columns: 340px minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}
.report-queue,
.report-detail {
  min-width: 0;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
}
.report-detail {
  padding: 20px;
}
.report-filters {
  padding: 16px;
  display: grid;
  gap: 12px;
}
.report-workspace label {
  display: grid;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
}
.report-workspace input,
.report-workspace select,
.report-workspace textarea {
  font: inherit;
  min-width: 0;
  width: 100%;
  background: var(--bg-surface);
  color: var(--text-main);
  border: 1px solid var(--border-hover);
  border-radius: 6px;
  padding: 8px 10px;
}
.report-workspace textarea {
  resize: vertical;
}
.report-workspace button {
  font: inherit;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
  color: var(--text-main);
  padding: 7px 12px;
  cursor: pointer;
}
.report-workspace button:disabled {
  cursor: default;
  color: var(--text-muted);
}
.report-workspace button:focus-visible,
.report-workspace input:focus-visible,
.report-workspace select:focus-visible,
.report-workspace textarea:focus-visible,
.report-workspace a:focus-visible,
.report-workspace summary:focus-visible {
  outline: 2px solid var(--color-primary-ink, var(--color-primary));
  outline-offset: 3px;
}
.report-scope {
  margin: 0;
  padding: 0 16px 12px;
}
.report-row {
  display: grid !important;
  text-align: left;
  width: 100%;
  padding: 16px !important;
  border: 0 !important;
  border-top: 1px solid var(--border-subtle) !important;
  border-radius: 0 !important;
  gap: 6px;
}
.report-row[aria-pressed="true"] {
  background: var(--bg-surface-subtle);
}
.report-row:hover {
  box-shadow: inset 0 0 0 1px var(--border-hover);
}
.report-row-top {
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 6px;
}
.report-row strong {
  font-size: 14px;
  font-weight: 600;
}
.report-status {
  font-size: 12px;
  white-space: nowrap;
  flex-shrink: 0;
  color: var(--text-muted);
}
.report-status.needs-action {
  color: var(--color-primary-ink, var(--color-primary));
  font-weight: 600;
}
.report-excerpt {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-size: 13px;
}
.report-pagination {
  padding: 12px;
  font-size: 12px;
  border-top: 1px solid var(--border-subtle);
  font-variant-numeric: tabular-nums;
}
.report-empty {
  padding: 20px;
  color: var(--text-muted);
}
.report-empty h2 {
  color: var(--text-main);
  margin-top: 0;
}
.report-detail-heading {
  font-size: 12px;
}
.report-back {
  padding: 0 !important;
  border: 0 !important;
  color: var(--color-primary-ink, var(--color-primary)) !important;
  background: transparent !important;
}
.report-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.report-facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  margin: 20px 0;
  padding-block: 16px;
  border-block: 1px solid var(--border-subtle);
}
dt {
  font-size: 12px;
}
dd {
  margin: 4px 0 0;
  overflow-wrap: anywhere;
}
dd small {
  display: block;
  font-family: monospace;
  font-size: 12px;
}
.report-id {
  font-family: monospace;
  font-size: 12px;
}
.report-section {
  margin-top: 24px;
}
.report-section summary {
  font-weight: 600;
  cursor: pointer;
}
.report-section summary span {
  font-weight: 400;
  color: var(--text-muted);
}
.report-timeline {
  padding: 12px 0;
  border-bottom: 1px solid var(--border-subtle);
}
.report-timeline header strong {
  font-size: 13px;
  font-weight: 500;
}
.report-outcome {
  font-weight: 600;
}
.report-caution {
  font-size: 12px;
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid var(--border-subtle);
}
.report-decision {
  margin-top: 24px;
  display: grid;
  gap: 14px;
}
.report-decision h3 {
  margin: 0;
}
.report-decision .muted {
  font-size: 12px;
}
.report-workspace .report-primary {
  justify-self: start;
  background: var(--color-primary);
  color: white;
  border-color: var(--color-primary);
}
.report-workspace .report-primary:disabled {
  background: var(--bg-surface-subtle);
  border-color: var(--border-subtle);
  color: var(--text-muted);
}
.report-notice {
  border: 1px solid var(--border-subtle);
  padding: 12px;
  border-radius: 6px;
  margin: 16px 0;
}
.report-success {
  color: var(--color-primary-ink, var(--color-primary));
  margin-top: 16px;
}
@media (max-width: 1100px) {
  .report-grid {
    grid-template-columns: 300px minmax(0, 1fr);
  }
  .report-refresh small {
    display: none;
  }
  .report-facts {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 767px) {
  .report-heading {
    gap: 12px;
  }
  h1 {
    font-size: 20px;
  }
  .report-grid {
    display: block;
  }
  .has-selection .report-queue {
    display: none;
  }
  .report-detail {
    padding: 16px;
  }
  .report-workspace button,
  .report-workspace input,
  .report-workspace select {
    min-height: 44px;
  }
  .report-row {
    padding: 16px !important;
  }
  .report-facts {
    grid-template-columns: 1fr;
  }
  .report-related {
    gap: 12px;
    font-size: 12px;
  }
  .report-heading p {
    font-size: 13px;
  }
  .report-refresh button {
    white-space: nowrap;
  }
  .report-detail-heading {
    align-items: center;
  }
  .report-workspace .report-back {
    min-height: 44px;
  }
  .report-timeline header {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .report-list small {
    font-size: 12px;
  }
}
</style>
