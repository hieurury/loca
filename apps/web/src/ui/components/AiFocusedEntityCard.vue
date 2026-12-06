<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertTriangle,
  Clock,
  Info,
  MapPin,
  Navigation,
  ShieldCheck,
  Star,
  Store,
  Tag,
  UtensilsCrossed,
} from 'lucide-vue-next'
import type {
  AiFocusedEntityDetail,
  AiReferenceItem,
} from '../../services/ai.service.js'

const props = defineProps<{
  entity: AiFocusedEntityDetail
}>()

const emit = defineEmits<{
  (e: 'focus-entity', item: AiReferenceItem): void
  (e: 'navigate-entity', item: AiReferenceItem): void
  (e: 'detail-entity', item: AiReferenceItem): void
}>()

const MENU_PREVIEW_LIMIT = 8
const showAllMenu = ref(false)
const reviewFilter = ref<'all' | 'positive' | 'neutral' | 'critical'>('all')

const asReference = computed<AiReferenceItem>(() => ({
  entityType: props.entity.entityType,
  id: props.entity.id,
  name: props.entity.name,
  categoryName: props.entity.categoryName ?? null,
  serviceTypeName: props.entity.serviceTypeName ?? null,
  address: props.entity.address ?? null,
  coordinates: props.entity.coordinates,
  thumbnailUrl: props.entity.thumbnailUrl ?? null,
  currentlyOnline: props.entity.currentlyOnline,
  ratingAverage: props.entity.reviews?.average ?? null,
  reviewCount: props.entity.reviews?.count ?? null,
  sourceLabel:
    props.entity.entityType === 'tourism'
      ? 'Địa điểm du lịch LOCA'
      : 'Dịch vụ LOCA',
}))

const visibleMenu = computed(() => {
  const list = props.entity.menu ?? []
  if (showAllMenu.value || list.length <= MENU_PREVIEW_LIMIT) return list
  return list.slice(0, MENU_PREVIEW_LIMIT)
})

const hasMoreMenu = computed(
  () => (props.entity.menu?.length ?? 0) > MENU_PREVIEW_LIMIT,
)

const priceRangeLabel = computed(() => {
  const pr = props.entity.priceRange
  if (!pr) return null
  const fmt = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ${pr.unit}`
  if (pr.from !== null && pr.to !== null) {
    return pr.from === pr.to ? fmt(pr.from) : `${Math.round(pr.from).toLocaleString('vi-VN')} – ${fmt(pr.to)}`
  }
  if (pr.from !== null) return `Từ ${fmt(pr.from)}`
  if (pr.to !== null) return `Đến ${fmt(pr.to)}`
  return null
})

const starRows = computed(() => {
  const rev = props.entity.reviews
  if (!rev) return []
  const total = Math.max(1, rev.count)
  return ([5, 4, 3, 2, 1] as const).map((star) => {
    const count = rev.distribution[star] ?? 0
    return {
      star,
      count,
      pct: Math.round((count / total) * 100),
    }
  })
})

const filteredSamples = computed(() => {
  const list = props.entity.reviews?.samples ?? []
  if (reviewFilter.value === 'all') return list
  return list.filter((s) => s.sentiment === reviewFilter.value)
})

const sentimentCounts = computed(() => {
  const list = props.entity.reviews?.samples ?? []
  return {
    all: list.length,
    positive: list.filter((s) => s.sentiment === 'positive').length,
    neutral: list.filter((s) => s.sentiment === 'neutral').length,
    critical: list.filter((s) => s.sentiment === 'critical').length,
  }
})

function formatPrice(price: number | null, unit?: string | null): string {
  if (price === null || !Number.isFinite(price)) return 'Liên hệ'
  const base = `${Math.round(price).toLocaleString('vi-VN')} đ`
  return unit ? `${base} / ${unit}` : base
}

function formatDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}
</script>

<template>
  <article class="ai-focus-card" :aria-label="`Thông tin chi tiết ${entity.name}`">
    <header class="ai-focus-head">
      <div class="ai-focus-title-wrap">
        <button
          type="button"
          class="ai-focus-name-btn"
          @click="emit('focus-entity', asReference)"
        >
          <Store :size="15" aria-hidden="true" />
          <strong>{{ entity.name }}</strong>
        </button>
        <div class="ai-focus-badges">
          <span
            v-if="entity.serviceTypeName || entity.categoryName"
            class="ai-focus-tag"
            title="Loại hình dịch vụ"
          >
            <Tag :size="11" aria-hidden="true" />
            <span>{{ entity.serviceTypeName || entity.categoryName }}</span>
          </span>
          <span
            v-if="entity.currentlyOnline !== undefined"
            class="ai-focus-status"
            :data-tone="entity.currentlyOnline ? 'online' : 'offline'"
            :title="entity.currentlyOnline ? 'Trạng thái: Đang mở trực tuyến' : 'Trạng thái: Chưa mở trực tuyến'"
          >
            <span class="ai-status-dot" aria-hidden="true" />
            <span>{{ entity.currentlyOnline ? 'Đang mở trực tuyến' : 'Chưa trực tuyến' }}</span>
          </span>
        </div>
      </div>

      <div class="ai-focus-meta">
        <span v-if="entity.address" class="ai-focus-meta-item">
          <MapPin :size="12" aria-hidden="true" />
          {{ entity.address }}
        </span>
        <span v-if="entity.hours" class="ai-focus-meta-item">
          <Clock :size="12" aria-hidden="true" />
          {{ entity.hours }}
        </span>
        <span v-if="priceRangeLabel" class="ai-focus-meta-item">
          Khoảng giá: <strong>{{ priceRangeLabel }}</strong>
        </span>
      </div>
    </header>

    <!-- Menu Section -->
    <section v-if="entity.menu?.length" class="ai-focus-section" aria-label="Thực đơn">
      <div class="ai-focus-section-head">
        <h4>
          <UtensilsCrossed :size="14" aria-hidden="true" />
          Thực đơn
        </h4>
        <span class="ai-focus-count">
          {{ entity.totalMenuCount ?? entity.menu.length }} món
        </span>
      </div>

      <ul class="ai-menu-list">
        <li v-for="(item, idx) in visibleMenu" :key="`${item.name}-${idx}`" class="ai-menu-row">
          <div class="ai-menu-left">
            <span class="ai-menu-name">{{ item.name }}</span>
            <small v-if="item.description" class="ai-menu-desc">
              {{ item.description }}
            </small>
          </div>
          <span class="ai-menu-price">{{ formatPrice(item.price, item.unit) }}</span>
        </li>
      </ul>

      <button
        v-if="hasMoreMenu"
        type="button"
        class="ai-menu-toggle"
        @click="showAllMenu = !showAllMenu"
      >
        {{
          showAllMenu
            ? 'Thu gọn thực đơn'
            : `Xem tất cả ${entity.menu.length} món`
        }}
      </button>
    </section>

    <!-- Reviews Section -->
    <section
      v-if="entity.reviews"
      class="ai-focus-section"
      aria-label="Tổng hợp đánh giá công khai"
    >
      <div class="ai-focus-section-head">
        <h4>
          <Star :size="14" aria-hidden="true" />
          Đánh giá công khai
        </h4>
        <span class="ai-focus-count">{{ entity.reviews.count }} lượt</span>
      </div>

      <p v-if="entity.reviews.count === 0" class="ai-rev-empty">
        Dịch vụ này hiện chưa có đánh giá công khai nào trên LOCA.
      </p>

      <template v-else>
        <div class="ai-rev-overview">
          <div class="ai-rev-score">
            <strong>{{ entity.reviews.average.toFixed(1) }}</strong>
            <span class="ai-rev-stars" aria-hidden="true">★</span>
            <small>{{ entity.reviews.count }} đánh giá</small>
          </div>

          <div class="ai-rev-bars">
            <div v-for="row in starRows" :key="row.star" class="ai-rev-bar-row">
              <span class="ai-rev-bar-label">{{ row.star }}★</span>
              <div class="ai-rev-bar-track">
                <div class="ai-rev-bar-fill" :style="{ width: `${row.pct}%` }" />
              </div>
              <span class="ai-rev-bar-count">{{ row.count }}</span>
            </div>
          </div>
        </div>

        <div class="ai-rev-trust">
          <span class="ai-trust-chip is-verified">
            <ShieldCheck :size="12" aria-hidden="true" />
            Đã xác thực qua kết nối: {{ entity.reviews.verifiedCount }} lượt
            <template v-if="entity.reviews.verifiedCount > 0">
              (TB {{ entity.reviews.verifiedAverage.toFixed(1) }}★)
            </template>
          </span>
          <span class="ai-trust-chip">
            Đánh giá trực tiếp: {{ entity.reviews.unverifiedCount }} lượt
            <template v-if="entity.reviews.unverifiedCount > 0">
              (TB {{ entity.reviews.unverifiedAverage.toFixed(1) }}★)
            </template>
          </span>
        </div>

        <div
          v-if="entity.reviews.discrepancyWarning"
          class="ai-rev-warning"
          role="note"
        >
          <AlertTriangle :size="14" aria-hidden="true" />
          <span>{{ entity.reviews.discrepancyWarning }}</span>
        </div>

        <div v-if="entity.reviews.samples.length" class="ai-rev-filters" role="tablist">
          <button
            type="button"
            class="ai-rev-filter"
            :class="{ active: reviewFilter === 'all' }"
            @click="reviewFilter = 'all'"
          >
            Tất cả ({{ sentimentCounts.all }})
          </button>
          <button
            v-if="sentimentCounts.positive > 0"
            type="button"
            class="ai-rev-filter"
            :class="{ active: reviewFilter === 'positive' }"
            @click="reviewFilter = 'positive'"
          >
            Tích cực ({{ sentimentCounts.positive }})
          </button>
          <button
            v-if="sentimentCounts.neutral > 0"
            type="button"
            class="ai-rev-filter"
            :class="{ active: reviewFilter === 'neutral' }"
            @click="reviewFilter = 'neutral'"
          >
            Trung tính ({{ sentimentCounts.neutral }})
          </button>
          <button
            v-if="sentimentCounts.critical > 0"
            type="button"
            class="ai-rev-filter"
            :class="{ active: reviewFilter === 'critical' }"
            @click="reviewFilter = 'critical'"
          >
            Góp ý ({{ sentimentCounts.critical }})
          </button>
        </div>

        <ul v-if="filteredSamples.length" class="ai-rev-list">
          <li v-for="rev in filteredSamples" :key="rev.id" class="ai-rev-item">
            <div class="ai-rev-item-head">
              <span class="ai-rev-item-rating">{{ rev.rating }}★</span>
              <span
                class="ai-rev-badge"
                :class="rev.verified ? 'is-verified' : 'is-direct'"
              >
                <ShieldCheck v-if="rev.verified" :size="11" aria-hidden="true" />
                {{ rev.verified ? 'Đã xác thực' : 'Đánh giá trực tiếp' }}
              </span>
              <time v-if="rev.createdAt" class="ai-rev-date">
                {{ formatDate(rev.createdAt) }}
              </time>
            </div>
            <p class="ai-rev-comment">
              {{ rev.comment || 'Khách chấm điểm không kèm nhận xét.' }}
            </p>
          </li>
        </ul>
      </template>
    </section>

    <footer class="ai-focus-actions">
      <button
        type="button"
        class="ai-focus-btn is-primary"
        @click="emit('detail-entity', asReference)"
      >
        <Info :size="13" aria-hidden="true" />
        Xem trang chi tiết
      </button>
      <button
        v-if="entity.coordinates"
        type="button"
        class="ai-focus-btn"
        @click="emit('navigate-entity', asReference)"
      >
        <Navigation :size="13" aria-hidden="true" />
        Chỉ đường
      </button>
    </footer>
  </article>
</template>

<style scoped>
.ai-focus-card {
  margin-top: 10px;
  border: 1px solid rgba(15, 118, 110, 0.22);
  border-radius: 12px;
  background: var(--bg-surface, #ffffff);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.ai-focus-head {
  padding: 12px 13px 10px;
  background: rgba(15, 118, 110, 0.05);
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ai-focus-title-wrap {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.ai-focus-name-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: transparent;
  padding: 0;
  color: var(--text-main, #0f172a);
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}
.ai-focus-name-btn:hover {
  color: #0f766e;
}
.ai-focus-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.ai-focus-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid rgba(15, 118, 110, 0.22);
  background: rgba(15, 118, 110, 0.08);
  color: #0f766e;
}
.ai-focus-status {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid rgba(100, 116, 139, 0.26);
  background: rgba(241, 245, 249, 0.9);
  color: #475569;
}
.ai-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #94a3b8;
  flex: none;
}
.ai-focus-status[data-tone='online'] {
  background: #ecfdf5;
  border-color: rgba(16, 185, 129, 0.38);
  color: #065f46;
}
.ai-focus-status[data-tone='online'] .ai-status-dot {
  background: #10b981;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.24);
}
.ai-focus-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
  color: var(--text-muted, #475569);
}
.ai-focus-meta-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.ai-focus-section {
  padding: 11px 13px;
  border-bottom: 1px solid rgba(15, 23, 42, 0.07);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.ai-focus-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-focus-section-head h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-main, #0f172a);
}
.ai-focus-count {
  font-size: 11.5px;
  color: var(--text-muted, #64748b);
  font-variant-numeric: tabular-nums;
}
.ai-menu-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}
.ai-menu-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px dashed rgba(15, 23, 42, 0.08);
}
.ai-menu-row:last-child {
  border-bottom: 0;
  padding-bottom: 2px;
}
.ai-menu-left {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ai-menu-name {
  font-size: 12.8px;
  font-weight: 500;
  color: var(--text-main, #0f172a);
}
.ai-menu-desc {
  font-size: 11.5px;
  color: var(--text-muted, #64748b);
}
.ai-menu-price {
  font-size: 12.5px;
  font-weight: 600;
  color: #0f766e;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.ai-menu-toggle {
  align-self: flex-start;
  border: 1px solid rgba(15, 118, 110, 0.25);
  background: rgba(15, 118, 110, 0.06);
  color: #0f766e;
  border-radius: 7px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.ai-rev-empty {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted, #64748b);
}
.ai-rev-overview {
  display: grid;
  grid-template-columns: 78px 1fr;
  gap: 12px;
  align-items: center;
}
.ai-rev-score {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px 6px;
  border-radius: 10px;
  background: rgba(245, 158, 11, 0.1);
}
.ai-rev-score strong {
  font-size: 24px;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  color: var(--text-main, #0f172a);
}
.ai-rev-stars {
  color: #d97706;
  font-size: 13px;
}
.ai-rev-score small {
  font-size: 11px;
  color: var(--text-muted, #64748b);
}
.ai-rev-bars {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ai-rev-bar-row {
  display: grid;
  grid-template-columns: 24px 1fr 26px;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
}
.ai-rev-bar-label,
.ai-rev-bar-count {
  color: var(--text-muted, #64748b);
  font-variant-numeric: tabular-nums;
}
.ai-rev-bar-count {
  text-align: right;
}
.ai-rev-bar-track {
  height: 6px;
  border-radius: 99px;
  background: rgba(15, 23, 42, 0.08);
  overflow: hidden;
}
.ai-rev-bar-fill {
  height: 100%;
  border-radius: inherit;
  background: #f59e0b;
}
.ai-rev-trust {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ai-trust-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  padding: 3px 8px;
  border-radius: 99px;
  background: rgba(15, 23, 42, 0.05);
  color: var(--text-muted, #475569);
}
.ai-trust-chip.is-verified {
  background: rgba(16, 185, 129, 0.12);
  color: #047857;
}
.ai-rev-warning {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.35);
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-main, #78350f);
}
.ai-rev-warning svg {
  flex: none;
  margin-top: 2px;
  color: #d97706;
}
.ai-rev-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.ai-rev-filter {
  border: 1px solid rgba(15, 23, 42, 0.12);
  background: transparent;
  color: var(--text-muted, #475569);
  border-radius: 99px;
  padding: 3px 9px;
  font-size: 11.5px;
  cursor: pointer;
}
.ai-rev-filter.active {
  background: #0f766e;
  border-color: #0f766e;
  color: #fff;
}
.ai-rev-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ai-rev-item {
  padding: 8px 10px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.03);
  border: 1px solid rgba(15, 23, 42, 0.06);
}
.ai-rev-item-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.ai-rev-item-rating {
  font-size: 12px;
  font-weight: 600;
  color: #d97706;
}
.ai-rev-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 99px;
  font-weight: 500;
}
.ai-rev-badge.is-verified {
  background: rgba(16, 185, 129, 0.14);
  color: #047857;
}
.ai-rev-badge.is-direct {
  background: rgba(15, 23, 42, 0.07);
  color: var(--text-muted, #64748b);
}
.ai-rev-date {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-muted, #64748b);
}
.ai-rev-comment {
  margin: 0;
  font-size: 12.3px;
  line-height: 1.45;
  color: var(--text-main, #1e293b);
}
.ai-focus-actions {
  padding: 9px 13px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.ai-focus-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid rgba(15, 23, 42, 0.14);
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.ai-focus-btn.is-primary {
  background: #0f766e;
  border-color: #0f766e;
  color: #ffffff;
}
</style>
