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
import { adminService, type DashboardStats, type ServiceItem } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'

const router = useRouter()
const stats = ref<DashboardStats | null>(null)
const pendingServices = ref<ServiceItem[]>([])
const loading = ref(true)
const loadingPending = ref(true)

onMounted(async () => {
  try {
    const [statsRes, pendingRes] = await Promise.all([
      adminService.getDashboardStats().catch(() => null),
      adminService.getServices({ approvalStatus: 'pending', limit: 5 }).catch(() => ({ data: [], total: 0, page: 1, limit: 5 })),
    ])
    if (statsRes) stats.value = statsRes
    if (pendingRes) pendingServices.value = pendingRes.data
  } finally {
    loading.value = false
    loadingPending.value = false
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
    value: stats.value?.services.pending ?? stats.value?.pendingRequests ?? 0,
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

      <!-- Loading skeleton -->
      <div v-if="loadingPending" class="space-y-3 py-2">
        <div v-for="i in 3" :key="i" class="flex items-center justify-between gap-3 py-2 animate-pulse">
          <div class="flex items-center gap-3">
            <div class="w-7 h-7 rounded-md bg-[var(--bg-surface-subtle)]" />
            <div class="space-y-1.5">
              <div class="h-3.5 w-36 bg-[var(--bg-surface-subtle)] rounded" />
              <div class="h-2.5 w-52 bg-[var(--bg-surface-subtle)] rounded" />
            </div>
          </div>
          <div class="h-6 w-16 bg-[var(--bg-surface-subtle)] rounded" />
        </div>
      </div>

      <!-- Trạng thái trống (Không có hồ sơ chờ duyệt) -->
      <div
        v-else-if="pendingServices.length === 0"
        class="py-8 text-center flex flex-col items-center justify-center gap-2"
      >
        <div class="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
          <CheckCircle2 class="w-5 h-5" />
        </div>
        <p class="text-xs font-medium text-[var(--text-main)]">
          Tất cả hồ sơ đã được xử lý xong
        </p>
        <p class="text-[11px] text-[var(--text-muted)]">
          Hiện tại không có cơ sở dịch vụ nào đang chờ phê duyệt.
        </p>
      </div>

      <!-- Danh sách hồ sơ chờ duyệt thực tế -->
      <div v-else class="divide-y divide-[var(--border-subtle)]">
        <div
          v-for="item in pendingServices"
          :key="item.id"
          class="py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-subtle)] px-2 -mx-2 rounded-lg transition-colors cursor-pointer group"
          @click="router.push(`/services/${item.id}`)"
        >
          <div class="flex items-center gap-3">
            <div class="w-7 h-7 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock class="w-3.5 h-3.5" />
            </div>
            <div>
              <div class="flex items-center gap-2">
                <span class="text-xs sm:text-sm font-medium text-[var(--text-main)] group-hover:text-[#0F6E56] transition-colors">
                  {{ item.name }}
                </span>
                <StatusBadge v-if="item.hasPendingRevision" status="has_revision" />
                <StatusBadge v-else status="pending" />
              </div>
              <p class="text-[11px] text-[var(--text-muted)] mt-0.5">
                Chủ cơ sở: <strong class="text-[var(--text-main)] font-normal">{{ item.providerName || 'Chưa cập nhật' }}</strong> • {{ item.categoryName || 'Chưa phân loại' }} • {{ new Date(item.createdAt).toLocaleDateString('vi-VN') }}
              </p>
            </div>
          </div>

          <button
            type="button"
            class="px-2.5 py-1 rounded text-xs font-semibold text-[#0F6E56] bg-teal-50 dark:bg-teal-950/40 hover:bg-[#0F6E56] hover:text-white transition-colors cursor-pointer shrink-0"
            @click.stop="router.push(`/services/${item.id}`)"
          >
            Kiểm tra
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
