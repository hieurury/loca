<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import type { EChartsCoreOption } from 'echarts/core'
import {
  Activity,
  Clock,
  Cpu,
  Database,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-vue-next'
import {
  aiAdminService,
  type AiAdminAnalyticsResponse,
  type AiAdminStatusResponse,
  type AiReindexSummary,
} from '@/services/ai-admin.service'

const AdminChart = defineAsyncComponent(
  () => import('@/ui/components/AdminChart.vue'),
)

const RANGE_OPTIONS = [
  { label: '7 ngày', value: 7 },
  { label: '14 ngày', value: 14 },
  { label: '30 ngày', value: 30 },
  { label: '90 ngày', value: 90 },
]

const days = ref(14)
const status = ref<AiAdminStatusResponse | null>(null)
const analytics = ref<AiAdminAnalyticsResponse | null>(null)
const loading = ref(false)
const reindexing = ref(false)
const error = ref('')
const reindexNotice = ref('')
const updatedAt = ref('')

async function load() {
  loading.value = true
  error.value = ''
  const [statusRes, analyticsRes] = await Promise.allSettled([
    aiAdminService.getStatus(),
    aiAdminService.getAnalytics(days.value),
  ])
  if (statusRes.status === 'fulfilled') {
    status.value = statusRes.value
  } else {
    error.value =
      statusRes.reason instanceof Error
        ? statusRes.reason.message
        : 'Không thể tải trạng thái AI.'
  }
  if (analyticsRes.status === 'fulfilled') {
    analytics.value = analyticsRes.value
    updatedAt.value = new Date().toLocaleTimeString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
    })
  } else if (!error.value) {
    error.value =
      analyticsRes.reason instanceof Error
        ? analyticsRes.reason.message
        : 'Không thể tải thống kê AI.'
  }
  loading.value = false
}

async function runReindex() {
  reindexing.value = true
  reindexNotice.value = ''
  error.value = ''
  try {
    const res: AiReindexSummary = await aiAdminService.triggerReindex({
      sourceType: 'all',
      force: false,
    })
    reindexNotice.value = `Đồng bộ RAG hoàn tất (${res.modelName}): quét ${res.scanned}, cập nhật ${res.indexed}, giữ nguyên ${res.skippedUnchanged}, xóa ${res.removed} (${(res.durationMs / 1000).toFixed(1)}s).`
    await load()
  } catch (err) {
    error.value =
      err instanceof Error
        ? err.message
        : 'Không thể đồng bộ chỉ mục RAG lúc này.'
  } finally {
    reindexing.value = false
  }
}

onMounted(load)
watch(days, load)

function fmtInt(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—'
  return Math.round(val).toLocaleString('vi-VN')
}

function fmtCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—'
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`
  if (val >= 10_000) return `${(val / 1_000).toFixed(1)}K`
  return Math.round(val).toLocaleString('vi-VN')
}

function fmtDateShort(isoDate: string): string {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : isoDate
}

function fmtDateTime(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const STATUS_LABELS: Record<string, string> = {
  success: 'Thành công',
  out_of_scope: 'Ngoài phạm vi',
  rate_limited: 'Giới hạn tần suất',
  unavailable: 'Nguồn AI bận',
  interrupted: 'Ngắt giữa chừng',
  error: 'Lỗi xử lý',
  aborted: 'Người dùng hủy',
}

function statusLabel(code: string): string {
  return STATUS_LABELS[code] ?? code
}

function statusTone(code: string): string {
  if (code === 'success') return 'ok'
  if (code === 'out_of_scope' || code === 'aborted') return 'neutral'
  if (code === 'rate_limited' || code === 'unavailable') return 'warn'
  return 'danger'
}

function circuitLabel(state: string): string {
  if (state === 'closed') return 'Ổn định'
  if (state === 'half_open') return 'Đang kiểm tra lại'
  return 'Tạm ngắt (Open)'
}

const peakHour = computed(() => {
  const list = analytics.value?.hourlyDistribution ?? []
  if (!list.length) return null
  const best = list.reduce((acc, cur) =>
    cur.requests > acc.requests ? cur : acc,
  )
  return best.requests > 0 ? best : null
})

const maxTopCount = computed(() => {
  const list = analytics.value?.topQuestions ?? []
  return list.length ? Math.max(...list.map((q) => q.count), 1) : 1
})

const dailyChartOption = computed<EChartsCoreOption>(() => {
  const rows = analytics.value?.daily ?? []
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
    },
    legend: {
      top: 0,
      left: 0,
      itemWidth: 12,
      itemHeight: 8,
      textStyle: { fontSize: 12 },
    },
    grid: { left: 46, right: 56, top: 38, bottom: 28 },
    xAxis: {
      type: 'category',
      data: rows.map((r) => fmtDateShort(r.date)),
    },
    yAxis: [
      {
        type: 'value',
        name: 'Lượt hỏi',
        minInterval: 1,
        splitLine: { lineStyle: { opacity: 0.25 } },
      },
      {
        type: 'value',
        name: 'Token',
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: 'Lượt hỏi',
        type: 'bar',
        yAxisIndex: 0,
        barMaxWidth: 24,
        itemStyle: { borderRadius: [4, 4, 0, 0] },
        data: rows.map((r) => r.requests),
      },
      {
        name: 'Token đầu vào',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        symbolSize: 5,
        data: rows.map((r) => r.inputTokens),
      },
      {
        name: 'Token đầu ra',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        symbolSize: 5,
        data: rows.map((r) => r.outputTokens),
      },
    ],
  }
})

const hourlyChartOption = computed<EChartsCoreOption>(() => {
  const rows = analytics.value?.hourlyDistribution ?? []
  return {
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params]
        const first = list[0] as { dataIndex?: number } | undefined
        const idx = first?.dataIndex ?? 0
        const item = rows[idx]
        if (!item) return ''
        return `<strong>${String(item.hour).padStart(2, '0')}:00 – ${String(item.hour).padStart(2, '0')}:59</strong><br/>Lượt hỏi: ${fmtInt(item.requests)}<br/>Token: ${fmtInt(item.totalTokens)}`
      },
    },
    grid: { left: 40, right: 16, top: 20, bottom: 28 },
    xAxis: {
      type: 'category',
      data: rows.map((r) => `${r.hour}h`),
      axisLabel: { interval: 2 },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { opacity: 0.25 } },
    },
    series: [
      {
        name: 'Tần suất theo giờ',
        type: 'bar',
        barMaxWidth: 16,
        itemStyle: { borderRadius: [3, 3, 0, 0] },
        data: rows.map((r) => r.requests),
      },
    ],
  }
})

const statusPieOption = computed<EChartsCoreOption>(() => {
  const items = analytics.value?.byStatus ?? []
  return {
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} ({d}%)',
    },
    legend: {
      bottom: 0,
      textStyle: { fontSize: 12 },
    },
    series: [
      {
        type: 'pie',
        radius: ['46%', '72%'],
        center: ['50%', '43%'],
        avoidLabelOverlap: true,
        label: { show: false },
        data: items.map((i) => ({
          name: statusLabel(i.status),
          value: i.count,
        })),
      },
    ],
  }
})
</script>

<template>
  <div class="admin-page ai-page">
    <header class="admin-heading">
      <div>
        <h1>Quản lý Trợ lý AI</h1>
        <p class="ai-subtitle">
          Theo dõi lượt hỏi, token tiêu thụ, câu hỏi phổ biến, tần suất theo khung giờ và trạng thái chỉ mục RAG.
        </p>
      </div>
      <div class="ai-actions">
        <div class="ai-range-group" role="group" aria-label="Khoảng thời gian thống kê">
          <button
            v-for="opt in RANGE_OPTIONS"
            :key="opt.value"
            type="button"
            class="ai-range-btn"
            :class="{ active: days === opt.value }"
            @click="days = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
        <button
          type="button"
          class="admin-button"
          :disabled="reindexing || !status?.rag?.schemaReady"
          @click="runReindex"
        >
          <Database :size="15" />
          {{ reindexing ? 'Đang đồng bộ RAG…' : 'Đồng bộ chỉ mục RAG' }}
        </button>
        <button
          type="button"
          class="admin-button primary"
          :disabled="loading"
          @click="load"
        >
          <RefreshCw :size="15" />
          Làm mới
        </button>
      </div>
    </header>

    <p v-if="error" class="admin-notice admin-error" role="alert">{{ error }}</p>
    <p v-if="reindexNotice" class="admin-notice admin-notice--success" role="status">
      {{ reindexNotice }}
    </p>
    <p
      v-if="analytics && !analytics.schemaReady"
      class="admin-notice admin-notice--warning"
      role="status"
    >
      Bảng <code>ai_usage_logs</code> chưa được khởi tạo trong cơ sở dữ liệu. Hãy áp dụng migration
      <code>20261202_ai_usage_logs.sql</code> để bắt đầu ghi nhận và hiển thị biểu đồ lượt hỏi, token và câu hỏi phổ biến.
    </p>

    <!-- KPI strip -->
    <section class="ai-kpis" aria-label="Chỉ số tổng quan AI">
      <article class="ai-kpi" data-tone="requests">
        <span class="ai-kpi-label"><MessageSquareText :size="16" />Tổng lượt hỏi ({{ days }} ngày)</span>
        <strong class="ai-kpi-value">{{ fmtInt(analytics?.summary.totalRequests) }}</strong>
        <small class="ai-kpi-sub">
          Thành công {{ analytics?.summary.successRate ?? 0 }}% ·
          Thành viên {{ fmtInt(analytics?.summary.userRequests) }} / Khách {{ fmtInt(analytics?.summary.guestRequests) }}
        </small>
      </article>

      <article class="ai-kpi" data-tone="tokens">
        <span class="ai-kpi-label"><Zap :size="16" />Token đã tiêu thụ</span>
        <strong class="ai-kpi-value">{{ fmtCompact(analytics?.summary.totalTokens) }}</strong>
        <small class="ai-kpi-sub">
          In {{ fmtCompact(analytics?.summary.totalInputTokens) }} · Out {{ fmtCompact(analytics?.summary.totalOutputTokens) }} ·
          TB {{ fmtInt(analytics?.summary.avgTokensPerRequest) }}/lượt
        </small>
      </article>

      <article class="ai-kpi" data-tone="latency">
        <span class="ai-kpi-label"><Clock :size="16" />Phản hồi trung bình</span>
        <strong class="ai-kpi-value">
          {{ analytics?.summary.avgDurationMs ? `${(analytics.summary.avgDurationMs / 1000).toFixed(2)}s` : '—' }}
        </strong>
        <small class="ai-kpi-sub">
          Chuyển nguồn dự phòng: {{ fmtInt(analytics?.summary.failoverCount) }} ·
          Ngoài phạm vi: {{ fmtInt(analytics?.summary.outOfScopeRequests) }}
        </small>
      </article>

      <article class="ai-kpi" data-tone="rag">
        <span class="ai-kpi-label"><Sparkles :size="16" />Chỉ mục RAG & Trạng thái</span>
        <strong class="ai-kpi-value">
          {{ status?.rag?.indexedCounts ? fmtInt(status.rag.indexedCounts.total) : '—' }}
          <span v-if="status?.rag?.indexedCounts" class="ai-kpi-denom">
            bản ghi
          </span>
        </strong>
        <small class="ai-kpi-sub">
          {{ status?.enabled ? 'AI đang bật' : 'AI đang tắt' }} ·
          {{ status?.ragMode === 'hybrid_vector' ? 'Hybrid pgvector' : 'PostGIS + Từ khóa' }}
          <template v-if="status?.rag?.embedding?.modelName">
            · {{ status.rag.embedding.modelName }}
          </template>
          <template v-if="status?.rag?.indexedCounts">
            · DL {{ status.rag.indexedCounts.tourism }} / DV {{ status.rag.indexedCounts.service }}
          </template>
          <template v-if="updatedAt"> · {{ updatedAt }}</template>
        </small>
      </article>
    </section>

    <!-- Charts row 1 -->
    <div class="ai-charts-row">
      <section class="ai-card">
        <header class="ai-card-head">
          <div>
            <h2>Lượng request & Token tiêu thụ theo ngày</h2>
            <p>So sánh số lượt hỏi mỗi ngày với lượng token đầu vào và đầu ra (giờ Việt Nam).</p>
          </div>
        </header>
        <AdminChart
          v-if="analytics"
          :option="dailyChartOption"
          label="Biểu đồ lượt hỏi và token AI theo ngày"
        />
        <p v-else class="admin-empty">Đang tải biểu đồ…</p>
      </section>

      <section class="ai-card">
        <header class="ai-card-head">
          <div>
            <h2>Tần suất sử dụng theo khung giờ</h2>
            <p v-if="peakHour">
              Giờ cao điểm: <strong>{{ String(peakHour.hour).padStart(2, '0') }}:00 – {{ String(peakHour.hour).padStart(2, '0') }}:59</strong>
              ({{ fmtInt(peakHour.requests) }} lượt).
            </p>
            <p v-else>Phân bố lượt hỏi theo 24 khung giờ trong ngày.</p>
          </div>
        </header>
        <AdminChart
          v-if="analytics"
          :option="hourlyChartOption"
          label="Biểu đồ tần suất sử dụng AI theo khung giờ"
        />
        <p v-else class="admin-empty">Đang tải biểu đồ…</p>
      </section>
    </div>

    <!-- Row 2: Top Questions + Provider/Status -->
    <div class="ai-insights-row">
      <section class="ai-card">
        <header class="ai-card-head">
          <div>
            <h2>Các câu hỏi được hỏi nhiều nhất</h2>
            <p>Nhóm theo nội dung chuẩn hóa trong {{ days }} ngày gần nhất (Top 10).</p>
          </div>
        </header>
        <p v-if="!analytics?.topQuestions.length" class="admin-empty">
          Chưa có dữ liệu câu hỏi trong khoảng thời gian đã chọn.
        </p>
        <ol v-else class="ai-top-list">
          <li v-for="(item, idx) in analytics.topQuestions" :key="item.normalizedQuestion">
            <span class="ai-top-rank">{{ idx + 1 }}</span>
            <div class="ai-top-body">
              <div class="ai-top-row">
                <strong class="ai-top-q">{{ item.question }}</strong>
                <span class="ai-top-count">{{ fmtInt(item.count) }} lần</span>
              </div>
              <div class="ai-top-bar">
                <div
                  class="ai-top-bar-fill"
                  :style="{ width: `${Math.max(6, Math.round((item.count / maxTopCount) * 100))}%` }"
                />
              </div>
              <small class="ai-top-meta">
                Thành công {{ item.successRate }}% · TB {{ fmtInt(item.avgTokens) }} token · Gần nhất {{ fmtDateTime(item.lastAskedAt) }}
              </small>
            </div>
          </li>
        </ol>
      </section>

      <div class="ai-side-stack">
        <section class="ai-card">
          <header class="ai-card-head">
            <div>
              <h2>Phân bố kết quả xử lý</h2>
              <p>Tỷ lệ phản hồi thành công, ngoài phạm vi và lỗi hệ thống.</p>
            </div>
          </header>
          <AdminChart
            v-if="analytics && analytics.byStatus.length"
            :option="statusPieOption"
            label="Biểu đồ phân bố trạng thái phản hồi AI"
          />
          <p v-else class="admin-empty">Chưa có dữ liệu trạng thái.</p>
        </section>

        <section class="ai-card">
          <header class="ai-card-head">
            <div>
              <h2><Cpu :size="15" /> Nguồn mô hình & giới hạn</h2>
            </div>
          </header>
          <div v-if="status" class="ai-provider-list">
            <div v-for="p in status.providers" :key="p.id" class="ai-provider-item">
              <div>
                <strong>{{ p.id.toUpperCase() }}</strong>
                <small>{{ p.modelName || 'Chưa cấu hình' }}</small>
              </div>
              <span
                class="ai-pill"
                :data-tone="!p.configured ? 'neutral' : p.circuit.state === 'closed' ? 'ok' : 'warn'"
              >
                {{ !p.configured ? 'Chưa bật' : circuitLabel(p.circuit.state) }}
              </span>
            </div>
            <dl class="ai-limits-grid">
              <div>
                <dt>Giới hạn Khách</dt>
                <dd>{{ status.limits.rateLimitGuestPerMin }}/phút</dd>
              </div>
              <div>
                <dt>Giới hạn Thành viên</dt>
                <dd>{{ status.limits.rateLimitUserPerMin }}/phút</dd>
              </div>
              <div>
                <dt>Bước công cụ tối đa</dt>
                <dd>{{ status.limits.maxToolSteps }} bước</dd>
              </div>
              <div>
                <dt>Timeout</dt>
                <dd>{{ Math.round(status.limits.timeoutMs / 1000) }}s</dd>
              </div>
            </dl>
          </div>
          <p v-else class="admin-empty">Chưa tải được trạng thái nguồn AI.</p>
        </section>
      </div>
    </div>

    <!-- Section 3: Recent logs -->
    <section class="ai-card">
      <header class="ai-card-head">
        <div>
          <h2><Activity :size="15" /> Lịch sử truy vấn AI gần đây</h2>
          <p>20 lượt hỏi mới nhất cùng số token và thời gian phản hồi thực tế.</p>
        </div>
      </header>
      <p v-if="!analytics?.recentLogs.length" class="admin-empty">
        Chưa có lượt hỏi nào được ghi nhận.
      </p>
      <div v-else class="ai-table-wrap">
        <table class="ai-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Đối tượng</th>
              <th>Câu hỏi</th>
              <th>Trạng thái</th>
              <th>Nguồn / Model</th>
              <th class="num">Token (In / Out)</th>
              <th class="num">Thời gian</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in analytics.recentLogs" :key="log.id">
              <td class="nowrap">{{ fmtDateTime(log.createdAt) }}</td>
              <td class="nowrap">{{ log.actorType === 'user' ? 'Thành viên' : 'Khách' }}</td>
              <td class="ai-q-cell" :title="log.question">{{ log.question }}</td>
              <td class="nowrap">
                <span class="ai-pill" :data-tone="statusTone(log.status)">
                  {{ statusLabel(log.status) }}
                </span>
              </td>
              <td class="nowrap">
                <span>{{ log.providerUsed || '—' }}</span>
                <small v-if="log.modelName" class="ai-model-sub">{{ log.modelName }}</small>
              </td>
              <td class="num nowrap">
                <strong>{{ log.tokenEstimated ? '~' : '' }}{{ fmtInt(log.totalTokens) }}</strong>
                <small class="ai-model-sub">
                  {{ fmtInt(log.inputTokens) }} / {{ fmtInt(log.outputTokens) }}
                </small>
              </td>
              <td class="num nowrap">{{ (log.durationMs / 1000).toFixed(2) }}s</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.ai-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.ai-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}
.ai-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ai-range-group {
  display: inline-flex;
  border: 1px solid var(--border-subtle);
  border-radius: 7px;
  overflow: hidden;
  background: var(--bg-surface-subtle);
}
.ai-range-btn {
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-muted);
  cursor: pointer;
  border: 0;
  background: transparent;
}
.ai-range-btn:hover {
  color: var(--text-main);
}
.ai-range-btn.active {
  background: var(--color-primary);
  color: #fff;
}
.ai-primary-btn {
  color: #fff;
  background: var(--color-primary);
  border-color: transparent;
}
.ai-primary-btn:hover {
  background: var(--color-primary-hover);
}
.ai-success-notice {
  background: color-mix(in srgb, #2f855a 12%, var(--bg-surface));
  border-color: color-mix(in srgb, #2f855a 36%, var(--border-subtle));
  color: var(--text-main);
}
.ai-warn-notice {
  background: color-mix(in srgb, #b48b40 14%, var(--bg-surface));
  border-color: color-mix(in srgb, #b48b40 42%, var(--border-subtle));
  color: var(--text-main);
}
.ai-kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.ai-kpi {
  --tone: var(--chart-1);
  padding: 15px 16px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--tone) 6%, var(--bg-surface));
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ai-kpi[data-tone='tokens'] { --tone: var(--chart-3); }
.ai-kpi[data-tone='latency'] { --tone: var(--chart-2); }
.ai-kpi[data-tone='rag'] { --tone: var(--chart-6); }
.ai-kpi-label {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  color: var(--text-muted);
}
.ai-kpi-label svg {
  color: var(--tone);
  flex-shrink: 0;
}
.ai-kpi-value {
  font-size: 27px;
  font-weight: 600;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}
.ai-kpi-denom {
  font-size: 15px;
  font-weight: 400;
  color: var(--text-muted);
}
.ai-kpi-sub {
  font-size: 12px;
  color: var(--text-muted);
}
.ai-charts-row {
  display: grid;
  grid-template-columns: 1.45fr 1fr;
  gap: 16px;
}
.ai-insights-row {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
  gap: 16px;
  align-items: start;
}
.ai-side-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.ai-card {
  padding: 16px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-surface);
  min-width: 0;
}
.ai-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.ai-card-head h2 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 15px;
  font-weight: 600;
  margin: 0;
}
.ai-card-head p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}
.ai-top-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ai-top-list li {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}
.ai-top-rank {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  flex: none;
}
.ai-top-body {
  flex: 1;
  min-width: 0;
}
.ai-top-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: baseline;
}
.ai-top-q {
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-top-count {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  flex: none;
}
.ai-top-bar {
  height: 6px;
  border-radius: 99px;
  background: var(--bg-surface);
  margin: 6px 0 4px;
  overflow: hidden;
}
.ai-top-bar-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--color-primary);
}
.ai-top-meta {
  font-size: 11.5px;
  color: var(--text-muted);
}
.ai-provider-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ai-provider-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
}
.ai-provider-item strong {
  display: block;
  font-size: 13px;
}
.ai-provider-item small {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
}
.ai-limits-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 4px 0 0;
}
.ai-limits-grid div {
  padding: 8px 10px;
  border-radius: 7px;
  background: var(--bg-surface);
}
.ai-limits-grid dt {
  font-size: 11.5px;
  color: var(--text-muted);
}
.ai-limits-grid dd {
  margin: 2px 0 0;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.ai-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 99px;
  font-size: 11.5px;
  font-weight: 500;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
}
.ai-pill[data-tone='ok'] {
  background: color-mix(in srgb, #2f855a 16%, var(--bg-surface));
  border-color: color-mix(in srgb, #2f855a 40%, var(--border-subtle));
}
.ai-pill[data-tone='warn'] {
  background: color-mix(in srgb, #b48b40 16%, var(--bg-surface));
  border-color: color-mix(in srgb, #b48b40 42%, var(--border-subtle));
}
.ai-pill[data-tone='danger'] {
  background: color-mix(in srgb, #b27377 18%, var(--bg-surface));
  border-color: color-mix(in srgb, #b27377 45%, var(--border-subtle));
}
.ai-table-wrap {
  overflow-x: auto;
}
.ai-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.ai-table th,
.ai-table td {
  padding: 9px 10px;
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
  vertical-align: middle;
}
.ai-table th {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}
.ai-table .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.ai-table .nowrap {
  white-space: nowrap;
}
.ai-q-cell {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ai-model-sub {
  display: block;
  font-size: 11px;
  color: var(--text-muted);
}
@media (max-width: 1120px) {
  .ai-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ai-charts-row,
  .ai-insights-row { grid-template-columns: 1fr; }
}
@media (max-width: 560px) {
  .ai-kpis { grid-template-columns: 1fr; }
}
</style>
