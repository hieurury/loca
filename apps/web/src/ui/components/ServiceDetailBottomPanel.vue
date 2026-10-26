<script setup lang="ts">
import ConnectionFacts from './ConnectionFacts.vue'
// Service details: left panel on desktop, bottom sheet on small screens.
import { computed, ref, watch, nextTick } from 'vue'
import {
  X,
  MapPin,
  Phone,
  Navigation,
  ExternalLink,
  Car,
} from 'lucide-vue-next'
import type { NearbyServiceItem } from '../../services/service.service'
import OwnerServiceControls from './OwnerServiceControls.vue'
import { useAuthStore } from '../../store/auth'
import { useLiveAddress } from '../../utils/live-address'
import { getCategoryConfig } from '../../constants/categories'

interface Props {
  isOpen: boolean
  service: NearbyServiceItem | null
  isSidebarOpen?: boolean
  bookingEnabled?: boolean
  bookingAvailable?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isOpen: false,
  service: null,
  isSidebarOpen: false,
  bookingEnabled: false,
  bookingAvailable: false,
})

const contactWebsite = computed(() => {
  try {
    const url = new URL(props.service?.website || '')
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch { return null }
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'updated', service: NearbyServiceItem): void
  (e: 'request-service', service: NearbyServiceItem): void
  (e: 'navigate-loca', service: NearbyServiceItem): void
  (e: 'navigate-external', service: NearbyServiceItem): void
}>()

const auth=useAuthStore()
const isOwner=computed(()=>!!auth.user?.id && (props.service?.ownerId===auth.user.id || auth.user.services?.some(s=>s.id===props.service?.id)))
const mobile=computed(()=>props.service?.locationType==='mobile'||props.service?.isLiveLocation===true)
const liveAddress=useLiveAddress(()=>({id:props.service?.id||'',point:props.service&&Number.isFinite(props.service.latitude)&&Number.isFinite(props.service.longitude)&&props.service.isLiveLocation ? [props.service.longitude,props.service.latitude] : null,enabled:props.isOpen&&mobile.value}))
const currentAddress=computed(()=>mobile.value ? liveAddress.address.value || liveAddress.message.value || (liveAddress.loading.value?'Đang cập nhật địa chỉ…':'Chưa xác định vị trí hiện tại') : props.service?.address || 'Chưa cập nhật địa chỉ')
const catConfig = computed(() => {
  if (!props.service) return null
  return getCategoryConfig(props.service.categorySlug)
})

const coverImage = computed(() => {
  if (!props.service) return ''
  return props.service.coverImageUrl || (props.service as any).backgroundUrl || catConfig.value?.coverDefault || ''
})

const avatarImage = computed(() => {
  if (!props.service) return ''
  return props.service.avatarUrl || catConfig.value?.avatarDefault || ''
})

const isOpenStatus = computed(() => {
  return props.service?.isActive !== false && props.service?.operatingStatus?.toLowerCase() === 'available'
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

const content = ref<HTMLElement | null>(null)
watch(() => [props.isOpen, props.service?.id], async () => {
  await nextTick()
  if (props.isOpen && content.value) content.value.scrollTop = 0
})
function requestVehicle() {
  if (!isOwner.value && props.service && props.bookingEnabled && props.bookingAvailable) emit('request-service', props.service)
}
</script>

<template>
  <Transition name="service-detail">
    <aside v-if="isOpen && service" class="service-detail" :class="{'is-owner-detail':isOwner}" aria-label="Chi tiết dịch vụ" @keydown.esc="emit('close')">
      <header class="panel-heading">
        <span class="detail-heading-label"><component :is="isOwner ? Car : MapPin" :size="18" />{{isOwner?'Quản lý dịch vụ':'Thông tin dịch vụ'}}</span>
        <button type="button" class="icon-button" aria-label="Đóng chi tiết dịch vụ" @click="emit('close')"><X :size="20" /></button>
      </header>
      <div ref="content" class="panel-content">
        <div class="hero">
          <img v-if="coverImage" :src="coverImage" alt="" class="cover" />
          <div v-else class="cover cover-empty" aria-hidden="true"><MapPin :size="40" /></div>
          <div class="identity">
            <img v-if="avatarImage" :src="avatarImage" :alt="`Ảnh ${service.name}`" class="avatar" />
            <p class="category">{{ catConfig?.name || service.categoryName }}</p>
            <h2>{{ service.name }}</h2>
          </div>
          <div v-if="!isOwner" class="metadata"><span class="status" :class="{ available: isOpenStatus }">{{ isOwner ? (service.isActive === false ? 'Đã tắt hoạt động' : service.operatingStatus?.toUpperCase() === 'BUSY' ? 'Đang bận' : 'Đã bật hoạt động') : isOpenStatus ? 'Đang hoạt động' : 'Hiện không sẵn sàng' }}</span><span v-if="!isOwner && service.distanceMeters != null">Cách bạn {{ formatDistance(service.distanceMeters) }}</span></div>
        </div>
        <OwnerServiceControls v-if="isOwner" :service="service" @updated="emit('updated',$event)" />
        <div v-if="!isOwner" class="actions">
          <button type="button" @click="handleNavigateLoca"><Navigation :size="18" />Chỉ đường</button>
          <a v-if="service.phone" :href="`tel:${service.phone}`" class="action"><Phone :size="18" />Gọi điện</a>
          <a v-if="contactWebsite" :href="contactWebsite" target="_blank" rel="noopener noreferrer" class="action"><ExternalLink :size="18" />Trang liên hệ</a>
        </div>
        <div v-if="!isOwner && bookingEnabled" class="booking-action">
          <button type="button" class="primary" :disabled="!bookingAvailable" @click="requestVehicle"><Car :size="18" />{{ bookingAvailable ? 'Đặt phương tiện' : 'Hiện chưa nhận khách' }}</button>
        </div>
        <dl class="details">
          <div><MapPin :size="18" /><div><dt>{{mobile?'Vị trí hiện tại':'Địa chỉ'}}</dt><dd>{{currentAddress}}</dd><small v-if="mobile&&liveAddress.loading.value" role="status">Đang cập nhật từ bản đồ…</small></div></div>
          <div v-if="service.phone && !isOwner"><Phone :size="18" /><div><dt>Liên hệ</dt><dd><a :href="`tel:${service.phone}`">{{ service.phone }}</a></dd></div></div>
        </dl>
        <ConnectionFacts :details="service.connectionDetails" />
        <section v-if="service.description" class="description"><h3>Giới thiệu</h3><p>{{ service.description }}</p></section>
        <button v-if="!isOwner" type="button" class="external" @click="handleNavigateExternal"><ExternalLink :size="16" />Mở trong bản đồ ngoài</button>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.service-detail { position: fixed; left: 16px; top: 144px; bottom: 24px; width: 384px; z-index: 40; display: flex; flex-direction: column; background: var(--bg-surface); color: var(--text-main); border-radius: var(--radius-md); box-shadow: var(--shadow-card); overflow: hidden; }
.panel-heading { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--border-subtle); font-size: 14px; font-weight: 600; }
button,.action { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 12px; border-radius: var(--radius-sm); background: var(--bg-surface-subtle); color: var(--text-main); font-size: 14px; font-weight: 600; cursor: pointer; }
button:hover,.action:hover { background: var(--border-subtle); }
button:focus-visible,a:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
button:disabled { opacity: .5; cursor: not-allowed; }
.icon-button { padding: 8px; min-height: 40px; background: transparent; }
.panel-content { overflow-y: auto; padding: 0 16px 24px; flex: 1; min-height: 0; }
.hero { margin: 0 -16px; text-align: center; }
.cover { display: block; width: 100%; height: 192px; object-fit: cover; }
.cover-empty { display: grid; place-items: center; background: var(--bg-surface-subtle); color: var(--text-muted); }
.identity { position: relative; display: flex; align-items: center; flex-direction: column; gap: 8px; padding: 0 16px; margin-top: -40px; }
.avatar { width: 80px; height: 80px; flex-shrink: 0; object-fit: cover; border-radius: var(--radius-full); border: 4px solid var(--bg-surface); box-shadow: var(--shadow-card); }
h2 { font-size: 18px; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
.category,dt { font-size: 12px; color: var(--text-muted); }
.metadata { display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 12px; padding: 12px 16px 0; font-size: 12px; color: var(--text-muted); }
.status { font-weight: 600; }.available { color: var(--color-primary); }
.actions { display: flex; gap: 8px; margin: 24px 0 12px; }.actions>* { flex: 1; }
.booking-action { margin-bottom: 16px; }.booking-action button { width: 100%; }
.primary { background: var(--color-primary); color: white; }.primary:hover { background: var(--color-primary-hover); }
.details>div { display: flex; align-items: flex-start; gap: 12px; padding: 16px 0; border-bottom: 1px solid var(--border-subtle); }.details svg { flex-shrink: 0; color: var(--text-muted); margin-top: 4px; }
dd,.description p { font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }dd { margin-top: 4px; }
h3 { font-size: 15px; font-weight: 600; }.description { padding-top: 24px; }.description p { margin-top: 8px; white-space: pre-line; }
.external { margin-top: 24px; width: 100%; font-weight: 400; background: transparent; }
.service-detail-enter-active,.service-detail-leave-active { transition: transform .2s ease,opacity .2s ease; }.service-detail-enter-from,.service-detail-leave-to { transform: translateX(-24px); opacity: 0; }
@media(max-width:767px) { .service-detail { top: auto; left: 12px; right: 12px; bottom: 16px; width: auto; max-height: 65dvh; }.service-detail-enter-from,.service-detail-leave-to { transform: translateY(24px); } }
@media(prefers-reduced-motion:reduce) { .service-detail-enter-active,.service-detail-leave-active { transition: none; } }
</style>
