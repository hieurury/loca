<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  Clock,
  History,
  MessageSquareText,
  RefreshCw,
  Search,
  User,
  Store,
  X,
} from "lucide-vue-next";
import { adminApi } from "../services/api";

interface ConnectionHistoryRow {
  source: "request" | "session";
  id: string;
  kind: string;
  kindLabel: string;
  status: string;
  customerId: string;
  customerName: string;
  providerId: string | null;
  providerName: string | null;
  serviceId: string | null;
  serviceName: string | null;
  summary: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

interface TimelineEntry {
  id: string;
  at: string;
  type: string;
  label: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  detail?: string;
}

interface ChatMessageEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  text: string;
}

interface ConnectionHistoryDetail {
  source: "request" | "session";
  id: string;
  kind: string;
  kindLabel: string;
  status: string;
  customerId: string;
  customerName: string;
  providerId: string | null;
  providerName: string | null;
  serviceId: string | null;
  serviceName: string | null;
  summary: string;
  pickup: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  createdAt: string;
  timeline: TimelineEntry[];
  messages: ChatMessageEntry[];
}

const items = ref<ConnectionHistoryRow[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = 20;
const source = ref("all");
const status = ref("ALL");
const search = ref("");
const loading = ref(false);
const error = ref("");

const selected = ref<ConnectionHistoryRow | null>(null);
const detail = ref<ConnectionHistoryDetail | null>(null);
const detailLoading = ref(false);
const detailError = ref("");
const detailTab = ref<"timeline" | "chat">("timeline");

let searchTimer: ReturnType<typeof setTimeout> | undefined;

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ phản hồi",
  PENDING_ACCEPTANCE: "Chờ chấp nhận",
  PENDING_OFFERS: "Đang chờ đề nghị",
  ACCEPTED: "Đang kết nối",
  PICKED_UP: "Đang thực hiện",
  READY: "Đã sẵn sàng",
  DELIVERED: "Đã giao",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  REJECTED: "Từ chối",
  EXPIRED: "Hết hạn",
  NEEDS_RESOLUTION: "Cần xử lý",
};

function statusLabel(value: string): string {
  return STATUS_LABELS[value] || value;
}

function statusTone(value: string): string {
  if (["COMPLETED", "READY", "DELIVERED"].includes(value)) return "success";
  if (["ACCEPTED", "PICKED_UP"].includes(value)) return "info";
  if (["CANCELLED", "REJECTED", "EXPIRED", "NEEDS_RESOLUTION"].includes(value)) return "danger";
  return "neutral";
}

function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function loadList() {
  loading.value = true;
  error.value = "";
  try {
    const q = new URLSearchParams({
      source: source.value,
      status: status.value,
      page: String(page.value),
      pageSize: String(pageSize),
    });
    if (search.value.trim()) q.set("search", search.value.trim());
    const res = await adminApi.get<{
      total: number;
      page: number;
      pageSize: number;
      items: ConnectionHistoryRow[];
    }>(`/connections/admin/history?${q.toString()}`, { adminPrefix: false });
    items.value = res.items || [];
    total.value = res.total || 0;
  } catch (err) {
    error.value =
      err instanceof Error ? err.message : "Không thể tải lịch sử kết nối.";
  } finally {
    loading.value = false;
  }
}

async function openDetail(row: ConnectionHistoryRow) {
  selected.value = row;
  detail.value = null;
  detailError.value = "";
  detailLoading.value = true;
  detailTab.value = "timeline";
  try {
    detail.value = await adminApi.get<ConnectionHistoryDetail>(
      `/connections/admin/history/${row.source}/${row.id}`,
      { adminPrefix: false },
    );
  } catch (err) {
    detailError.value =
      err instanceof Error ? err.message : "Không thể tải chi tiết phiên kết nối.";
  } finally {
    detailLoading.value = false;
  }
}

function closeDetail() {
  selected.value = null;
  detail.value = null;
  detailError.value = "";
}

watch([source, status], () => {
  page.value = 1;
  void loadList();
});

watch(search, () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    page.value = 1;
    void loadList();
  }, 250);
});

watch(page, () => {
  void loadList();
});

onMounted(() => {
  void loadList();
});
</script>

<template>
  <div class="admin-page conn-history-page">
    <header class="admin-heading">
      <div>
        <h1>Lịch sử kết nối</h1>
        <p class="conn-subtitle">
          Xem toàn bộ các phiên kết nối dịch vụ (cả không có báo cáo), quá trình diễn ra và nội dung chat giữa hai bên.
        </p>
      </div>
      <button type="button" class="admin-button primary" :disabled="loading" @click="loadList">
        <RefreshCw :size="15" />
        Làm mới
      </button>
    </header>

    <section class="conn-filters" aria-label="Bộ lọc lịch sử kết nối">
      <label class="conn-search">
        <Search :size="15" />
        <input
          v-model="search"
          type="search"
          placeholder="Tìm theo khách hàng, dịch vụ, nội dung hoặc mã phiên…"
        />
      </label>

      <select v-model="source" aria-label="Loại kết nối">
        <option value="all">Tất cả loại kết nối</option>
        <option value="assistance">Sửa chữa &amp; Cứu hộ</option>
        <option value="ride">Di chuyển / Yêu cầu dịch vụ</option>
        <option value="collection">Giao nhận / Vận tải</option>
        <option value="connection_only">Kết nối trực tiếp</option>
        <option value="preorder">Đặt món trước</option>
      </select>

      <select v-model="status" aria-label="Trạng thái">
        <option value="ALL">Tất cả trạng thái</option>
        <option value="ACTIVE">Đang xử lý / Đang kết nối</option>
        <option value="DONE">Hoàn tất</option>
        <option value="CANCELLED">Hủy / Từ chối / Hết hạn</option>
      </select>
    </section>

    <p v-if="error" class="admin-notice admin-error" role="alert">{{ error }}</p>

    <div class="conn-layout" :class="{ 'has-detail': !!selected }">
      <section class="conn-list-card">
        <div class="conn-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Loại &amp; Mã</th>
                <th>Khách hàng</th>
                <th>Dịch vụ / Đối tác</th>
                <th>Trạng thái</th>
                <th>Chat</th>
                <th>Cập nhật</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading && !items.length">
                <td colspan="6" class="conn-empty">Đang tải lịch sử kết nối…</td>
              </tr>
              <tr v-else-if="!items.length">
                <td colspan="6" class="conn-empty">Chưa có phiên kết nối phù hợp.</td>
              </tr>
              <tr
                v-for="row in items"
                :key="`${row.source}:${row.id}`"
                class="conn-row"
                :class="{ active: selected?.id === row.id && selected?.source === row.source }"
                @click="openDetail(row)"
              >
                <td>
                  <strong>{{ row.kindLabel }}</strong>
                  <div class="conn-meta">#{{ row.id.slice(0, 8) }} · {{ row.summary }}</div>
                </td>
                <td>{{ row.customerName }}</td>
                <td>
                  <div>{{ row.serviceName || "Chưa ghép dịch vụ" }}</div>
                  <div v-if="row.providerName" class="conn-meta">{{ row.providerName }}</div>
                </td>
                <td>
                  <span class="conn-badge" :data-tone="statusTone(row.status)">
                    {{ statusLabel(row.status) }}
                  </span>
                </td>
                <td>
                  <span class="conn-chat-pill" :class="{ 'has-msg': row.messageCount > 0 }">
                    <MessageSquareText :size="13" />
                    {{ row.messageCount }}
                  </span>
                </td>
                <td class="conn-time">{{ fmtDateTime(row.updatedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <footer v-if="total > pageSize" class="conn-pagination">
          <span>Tổng {{ total }} phiên · Trang {{ page }}/{{ totalPages }}</span>
          <div class="conn-page-btns">
            <button type="button" class="admin-button" :disabled="page <= 1" @click="page -= 1">Trước</button>
            <button type="button" class="admin-button" :disabled="page >= totalPages" @click="page += 1">Sau</button>
          </div>
        </footer>
      </section>

      <aside v-if="selected" class="conn-detail-card" aria-label="Chi tiết phiên kết nối">
        <header class="conn-detail-head">
          <div>
            <h2>{{ detail?.kindLabel || selected.kindLabel }}</h2>
            <p class="conn-meta">#{{ selected.id }}</p>
          </div>
          <button type="button" class="conn-close-btn" aria-label="Đóng chi tiết" @click="closeDetail">
            <X :size="18" />
          </button>
        </header>

        <p v-if="detailLoading" class="conn-empty">Đang tải diễn biến &amp; nội dung chat…</p>
        <p v-else-if="detailError" class="admin-notice admin-error" role="alert">{{ detailError }}</p>
        <template v-else-if="detail">
          <div class="conn-parties">
            <div>
              <span class="conn-label"><User :size="13" /> Khách hàng</span>
              <strong>{{ detail.customerName }}</strong>
            </div>
            <div>
              <span class="conn-label"><Store :size="13" /> Dịch vụ</span>
              <strong>{{ detail.serviceName || "Chưa ghép" }}</strong>
              <small v-if="detail.providerName" class="conn-meta">{{ detail.providerName }}</small>
            </div>
          </div>

          <p v-if="detail.summary" class="conn-summary-box">{{ detail.summary }}</p>

          <div class="conn-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              :aria-selected="detailTab === 'timeline'"
              :class="{ active: detailTab === 'timeline' }"
              @click="detailTab = 'timeline'"
            >
              <History :size="14" />
              Quá trình diễn ra ({{ detail.timeline.length }})
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="detailTab === 'chat'"
              :class="{ active: detailTab === 'chat' }"
              @click="detailTab = 'chat'"
            >
              <MessageSquareText :size="14" />
              Nội dung chat ({{ detail.messages.length }})
            </button>
          </div>

          <ol v-if="detailTab === 'timeline'" class="conn-timeline">
            <li v-for="ev in detail.timeline" :key="ev.id" :data-type="ev.type">
              <div class="conn-tl-head">
                <strong>{{ ev.label }}</strong>
                <time><Clock :size="11" /> {{ fmtDateTime(ev.at) }}</time>
              </div>
              <div class="conn-tl-actor">{{ ev.actorName }} · {{ ev.actorRole }}</div>
              <p v-if="ev.detail" class="conn-tl-detail">{{ ev.detail }}</p>
            </li>
          </ol>

          <div v-else class="conn-chat-log">
            <p v-if="!detail.messages.length" class="conn-empty">
              Chưa có tin nhắn nào trong phiên kết nối này.
            </p>
            <ol v-else class="conn-chat-list">
              <li
                v-for="msg in detail.messages"
                :key="msg.id"
                :class="{ provider: msg.actorRole === 'Dịch vụ' }"
              >
                <div class="conn-chat-meta">
                  <strong>{{ msg.actorName }}</strong>
                  <span>{{ msg.actorRole }}</span>
                  <time>{{ fmtDateTime(msg.at) }}</time>
                </div>
                <p class="conn-chat-text">{{ msg.text }}</p>
              </li>
            </ol>
          </div>
        </template>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.conn-subtitle {
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 13px;
}
.conn-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}
.conn-search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 240px;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text-muted);
}
.conn-search input {
  flex: 1;
  border: 0;
  background: transparent;
  padding: 9px 0;
  color: var(--text);
  font-size: 13px;
  outline: none;
}
.conn-filters select {
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}
.conn-layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
  align-items: start;
}
.conn-layout.has-detail {
  grid-template-columns: minmax(0, 1.3fr) minmax(360px, 0.9fr);
}
@media (max-width: 1100px) {
  .conn-layout.has-detail {
    grid-template-columns: 1fr;
  }
}
.conn-list-card,
.conn-detail-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}
.conn-table-wrap {
  overflow-x: auto;
}
.conn-row {
  cursor: pointer;
}
.conn-row:hover {
  background: var(--surface-hover, rgba(255, 255, 255, 0.03));
}
.conn-row.active {
  background: color-mix(in srgb, var(--primary, #10b981) 10%, transparent);
}
.conn-meta {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.conn-time {
  font-size: 12px;
  white-space: nowrap;
  color: var(--text-muted);
}
.conn-empty {
  text-align: center;
  padding: 28px 16px;
  color: var(--text-muted);
  font-size: 13px;
}
.conn-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--surface-subtle, rgba(148, 163, 184, 0.16));
}
.conn-badge[data-tone="success"] {
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
}
.conn-badge[data-tone="info"] {
  background: rgba(59, 130, 246, 0.15);
  color: #60a5fa;
}
.conn-badge[data-tone="danger"] {
  background: rgba(239, 68, 68, 0.15);
  color: #f87171;
}
.conn-chat-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--text-muted);
}
.conn-chat-pill.has-msg {
  color: var(--primary, #10b981);
  font-weight: 600;
}
.conn-pagination {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-top: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-muted);
}
.conn-page-btns {
  display: flex;
  gap: 8px;
}
.conn-detail-card {
  padding: 16px;
  max-height: calc(100vh - 150px);
  overflow-y: auto;
}
.conn-detail-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}
.conn-detail-head h2 {
  font-size: 16px;
  margin: 0;
}
.conn-close-btn {
  background: transparent;
  border: 0;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px;
}
.conn-parties {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin: 14px 0;
}
.conn-parties > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--surface-subtle, rgba(148, 163, 184, 0.08));
}
.conn-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--text-muted);
}
.conn-summary-box {
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: 8px;
  border-left: 3px solid var(--primary, #10b981);
  background: var(--surface-subtle, rgba(148, 163, 184, 0.08));
  font-size: 13px;
  white-space: pre-wrap;
}
.conn-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--border);
  padding-bottom: 8px;
}
.conn-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.conn-tabs button.active {
  background: color-mix(in srgb, var(--primary, #10b981) 14%, transparent);
  color: var(--primary, #10b981);
  border-color: color-mix(in srgb, var(--primary, #10b981) 30%, transparent);
}
.conn-timeline {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.conn-timeline li {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface-subtle, rgba(148, 163, 184, 0.05));
}
.conn-timeline li[data-type="message"] {
  border-left: 3px solid #60a5fa;
}
.conn-timeline li[data-type="cancel"],
.conn-timeline li[data-type="reject"] {
  border-left: 3px solid #f87171;
}
.conn-timeline li[data-type="complete"] {
  border-left: 3px solid #10b981;
}
.conn-tl-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
.conn-tl-head time {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}
.conn-tl-actor {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 2px;
}
.conn-tl-detail {
  margin: 6px 0 0;
  font-size: 13px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.conn-chat-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.conn-chat-list li {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface-subtle, rgba(148, 163, 184, 0.08));
}
.conn-chat-list li.provider {
  border-left: 3px solid var(--primary, #10b981);
}
.conn-chat-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 11px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.conn-chat-meta strong {
  color: var(--text);
  font-size: 12px;
}
.conn-chat-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
