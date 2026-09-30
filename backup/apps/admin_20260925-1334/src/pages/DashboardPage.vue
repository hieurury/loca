<script setup lang="ts">
/**
 * DashboardPage.vue — Trang thống kê tổng quan Admin
 * Dùng mock data; swap bằng adminService.getDashboardStats() khi API sẵn sàng.
 */
import { ref, onMounted } from 'vue'
import { Briefcase, Users, Clock, Flag, TrendingUp, ArrowRight } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { adminService, type DashboardStats } from '@/services/admin.service'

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

const statCards = [
  {
    key: 'services',
    label: 'Tổng dịch vụ',
    icon: Briefcase,
    color: 'indigo',
    action: () => router.push('/services'),
  },
  {
    key: 'users',
    label: 'Tổng người dùng',
    icon: Users,
    color: 'teal',
    action: () => router.push('/users'),
  },
  {
    key: 'pendingRequests',
    label: 'Yêu cầu chờ duyệt',
    icon: Clock,
    color: 'yellow',
    action: () => router.push('/services/pending'),
  },
  {
    key: 'unresolvedReports',
    label: 'Báo cáo chưa xử lý',
    icon: Flag,
    color: 'red',
    action: () => router.push('/services/reported'),
  },
]

function getStatValue(key: string): number {
  if (!stats.value) return 0
  if (key === 'pendingRequests') return stats.value.pendingRequests
  if (key === 'unresolvedReports') return stats.value.unresolvedReports
  if (key === 'services') return stats.value.services.total
  if (key === 'users') return stats.value.users.total
  return 0
}

const colorMap: Record<string, { bg: string; text: string; iconBg: string }> = {
  indigo: { bg: 'bg-indigo-50 dark:bg-indigo-950/40', text: 'text-indigo-600 dark:text-indigo-400', iconBg: 'bg-indigo-100 dark:bg-indigo-900/60' },
  teal:   { bg: 'bg-teal-50 dark:bg-teal-950/40',   text: 'text-teal-600 dark:text-teal-400',   iconBg: 'bg-teal-100 dark:bg-teal-900/60' },
  yellow: { bg: 'bg-yellow-50 dark:bg-yellow-950/40', text: 'text-yellow-600 dark:text-yellow-400', iconBg: 'bg-yellow-100 dark:bg-yellow-900/60' },
  red:    { bg: 'bg-red-50 dark:bg-red-950/40',     text: 'text-red-600 dark:text-red-400',     iconBg: 'bg-red-100 dark:bg-red-900/60' },
}
</script>

<template>
  <div class="space-y-6">
    <!-- Stat cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div
        v-for="card in statCards"
        :key="card.key"
        class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] p-5 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] cursor-pointer admin-transition group"
        @click="card.action()"
      >
        <div class="flex items-start justify-between mb-4">
          <div :class="['p-2.5 rounded-[var(--radius-sm)]', colorMap[card.color].iconBg]">
            <component :is="card.icon" :class="['w-5 h-5', colorMap[card.color].text]" />
          </div>
          <ArrowRight :class="['w-4 h-4 text-[var(--text-disabled)] group-hover:translate-x-1 admin-transition', colorMap[card.color].text, 'opacity-0 group-hover:opacity-100']" />
        </div>
        <div v-if="loading" class="h-8 w-16 bg-[var(--bg-surface-subtle)] rounded animate-pulse mb-1" />
        <p v-else :class="['text-3xl font-bold mb-0.5', colorMap[card.color].text]">
          {{ getStatValue(card.key).toLocaleString() }}
        </p>
        <p class="text-sm text-[var(--text-muted)]">{{ card.label }}</p>
      </div>
    </div>

    <!-- Breakdown cards -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <!-- Services breakdown -->
      <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] p-5 shadow-[var(--shadow-card)]">
        <div class="flex items-center gap-2 mb-4">
          <TrendingUp class="w-4 h-4 text-[var(--color-primary)]" />
          <h2 class="text-sm font-semibold text-[var(--text-main)]">Phân loại dịch vụ theo trạng thái duyệt</h2>
        </div>
        <div v-if="loading" class="space-y-2">
          <div v-for="i in 3" :key="i" class="h-5 bg-[var(--bg-surface-subtle)] rounded animate-pulse" />
        </div>
        <div v-else class="space-y-3">
          <div v-for="(item, key) in { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Bị từ chối' }" :key="key" class="flex items-center justify-between">
            <span class="text-sm text-[var(--text-muted)]">{{ item }}</span>
            <div class="flex items-center gap-3">
              <div class="w-32 h-1.5 bg-[var(--bg-surface-subtle)] rounded-full overflow-hidden">
                <div
                  class="h-full rounded-full"
                  :style="{
                    width: stats ? `${(stats.services[key as 'pending'|'approved'|'rejected'] / stats.services.total * 100).toFixed(0)}%` : '0%',
                    background: key === 'approved' ? 'var(--color-success)' : key === 'pending' ? 'var(--color-warning)' : 'var(--color-danger)',
                  }"
                />
              </div>
              <span class="text-sm font-semibold text-[var(--text-main)] w-8 text-right">
                {{ stats?.services[key as 'pending'|'approved'|'rejected'] ?? 0 }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Users breakdown -->
      <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] p-5 shadow-[var(--shadow-card)]">
        <div class="flex items-center gap-2 mb-4">
          <Users class="w-4 h-4 text-[var(--color-primary)]" />
          <h2 class="text-sm font-semibold text-[var(--text-main)]">Phân loại người dùng theo vai trò</h2>
        </div>
        <div v-if="loading" class="space-y-2">
          <div v-for="i in 3" :key="i" class="h-5 bg-[var(--bg-surface-subtle)] rounded animate-pulse" />
        </div>
        <div v-else class="space-y-3">
          <div v-for="(label, key) in { customers: 'Khách hàng', providers: 'Nhà cung cấp', admins: 'Quản trị viên' }" :key="key" class="flex items-center justify-between">
            <span class="text-sm text-[var(--text-muted)]">{{ label }}</span>
            <div class="flex items-center gap-3">
              <div class="w-32 h-1.5 bg-[var(--bg-surface-subtle)] rounded-full overflow-hidden">
                <div
                  class="h-full rounded-full"
                  :style="{
                    width: stats ? `${(stats.users[key as 'customers'|'providers'|'admins'] / stats.users.total * 100).toFixed(0)}%` : '0%',
                    background: 'var(--color-primary)',
                  }"
                />
              </div>
              <span class="text-sm font-semibold text-[var(--text-main)] w-8 text-right">
                {{ stats?.users[key as 'customers'|'providers'|'admins'] ?? 0 }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
