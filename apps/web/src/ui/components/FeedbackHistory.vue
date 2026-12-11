<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  Clock,
  FileText,
  Gavel,
  Lock,
  Paperclip,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Store,
  User,
  X,
} from "lucide-vue-next";
import { api } from "../../services/api";
import { useAuthStore } from "../../store/auth";
import { feedbackDate } from "../../utils/feedback";
import {
  buildFeedbackReportView,
  type FeedbackHistoryReport,
} from "../../utils/feedback-history-view";
import FeedbackMedia from "./FeedbackMedia.vue";

type Scope = { sourceKind?: "REQUEST" | "CONNECTION"; sourceId?: string };

const auth = useAuthStore();
const dialog = ref<HTMLDialogElement>();
const reports = ref<FeedbackHistoryReport[]>([]);
const draft = ref<Record<string, string>>({});
const loading = ref(false);
const busy = ref(false);
const error = ref("");
const notice = ref("");
const page = ref(1);
const total = ref(0);
let scope: Scope = {};
let epoch = 0;
let retry: { body: string; key: string } | undefined;
const tourismReports = ref<any[]>([]);

const reportItems = computed(() =>
  reports.value.map((report) => ({
    report,
    view: buildFeedbackReportView(report, auth.user),
  })),
);

function draftLength(reportId: string) {
  return draft.value[reportId]?.trim().length ?? 0;
}

async function load() {
  const current = ++epoch;
  const { sourceKind, sourceId } = scope;
  loading.value = true;
  error.value = "";
  const jobs = [
    ...(sourceKind === "CONNECTION"
      ? []
      : [
          api
            .get<{
              reports: FeedbackHistoryReport[];
              pagination: { reportsTotal: number };
            }>("/feedback/mine", {
              params: { sourceKind, sourceId, page: page.value, limit: 25 },
            })
            .then((data) => ({
              reports: data.reports,
              total: data.pagination.reportsTotal,
            })),
        ]),
    ...(sourceKind === "REQUEST" || page.value > 1
      ? []
      : [
          api
            .get<{ reports: FeedbackHistoryReport[] }>(
              "/service-connections/reports/mine",
              { params: { sessionId: sourceId } },
            )
            .then((data) => ({ reports: data.reports, total: 0 })),
        ]),
  ];
  const results = await Promise.allSettled(jobs);
  if (!sourceKind && !sourceId && page.value === 1) {
    try {
      const tr = await api.get<{ data?: any[]; reports?: any[] } | any[]>("/tourism/reports/mine");
      if (epoch === current) {
        tourismReports.value = Array.isArray(tr) ? tr : (tr?.data ?? tr?.reports ?? []);
      }
    } catch {
      if (epoch === current) tourismReports.value = [];
    }
  } else {
    tourismReports.value = [];
  }
  if (epoch !== current) return;
  const data = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
  reports.value = data
    .flatMap((item) => item.reports)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  total.value = data.reduce((sum, item) => sum + item.total, 0);
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    error.value =
      failure.reason instanceof Error
        ? failure.reason.message
        : "Không tải được báo cáo.";
  }
  loading.value = false;
}

function open(value: Scope = {}) {
  if (!auth.isAuthenticated || !dialog.value) return;
  scope = value;
  page.value = 1;
  total.value = 0;
  reports.value = [];
  draft.value = {};
  notice.value = "";
  if (!dialog.value.open) dialog.value.showModal();
  void load();
}

function close() {
  epoch++;
  dialog.value?.close();
}

watch(() => auth.user?.id, close, { flush: "sync" });
onBeforeUnmount(() => {
  epoch++;
});
defineExpose({ open });

async function send(report: FeedbackHistoryReport, type: "appeal" | "respond") {
  const statement = draft.value[report.id]?.trim() || "";
  if (busy.value || statement.length < 10) return;
  const current = epoch;
  const root =
    report.sourceKind === "REQUEST" ? "feedback" : "service-connections";
  const path = `/${root}/reports/${report.id}/actions`;
  const body = { type, statement, expectedVersion: report.version };
  const identity = JSON.stringify([auth.user?.id, path, body]);
  if (retry?.body !== identity) {
    retry = { body: identity, key: crypto.randomUUID() };
  }
  busy.value = true;
  error.value = "";
  try {
    await api.post(path, body, { headers: { "Idempotency-Key": retry.key } });
    if (current !== epoch) return;
    retry = undefined;
    delete draft.value[report.id];
    notice.value =
      type === "appeal" ? "Đã gửi kháng cáo." : "Đã gửi giải trình.";
    await load();
  } catch (e) {
    if (current === epoch) error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      aria-label="Theo dõi báo cáo"
      @cancel.prevent="!busy && close()"
    >
      <div class="fh-shell">
        <header class="fh-header">
          <div class="fh-header-title">
            <span class="fh-header-icon" aria-hidden="true">
              <ShieldAlert :size="18" />
            </span>
            <div>
              <div class="fh-title-row">
                <h2>Theo dõi báo cáo</h2>
                <span v-if="reports.length" class="fh-count-pill">
                  {{ reports.length }} hồ sơ
                </span>
              </div>
              <p class="fh-subtitle">
                Chi tiết bên liên quan, nội dung phản ánh, xác nhận từ Quản trị viên và chế tài
              </p>
            </div>
          </div>

          <div class="fh-header-actions">
            <button
              type="button"
              class="fh-btn-ghost"
              :disabled="loading || busy"
              title="Làm mới danh sách báo cáo"
              @click="load"
            >
              <RefreshCw :size="15" />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              class="fh-btn-close"
              autofocus
              :disabled="busy"
              @click="close"
            >
              <X :size="15" />
              <span>Đóng</span>
            </button>
          </div>
        </header>

        <div class="fh-body">
          <div v-if="loading" class="fh-banner fh-banner--muted" role="status">
            Đang tải báo cáo…
          </div>
          <div v-if="notice" class="fh-banner fh-banner--success" role="status">
            {{ notice }}
          </div>
          <div v-if="error" class="fh-banner fh-banner--error" role="alert">
            <span>{{ error }}</span>
            <button
              type="button"
              class="fh-btn-retry"
              :disabled="busy"
              @click="load"
            >
              Tải lại
            </button>
          </div>

          <div
            v-if="!loading && !reports.length && !tourismReports.length && !error"
            class="fh-empty-state"
          >
            <ShieldCheck :size="26" class="fh-empty-icon" />
            <p>Chưa có báo cáo.</p>
          </div>

          <section v-if="tourismReports.length" class="fh-tourism-section" aria-label="Báo cáo địa điểm du lịch">
            <h3 class="fh-section-heading">Báo cáo địa điểm du lịch ({{ tourismReports.length }})</h3>
            <article v-for="tr in tourismReports" :key="tr.id" class="fh-card">
              <div class="fh-card-head">
                <div class="fh-card-title-wrap">
                  <div class="fh-card-title-row">
                    <h3>{{ tr.placeName || tr.place?.name || 'Địa điểm du lịch' }}</h3>
                    <span class="fh-status-badge">{{ tr.status === 'RESOLVED' ? 'Đã xử lý' : tr.status === 'REJECTED' ? 'Từ chối' : 'Đang xem xét' }}</span>
                  </div>
                  <p class="fh-meta-line">{{ tr.reasonLabel || tr.reason || 'Phản ánh địa điểm' }} · {{ feedbackDate(tr.createdAt) }}</p>
                </div>
              </div>
              <p v-if="tr.description" class="fh-prose">{{ tr.description }}</p>
              <p v-if="tr.resolutionNote" class="fh-prose"><strong>Phản hồi quản trị:</strong> {{ tr.resolutionNote }}</p>
            </article>
          </section>

          <article
            v-for="{ report, view } in reportItems"
            :key="report.id"
            class="fh-card"
          >
            <!-- 1. Tiêu đề, trạng thái, vai trò -->
            <div class="fh-card-head">
              <div class="fh-card-title-wrap">
                <div class="fh-card-title-row">
                  <h3>{{ view.title }}</h3>
                  <span
                    class="fh-status-badge"
                    :class="`fh-tone--${view.statusBadge.tone}`"
                  >
                    {{ view.statusBadge.label }}
                  </span>
                </div>
                <p class="fh-meta-line">
                  Mã {{ view.shortCode }} · Gửi lúc
                  {{ feedbackDate(report.createdAt) }}
                </p>
              </div>

              <div class="fh-chip-row">
                <span
                  class="fh-chip"
                  :class="
                    view.isSubject
                      ? 'fh-chip--subject'
                      : view.isReporter
                        ? 'fh-chip--reporter'
                        : 'fh-chip--neutral'
                  "
                >
                  {{ view.roleLabel }}
                </span>
                <span class="fh-chip fh-chip--neutral">
                  Đối tượng: {{ view.targetLabel }}
                </span>
                <span class="fh-chip fh-chip--neutral">
                  {{ view.sourceLabel }}
                  <template v-if="view.sourceStatusLabel">
                    · {{ view.sourceStatusLabel }}
                  </template>
                </span>
              </div>
            </div>

            <!-- 2. Thông tin các bên liên quan -->
            <div class="fh-parties-grid">
              <div class="fh-party-box">
                <div class="fh-party-kicker">
                  <Lock v-if="view.reporterInfo.masked" :size="13" />
                  <User v-else :size="13" />
                  <span>Tài khoản báo cáo</span>
                </div>
                <div class="fh-party-main">
                  <strong class="fh-party-name">
                    {{ view.reporterInfo.name }}
                  </strong>
                  <span
                    class="fh-mini-tag"
                    :class="
                      view.reporterInfo.masked
                        ? 'fh-mini-tag--muted'
                        : 'fh-mini-tag--primary'
                    "
                  >
                    {{ view.reporterInfo.tag }}
                  </span>
                </div>
              </div>

              <div class="fh-party-box">
                <div class="fh-party-kicker">
                  <Store v-if="view.targetKind === 'SERVICE'" :size="13" />
                  <User v-else :size="13" />
                  <span>Đối tượng bị báo cáo</span>
                </div>
                <div class="fh-party-main">
                  <strong class="fh-party-name">
                    {{ view.subjectInfo.name }}
                  </strong>
                  <span
                    v-if="view.subjectInfo.tag"
                    class="fh-mini-tag"
                    :class="
                      view.isSubject
                        ? 'fh-mini-tag--accent'
                        : 'fh-mini-tag--neutral'
                    "
                  >
                    {{ view.subjectInfo.tag }}
                  </span>
                </div>
                <p v-if="view.subjectInfo.secondary" class="fh-party-sub">
                  {{ view.subjectInfo.secondary }}
                </p>
              </div>
            </div>

            <!-- 3. Nội dung báo cáo & minh chứng -->
            <section class="fh-section">
              <div class="fh-section-head">
                <FileText :size="14" />
                <h4>Nội dung báo cáo</h4>
              </div>

              <div v-if="view.reasonText" class="fh-reason-row">
                <span class="fh-reason-chip">
                  Lý do: {{ view.reasonText }}
                </span>
              </div>

              <div v-if="view.statementText" class="fh-statement-box">
                <p>{{ view.statementText }}</p>
              </div>

              <div v-else-if="view.isContentMasked" class="fh-privacy-box">
                <Lock :size="15" class="fh-privacy-icon" />
                <p>
                  <template v-if="report.status === 'OPEN'">
                    Hồ sơ báo cáo này đang được Quản trị viên xem xét. Thông tin
                    chi tiết và bằng chứng của người gửi được bảo mật; bạn có
                    thể gửi giải trình hoặc kháng cáo sau khi có quyết định.
                  </template>
                  <template v-else>
                    Nội dung chi tiết và bằng chứng gốc của người báo cáo được
                    ẩn để bảo mật vai trò; kết luận xác nhận chính thức của
                    Quản trị viên và hình thức xử lý được hiển thị rõ bên dưới.
                  </template>
                </p>
              </div>

              <details v-if="report.evidence?.length" class="fh-evidence">
                <summary class="fh-evidence-summary">
                  <Paperclip :size="14" />
                  <span>
                    Minh chứng đính kèm ({{ report.evidence.length }})
                  </span>
                </summary>
                <div class="fh-evidence-list">
                  <FeedbackMedia
                    v-for="(item, i) in report.evidence"
                    :key="i"
                    :reference="item"
                    :index="i"
                  />
                </div>
              </details>
            </section>

            <!-- 4. Thông tin Quản trị viên đã xác nhận & Hình thức phạt -->
            <section class="fh-section">
              <div
                v-if="view.adminConfirmation"
                class="fh-decision-card"
                :class="`fh-decision-card--${view.adminConfirmation.outcomeTone}`"
              >
                <div class="fh-decision-head">
                  <div class="fh-decision-title-group">
                    <ShieldCheck :size="16" />
                    <div>
                      <h4>{{ view.adminConfirmation.heading }}</h4>
                      <p class="fh-decision-time">
                        Xác nhận lúc
                        {{ feedbackDate(view.adminConfirmation.at) }}
                      </p>
                    </div>
                  </div>
                  <span
                    class="fh-outcome-badge"
                    :class="`fh-tone--${view.adminConfirmation.outcomeTone}`"
                  >
                    {{ view.adminConfirmation.outcomeLabel }}
                  </span>
                </div>

                <div class="fh-decision-note">
                  <span class="fh-field-label">
                    Căn cứ &amp; nhận xét của Quản trị viên
                  </span>
                  <p>
                    {{
                      view.adminConfirmation.statement ||
                      "Không có ghi chú bổ sung."
                    }}
                  </p>
                </div>

                <div
                  v-if="view.adminConfirmation.sanction"
                  class="fh-sanction-box"
                  :class="{
                    'fh-sanction-box--restore':
                      view.adminConfirmation.measureKind === 'RESTORE',
                  }"
                >
                  <div class="fh-sanction-icon" aria-hidden="true">
                    <ShieldCheck
                      v-if="view.adminConfirmation.measureKind === 'RESTORE'"
                      :size="16"
                    />
                    <Gavel v-else :size="16" />
                  </div>
                  <div class="fh-sanction-content">
                    <span class="fh-sanction-label">
                      {{ view.adminConfirmation.measureLabel }}
                    </span>
                    <strong class="fh-sanction-value">
                      {{ view.adminConfirmation.sanction }}
                    </strong>
                  </div>
                </div>
                <p v-else class="fh-sanction-none">
                  {{
                    view.adminConfirmation.isAppealAccepted
                      ? "Hình thức khôi phục: Không áp dụng chế tài bổ sung."
                      : "Hình thức xử lý: Không áp dụng biện pháp xử phạt."
                  }}
                </p>
              </div>

              <div v-else class="fh-pending-box">
                <Clock :size="16" class="fh-pending-icon" />
                <div>
                  <strong class="fh-pending-title">
                    Đang chờ Quản trị viên xác nhận
                  </strong>
                  <p class="fh-pending-desc">
                    Quản trị viên sẽ kiểm tra hồ sơ và cập nhật kết luận xác
                    nhận cùng hình thức xử lý (nếu có) tại đây.
                  </p>
                </div>
              </div>
            </section>

            <!-- 5. Diễn biến giải trình & xử lý -->
            <section v-if="view.showTimeline" class="fh-section">
              <div class="fh-section-head">
                <Scale :size="14" />
                <h4>
                  Diễn biến xử lý &amp; giải trình ({{ view.timeline.length }})
                </h4>
              </div>

              <ol class="fh-timeline">
                <li
                  v-for="item in view.timeline"
                  :key="item.key"
                  class="fh-timeline-item"
                >
                  <span
                    class="fh-timeline-dot"
                    :class="
                      item.isAdmin
                        ? 'fh-timeline-dot--admin'
                        : 'fh-timeline-dot--party'
                    "
                    aria-hidden="true"
                  />
                  <div class="fh-timeline-card">
                    <div class="fh-timeline-top">
                      <div class="fh-timeline-badges">
                        <strong class="fh-timeline-title">
                          {{ item.title }}
                        </strong>
                        <span class="fh-mini-tag fh-mini-tag--neutral">
                          {{ item.actorLabel }}
                        </span>
                        <span
                          v-if="item.outcomeLabel"
                          class="fh-mini-tag"
                          :class="`fh-tone--${item.outcomeTone || 'neutral'}`"
                        >
                          {{ item.outcomeLabel }}
                        </span>
                      </div>
                      <time class="fh-timeline-time">
                        {{ feedbackDate(item.at) }}
                      </time>
                    </div>
                    <p v-if="item.statement" class="fh-timeline-statement">
                      {{ item.statement }}
                    </p>
                    <p
                      v-if="item.sanction"
                      class="fh-timeline-sanction"
                      :class="{
                        'fh-timeline-sanction--restore': item.isRestore,
                      }"
                    >
                      <ShieldCheck v-if="item.isRestore" :size="13" />
                      <Gavel v-else :size="13" />
                      <span>{{ item.measurePrefix }}: {{ item.sanction }}</span>
                    </p>
                  </div>
                </li>
              </ol>
            </section>

            <!-- 6. Khung gửi giải trình / kháng cáo -->
            <form
              v-if="view.canSubmitAction"
              class="fh-action-form"
              @submit.prevent="send(report, 'appeal')"
            >
              <div class="fh-field-head">
                <label :for="`report-draft-${report.id}`">
                  {{
                    view.canRespond
                      ? "Nội dung giải trình hoặc kháng cáo *"
                      : "Nội dung kháng cáo *"
                  }}
                </label>
                <span
                  class="fh-char-count"
                  :class="{ 'fh-char-count--ready': draftLength(report.id) >= 10 }"
                >
                  {{ draftLength(report.id) }} / 10+ ký tự
                </span>
              </div>

              <textarea
                :id="`report-draft-${report.id}`"
                v-model="draft[report.id]"
                required
                minlength="10"
                maxlength="4000"
                rows="3"
                :disabled="busy"
                placeholder="Nhập giải trình hoặc lý do kháng cáo chi tiết (tối thiểu 10 ký tự)…"
              />

              <div class="fh-action-buttons">
                <button
                  v-if="view.canRespond"
                  type="button"
                  class="fh-btn-secondary"
                  :disabled="busy || draftLength(report.id) < 10"
                  @click="send(report, 'respond')"
                >
                  Gửi giải trình
                </button>
                <button
                  type="submit"
                  class="fh-btn-primary"
                  :disabled="busy || draftLength(report.id) < 10"
                >
                  Gửi kháng cáo
                </button>
              </div>
            </form>
          </article>

          <nav v-if="total > 25" class="fh-pagination" aria-label="Trang báo cáo">
            <button
              type="button"
              class="fh-btn-secondary"
              :disabled="page === 1 || loading || busy"
              @click="page--; load()"
            >
              Trước
            </button>
            <span class="fh-page-indicator">
              Trang {{ page }} / {{ Math.ceil(total / 25) }}
            </span>
            <button
              type="button"
              class="fh-btn-secondary"
              :disabled="page * 25 >= total || loading || busy"
              @click="page++; load()"
            >
              Tiếp
            </button>
          </nav>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog {
  width: min(640px, calc(100% - 24px));
  max-height: min(88dvh, 840px);
  margin: auto;
  padding: 0;
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  background: var(--bg-surface);
  color: var(--text-main);
  box-shadow: var(--shadow-dropdown);
  overflow: hidden;
}

dialog::backdrop {
  background: rgba(12, 20, 18, 0.58);
  backdrop-filter: blur(2px);
}

.fh-shell {
  display: flex;
  flex-direction: column;
  max-height: min(88dvh, 840px);
}

.fh-header {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-subtle);
}

.fh-header-title {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}

.fh-header-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 10px;
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
}

.fh-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.25;
}

.fh-subtitle {
  margin: 3px 0 0;
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--text-muted);
}

.fh-count-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 9999px;
  font-size: 11.5px;
  font-weight: 600;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  border: 1px solid var(--border-subtle);
}

.fh-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.fh-body {
  display: grid;
  gap: 16px;
  padding: 16px 20px 20px;
  overflow-y: auto;
}

.fh-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.45;
  border: 1px solid var(--border-subtle);
}

.fh-banner--muted {
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}

.fh-banner--success {
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
  border-color: rgba(17, 105, 93, 0.25);
}

.fh-banner--error {
  background: var(--color-accent-subtle);
  color: var(--color-accent-ink);
  border-color: rgba(184, 77, 67, 0.35);
}

.fh-empty-state {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 28px 16px;
  border-radius: 14px;
  border: 1px dashed var(--border-hover);
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  text-align: center;
  font-size: 13.5px;
}

.fh-empty-icon {
  color: var(--color-primary-ink);
  opacity: 0.85;
}

.fh-card {
  display: grid;
  gap: 14px;
  padding: 16px;
  border-radius: 14px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-app);
  overflow-wrap: anywhere;
}

.fh-card-head {
  display: grid;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border-subtle);
}

.fh-card-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.35;
}

.fh-meta-line {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.fh-status-badge {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 9999px;
  font-size: 12px;
  font-weight: 650;
  white-space: nowrap;
}

.fh-outcome-badge {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 9999px;
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
}

.fh-tone--danger {
  background: var(--color-accent-subtle);
  color: var(--color-accent-ink);
  border: 1px solid rgba(184, 77, 67, 0.35);
}

.fh-tone--success {
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
  border: 1px solid rgba(17, 105, 93, 0.3);
}

.fh-tone--info {
  background: rgba(29, 78, 216, 0.1);
  color: #1e40af;
  border: 1px solid rgba(29, 78, 216, 0.22);
}

.fh-tone--warning {
  background: #fef3c7;
  color: #92400e;
  border: 1px solid #f59e0b55;
}

.fh-tone--neutral {
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  border: 1px solid var(--border-subtle);
}

:global(.dark) .fh-tone--info {
  background: rgba(59, 130, 246, 0.18);
  color: #93c5fd;
  border-color: rgba(147, 197, 253, 0.3);
}

:global(.dark) .fh-tone--warning {
  background: rgba(217, 119, 6, 0.2);
  color: #fcd34d;
  border-color: rgba(251, 191, 36, 0.35);
}

.fh-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fh-chip {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid var(--border-subtle);
}

.fh-chip--reporter {
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
  border-color: rgba(17, 105, 93, 0.28);
}

.fh-chip--subject {
  background: var(--color-accent-subtle);
  color: var(--color-accent-ink);
  border-color: rgba(184, 77, 67, 0.3);
}

.fh-chip--neutral {
  background: var(--bg-surface);
  color: var(--text-muted);
}

.fh-parties-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 540px) {
  .fh-parties-grid {
    grid-template-columns: 1fr;
  }
}

.fh-party-box {
  display: grid;
  align-content: start;
  gap: 5px;
  padding: 11px 12px;
  border-radius: 11px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
}

.fh-party-kicker {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
}

.fh-party-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.fh-party-name {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--text-main);
}

.fh-party-sub {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.fh-mini-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
}

.fh-mini-tag--primary {
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
}

.fh-mini-tag--accent {
  background: var(--color-accent-subtle);
  color: var(--color-accent-ink);
}

.fh-mini-tag--muted,
.fh-mini-tag--neutral {
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}

.fh-section {
  display: grid;
  gap: 8px;
}

.fh-section-head {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-muted);
}

.fh-section-head h4 {
  margin: 0;
  font-size: 12.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.fh-reason-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.fh-reason-chip {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 600;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  color: var(--text-main);
}

.fh-statement-box {
  padding: 11px 13px;
  border-radius: 10px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-left: 3px solid var(--color-primary);
  font-size: 13.5px;
  line-height: 1.55;
}

.fh-statement-box p {
  margin: 0;
  white-space: pre-wrap;
}

.fh-privacy-box {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-surface);
  border: 1px dashed var(--border-hover);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-muted);
}

.fh-privacy-box p {
  margin: 0;
}

.fh-privacy-icon {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--text-muted);
}

.fh-evidence {
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
}

.fh-evidence-summary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-primary-ink);
}

.fh-evidence-list {
  display: grid;
  gap: 10px;
  margin-top: 10px;
}

.fh-decision-card {
  display: grid;
  gap: 11px;
  padding: 14px;
  border-radius: 12px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-left-width: 4px;
}

.fh-decision-card--danger {
  border-left-color: var(--color-accent);
}

.fh-decision-card--success {
  border-left-color: var(--color-primary);
}

.fh-decision-card--warning {
  border-left-color: #d97706;
}

.fh-decision-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.fh-decision-title-group {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: var(--text-main);
}

.fh-decision-title-group h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
}

.fh-decision-time {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.fh-decision-note {
  display: grid;
  gap: 4px;
  padding: 10px 12px;
  border-radius: 9px;
  background: var(--bg-surface-subtle);
}

.fh-field-label {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-muted);
}

.fh-decision-note p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  white-space: pre-wrap;
}

.fh-sanction-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--color-accent-subtle);
  border: 1px solid rgba(184, 77, 67, 0.35);
  color: var(--color-accent-ink);
}

.fh-sanction-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 8px;
  background: rgba(184, 77, 67, 0.14);
}

.fh-sanction-box--restore {
  background: var(--color-primary-subtle);
  border-color: rgba(17, 105, 93, 0.35);
  color: var(--color-primary-ink);
}

.fh-sanction-box--restore .fh-sanction-icon {
  background: rgba(17, 105, 93, 0.14);
}

.fh-sanction-content {
  display: grid;
  gap: 2px;
}

.fh-sanction-label {
  font-size: 11.5px;
  font-weight: 650;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.fh-sanction-value {
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
}

.fh-sanction-none {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.fh-pending-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #fef3c7;
  border: 1px solid #f59e0b55;
  color: #92400e;
}

:global(.dark) .fh-pending-box {
  background: rgba(217, 119, 6, 0.16);
  border-color: rgba(251, 191, 36, 0.32);
  color: #fcd34d;
}

.fh-pending-icon {
  flex-shrink: 0;
  margin-top: 2px;
}

.fh-pending-title {
  display: block;
  font-size: 13.5px;
  font-weight: 700;
}

.fh-pending-desc {
  margin: 3px 0 0;
  font-size: 12.5px;
  line-height: 1.45;
  opacity: 0.92;
}

.fh-timeline {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0 0 0 18px;
  list-style: none;
  border-left: 2px solid var(--border-subtle);
}

.fh-timeline-item {
  position: relative;
}

.fh-timeline-dot {
  position: absolute;
  left: -24px;
  top: 12px;
  width: 10px;
  height: 10px;
  border-radius: 9999px;
  border: 2px solid var(--bg-app);
}

.fh-timeline-dot--admin {
  background: var(--color-primary);
}

.fh-timeline-dot--party {
  background: var(--border-hover);
}

.fh-timeline-card {
  display: grid;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
}

.fh-timeline-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.fh-timeline-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.fh-timeline-title {
  font-size: 13px;
  font-weight: 700;
}

.fh-timeline-time {
  font-size: 11.5px;
  color: var(--text-muted);
}

.fh-timeline-statement {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
}

.fh-timeline-sanction {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 8px;
  border-radius: 7px;
  width: fit-content;
  font-size: 12px;
  font-weight: 600;
  background: var(--color-accent-subtle);
  color: var(--color-accent-ink);
}

.fh-timeline-sanction--restore {
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
}

.fh-action-form {
  display: grid;
  gap: 8px;
  padding: 13px;
  border-radius: 12px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
}

.fh-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.fh-field-head label {
  font-size: 13px;
  font-weight: 650;
}

.fh-char-count {
  font-size: 11.5px;
  color: var(--text-muted);
}

.fh-char-count--ready {
  color: var(--color-primary-ink);
  font-weight: 650;
}

textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid var(--border-control);
  border-radius: 10px;
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font: inherit;
  font-size: 13.5px;
  line-height: 1.5;
  resize: vertical;
}

textarea:focus {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}

.fh-action-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.fh-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
}

.fh-page-indicator {
  font-size: 13px;
  color: var(--text-muted);
}

button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 38px;
  padding: 7px 14px;
  border-radius: 10px;
  font: inherit;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
}

button:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}

.fh-btn-ghost,
.fh-btn-close,
.fh-btn-secondary,
.fh-btn-retry {
  background: var(--bg-surface);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
}

.fh-btn-ghost:hover:not(:disabled),
.fh-btn-close:hover:not(:disabled),
.fh-btn-secondary:hover:not(:disabled),
.fh-btn-retry:hover:not(:disabled) {
  background: var(--bg-surface-subtle);
  border-color: var(--border-hover);
}

.fh-btn-primary {
  background: var(--color-primary);
  color: #ffffff;
  border: 1px solid var(--color-primary);
}

.fh-btn-primary:hover:not(:disabled) {
  background: var(--color-primary-hover);
  border-color: var(--color-primary-hover);
}
</style>
