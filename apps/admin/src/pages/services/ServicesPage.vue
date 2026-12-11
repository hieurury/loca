<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowRight, ClipboardCheck, RotateCcw, MapPin } from 'lucide-vue-next'
import { adminApi } from '@/services/api'
import DataTable, { type Column } from '@/ui/components/DataTable.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ServiceArtwork from '@/ui/components/ServiceArtwork.vue'
import defaultServiceAvatar from '@/assets/default-service-avatar.png'
import defaultServiceCover from '@/assets/default-service-cover.png'
import AdminAnalytics from '@/ui/components/AdminAnalytics.vue'
import { adminService, type ServiceItem, type ApprovalStatus, type OperatingStatus } from '@/services/admin.service'
import { useAdminBadgesStore } from '@/store/badges'

const route = useRoute()
const badges = useAdminBadgesStore()
const isQueue = computed(() => route.query.review === 'pending' || route.meta.filterPreset === 'pending')
const error = ref('')
const catalogError = ref(false)

// Filter states
const searchQuery = ref('')
const approvalFilter = ref<ApprovalStatus | ''>('')
const operatingFilter = ref<OperatingStatus | ''>('')
const locationFilter = ref<'all' | 'fixed' | 'mobile'>('all')

const categoryFilter=ref(''),typeFilter=ref('')
const catalogCategories=ref<{id:string;name:string}[]>([]),catalogTypes=ref<{id:string;name:string;categoryId:string}[]>([])
const filteredTypes=computed(()=>catalogTypes.value.filter(t=>!categoryFilter.value||t.categoryId===categoryFilter.value))
onMounted(async()=>{try{const [categories,types]=await Promise.all([adminApi.get<typeof catalogCategories.value>('/categories'),adminApi.get<typeof catalogTypes.value>('/service-types')]);catalogCategories.value=categories;catalogTypes.value=types}catch{catalogError.value = true}})
function filterChanged(){page.value=1;void fetchServices()}
function categoryChanged(){typeFilter.value='';filterChanged()}
// Data & Pagination
const services = ref<ServiceItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)

const quickTabs = [
  { id: '', label: 'Tất cả' },
  { id: 'PENDING', label: 'Chờ duyệt' },
  { id: 'APPROVED', label: 'Đã duyệt' },
  { id: 'SUSPENDED', label: 'Đình chỉ' },
  { id: 'REJECTED', label: 'Bị từ chối' },
]

function selectQuickTab(tabId: string) {
  approvalFilter.value = tabId as ApprovalStatus | ''
  page.value = 1
  fetchServices()
}

let fetchVersion=0
watch(
  () => [route.query.status, isQueue.value],
  ([status]) => {
    approvalFilter.value = ''
    page.value = 1
    if (typeof status === 'string' && !isQueue.value) {
      const upper = status.toUpperCase()
      if (['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(upper)) {
        approvalFilter.value = upper as ApprovalStatus
      }
    }
    fetchServices()
  },
  { immediate: true }
)

async function fetchServices() {
  const version=++fetchVersion
  loading.value = true
  error.value = ''
  try {
    const res = await adminService.getServices({
      page: page.value,
      limit: pageSize,
      ...(isQueue.value?{review:'pending' as const}:{}),
      ...(categoryFilter.value?{categoryId:categoryFilter.value}:{}),
      ...(typeFilter.value?{serviceTypeId:typeFilter.value}:{}),
      ...(approvalFilter.value ? { approvalStatus: approvalFilter.value as ApprovalStatus } : {}),
      ...(operatingFilter.value ? { operatingStatus: operatingFilter.value as OperatingStatus } : {}),
      ...(locationFilter.value !== 'all' ? { locationType: locationFilter.value } : {}),
      ...(searchQuery.value.trim() ? { search: searchQuery.value.trim() } : {}),
    })
    if(version!==fetchVersion)return
    services.value = res.data
    total.value = res.total
  } catch (err: any) {
    if(version!==fetchVersion)return
    error.value = err.message || 'Không thể tải danh sách dịch vụ.'
  } finally {
    if(version===fetchVersion)loading.value = false
  }
}

function resetFilters() {
  searchQuery.value = ''
  categoryFilter.value=''
  typeFilter.value=''
  approvalFilter.value = ''
  operatingFilter.value = ''
  locationFilter.value = 'all'
  page.value = 1
  fetchServices()
}

let searchTimer: ReturnType<typeof setTimeout>
onUnmounted(()=>{fetchVersion++;clearTimeout(searchTimer)})
function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchServices()
  }, 350)
}

const columns: Column[] = [
  { key: 'service', label: 'Dịch vụ', width: '37%' },
  { key: 'providerName', label: 'Chủ sở hữu', width: '17%' },
  { key: 'approvalStatus', label: 'Kiểm duyệt', width: '16%' },
  { key: 'operatingStatus', label: 'Tiếp nhận', width: '15%' },
  { key: 'actions', label: '', width: '15%', align: 'right' },
]
</script>

<template>
  <div class="admin-page service-list">
    <header class="admin-heading service-list-heading">
      <div><h1>{{ isQueue ? 'Hàng đợi xét duyệt' : 'Dịch vụ' }}</h1><p v-if="!loading && !error">{{ total }} {{ isQueue ? 'dịch vụ có hồ sơ chờ xử lý' : 'dịch vụ' }}</p></div>
      <RouterLink v-if="!isQueue" class="admin-button service-primary admin-badge-host" to="/services?review=pending"><ClipboardCheck :size="17" /> Hàng đợi xét duyệt<span v-if="badges.pendingApprovals > 0" class="admin-corner-badge" :title="`${badges.pendingApprovals} hồ sơ chờ duyệt`">{{ badges.formatCount(badges.pendingApprovals) }}</span></RouterLink>
      <RouterLink v-else class="admin-button" to="/services">Tất cả dịch vụ <ArrowRight :size="16" /></RouterLink>
    </header>

    <AdminAnalytics scope="services" />

    <section class="service-register" aria-label="Danh sách dịch vụ">
      <div v-if="!isQueue" class="service-tabs" role="group" aria-label="Trạng thái kiểm duyệt">
        <button v-for="tab in quickTabs" :key="tab.id" type="button" class="admin-badge-host" :aria-pressed="approvalFilter === tab.id" @click="selectQuickTab(tab.id)">{{ tab.label }}<span v-if="tab.id === 'PENDING' && badges.pendingServices > 0" class="admin-corner-badge" :title="`${badges.pendingServices} dịch vụ chờ duyệt`">{{ badges.formatCount(badges.pendingServices) }}</span></button>
      </div>
      <div class="admin-filterbar" role="search" aria-label="Bộ lọc dịch vụ">
        <label class="admin-filter admin-filter--search">Tìm dịch vụ<input v-model="searchQuery" type="search" class="admin-input" placeholder="Tên dịch vụ, địa chỉ hoặc chủ sở hữu" @input="onSearchInput"/></label>
        <label class="admin-filter">Danh mục<select v-model="categoryFilter" aria-label="Danh mục dịch vụ" class="admin-input" @change="categoryChanged"><option value="">Tất cả</option><option v-for="c in catalogCategories" :key="c.id" :value="c.id">{{ c.name }}</option></select></label>
        <label class="admin-filter">Loại hình<select v-model="typeFilter" aria-label="Loại hình dịch vụ" class="admin-input" @change="filterChanged"><option value="">Tất cả</option><option v-for="t in filteredTypes" :key="t.id" :value="t.id">{{ t.name }}</option></select></label>
        <label class="admin-filter">Chế độ tiếp nhận<select v-model="operatingFilter" class="admin-input" @change="filterChanged"><option value="">Tất cả</option><option value="AVAILABLE">Có thể tiếp nhận</option><option value="BUSY">Đang bận</option><option value="PAUSED">Tạm dừng</option><option value="OFFLINE">Ngoại tuyến</option></select></label>
        <label class="admin-filter">Hình thức<select v-model="locationFilter" class="admin-input" @change="filterChanged"><option value="all">Tất cả</option><option value="fixed">Cố định</option><option value="mobile">Di động</option></select></label>
        <button type="button" class="admin-button" @click="resetFilters"><RotateCcw :size="16" /> Đặt lại</button>
      </div>
      <p v-if="catalogError" class="admin-notice admin-error" role="status">Chưa tải được danh mục và loại hình.</p>
      <div v-if="error" class="admin-notice admin-error" role="alert">{{ error }} <button class="admin-button" @click="fetchServices">Thử lại</button></div>
      <DataTable v-else :columns="columns" :rows="services" :loading="loading" :page="page" :page-size="pageSize" :total="total" :show-pagination="true" empty-title="Không có dịch vụ phù hợp" empty-description="" @update:page="p => { page = p; fetchServices() }">
        <template #cell-service="{ row }">
          <div class="service-identity">
            <div class="service-photos">
              <ServiceArtwork class="service-cover-preview" :src="row.coverImageUrl" :fallback-src="defaultServiceCover" cover />
              <ServiceArtwork class="service-avatar-preview" :src="row.avatarUrl" :fallback-src="defaultServiceAvatar" />
            </div>
            <div>
              <RouterLink class="service-name" :to="'/services/' + row.id">{{ row.name }}</RouterLink>
              <p>{{ [row.categoryName, row.serviceTypeName, row.locationType?.toLowerCase() === 'mobile' ? 'Di động' : row.locationType ? 'Cố định' : ''].filter(Boolean).join(' · ') }}</p>
              <p v-if="row.address"><MapPin :size="13" /> {{ row.address }}</p>
            </div>
          </div>
        </template>
        <template #cell-providerName="{ row }">
          <RouterLink v-if="row.providerId" :to="'/users/' + row.providerId">{{ row.providerName || 'Xem tài khoản' }}</RouterLink>
          <span v-else>{{ row.providerName || '—' }}</span>
        </template>
        <template #cell-approvalStatus="{ row }">
          <div class="service-review"><StatusBadge :status="row.approvalStatus" /><small v-if="row.hasPendingRevision && row.approvalStatus?.toUpperCase() !== 'PENDING'">Bản cập nhật chờ duyệt</small></div>
        </template>
        <template #cell-operatingStatus="{ row }">
          <StatusBadge :status="row.operatingStatus || 'offline'" :label="row.operatingStatus?.toUpperCase() === 'AVAILABLE' ? 'Có thể tiếp nhận' : undefined" />
        </template>
        <template #cell-actions="{ row }">
          <RouterLink class="admin-button service-detail-link" :class="{ 'service-primary': isQueue }" :to="'/services/' + row.id">{{ isQueue ? 'Xem hồ sơ' : 'Chi tiết' }} <ArrowRight :size="15" /></RouterLink>
        </template>
      </DataTable>
    </section>
  </div>
</template>

<style scoped>
.service-list { display: grid; gap: 16px; }
.service-list-heading { margin-bottom: 0; align-items: center; flex-wrap: wrap; }
.service-primary { background: var(--color-primary); border-color: transparent; color: white; white-space: nowrap; }
.service-primary:hover { background: var(--color-primary-hover); }
.service-register { border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px; background: var(--bg-surface); min-width: 0; }
.service-tabs { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
.service-tabs button { border-radius: 6px; padding: 7px 12px; min-height: 36px; color: var(--text-muted); }
.service-tabs button[aria-pressed=true] { background: var(--color-primary-subtle); color: var(--text-main); font-weight: 600; }
.service-identity { display: flex; align-items: center; gap: 12px; min-width: 0; }
.service-photos { position: relative; flex: none; width: 76px; height: 48px; }
.service-photos .service-cover-preview { height: 100%; border: 1px solid var(--border-hover); border-radius: 8px; }
.service-photos .service-avatar-preview { position: absolute; inset: auto auto 3px 3px; width: 28px; height: 28px; border: 2px solid var(--bg-surface); border-radius: 6px; }
.service-name { font-size: 15px; font-weight: 650; }
.service-identity p { display: flex; align-items: center; gap: 5px; margin-top: 3px; font-size: 12px; color: var(--text-muted); }
.service-identity svg { flex-shrink: 0; }
.service-review { display: grid; justify-items: start; gap: 4px; }
.service-review small { color: var(--text-muted); }
.service-register :deep(thead) { background: var(--bg-surface-subtle); }
.service-register :deep(tbody tr:hover) { background: var(--bg-surface-subtle); }
.service-register :deep(table) { min-width: 820px; }
.service-detail-link { white-space: nowrap; }
.service-detail-link svg { flex-shrink: 0; }
</style>
