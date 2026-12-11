<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { RefreshCw, ArrowRight, ClipboardCheck, Flag, Store, Users, Map, MapPin, Layers, SlidersHorizontal, History, ClipboardList, Sparkles } from "lucide-vue-next";
import {
  adminService,
  type DashboardStats,
  type ServiceItem,
} from "@/services/admin.service";
import AdminAnalytics from '@/ui/components/AdminAnalytics.vue';
import AnalyticsHelp from "@/ui/components/AnalyticsHelp.vue";
import StatusBadge from "@/ui/components/StatusBadge.vue";
import { useAdminBadgesStore } from "@/store/badges";
const badges = useAdminBadgesStore();
const analytics = ref<InstanceType<typeof AdminAnalytics> | null>(null);
const stats = ref<DashboardStats | null>(null),
  pending = ref<ServiceItem[]>([]),
  loading = ref(false),
  statsError = ref(""),
  pendingError = ref(""),
  updatedAt = ref("");
async function load() {
  loading.value = true;
  statsError.value = "";
  pendingError.value = "";
  const results = await Promise.allSettled([
    adminService.getDashboardStats(),
    adminService.getServices({ review: "pending", limit: 5 }),
  ]);
  const [a, b] = results;
  if (a.status === "fulfilled") {
    stats.value = a.value;
    if (a.value.queues) badges.queues = a.value.queues;
    else void badges.refresh();
    updatedAt.value = new Date().toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  } else
    statsError.value =
      a.reason instanceof Error ? a.reason.message : "Không thể tải số liệu.";
  if (b.status === "fulfilled") pending.value = b.value.data;
  else
    pendingError.value =
      b.reason instanceof Error ? b.reason.message : "Không thể tải hồ sơ.";
  loading.value = false;
}
onMounted(load);
function refresh() {
  void load();
  void badges.refresh(true);
  void analytics.value?.reload();
}
const metrics = computed(() => [
  { label: "Hồ sơ chờ duyệt", value: stats.value?.pendingRequests, to: "/services?review=pending", icon: ClipboardCheck, tone: "review" },
  { label: "Báo cáo chưa xử lý", value: stats.value?.unresolvedReports, to: "#admin-report-sources", icon: Flag, tone: "reports", help: "Gồm báo cáo dịch vụ và địa điểm. Dấu gạch ngang cho biết số liệu tổng hợp chưa đủ nguồn." },
  { label: "Dịch vụ", value: stats.value?.services.total, to: "/services", icon: Store, tone: "services" },
  { label: "Tài khoản", value: stats.value?.users.total, to: "/users", icon: Users, tone: "users" },
]);
const tools = [
  { name: "Báo cáo yêu cầu", path: "/feedback", icon: Flag },
  { name: "Báo cáo đặt món, giao hộ", path: "/connection-reports", icon: ClipboardList },
  { name: "Hủy & hạn chế đặt xe", path: "/booking-incidents", icon: SlidersHorizontal },
  { name: "Bản đồ hệ thống", path: "/map", icon: Map },
  { name: "Địa điểm du lịch", path: "/tourism", icon: MapPin },
  { name: "Danh mục & chức năng", path: "/catalog", icon: Layers },
  { name: "Chính sách dịch vụ", path: "/booking", icon: SlidersHorizontal },
  { name: "Quản lý AI", path: "/ai", icon: Sparkles },
  { name: "Nhật ký quản trị", path: "/audit", icon: History },
];
function showReports() {
  analytics.value?.choose("serviceReports");
  document.getElementById("admin-report-sources")?.scrollIntoView({ block: "start" });
}
</script>
<template>
  <div class="admin-page">
    <header class="admin-heading">
      <div>
        <h1>Tổng quan vận hành</h1>
      </div>
      <div class="overview-refresh">
        <time v-if="updatedAt" :title="'Giờ Việt Nam'">{{ updatedAt }}</time>
        <button class="admin-button overview-primary" :disabled="loading" @click="refresh">
          <RefreshCw :size="16" />Làm mới
        </button>
      </div>
    </header>
    <p v-if="statsError" class="admin-notice admin-error" role="alert">
      {{ statsError }}
    </p>
    <section class="overview-counts" aria-label="Số liệu hệ thống">
      <div v-for="metric in metrics" :key="metric.tone" class="overview-metric" :data-tone="metric.tone">
        <component
          :is="metric.to.startsWith('#') ? 'a' : RouterLink"
          v-bind="metric.to.startsWith('#') ? { href: metric.to } : { to: metric.to }"
          @click="metric.to.startsWith('#') && ($event.preventDefault(), showReports())"
        >
          <span><component :is="metric.icon" :size="18" aria-hidden="true" />{{ metric.label }}</span>
          <strong>{{ metric.value?.toLocaleString("vi-VN") ?? "—" }}</strong>
          <ArrowRight class="metric-arrow" :size="15" aria-hidden="true" />
        </component>
        <AnalyticsHelp v-if="metric.help" label="Cách tính báo cáo chưa xử lý" :text="metric.help" />
      </div>
    </section>
    <div id="admin-report-sources"><AdminAnalytics ref="analytics" scope="overview" expanded /></div>
    <div class="overview-grid">
      <section>
        <header class="overview-section-head">
          <h2>Dịch vụ cần xét duyệt</h2>
          <RouterLink to="/services?review=pending" class="admin-button overview-primary"
            >Mở hàng đợi <ArrowRight :size="15"
          /></RouterLink>
        </header>
        <p v-if="pendingError" class="admin-notice admin-error" role="alert">
          {{ pendingError }}
        </p>
        <p
          v-else-if="loading && !pending.length"
          class="admin-empty"
          role="status"
        >
          Đang tải hồ sơ…
        </p>
        <p v-else-if="!pending.length" class="admin-empty">
          Không có dịch vụ hoặc hồ sơ chỉnh sửa đang chờ duyệt.
        </p>
        <RouterLink
          v-for="s in pending"
          :key="s.id"
          :to="'/services/' + s.id"
          class="pending-row"
          ><div>
            <strong>{{ s.name }}</strong
            ><small
              >{{ s.providerName || "Chưa có tên chủ dịch vụ" }} ·
              {{ s.categoryName || "Chưa phân loại" }}</small
            >
          </div>
          <StatusBadge :status="s.approvalStatus" /><ArrowRight :size="16"
        /></RouterLink>
        <div class="overview-status">
          <h3>Trạng thái phê duyệt <AnalyticsHelp label="Ý nghĩa trạng thái phê duyệt" text="Trạng thái phê duyệt độc lập với trạng thái trực tuyến và khả năng tiếp nhận." /></h3>
          <dl>
            <div>
              <dt>Đã duyệt</dt>
              <dd>{{ stats?.services.approved ?? "—" }}</dd>
            </div>
            <div>
              <dt>Đình chỉ</dt>
              <dd>{{ stats?.services.suspended ?? "—" }}</dd>
            </div>
            <div>
              <dt>Từ chối</dt>
              <dd>{{ stats?.services.rejected ?? "—" }}</dd>
            </div>
          </dl>

        </div>
      </section>
      <section>
        <header class="overview-section-head">
          <h2>Công việc quản trị</h2>

        </header>
        <div class="overview-tools">
          <RouterLink v-for="tool in tools" :key="tool.path" :to="tool.path"
            ><component :is="tool.icon" :size="17" aria-hidden="true" /><strong>{{ tool.name }}</strong
            ><span v-if="badges.countForPath(tool.path) > 0" class="admin-count-badge">{{ badges.formatCount(badges.countForPath(tool.path)) }}</span
            ><ArrowRight :size="16"
          /></RouterLink>
        </div>
      </section>
    </div>
  </div>
</template>
<style scoped>
.overview-refresh { display: flex; align-items: center; gap: 12px; }
.overview-refresh time { color: var(--text-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.overview-primary { color: white; background: var(--color-primary); border-color: transparent; }
.overview-primary:hover { background: var(--color-primary-hover); }
.overview-counts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 22px; }
.overview-metric {
  --metric: #567c72;
  position: relative;
  background: color-mix(in srgb, var(--metric) 14%, var(--bg-surface));
  border: 1px solid color-mix(in srgb, var(--metric) 36%, var(--border-subtle));
  border-radius: 9px;
}
.overview-metric[data-tone="review"] { --metric: #b48b40; }
.overview-metric[data-tone="reports"] { --metric: #b27377; }
.overview-metric[data-tone="users"] { --metric: #668bb4; }
.overview-metric a { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 7px; padding: 15px; border-radius: inherit; }
.overview-metric a:hover { background: color-mix(in srgb, var(--metric) 10%, transparent); }
.overview-metric a span { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; font-size: 13px; }
.overview-metric[data-tone="reports"] a span { padding-inline-end: 26px; }
.overview-metric a svg { flex-shrink: 0; }
.overview-metric a strong { font-size: 28px; font-weight: 600; font-variant-numeric: tabular-nums; }
.metric-arrow { color: var(--text-muted); }
.overview-metric :deep(.analytics-help) { position: absolute; top: 8px; right: 8px; }
.overview-metric :deep(.analytics-help-text) { inset-inline: auto 0; }
.overview-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 16px; align-items: start; }
.overview-grid > section { padding: 16px; border: 1px solid var(--border-subtle); border-radius: 10px; background: var(--bg-surface-subtle); }
.overview-section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.overview-section-head h2 { font-size: 16px; font-weight: 600; }
.pending-row, .overview-tools a { display: flex; align-items: center; gap: 10px; min-height: 45px; padding: 10px 2px; border-bottom: 1px solid var(--border-subtle); }
.pending-row div, .overview-tools strong { flex: 1; min-width: 0; }
.pending-row strong, .overview-tools strong { font-size: 14px; font-weight: 500; }
.pending-row small { display: block; margin-top: 4px; font-size: 12px; color: var(--text-muted); }
.overview-tools a:hover, .pending-row:hover { color: var(--text-main); background: var(--bg-surface); }
.overview-status { margin-top: 16px; }
.overview-status h3 { font-size: 14px; font-weight: 500; }
.overview-status dl { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0 0; }
.overview-status dl div { flex: 1; padding: 8px; background: var(--bg-surface); border-radius: 6px; }
.overview-status dt { font-size: 12px; color: var(--text-muted); }
.overview-status dd { font-size: 18px; font-variant-numeric: tabular-nums; }
@media (max-width: 1000px) { .overview-counts { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 760px) { .overview-grid { grid-template-columns: 1fr; } }
@media (max-width: 440px) {
  .overview-counts { gap: 8px; }
  .overview-metric a { padding: 10px; }
  .overview-refresh time { display: none; }
  .pending-row { flex-wrap: wrap; }
}
</style>
