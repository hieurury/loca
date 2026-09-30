<script setup lang="ts">
/**
 * DashboardPage.vue — Bảng điều khiển quản trị tổng quan tối giản
 * Màu sắc thương hiệu Teal 600 / Coral 400 chuẩn nền tảng LOCA
 */
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  Layers,
  Users,
  Clock,
  CheckCircle2,
  TrendingUp,
  ArrowRight,
  ArrowUpRight,
} from 'lucide-vue-next'
import { adminService, type DashboardStats } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'

const router = useRouter()
const stats = ref<DashboardStats | null>(null)
const loading = ref(true)

onMounted(async () => {
  try {
    stats.value = await adminService.getDashboardStats()
  } finally {
    loading.value = false
  }
})

const statCards = computed(() => [
  {
    key: 'services',
    label: 'Tổng dịch vụ',
    value: stats.value?.services.total ?? 0,
    subtext: '+12% so với tháng trước',
    icon: Layers,
    colorCls: 'text-[#0F6E56]',
    iconBgCls: 'bg-teal-50 dark:bg-teal-950/40 text-[#0F6E56] dark:text-teal-400',
    action: () => router.push('/services'),
  },
  {
    key: 'pending',
    label: 'Hồ sơ chờ phê duyệt',
    value: stats.value?.pendingRequests ?? 0,
    subtext: 'Cần kiểm tra xét duyệt',
    icon: Clock,
    colorCls: 'text-[#D85A30]',
    iconBgCls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400',
    action: () => router.push('/services?status=pending'),
  },
  {
    key: 'users',
    label: 'Tài khoản người dùng',
    value: stats.value?.users.total ?? 0,
    subtext: 'Khách hàng & nhà cung cấp',
    icon: Users,
    colorCls: 'text-slate-700 dark:text-slate-300',
    iconBgCls: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
    action: () => router.push('/users'),
  },
  {
    key: 'approved',
    label: 'Dịch vụ đang hoạt động',
    value: stats.value?.services.approved ?? 0,
    subtext: 'Đã sẵn sàng trên bản đồ',
    icon: CheckCircle2,
    colorCls: 'text-emerald-600 dark:text-emerald-400',
    iconBgCls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400',
    action: () => router.push('/services?status=approved'),
  },
])

const recentPendingServices = [
  { id: '1', name: 'Tiệm Sửa Xe An Tâm 24/7', category: 'Cứu hộ & Sửa xe', owner: 'Trần Văn An', time: '10 phút trước', hasRevision: true },
  { id: '2', name: 'Trà Sữa Cây Đa — Chi nhánh 2', category: 'Ẩm thực', owner: 'Lê Thị Mai', time: '45 phút trước', hasRevision: false },
  { id: '3', name: 'Cửa Hàng Tạp Hóa Cô Bảy', category: 'Bán lẻ', owner: 'Nguyễn Thị Bảy', time: '2 giờ trước', hasRevision: false },
]
</script>

<template>
  <div class="space-y-6 select-none max-w-6xl">
    <!-- TIÊU ĐỀ -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-[var(--text-main)]">
          Tổng quan vận hành
        </h1>
        <p class="text-xs text-[var(--text-muted)] mt-0.5">
          Theo dõi số liệu dịch vụ và người dùng thời gian thực
        </p>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 transition-colors cursor-pointer self-start sm:self-auto"
        @click="router.push('/services?status=pending')"
      >
        <Clock class="w-3.5 h-3.5" />
        <span>Duyệt hồ sơ ({{ stats?.pendingRequests ?? 0 }})</span>
      </button>
    </div>

    <!-- HÀNG 4 STAT CARDS PHẲNG -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div
        v-for="card in statCards"
        :key="card.key"
        class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 hover:border-[var(--border-hover)] transition-colors cursor-pointer"
        @click="card.action()"
      >
        <div class="flex items-center justify-between mb-3">
          <div :class="['w-8 h-8 rounded-lg flex items-center justify-center', card.iconBgCls]">
            <component :is="card.icon" class="w-4 h-4" />
          </div>
          <ArrowUpRight class="w-3.5 h-3.5 text-[var(--text-muted)]" />
        </div>

        <div v-if="loading" class="h-7 w-20 bg-[var(--bg-surface-subtle)] rounded animate-pulse mb-1" />
        <p v-else class="text-2xl font-bold tracking-tight text-[var(--text-main)]">
          {{ card.value.toLocaleString() }}
        </p>

        <p class="text-xs font-medium text-[var(--text-main)] mt-1">{{ card.label }}</p>
        <p class="text-[11px] text-[var(--text-muted)] mt-0.5">{{ card.subtext }}</p>
      </div>
    </div>

    <!-- 2 KHỐI PHÂN LOẠI -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <!-- Phân loại Dịch vụ -->
      <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Trạng thái phê duyệt dịch vụ
          </h2>
          <button
            type="button"
            class="text-xs text-[#0F6E56] hover:underline font-medium cursor-pointer"
            @click="router.push('/services')"
          >
            Chi tiết
          </button>
        </div>

        <div class="space-y-3">
          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-[var(--text-main)]">Đã duyệt (Hoạt động)</span>
              <span class="font-semibold text-[var(--text-main)]">
                {{ stats?.services.approved ?? 0 }}
              </span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
              <div
                class="h-full bg-[#0F6E56] rounded-full"
                :style="{ width: stats && stats.services.total > 0 ? `${(stats.services.approved / stats.services.total) * 100}%` : '0%' }"
              />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-[var(--text-main)]">Chờ duyệt & Bản sửa đổi</span>
              <span class="font-semibold text-[var(--text-main)]">
                {{ stats?.services.pending ?? 0 }}
              </span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
              <div
                class="h-full bg-[#D85A30] rounded-full"
                :style="{ width: stats && stats.services.total > 0 ? `${(stats.services.pending / stats.services.total) * 100}%` : '0%' }"
              />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-[var(--text-main)]">Bị từ chối</span>
              <span class="font-semibold text-[var(--text-main)]">
                {{ stats?.services.rejected ?? 0 }}
              </span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
              <div
                class="h-full bg-rose-500 rounded-full"
                :style="{ width: stats && stats.services.total > 0 ? `${(stats.services.rejected / stats.services.total) * 100}%` : '0%' }"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Phân loại Người dùng -->
      <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Phân loại người dùng
          </h2>
          <button
            type="button"
            class="text-xs text-[#0F6E56] hover:underline font-medium cursor-pointer"
            @click="router.push('/users')"
          >
            Chi tiết
          </button>
        </div>

        <div class="space-y-3">
          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-[var(--text-main)]">Khách hàng</span>
              <span class="font-semibold text-[var(--text-main)]">{{ stats?.users.customers ?? 0 }}</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
              <div
                class="h-full bg-slate-400 rounded-full"
                :style="{ width: stats && stats.users.total > 0 ? `${(stats.users.customers / stats.users.total) * 100}%` : '0%' }"
              />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-[var(--text-main)]">Nhà cung cấp</span>
              <span class="font-semibold text-[var(--text-main)]">{{ stats?.users.providers ?? 0 }}</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
              <div
                class="h-full bg-[#0F6E56] rounded-full"
                :style="{ width: stats && stats.users.total > 0 ? `${(stats.users.providers / stats.users.total) * 100}%` : '0%' }"
              />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-[var(--text-main)]">Quản trị viên</span>
              <span class="font-semibold text-[var(--text-main)]">{{ stats?.users.admins ?? 0 }}</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
              <div
                class="h-full bg-slate-700 dark:bg-slate-300 rounded-full"
                :style="{ width: stats && stats.users.total > 0 ? `${(stats.users.admins / stats.users.total) * 100}%` : '0%' }"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- DANH SÁCH DUYỆT NHANH -->
    <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div class="flex items-center justify-between mb-3">
        <h2 class="text-sm font-semibold text-[var(--text-main)]">Hồ sơ chờ phê duyệt mới nhất</h2>
        <button
          type="button"
          class="inline-flex items-center gap-1 text-xs text-[#0F6E56] hover:underline font-medium cursor-pointer"
          @click="router.push('/services?status=pending')"
        >
          <span>Xem tất cả</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </button>
      </div>

      <div class="divide-y divide-[var(--border-subtle)]">
        <div
          v-for="item in recentPendingServices"
          :key="item.id"
          class="py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-subtle)] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
          @click="router.push(`/services/${item.id}`)"
        >
          <div class="flex items-center gap-3">
            <div class="w-7 h-7 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock class="w-3.5 h-3.5" />
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs sm:text-sm font-medium text-[var(--text-main)]">{{ item.name }}</span>
                <StatusBadge v-if="item.hasRevision" status="has_revision" />
                <StatusBadge v-else status="pending" />
              </div>
              <p class="text-[11px] text-[var(--text-muted)] mt-0.5">
                Chủ cơ sở: {{ item.owner }} • {{ item.category }} • {{ item.time }}
              </p>
            </div>
          </div>

          <button
            type="button"
            class="px-2.5 py-1 rounded text-xs font-medium text-[#0F6E56] bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 transition-colors cursor-pointer"
            @click.stop="router.push(`/services/${item.id}`)"
          >
            Kiểm tra
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
