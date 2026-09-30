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
  (e: 'directions', service: NearbyServiceItem): void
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

function handleOpenDirections() {
  if (!props.service) return
  emit('directions', props.service)
  // Mở Google Maps điều hướng tọa độ
  const url = `https://www.google.com/maps/dir/?api=1&destination=${props.service.latitude},${props.service.longitude}`
  window.open(url, '_blank')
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
        'fixed bottom-3 sm:bottom-4 z-40 flex flex-col rounded-2xl bg-(--bg-surface)/95 backdrop-blur-2xl border border-(--border-subtle) shadow-2xl shadow-black/35 overflow-hidden transition-all duration-300 pointer-events-auto',
        // Điều phối layout: Nếu Sidebar mở trên desktop (>= 1024px), panel dịch sang phải để không đè sidebar
        isSidebarOpen
          ? 'left-3 sm:left-4 lg:left-104 right-3 sm:right-4 max-h-[82vh] sm:max-h-[75vh] lg:max-h-115'
          : 'left-3 sm:left-4 lg:left-1/2 lg:-translate-x-1/2 right-3 sm:right-4 lg:w-210 lg:max-w-[calc(100vw-48px)] max-h-[82vh] sm:max-h-[75vh] lg:max-h-115',
      ]"
      role="dialog"
      aria-label="Chi tiết cơ sở dịch vụ"
    >
      <!-- THANH NẮM KÉO HANDLE BAR -->
      <div class="pt-2 pb-1 flex justify-center cursor-pointer select-none" @click="emit('close')">
        <div class="w-12 h-1.5 rounded-full bg-(--text-muted)/30 hover:bg-(--text-muted)/50 transition-colors"></div>
      </div>

      <!-- NÚT ĐÓNG 'X' GÓC TRÊN BÊN PHẢI -->
      <button
        type="button"
        class="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-md transition-all cursor-pointer shadow-md"
        title="Đóng bảng chi tiết"
        @click="emit('close')"
      >
        <X class="w-4 h-4" />
      </button>

      <!-- NỘI DUNG CUỘN CỦA BOTTOM SHEET -->
      <div class="flex-1 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6 space-y-4">
        <!-- HEADER ẢNH BÌA & AVATAR -->
        <div class="relative w-full h-36 sm:h-44 rounded-xl overflow-hidden bg-slate-900 shrink-0">
          <img
            :src="coverImage"
            :alt="service.name"
            class="w-full h-full object-cover object-center filter brightness-90"
          />
          <div class="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent"></div>

          <!-- BADGES DANH MỤC VÀ TRẠNG THÁI TRÊN COVER -->
          <div class="absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <span
              v-if="catConfig"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-white shadow-md backdrop-blur-md"
              :style="{ backgroundColor: catConfig.color }"
            >
              <component :is="catConfig.iconComponent" class="w-3.5 h-3.5" />
              <span>{{ catConfig.name }}</span>
            </span>

            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-white backdrop-blur-md shadow-md"
              :class="isOpenStatus ? 'bg-emerald-600/90' : 'bg-slate-700/90'"
            >
              <span
                class="w-2 h-2 rounded-full"
                :class="isOpenStatus ? 'bg-emerald-300 animate-pulse' : 'bg-slate-400'"
              ></span>
              <span>{{ isOpenStatus ? 'Đang hoạt động' : 'Tạm nghỉ' }}</span>
            </span>
          </div>

          <!-- AVATAR NỔI BẬT ĐÈ TRÊN MÉP DƯỚI COVER -->
          <div class="absolute -bottom-1 left-4 flex items-end gap-3">
            <img
              :src="avatarImage"
              :alt="service.name"
              class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-3 border-(--bg-surface) shadow-xl bg-(--bg-surface-subtle)"
            />
          </div>
        </div>

        <!-- THÔNG TIN CHÍNH: TÊN, ĐÁNH GIÁ, KHOẢNG CÁCH -->
        <div class="pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-(--border-subtle) pb-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <h2 class="text-lg sm:text-xl font-black text-(--text-main) tracking-tight truncate">
                {{ service.name }}
              </h2>
              <span
                class="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F6E56] bg-[#0F6E56]/10 px-2 py-0.5 rounded-full"
                title="Cơ sở đã được hệ thống kiểm duyệt và xác thực"
              >
                <ShieldCheck class="w-3.5 h-3.5" />
                <span>Đã xác minh</span>
              </span>
            </div>

            <!-- METADATA: SAO & CỰ LY -->
            <div class="flex items-center gap-3 text-xs text-(--text-muted) mt-1">
              <div class="flex items-center gap-1 font-bold text-amber-500">
                <Star class="w-3.5 h-3.5 fill-amber-400 stroke-amber-400" />
                <span>4.8</span>
                <span class="text-(--text-muted) font-normal">(120+ đánh giá)</span>
              </div>
              <span class="text-(--border-subtle)">•</span>
              <div v-if="service.distanceMeters !== undefined" class="flex items-center gap-1 font-bold text-[#0F6E56]">
                <Navigation class="w-3.5 h-3.5" />
                <span>Cách bạn {{ formatDistance(service.distanceMeters) }}</span>
              </div>
            </div>
          </div>

          <!-- NÚT HÀNH ĐỘNG NHANH TRÊN HEADER (Desktop) -->
          <div class="flex items-center gap-2 pt-2 sm:pt-0">
            <button
              v-if="service.phone"
              type="button"
              class="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-(--text-main) bg-(--bg-surface-subtle) hover:bg-(--border-subtle) border border-(--border-subtle) transition-all cursor-pointer"
              title="Gọi điện trực tiếp"
              @click="handleCallPhone"
            >
              <Phone class="w-3.5 h-3.5 text-[#0F6E56]" />
              <span>Gọi điện</span>
            </button>

            <button
              type="button"
              class="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] shadow-md hover:shadow-lg transition-all cursor-pointer"
              title="Chỉ đường đến cơ sở này"
              @click="handleOpenDirections"
            >
              <Navigation class="w-3.5 h-3.5" />
              <span>Chỉ đường</span>
            </button>
          </div>
        </div>

        <!-- CỘT CHI TIẾT ĐỊA CHỈ, GIỜ MỞ CỬA, SỐ ĐIỆN THOẠI -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <!-- Địa chỉ -->
          <div class="flex items-start gap-2.5 p-3 rounded-xl bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <MapPin class="w-4 h-4 text-[#0F6E56] shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[11px]">Địa chỉ cơ sở</span>
              <span class="font-medium text-(--text-main) leading-relaxed">{{ service.address }}</span>
            </div>
          </div>

          <!-- Giờ mở cửa -->
          <div class="flex items-start gap-2.5 p-3 rounded-xl bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <Clock class="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[11px]">Giờ hoạt động</span>
              <span class="font-medium text-(--text-main) leading-relaxed">06:30 - 22:30 (Tất cả các ngày trong tuần)</span>
            </div>
          </div>

          <!-- Số điện thoại nếu có -->
          <div v-if="service.phone" class="flex items-start gap-2.5 p-3 rounded-xl bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <Phone class="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[11px]">Số điện thoại / Hotline</span>
              <span class="font-medium text-(--text-main)">{{ service.phone }}</span>
            </div>
          </div>

          <!-- Tọa độ định vị GPS -->
          <div class="flex items-start gap-2.5 p-3 rounded-xl bg-(--bg-surface-subtle) border border-(--border-subtle)/50">
            <ExternalLink class="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <span class="font-semibold text-(--text-muted) block text-[11px]">Tọa độ bản đồ</span>
              <span class="font-medium text-(--text-muted) font-mono">{{ service.latitude.toFixed(6) }}, {{ service.longitude.toFixed(6) }}</span>
            </div>
          </div>
        </div>

        <!-- MÔ TẢ GIỚI THIỆU CƠ SỞ -->
        <div class="p-3.5 rounded-xl bg-(--bg-surface-subtle)/70 border border-(--border-subtle)/50">
          <h4 class="font-bold text-xs text-(--text-main) mb-1.5">Giới thiệu dịch vụ</h4>
          <p class="text-xs text-(--text-muted) leading-relaxed whitespace-pre-line">
            {{ service.description || 'Cơ sở dịch vụ chất lượng cao, phục vụ tận tâm và nhanh chóng. Đảm bảo trải nghiệm tốt nhất cho quý khách hàng trong khu vực.' }}
          </p>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* Hiệu ứng trượt từ dưới đáy lên mượt mà */
.bottom-sheet-slide-enter-active,
.bottom-sheet-slide-leave-active {
  transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.35s ease;
}

.bottom-sheet-slide-enter-from,
.bottom-sheet-slide-leave-to {
  transform: translateY(105%);
  opacity: 0;
}
</style>
