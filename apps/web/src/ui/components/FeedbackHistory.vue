<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { api } from "../../services/api";
import { useAuthStore } from "../../store/auth";
import { feedbackDate, feedbackEvents, feedbackOutcomes } from "../../utils/feedback";
import FeedbackMedia from "./FeedbackMedia.vue";

type Scope = { sourceKind?: "REQUEST" | "CONNECTION"; sourceId?: string };
type Entry = { type: string; outcome?: string; at: string; statement: string; sanction?: string };
type Report = {
  id: string; sourceKind?: string; serviceName?: string; status: string; version: number;
  reporterId: string; subjectId: string; target?: string; reasonLabel?: string;
  statement: string; createdAt: string; evidence?: string[]; history?: Entry[];
};
const auth = useAuthStore();
const dialog = ref<HTMLDialogElement>();
const reports = ref<Report[]>([]), draft = ref<Record<string, string>>({});
const loading = ref(false), busy = ref(false), error = ref(""), notice = ref("");
const page = ref(1), total = ref(0);
let scope: Scope = {}, epoch = 0;
let retry: { body: string; key: string } | undefined;

async function load() {
  const current = ++epoch;
  const { sourceKind, sourceId } = scope;
  loading.value = true;
  error.value = "";
  const jobs = [
    ...(sourceKind === "CONNECTION" ? [] : [
      api.get<{ reports: Report[]; pagination: { reportsTotal: number } }>("/feedback/mine", {
        params: { sourceKind, sourceId, page: page.value, limit: 25 },
      }).then(data => ({ reports: data.reports, total: data.pagination.reportsTotal })),
    ]),
    ...(sourceKind === "REQUEST" || page.value > 1 ? [] : [
      api.get<{ reports: Report[] }>("/service-connections/reports/mine", {
        params: { sessionId: sourceId },
      }).then(data => ({ reports: data.reports, total: 0 })),
    ]),
  ];
  const results = await Promise.allSettled(jobs);
  if (epoch !== current) return;
  const data = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
  reports.value = data.flatMap(item => item.reports).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  total.value = data.reduce((sum, item) => sum + item.total, 0);
  const failure = results.find(result => result.status === "rejected");
  if (failure) error.value = failure.reason instanceof Error ? failure.reason.message : "Không tải được báo cáo.";
  loading.value = false;
}

function open(value: Scope = {}) {
  if (!auth.isAuthenticated || !dialog.value || dialog.value.open) return;
  scope = value;
  page.value = 1;
  total.value = 0;
  reports.value = [];
  draft.value = {};
  notice.value = "";
  dialog.value.showModal();
  void load();
}

function close() {
  epoch++;
  dialog.value?.close();
}
watch(() => auth.user?.id, close, { flush: "sync" });
onBeforeUnmount(() => { epoch++; });
defineExpose({ open });

function canRespond(report: Report) {
  const decided = report.history?.find(entry => entry.type === "decide");
  return !!decided && !report.history?.some(entry => entry.type === "respond" && entry.at >= decided.at);
}
function stage(report: Report) {
  if (report.status === "OPEN") return "Đã gửi · Chờ Admin xem xét";
  if (report.status === "APPEALED") return "Đã kháng cáo · Chờ Admin xem xét";
  if (report.status === "CLOSED") return "Đã có quyết định cuối cùng";
  return "Admin đã ra quyết định";
}

async function send(report: Report, type: "appeal" | "respond") {
  const statement = draft.value[report.id]?.trim() || "";
  if (busy.value || statement.length < 10) return;
  const current = epoch;
  const root = report.sourceKind === "REQUEST" ? "feedback" : "service-connections";
  const path = `/${root}/reports/${report.id}/actions`;
  const body = { type, statement, expectedVersion: report.version };
  const identity = JSON.stringify([auth.user?.id, path, body]);
  if (retry?.body !== identity) retry = { body: identity, key: crypto.randomUUID() };
  busy.value = true;
  error.value = "";
  try {
    await api.post(path, body, { headers: { "Idempotency-Key": retry.key } });
    if (current !== epoch) return;
    retry = undefined;
    delete draft.value[report.id];
    notice.value = type === "appeal" ? "Đã gửi kháng cáo." : "Đã gửi giải trình.";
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
    <dialog ref="dialog" aria-label="Theo dõi báo cáo" @cancel.prevent="!busy && close()">
      <div class="history">
        <header>
          <h2>Theo dõi báo cáo</h2>
          <button type="button" autofocus :disabled="busy" @click="close">Đóng</button>
        </header>
        <p v-if="loading" role="status">Đang tải báo cáo…</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <p v-if="error" role="alert">{{ error }} <button type="button" :disabled="busy" @click="load">Tải lại</button></p>
        <p v-if="!loading && !reports.length && !error">Chưa có báo cáo.</p>
        <article v-for="report in reports" :key="report.id">
          <h3>{{ report.reasonLabel || report.serviceName || "Báo cáo kết nối" }}</h3>
          <small>{{ stage(report) }} · {{ feedbackDate(report.createdAt) }}</small>
          <p v-if="report.statement">{{ report.statement }}</p>
          <details v-if="report.evidence?.length">
            <summary>Minh chứng</summary>
            <FeedbackMedia v-for="(item, i) in report.evidence" :key="i" :reference="item" :index="i" />
          </details>
          <ol v-if="report.history?.length">
            <li v-for="(entry, i) in report.history" :key="i">
              <strong>{{ (entry.outcome && feedbackOutcomes[entry.outcome]) || feedbackEvents[entry.type] || "Cập nhật xử lý" }}</strong>
              <p>{{ entry.statement }}</p>
              <p v-if="entry.sanction">Biện pháp xử lý · {{ entry.sanction }}</p>
            </li>
          </ol>
          <form v-if="report.status === 'DECIDED' && report.subjectId === auth.user?.id" @submit.prevent="send(report, 'appeal')">
            <label>{{ canRespond(report) ? "Nội dung giải trình hoặc kháng cáo *" : "Nội dung kháng cáo *" }}
              <textarea v-model="draft[report.id]" required minlength="10" maxlength="4000" rows="3" :disabled="busy" />
            </label>
            <div class="report-actions">
              <button v-if="canRespond(report)" type="button" :disabled="busy || (draft[report.id]?.trim().length ?? 0) < 10" @click="send(report, 'respond')">Gửi giải trình</button>
              <button type="submit" :disabled="busy || (draft[report.id]?.trim().length ?? 0) < 10">Gửi kháng cáo</button>
            </div>
          </form>
        </article>
        <nav v-if="total > 25" aria-label="Trang báo cáo">
          <button type="button" :disabled="page === 1 || loading || busy" @click="page--; load()">Trước</button>
          <span>{{ page }} / {{ Math.ceil(total / 25) }}</span>
          <button type="button" :disabled="page * 25 >= total || loading || busy" @click="page++; load()">Tiếp</button>
        </nav>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog { width: min(520px, calc(100% - 24px)); max-height: calc(100dvh - 24px); margin: auto; padding: 0; border: 0; border-radius: 16px; background: var(--bg-surface); color: var(--text-main); box-shadow: var(--shadow-card); }
dialog::backdrop { background: #10182099; }
.history { display: grid; gap: 12px; padding: 20px; }
header, nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
h2 { font-size: 20px; }
h3 { font-size: 15px; font-weight: 650; }
article { display: grid; gap: 6px; border-top: 1px solid var(--border-subtle); padding-top: 12px; overflow-wrap: anywhere; }
small { color: var(--text-muted); }
ol { padding-left: 20px; list-style: decimal; }
 .report-actions { display: flex; flex-wrap: wrap; gap: 8px; }
form, label { display: grid; gap: 6px; }
textarea { padding: 8px; border: 1px solid var(--border-subtle); border-radius: 8px; background: var(--bg-surface-subtle); }
button { justify-self: start; min-height: 40px; padding: 8px 12px; border: 1px solid var(--border-subtle); border-radius: 8px; }
</style>
