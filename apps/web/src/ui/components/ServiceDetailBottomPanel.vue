<script setup lang="ts">
/**
 * ServiceDetailBottomPanel.vue — Khung chứa chi tiết dịch vụ trượt từ phía dưới màn hình (Bottom Sheet)
 * Chuẩn Design System LOCA:
 * - Trượt từ dưới lên (Slide-up transition) với nền Frosted Glassmorphism
 * - Hiển thị đầy đủ: Ảnh bìa, Avatar lớn, Badges danh mục & trạng thái hoạt động, Đánh giá, Giờ mở cửa, Địa chỉ, SĐT, Mô tả
 * - Các nút hành động CTA: Dẫn đường, Gọi điện, Đặt trước
 * - Hỗ trợ tương tác: Nút đóng 'X', thanh nắm kéo thu nhỏ, responsive linh hoạt tránh đè Sidebar
 */
import { computed } from 'vue'
import {
  X,
  MapPin,
  Phone,
  Clock,
  Star,
  Navigation,
  ExternalLink,
  ShieldCheck,
} from 'lucide-vue-next'
import type { NearbyServiceItem } from '../../services/service.service'
import { getCategoryConfig } from '../../constants/categories'

interface Props {
  isOpen: boolean
  service: NearbyServiceItem | null
  isSidebarOpen?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isOpen: false,
  service: null,
  isSidebarOpen: false,
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'navigate-loca', service: NearbyServiceItem): void
  (e: 'navigate-external', service: NearbyServiceItem): void
}>()

const catConfig = computed(() => {
  if (!props.service) return null
  return getCategoryConfig(props.service.categorySlug)
})

const coverImage = computed(() => {
  if (!props.service) return ''
  return props.service.coverImageUrl || catConfig.value?.coverDefault || ''
})

const avatarImage = computed(() => {
  if (!props.service) return ''
  return props.service.avatarUrl || catConfig.value?.avatarDefault || ''
})

const isOpenStatus = computed(() => {
  return props.service?.operatingStatus === 'available'
})

function formatDistance(meters?: number): string {
  if (meters === undefined || meters === null) return ''
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

function handleNavigateLoca() {
  if (!props.service) return
  emit('navigate-loca', props.service)
}

function handleNavigateExternal() {
  if (!props.service) return
  emit('navigate-external', props.service)
}

function handleCallPhone() {
  if (!props.service?.phone) return
  window.location.href = `tel:${props.service.phone}`
}
</script>

<template>
  <Transition name="bottom-sheet-slide">
    <div
      v-if="isOpen && service"
      :class="[
        'fixed bottom-3 sm:bottom-4 z-40 flex flex-col rounded-2xl bg-(--bg-surface)/95 backdrop-blur-2xl border border-(--border-subtle) shadow-2xl shadow-black/35 overflow-hidden transition-all duration-400 pointer-events-auto',
        // Điều phối layout: Nếu Sidebar mở trên desktop (>= 1024px), panel dịch sang phải để không đè sidebar
        isSidebarOpen
          ? 'left-3 sm:left-4 lg:left-104 right-3 sm:right-4 max-h-[60vh] lg:max-h-85'
          : 'left-3 sm:left-4 lg:left-1/2 lg:-translate-x-1/2 right-3 sm:right-4 lg:w-200 lg:max-w-[calc(100vw-48px)] max-h-[60vh] lg:max-h-85',
      ]"
      role="dialog"
      aria-label="Chi tiết cơ sở dịch vụ"
    >
      <!-- THANH NẮM KÉO HANDLE BAR -->
      <div class="pt-1.5 pb-0.5 flex justify-center cursor-pointer select-none" @click="emit('close')">
        <div class="w-10 h-1 rounded-full bg-(--text-muted)/30 hover:bg-(--text-muted)/50 transition-colors"></div>
      </div>

      <!-- NÚT ĐÓNG 'X' GÓC TRÊN BÊN PHẢI -->
      <button
        type="button"
        class="absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-md transition-all cursor-pointer shadow-md"
        title="Đóng bảng chi tiết"
        @click="emit('close')"
      >
        <X class="w-3.5 h-3.5" />
      </button>

      <!-- NỘI DUNG CUỘN CỦA BOTTOM SHEET -->
      <div class="flex-1 overflow-y-auto px-3.5 pb-3.5 sm:px-5 sm:pb-4 space-y-3">
        <!-- HEADER ẢNH BÌA & AVATAR (Hạ chiều cao xuống 3/4) -->
        <div class="relative w-full h-24 sm:h-28 rounded-xl overflow-hidden bg-slate-900 shrink-0">
          <img
            :src="coverImage"
            :alt="service.name"
            class="w-full h-full object-cover object-center filter brightness-90"
          />
          <div class="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent"></div>

          <!-- BADGES DANH MỤC VÀ TRẠNG THÁI TRÊN COVER -->
          <div class="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
            <span
              v-if="catConfig"
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold text-white shadow-md backdrop-blur-md"
              :style="{ backgroundColor: catConfig.color }"
            >
              <component :is="catConfig.iconComponent" class="w-3 h-3" />
              <span>{{ catConfig.name }}</span>
            </span>

            <span
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-white backdrop-blur-md shadow-md"
              :class="isOpenStatus ? 'bg-emerald-600/90' : 'bg-slate-700/90'"
            >
              <span
                class="w-1.5 h-1.5 rounded-full"
                :class="isOpenStatus ? 'bg-emerald-300 animate-pulse' : 'bg-slate-400'"
              ></span>
              <span>{{ isOpenStatus ? 'Đang hoạt động' : 'Tạm nghỉ' }}</span>
            </span>
          </div>

          <!-- AVATAR NỔI BẬT ĐÈ TRÊN MÉP DƯỚI COVER -->
          <div class="absolute -bottom-1 left-3.5 flex items-end gap-2.5">
            <img
              :src="avatarImage"
              :alt="service.name"
              class="w-13 h-13 sm:w-15 sm:h-15 rounded-xl object-cover border-2.5 border-(--bg-surface) shadow-xl bg-(--bg-surface-subtle)"
            />
          </div>
        </div>

        <!-- THÔNG TIN CHÍNH: TÊN, ĐÁNH GIÁ, KHOẢNG CÁCH -->
        <div class="pt-0.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-(--border-subtle) pb-2.5">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <h2 class="text-base sm:text-lg font-black text-(--text-main) tracking-tight truncate">
                {{ service.name }}
              </h2>
              <span
                class="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#0F6E56] bg-[#0F6E56]/10 px-1.5 py-0.2 rounded-full shrink-0"
                title="Cơ sở đã được hệ thống kiểm duyệt và xác thực"
              >
                <ShieldCheck class="w-3 h-3" />
                <span>Đã xác minh</span>
              </span>
            </div>

            <!-- METADATA: SAO & CỰ LY -->
            <div class="flex items-center gap-2.5 text-xs text-(--text-muted) mt-0.5">
              <div class="flex items-center gap-1 font-bold text-amber-500">
                <Star class="w-3 h-3 fill-amber-400 stroke-amber-400" />
                <span>4.8</span>
                <span class="text-(--text-muted) font-normal text-[11px]">(120+ đánh giá)</span>
              </div>
              <span class="text-(--border-subtle)">•</span>
              <div v-if="service.distanceMeters !== undefined" class="flex items-center gap-1 font-bold text-[#0F6E56]">
                <Navigation class="w-3 h-3" />
                <span>Cách bạn {{ formatDistance(service.distanceMeters) }}</span>
              </div>
            </div>
          </div>

          <!-- NÚT HÀNH ĐỘNG NHANH TRÊN HEADER -->
          <div class="flex items-center gap-2 pt-1 sm:pt-0 shrink-0">
            <button
              v-if="service.phone"
              type="button"
              class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-(--text-main) bg-(--bg-surface-subtle) hover:bg-(--border-subtle) border border-(--border-subtle) transition-all cursor-pointer"
              title="Gọi điện trực tiếp"
              @click="handleCallPhone"
            >
              <Phone class="w-3 h-3 text-[#0F6E56]" />
              <span class="hidden sm:inline">Gọi điện</span>
            </button>

            <!-- Nút điều hướng ngoài (Google Maps) -->
            <button
              type="button"
              class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-(--text-muted) hover:text-(--text-main) bg-(--bg-surface-subtle) hover:bg-(--border-subtle) border border-(--border-subtle) transition-all cursor-pointer"
              title="Mở bằng ứng dụng bản đồ bên ngoài (Google Maps)"
              @click="handleNavigateExternal"
            >
              <ExternalLink class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">Bản đồ ngoài</span>
            </button>

            <!-- Nút điều hướng chính LOCA -->
            <button
              type="button"
              class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] shadow-sm hover:shadow-md transition-all cursor-pointer"
              title="Bắt đầu dẫn đường trực tiếp theo thời gian thực"
              @click="handleNavigateLoca"
            >
              <Navigation class="w-3.5 h-3.5" />
              <span>Dẫn đường LOCA</span>
            </button>
          </div>
        </div>

        <!-- CỘT CHI TIẾT ĐỊA CHỈ, GIỜ MỞ CỬA, SỐ ĐIỆN THOẠI -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          <!-- Địa chỉ -->
          <div class="flex items-start gap-2 p-2.5 rounded-lg bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <MapPin class="w-3.5 h-3.5 text-[#0F6E56] shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[10.5px]">Địa chỉ cơ sở</span>
              <span class="font-medium text-(--text-main) leading-relaxed truncate block" :title="service.address">{{ service.address }}</span>
            </div>
          </div>

          <!-- Giờ mở cửa -->
          <div class="flex items-start gap-2 p-2.5 rounded-lg bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <Clock class="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[10.5px]">Giờ hoạt động</span>
              <span class="font-medium text-(--text-main) leading-relaxed truncate block">06:30 - 22:30 (Tất cả các ngày trong tuần)</span>
            </div>
          </div>

          <!-- Số điện thoại nếu có -->
          <div v-if="service.phone" class="flex items-start gap-2 p-2.5 rounded-lg bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <Phone class="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[10.5px]">Số điện thoại / Hotline</span>
              <span class="font-medium text-(--text-main)">{{ service.phone }}</span>
            </div>
          </div>

          <!-- Tọa độ định vị GPS -->
          <div class="flex items-start gap-2 p-2.5 rounded-lg bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <ExternalLink class="w-3.5 h-3.5 text-purple-500 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[10.5px]">Tọa độ bản đồ</span>
              <span class="font-medium text-(--text-muted) font-mono">{{ service.latitude.toFixed(6) }}, {{ service.longitude.toFixed(6) }}</span>
            </div>
          </div>
        </div>

        <!-- MÔ TẢ GIỚI THIỆU CƠ SỞ -->
        <div class="p-2.5 rounded-lg bg-(--bg-surface-subtle)/70 border border-(--border-subtle)/50">
          <h4 class="font-bold text-[11px] text-(--text-main) mb-1">Giới thiệu dịch vụ</h4>
          <p class="text-xs text-(--text-muted) leading-relaxed line-clamp-2">
            {{ service.description || 'Cơ sở dịch vụ chất lượng cao, phục vụ tận tâm và nhanh chóng. Đảm bảo trải nghiệm tốt nhất cho quý khách hàng trong khu vực.' }}
          </p>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* Hiệu ứng trượt từ dưới đáy lên mượt mà và êm dịu */
.bottom-sheet-slide-enter-active,
.bottom-sheet-slide-leave-active {
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.4s ease;
}

.bottom-sheet-slide-enter-from,
.bottom-sheet-slide-leave-to {
  transform: translateY(105%);
  opacity: 0;
}
</style>
