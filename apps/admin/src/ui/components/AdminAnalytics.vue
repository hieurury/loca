<script setup lang="ts">
import { defineAsyncComponent, computed, onUnmounted, ref, watch } from "vue";
import { RefreshCw, ArrowUpRight, ChevronDown, Store, Users, MapPin, Inbox, Flag, FlagTriangleRight, ChartNoAxesCombined } from "lucide-vue-next";
import AnalyticsHelp from "./AnalyticsHelp.vue";
const AdminChart = defineAsyncComponent(() => import("./AdminChart.vue"));
import { adminApi } from "../../services/api";
export interface AnalyticsCard {
  key: string;
  label: string;
  path: string;
  available: boolean;
  hasTimeline?: boolean;
  states?: { key: string; label: string }[];
  dimensions?: {
    key: string;
    label: string;
    options: { key: string; label: string }[];
  }[];
  total: number | null;
  distribution: { key: string; label: string; count: number }[];
  daily: { date: string; count: number }[];
}
interface Snapshot {
  scope: string;
  days: number;
  timeZone: string;
  generatedAt: string;
  through: string;
  cards: AnalyticsCard[];
}
const props = withDefaults(
  defineProps<{ scope: string; expanded?: boolean }>(),
  { expanded: false },
);
const snapshot = ref<Snapshot | null>(null),
  days = ref(30),
  selected = ref(""),
  loading = ref(false),
  error = ref(""),
  open = ref(props.expanded),
  table = ref(false);
const criteria = ref<Record<string, string>>({});
const state = ref(""),
  from = ref(""),
  to = ref(""),
  period = ref("all"),
  custom = ref(false);
function buildDefaultCriteria(
  targetCard?: AnalyticsCard,
  current: Record<string, string> = {},
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const d of targetCard?.dimensions ?? []) {
    next[d.key] = typeof current[d.key] === "string" ? current[d.key] : "";
  }
  return next;
}
const activeCriteriaJson = computed(() => {
  const entries = Object.entries(criteria.value)
    .filter(([, v]) => Boolean(v))
    .sort(([a], [b]) => a.localeCompare(b));
  return entries.length ? JSON.stringify(Object.fromEntries(entries)) : "";
});
const metricIcons = {
  services: Store,
  users: Users,
  tourism: MapPin,
  serviceRequests: Inbox,
  serviceReports: Flag,
  tourismReports: FlagTriangleRight,
};
let generation = 0;
async function load() {
  if (custom.value && card.value?.hasTimeline !== false && (!from.value || !to.value)) return;
  const n = ++generation;
  loading.value = true;
  error.value = "";
  try {
    const q = new URLSearchParams({
      scope: props.scope,
      days: String(days.value),
    });
    if (card.value) q.set("source", card.value.key);
    if (state.value) q.set("state", state.value);
    if (activeCriteriaJson.value) q.set("criteria", activeCriteriaJson.value);
    if (custom.value && card.value?.hasTimeline !== false) {
      q.set("from", from.value);
      q.set("to", to.value);
    }
    if (card.value) q.set("period", period.value);
    const data = await adminApi.get<Snapshot>("/analytics?" + q);
    if (n !== generation) return;
    const nextCard =
      data.cards.find((c) => c.key === selected.value) ?? data.cards[0];
    criteria.value = buildDefaultCriteria(nextCard, criteria.value);
    snapshot.value = data;
  } catch (e) {
    if (n === generation)
      error.value = e instanceof Error ? e.message : "Chưa tải được thống kê.";
  } finally {
    if (n === generation) loading.value = false;
  }
}
const card = computed(() =>
  snapshot.value?.cards.find((c) => c.key === selected.value) ?? snapshot.value?.cards[0],
);
const incompleteRange = computed(() =>
  custom.value && card.value?.hasTimeline !== false && (!from.value || !to.value),
);
watch(
  () => props.scope,
  () => {
    snapshot.value = null;
    selected.value = "";
    state.value = "";
    criteria.value = {};
    period.value = "all";
    custom.value = false;
    open.value = props.expanded;
    void load();
  },
  { immediate: true },
);
watch([days, selected, state, period, custom, from, to, activeCriteriaJson], () => {
  if (!snapshot.value) return;
  if (incompleteRange.value) {
    generation++;
    loading.value = false;
    error.value = "";
    return;
  }
  void load();
});
function choose(key: string) {
  open.value = true;
  if (card.value?.key === key) return;
  selected.value = key;
  state.value = "";
  criteria.value = buildDefaultCriteria(
    snapshot.value?.cards.find((c) => c.key === key),
  );
  period.value = "all";
  table.value = false;
}
function reset() {
  state.value = "";
  criteria.value = buildDefaultCriteria(card.value);
  custom.value = false;
  from.value = "";
  to.value = "";
  period.value = "all";
  days.value = 30;
}
defineExpose({ reload: load, choose });
onUnmounted(() => generation++);
const periodTotal = computed(
  () => card.value?.daily.reduce((n, d) => n + d.count, 0) ?? 0,
);
const number = (v: number | null) =>
  v === null ? "—" : v.toLocaleString("vi-VN");
const date = (value: string) => value.slice(8, 10) + "/" + value.slice(5, 7);
const lineOption = computed(() => ({
  tooltip: {
    trigger: "axis",
    renderMode: "richText",
    valueFormatter: (v: unknown) => `${v} bản ghi`,
  },
  grid: { left: 42, right: 15, top: 24, bottom: 35 },
  xAxis: {
    type: "category",
    boundaryGap: false,
    data: card.value?.daily.map((d) => date(d.date)),
    axisLine: { show: false },
    axisTick: { show: false },
  },
  yAxis: {
    type: "value",
    min: 0,
    minInterval: 1,
    splitLine: { lineStyle: { color: "#94a3b826" } },
    axisLabel: { hideOverlap: true },
  },
  series: [
    {
      name: "Bản ghi mới",
      type: "line",
      data: card.value?.daily.map((d) => d.count),
      smooth: false,
      showSymbol: (card.value?.daily.length ?? 0) <= 7,
      symbolSize: 6,
      lineStyle: { width: 2.5 },
      areaStyle: { opacity: 0.08 },
    },
  ],
}));
const distributionOption = computed(() =>
  scopeIsAudit.value
    ? {
        tooltip: { trigger: "item", renderMode: "richText" },
        grid: { left: 12, right: 35, top: 15, bottom: 10, containLabel: true },
        xAxis: { type: "value", minInterval: 1 },
        yAxis: {
          type: "category",
          inverse: true,
          data: card.value?.distribution.slice(0, 10).map((d) => d.label),
          axisLabel: { width: 150, overflow: "truncate" },
          axisTick: { show: false },
          axisLine: { show: false },
        },
        series: [
          {
            type: "bar",
            barMaxWidth: 18,
            data: card.value?.distribution.slice(0, 10).map((d) => d.count),
            label: { show: true, position: "right" },
          },
        ],
      }
    : {
        tooltip: {
          trigger: "item",
          renderMode: "richText",
          formatter: "{b}: {c} ({d}%)",
        },
        series: [
          {
            type: "pie",
            radius: ["52%", "76%"],
            center: ["50%", "50%"],
            avoidLabelOverlap: true,
            label: { show: false },
            emphasis: {
              label: {
                show: true,
                position: "center",
                formatter: "{b}\n{c} ({d}%)",
                fontSize: 13,
              },
            },
            data: card.value?.distribution.map((d) => ({
              name: d.label,
              value: d.count,
            })),
            itemStyle: {
              borderRadius: 3,
              borderWidth: 2,
              borderColor: "transparent",
            },
            stillShowZeroSum: false,
          },
        ],
      },
);
const scopeIsAudit = computed(() => card.value?.key === "audit");
</script>
<template>
  <section
    class="admin-analytics"
    :class="{ 'is-overview': scope === 'overview' }"
    :aria-label="
      scope === 'overview' ? 'Thống kê tổng quan' : 'Thống kê khu vực'
    "
    :aria-busy="loading"
  >
    <header class="analytics-heading">
      <div>
        <h2><ChartNoAxesCombined v-if="scope === 'overview'" :size="18" />
          {{ scope === "overview" ? "Hoạt động hệ thống" : "Thống kê khu vực" }}
        </h2>
        <p v-if="scope !== 'overview' && snapshot">
          Cập nhật
          {{
            new Date(snapshot.generatedAt).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })
          }}
          · Giờ Việt Nam
        </p>
        <p v-else-if="scope !== 'overview'">Tổng hiện tại và diễn biến theo ngày</p>
      </div>
      <div class="analytics-actions">
        <button
          v-if="scope !== 'overview'"
          type="button"
          :disabled="loading"
          aria-label="Làm mới thống kê"
          @click="load"
        >
          <RefreshCw :size="16" /></button
        ><button
          v-if="!expanded"
          type="button"
          :aria-expanded="open"
          @click="open = !open"
        >
          {{ open ? "Thu gọn" : "Xem biểu đồ" }}<ChevronDown :size="16" />
        </button>
      </div>
    </header>
    <div v-if="error" class="analytics-error" role="alert">
      {{ error }} <button type="button" @click="load">Thử lại</button
      ><span v-if="snapshot">Đang giữ số liệu lần cập nhật trước.</span>
    </div>
    <p v-if="loading && !snapshot" role="status" class="analytics-empty">
      Đang tải thống kê…
    </p>
    <template v-if="snapshot">
      <div
        class="analytics-metrics"
        role="group"
        aria-label="Chọn nguồn thống kê"
      >
        <button
          v-for="item in snapshot.cards"
          :key="item.key"
          type="button"
          :aria-pressed="card?.key === item.key"
          :data-metric="item.key"
          @click="choose(item.key)"
        >
          <span><component
            v-if="scope === 'overview'"
            :is="metricIcons[item.key as keyof typeof metricIcons]"
            :size="17"
            aria-hidden="true"
          />{{ item.label }}</span>
          <strong>{{ number(item.total) }}</strong
          ><small v-if="scope !== 'overview' || !item.available">{{
            item.available
              ? item.key === card?.key &&
                (state ||
                  Object.values(criteria).some(Boolean) ||
                  period === "created")
                ? "Theo bộ lọc"
                : "Tổng hiện tại"
              : "Nguồn chưa khả dụng"
          }}</small>
        </button>
      </div>
      <div v-if="open && card" class="analytics-detail">
        <div class="analytics-chart-heading">
          <h3>{{ card.label }}</h3>
          <AnalyticsHelp
            label="Cách tính số liệu"
            :text="card.key === 'serviceRequests'
              ? 'Mỗi yêu cầu được tính một lần, dù gửi trực tiếp hay đăng công khai. Đề nghị và lượt ghép nối thuộc yêu cầu gốc.'
              : card.key === 'serviceReports'
                ? 'Phản ánh về chất lượng hoặc vấn đề phát sinh giữa các bên trong một phiên. Đánh giá sao và báo cáo địa điểm được quản lý riêng.'
                : 'Biểu đồ đường đếm bản ghi mới theo từng ngày, giờ Việt Nam.'"
          />
        </div>
        <form v-if="card.available" class="analytics-filters" aria-label="Bộ lọc thống kê" @submit.prevent>
          <label v-if="card.hasTimeline !== false"
            >Khoảng thời gian<select
              aria-label="Khoảng thời gian"
              v-model="days"
              :disabled="custom"
            >
              <option :value="7">7 ngày</option>
              <option :value="30">30 ngày</option>
              <option :value="90">90 ngày</option>
            </select></label
          >
          <label v-if="card.hasTimeline !== false" class="analytics-check"
            ><input v-model="custom" type="checkbox" />Chọn ngày</label
          >
          <template v-if="custom && card.hasTimeline !== false"
            ><label
              >Từ ngày<input
                v-model="from"
                type="date"
                required
                :max="to || undefined" /></label
            ><label
              >Đến ngày<input
                v-model="to"
                type="date"
                required
                :min="from || undefined" /></label
          ></template>
          <label
            >{{ scopeIsAudit ? "Thao tác" : "Trạng thái"
            }}<select
              :aria-label="scopeIsAudit ? 'Thao tác' : 'Trạng thái'"
              v-model="state"
            >
              <option value="">Tất cả</option>
              <option
                v-for="s in card.states ?? card.distribution"
                :key="s.key"
                :value="s.key"
              >
                {{ s.label }}
              </option>
            </select></label
          >
          <label v-for="d in card.dimensions" :key="`${card.key}:${d.key}`"
            >{{ d.label
            }}<select :aria-label="d.label" v-model="criteria[d.key]">
              <option value="">Tất cả</option>
              <option v-for="o in d.options" :key="o.key" :value="o.key">
                {{ o.label }}
              </option>
            </select></label
          >
          <label v-if="card.hasTimeline !== false"
            >Tổng số & phân bố<select
              aria-label="Tổng số và phân bố"
              v-model="period"
            >
              <option value="all">Toàn bộ thời gian</option>
              <option value="created">Tạo trong khoảng ngày</option>
            </select></label
          >
          <button type="button" @click="reset">Đặt lại</button>
          <AnalyticsHelp label="Phạm vi bộ lọc" text="Biểu đồ đường luôn theo khoảng ngày. Mục Tổng số và phân bố cho phép tính toàn bộ thời gian hoặc chỉ khoảng ngày đã chọn." />
        </form>
        <p v-if="incompleteRange" class="analytics-empty" role="status">Chọn đủ ngày bắt đầu và ngày kết thúc.</p>
        <p v-if="!card.available" class="analytics-empty">
          Nguồn dữ liệu chưa được chuẩn bị. Thống kê này chưa thể hiển thị.
        </p>
        <template v-else-if="!incompleteRange">
          <div class="analytics-charts">
            <figure
              v-if="card.hasTimeline !== false"
              class="analytics-timeline"
            >
              <figcaption>
                <strong>{{ number(periodTotal) }}</strong> bản ghi trong
                {{ snapshot.days }} ngày

              </figcaption>
              <AdminChart
                :option="lineOption"
                :label="`${card.label}: ${periodTotal} bản ghi trong ${snapshot.days} ngày. Xem bảng số liệu bên dưới.`"
              />
              <p v-if="periodTotal === 0" class="analytics-zero">
                Không có bản ghi mới trong khoảng thời gian này.
              </p>
            </figure>
            <p v-else class="analytics-empty">
              Nguồn này chưa lưu thời điểm tạo; chỉ có phân bố hiện tại.
            </p>
            <section class="analytics-distribution">
              <h4>
                {{
                  scopeIsAudit
                    ? "Các thao tác nhiều nhất (tối đa 10)"
                    : "Phân bố theo trạng thái"
                }}
              </h4>
              <AdminChart
                v-if="card.distribution.length"
                :option="distributionOption"
                :label="`Phân bố ${card.label.toLowerCase()}`"
              />
              <p v-else class="analytics-empty">
                Chưa có dữ liệu phù hợp bộ lọc.
              </p>
              <ul class="analytics-legend">
                <li v-for="(item, index) in card.distribution" :key="item.key">
                  <span
                    class="analytics-dot"
                    :style="{
                      background: 'var(--chart-' + ((index % 6) + 1) + ')',
                    }"
                  ></span
                  ><span>{{ item.label }}</span
                  ><strong>{{ number(item.count) }}</strong
                  ><small
                    >{{
                      card.total
                        ? Math.round((item.count / card.total) * 100)
                        : 0
                    }}%</small
                  >
                </li>
              </ul>
            </section>
          </div>
          <footer class="analytics-footer">
            <button
              v-if="card.hasTimeline !== false"
              type="button"
              :aria-expanded="table"
              @click="table = !table"
            >
              {{
                table ? "Ẩn bảng số liệu" : "Xem bảng số liệu theo ngày"
              }}</button
            >
            <div v-if="card.key === 'serviceReports'" class="analytics-report-links">
              <RouterLink to="/feedback">Báo cáo yêu cầu <ArrowUpRight :size="15" /></RouterLink>
              <RouterLink to="/connection-reports">Báo cáo đặt món, giao hộ <ArrowUpRight :size="15" /></RouterLink>
            </div>
            <RouterLink v-else-if="card.path" :to="card.path"
              >Mở {{ card.label.toLowerCase() }}<ArrowUpRight :size="15"
            /></RouterLink>
          </footer>
          <div
            v-if="table && card.hasTimeline !== false"
            class="analytics-table"
          >
            <table>
              <caption>
                {{
                  card.label
                }}
                · Số bản ghi được tạo theo ngày
              </caption>
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th>Số bản ghi</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="day in card.daily" :key="day.date">
                  <td>{{ day.date }}</td>
                  <td>{{ number(day.count) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </template>
  </section>
</template>
<style scoped>
.admin-analytics {
  --chart-1: #437a69;
  --chart-2: #b69856;
  --chart-3: #6a88a7;
  --chart-4: #a37980;
  --chart-5: #8c88a0;
  --chart-6: #888f70;
  border: 1px solid var(--border-subtle);
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 28px;
  color: var(--text-main);
  background: var(--bg-surface);
}
.analytics-heading,
.analytics-chart-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.analytics-heading h2 {
  font-size: 16px;
  font-weight: 600;
  margin: 0;
}
.analytics-heading p,
.analytics-chart-heading p {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 5px;
  line-height: 1.5;
}
.analytics-actions {
  display: flex;
  gap: 8px;
}
.admin-analytics button,
.analytics-footer a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 36px;
  padding: 8px 10px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  color: inherit;
  background: transparent;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.admin-analytics button:focus-visible,
.admin-analytics select:focus-visible,
.analytics-footer a:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
.admin-analytics button:disabled {
  cursor: wait;
  color: var(--text-muted);
}
.analytics-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-top: 20px;
  gap: 0;
}
.analytics-metrics button {
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  justify-content: flex-start;
  text-align: left;
  border-radius: 0;
  border: 0;
  border-bottom: 2px solid transparent;
  padding: 12px;
  min-width: 0;
}
.analytics-metrics button[aria-pressed="true"] {
  background: var(--bg-surface-subtle);
  border-bottom-color: var(--color-primary);
}
.analytics-metrics span {
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}
.analytics-metrics strong {
  font-size: 24px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  margin: 6px 0;
}
.analytics-metrics small {
  font-size: 11px;
  color: var(--text-muted);
}
.is-overview .analytics-metrics button {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  min-height: 56px;
}
.is-overview .analytics-metrics strong {
  font-size: 18px;
  margin: 0;
}
.analytics-detail {
  margin-top: 24px;
  border-top: 1px solid var(--border-subtle);
  padding-top: 20px;
}
.analytics-chart-heading h3 {
  font-size: 15px;
  font-weight: 600;
}
.analytics-chart-heading label {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 12px;
  color: var(--text-muted);
}
.analytics-chart-heading select {
  background: var(--bg-surface);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
  padding: 8px;
  border-radius: 6px;
  font: inherit;
}
.analytics-charts {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 32px;
  margin-top: 20px;
  align-items: start;
}
.analytics-timeline {
  margin: 0;
  min-width: 0;
}
.analytics-timeline figcaption {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.6;
}
.analytics-timeline figcaption strong {
  font-size: 20px;
  font-weight: 500;
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
}
.analytics-timeline figcaption > span {
  display: block;
  font-size: 11px;
}
.analytics-bars {
  height: 160px;
  display: flex;
  gap: 3px;
  align-items: stretch;
  border-bottom: 1px solid var(--border-subtle);
  margin-top: 16px;
  background: var(--bg-surface-subtle);
}
.analytics-bar-column {
  flex: 1;
  display: flex;
  align-items: flex-end;
  min-width: 0;
}
.analytics-bar-column > span {
  width: 100%;
  background: var(--color-primary);
}
.analytics-axis {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 8px;
  font-variant-numeric: tabular-nums;
}
.analytics-distribution h4 {
  font-size: 13px;
  font-weight: 500;
  margin-bottom: 16px;
}
.analytics-distribution-row {
  margin-bottom: 16px;
}
.analytics-distribution-row > div:first-child {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  margin-bottom: 7px;
}
.analytics-distribution-row strong {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.analytics-track {
  height: 5px;
  background: var(--bg-surface-subtle);
}
.analytics-track > span {
  display: block;
  height: 100%;
  background: var(--text-muted);
}
.analytics-footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 20px;
  flex-wrap: wrap;
}
.analytics-footer a {
  border: 0;
}
.analytics-zero,
.analytics-empty {
  font-size: 13px;
  color: var(--text-muted);
  padding: 16px 0;
}
.analytics-error {
  font-size: 13px;
  margin-top: 12px;
  color: var(--text-main);
}
.analytics-error > span {
  display: block;
  margin-top: 6px;
}
.analytics-table {
  max-height: 260px;
  overflow: auto;
  margin-top: 16px;
}
.analytics-table table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.analytics-table caption {
  text-align: left;
  padding: 8px 0;
  color: var(--text-muted);
}
.analytics-table th,
.analytics-table td {
  text-align: left;
  padding: 8px;
  border-bottom: 1px solid var(--border-subtle);
  font-variant-numeric: tabular-nums;
}
.analytics-table th:last-child,
.analytics-table td:last-child {
  text-align: right;
}
.analytics-table th {
  position: sticky;
  top: 0;
  background: var(--bg-surface);
  font-weight: 500;
}
@media (max-width: 800px) {
  .analytics-charts {
    grid-template-columns: 1fr;
    gap: 24px;
  }
  .analytics-heading {
    align-items: flex-start;
  }
  .analytics-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .analytics-chart-heading {
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .analytics-chart-heading label {
    width: 100%;
    justify-content: space-between;
  }
}
@media (max-width: 480px) {
  .admin-analytics {
    padding: 16px;
  }
  .analytics-heading {
    flex-wrap: wrap;
  }
  .analytics-heading button {
    min-height: 44px;
  }
  .analytics-footer button,
  .analytics-footer a {
    min-height: 44px;
  }
  .analytics-bars {
    height: 140px;
    gap: 2px;
  }
  .analytics-actions {
    margin-left: auto;
  }
}
.analytics-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
  margin-top: 18px;
}
.analytics-filters label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
  min-width: 120px;
}
.analytics-filters select,
.analytics-filters input[type="date"] {
  min-height: 40px;
  max-width: 240px;
  border: 1px solid var(--border-control);
  border-radius: 6px;
  background: var(--bg-surface);
  color: var(--text-main);
  padding: 8px 12px;
  font: inherit;
}
.analytics-filters .analytics-check {
  min-width: auto;
  flex-direction: row;
  align-items: center;
  min-height: 40px;
}

.analytics-legend {
  list-style: none;
  padding: 0;
  margin: 0;
  max-height: 190px;
  overflow: auto;
}
.analytics-legend li {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 12px;
  padding: 7px 0;
}
.analytics-legend li > span:nth-child(2) {
  flex: 1;
  overflow-wrap: anywhere;
}
.analytics-legend strong {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.analytics-legend small {
  min-width: 36px;
  text-align: right;
  color: var(--text-muted);
}
.analytics-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
@media (max-width: 480px) {
  .analytics-filters label {
    flex: 1;
    min-width: 125px;
  }
  .analytics-filters select,
  .analytics-filters input[type="date"] {
    width: 100%;
    max-width: none;
  }
  .analytics-filters button {
    min-height: 44px;
  }
}
:global(.dark .admin-analytics) {
  --chart-1: #7bb89f;
  --chart-2: #d1b878;
  --chart-3: #94b3d0;
  --chart-4: #c69ca4;
  --chart-5: #aaa5c7;
  --chart-6: #b0b994;
}
.is-overview { background: var(--bg-surface-subtle); }
.is-overview .analytics-heading h2, .analytics-report-links { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.is-overview .analytics-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 14px; }
.is-overview .analytics-metrics button {
  --metric: var(--chart-1);
  background: color-mix(in srgb, var(--metric) 5%, var(--bg-surface));
  border: 1px solid var(--border-hover);
  border-radius: 8px;
}
.is-overview .analytics-metrics button:hover {
  border-color: var(--metric);
}
.is-overview .analytics-metrics button[aria-pressed="true"] {
  background: color-mix(in srgb, var(--metric) 15%, var(--bg-surface));
  border-color: var(--metric);
}
.is-overview .analytics-metrics span { display: flex; align-items: center; gap: 8px; color: var(--text-main); }
.is-overview .analytics-metrics svg { color: var(--metric); flex-shrink: 0; }
.is-overview .analytics-metrics [data-metric="users"] { --metric: var(--chart-3); }
.is-overview .analytics-metrics [data-metric="tourism"] { --metric: var(--chart-6); }
.is-overview .analytics-metrics [data-metric="serviceRequests"] { --metric: var(--chart-5); }
.is-overview .analytics-metrics [data-metric="serviceReports"] { --metric: var(--chart-2); }
.is-overview .analytics-metrics [data-metric="tourismReports"] { --metric: var(--chart-4); }
.analytics-chart-heading { justify-content: flex-start; gap: 5px; }
.is-overview .analytics-filters { margin-top: 8px; }
.is-overview .analytics-charts { gap: 12px; }
.is-overview .analytics-timeline, .is-overview .analytics-distribution {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 14px;
  min-width: 0;
}
.is-overview .analytics-footer a { background: var(--color-primary); color: white; }
.is-overview .analytics-footer a:hover { background: var(--color-primary-hover); }
@media (max-width: 1000px) {
  .is-overview .analytics-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 440px) {
  .is-overview .analytics-metrics { grid-template-columns: 1fr; }
}
</style>
