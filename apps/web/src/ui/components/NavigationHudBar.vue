<script setup lang="ts">
/** Solid map dock: destination, route summary, then navigation actions. */
import { computed } from 'vue'
import {useLiveAddress} from '../../utils/live-address'
import {
  X,
  Motorbike,
  Car,
  Radio,
  MapPin,
  CheckCircle2,
  Loader2,
  ExternalLink,
  RefreshCw,
} from 'lucide-vue-next'
import type { NavigationSessionState } from '../../services/navigation.service'
import type { NearbyServiceItem } from '../../services/service.service'
import { getCategoryConfig } from '../../constants/categories'

interface Props {
  session: NavigationSessionState
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'stop'): void
  (e: 'retry'): void
  (e: 'switch-vehicle', vehicle: 'bike' | 'car'): void
  (e: 'navigate-external', service: NearbyServiceItem): void
}>()

const isFixedStop = computed(() => Boolean(props.session.service?.navigationStop))

const isTourismTarget = computed(() => props.session.service?.categorySlug === 'tourism')

const isMobileService = computed(() => {
  if (isFixedStop.value || isTourismTarget.value) return false
  return props.session.service?.locationType === 'mobile' || props.session.service?.isLiveLocation === true
})

const liveAddress=useLiveAddress(()=>({id:props.session.service?.id || '',point:props.session.service?.isLiveLocation && Number.isFinite(props.session.service.longitude) && Number.isFinite(props.session.service.latitude) ? [props.session.service.longitude,props.session.service.latitude] : null,enabled:props.session.isActive && isMobileService.value}));
const displayAddress=computed(()=>isMobileService.value ? liveAddress.address.value || liveAddress.message.value || (liveAddress.loading.value?'Đang cập nhật địa chỉ…':'Vị trí hiện tại trên bản đồ') : props.session.service?.address || '');
const catConfig = computed(() => {
  if (!props.session.service || isTourismTarget.value) return null
  return getCategoryConfig(props.session.service.categorySlug)
})
const categoryBadgeLabel = computed(() => {
  if (!props.session.service) return ''
  if (isTourismTarget.value) return props.session.service.categoryName || 'Địa điểm du lịch'
  return catConfig.value?.shortName || ''
})

function handleStop() {
  emit('stop')
}

function handleSwitch(vehicle: 'bike' | 'car') {
  if (!props.session.isLoading && vehicle !== props.session.vehicle) emit('switch-vehicle', vehicle)
}

function handleExternal() {
  if (props.session.service) {
    emit('navigate-external', props.session.service)
  }
}
</script>

<template>
  <Transition name="bottom-hud-slide">
    <div v-if="session.isActive" class="map-navigation-hud">
      <section class="navigation-panel" role="region" aria-label="Bảng điều hướng hành trình" :aria-busy="session.isLoading">
        <header class="navigation-destination">
          <component :is="catConfig?.iconComponent || MapPin" :size="24" class="destination-icon" aria-hidden="true"/>
          <div class="destination-copy">
            <div class="destination-title"><h2>{{session.service?.name || 'Điểm dịch vụ'}}</h2><span v-if="categoryBadgeLabel" class="destination-category">{{categoryBadgeLabel}}</span></div>
            <p v-if="displayAddress" class="destination-address" :title="displayAddress">{{displayAddress}}</p>
          </div>
        </header>

        <div class="navigation-summary">
          <p v-if="session.isLoading" class="navigation-loading" role="status"><Loader2 :size="20" aria-hidden="true"/>Đang tính đường đi…</p>
          <div v-else-if="session.errorMessage" class="navigation-error-row" role="alert">
            <p class="navigation-error">{{session.errorMessage}}</p>
            <button type="button" class="navigation-retry" @click="emit('retry')"><RefreshCw :size="15" aria-hidden="true"/>Thử lại</button>
          </div>
          <div v-else-if="session.vehicleLeg" class="route-legs" aria-label="Thông tin từng chặng điều hướng">
            <div class="route-leg-card is-user-leg">
              <div class="route-leg-head">
                <span class="route-leg-dot" aria-hidden="true"/>
                <strong class="route-leg-label">{{ session.legs?.[0]?.label || 'Bạn đến trạm' }}</strong>
              </div>
              <dl class="route-metrics route-metrics-compact">
                <div><dt>Thời gian dự kiến</dt><dd class="route-duration">{{session.durationText || 'Chưa có ước tính'}}</dd></div>
                <div><dt>Quãng đường</dt><dd>{{session.distanceText || 'Chưa có ước tính'}}</dd></div>
              </dl>
            </div>
            <div class="route-leg-card is-vehicle-leg">
              <div class="route-leg-head">
                <span class="route-leg-dot" aria-hidden="true"/>
                <strong class="route-leg-label">{{ session.vehicleLeg.label || 'Xe đến trạm' }}</strong>
              </div>
              <dl class="route-metrics route-metrics-compact">
                <div><dt>Thời gian dự kiến</dt><dd class="route-duration">{{session.vehicleLeg.durationText || 'Chưa có ước tính'}}</dd></div>
                <div><dt>Quãng đường</dt><dd>{{session.vehicleLeg.distanceText || 'Chưa có ước tính'}}</dd></div>
              </dl>
            </div>
          </div>
          <dl v-else class="route-metrics">
            <div><dt>Thời gian dự kiến</dt><dd class="route-duration">{{session.durationText || 'Chưa có ước tính'}}</dd></div>
            <div><dt>Quãng đường</dt><dd>{{session.distanceText || 'Chưa có ước tính'}}</dd></div>
          </dl>
          <p v-if="!session.isLoading && !session.errorMessage && session.isNearApproach" class="navigation-notice" role="status"><CheckCircle2 :size="18" aria-hidden="true"/><span>{{Number.isFinite(session.distanceMeters) && session.distanceMeters<=100 ? `Còn ${Math.max(0,Math.round(session.distanceMeters))} m đến điểm đến` : 'Bạn đang ở gần điểm đến'}}</span></p>
          <p v-else-if="!session.isLoading && !session.errorMessage && (isMobileService || session.vehicleLeg)" class="navigation-mobile"><Radio :size="16" aria-hidden="true"/>{{ session.vehicleLeg ? 'Vị trí xe cập nhật theo thời gian thực tới trạm.' : 'Đường đi cập nhật theo vị trí dịch vụ lưu động.' }}</p>
        </div>

        <footer class="navigation-footer">
          <div class="navigation-vehicles" role="group" aria-label="Phương tiện chỉ đường">
            <button type="button" :aria-pressed="session.vehicle==='bike'" :disabled="session.isLoading" @click="handleSwitch('bike')"><Motorbike :size="18" aria-hidden="true"/>Xe máy</button>
            <button type="button" :aria-pressed="session.vehicle==='car'" :disabled="session.isLoading" @click="handleSwitch('car')"><Car :size="18" aria-hidden="true"/>Ô tô</button>
          </div>
          <button type="button" class="navigation-external" :disabled="!session.service" @click="handleExternal"><ExternalLink :size="18" aria-hidden="true"/>Bản đồ ngoài</button>
          <button type="button" class="navigation-stop" aria-label="Dừng chỉ đường" @click="handleStop"><X :size="18" aria-hidden="true"/>Dừng</button>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.map-navigation-hud{position:fixed;z-index:40;left:0;right:0;bottom:max(16px,env(safe-area-inset-bottom));display:flex;justify-content:center;padding:0 16px;pointer-events:none}
.navigation-panel{width:100%;max-width:620px;pointer-events:auto;overflow:hidden;border-radius:12px;background:var(--bg-surface);color:var(--text-main);box-shadow:0 6px 24px rgb(0 0 0 / 16%);backdrop-filter:none;-webkit-backdrop-filter:none}
.navigation-destination{display:flex;align-items:flex-start;gap:12px;padding:16px 20px 14px}
.destination-icon{flex:none;color:var(--color-primary-ink,var(--color-primary));margin-top:2px}
.destination-copy{min-width:0;flex:1}.destination-title{display:flex;align-items:baseline;gap:8px 12px;flex-wrap:wrap}.destination-title h2{font-size:18px;font-weight:700;line-height:1.4;margin:0;overflow-wrap:anywhere}.destination-category{font-size:12px;line-height:1.5;color:var(--text-muted)}
.destination-address{font-size:13px;line-height:1.6;margin:4px 0 0;color:var(--text-muted);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.navigation-summary{padding:0 20px 16px}.route-metrics{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:0;padding-top:14px;border-top:1px solid var(--border-subtle)}.route-metrics>div{min-width:0}.route-metrics dt{font-size:13px;line-height:1.5;color:var(--text-muted);margin-bottom:4px}.route-metrics dd{font-size:24px;font-weight:700;line-height:1.25;margin:0;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.route-metrics .route-duration{font-size:28px;color:var(--color-primary-ink,var(--color-primary))}
.route-legs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding-top:12px;border-top:1px solid var(--border-subtle)}
.route-leg-card{padding:10px 12px;border-radius:10px;background:var(--bg-surface-subtle);border-left:4px solid #087D78;min-width:0}
.route-leg-card.is-user-leg{border-left-color:#B44D40}
.route-leg-card.is-vehicle-leg{border-left-color:#087D78}
.route-leg-head{display:flex;align-items:center;gap:6px;margin-bottom:6px;min-width:0}
.route-leg-dot{width:8px;height:8px;border-radius:999px;flex:none;background:#087D78}
.route-leg-card.is-user-leg .route-leg-dot{background:#B44D40}
.route-leg-label{font-size:12.5px;font-weight:700;line-height:1.35;color:var(--text-main);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.route-metrics-compact{padding-top:0;border-top:0;gap:10px}
.route-metrics-compact dt{font-size:11.5px;margin-bottom:2px}
.route-metrics-compact dd,.route-metrics-compact .route-duration{font-size:16px}
.navigation-loading{display:flex;align-items:center;gap:10px;min-height:64px;margin:0;font-size:14px}.navigation-loading svg{color:var(--color-primary-ink,var(--color-primary));animation:route-spin 1s linear infinite}.navigation-error-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:12px;flex-wrap:wrap}.navigation-error{font-size:14px;line-height:1.6;margin:0;color:var(--color-danger);flex:1;min-width:0}.navigation-retry{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:7px 12px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-surface-subtle);color:var(--text-main);font:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap}.navigation-retry:hover{background:var(--border-subtle)}
.navigation-notice,.navigation-mobile{display:flex;align-items:flex-start;gap:8px;font-size:13px;line-height:1.5;margin:12px 0 0}.navigation-notice{padding:10px 12px;border-radius:8px;background:var(--color-primary-subtle,var(--bg-surface-subtle));color:var(--text-main)}.navigation-notice svg,.navigation-mobile svg{flex:none;margin-top:1px}.navigation-mobile{color:var(--text-muted)}
.navigation-footer{display:flex;align-items:center;gap:10px;padding:12px 20px;border-top:1px solid var(--border-subtle);background:var(--bg-surface)}
.navigation-footer button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:10px 12px;border:0;border-radius:8px;background:var(--bg-surface-subtle);color:var(--text-main);font:inherit;font-size:13px;font-weight:600;line-height:1.4;white-space:nowrap;cursor:pointer}
.navigation-footer button:hover:not(:disabled){background:var(--border-subtle)}.navigation-footer button:focus-visible{outline:2px solid var(--color-primary-ink,var(--color-primary));outline-offset:3px}.navigation-footer button:disabled{opacity:.5;cursor:not-allowed}
.navigation-vehicles{display:flex;gap:4px;padding:3px;border-radius:10px;background:var(--bg-surface-subtle)}.navigation-vehicles button{background:var(--bg-surface-subtle)}.navigation-vehicles button[aria-pressed=true],.navigation-vehicles button[aria-pressed=true]:hover{background:var(--color-primary);color:var(--text-on-primary,#fff)}
.navigation-external{margin-left:auto}.navigation-footer .navigation-stop{color:var(--color-danger)}
.bottom-hud-slide-enter-active,.bottom-hud-slide-leave-active{transition:transform .2s cubic-bezier(.16,1,.3,1)}.bottom-hud-slide-enter-from,.bottom-hud-slide-leave-to{transform:translateY(24px)}
@keyframes route-spin{to{transform:rotate(360deg)}}
@media(max-width:540px){.map-navigation-hud{padding:0 12px;bottom:max(12px,env(safe-area-inset-bottom))}.navigation-destination{padding:14px 16px 12px;gap:10px}.destination-title h2{font-size:17px}.destination-category{font-size:12px}.navigation-summary{padding:0 16px 14px}.route-metrics{gap:12px;padding-top:12px}.route-legs{grid-template-columns:1fr;gap:8px}.route-metrics dd,.route-metrics .route-duration{font-size:24px}.route-metrics-compact dd,.route-metrics-compact .route-duration{font-size:16px}.navigation-footer{padding:10px 16px;display:grid;grid-template-columns:1fr 1fr;gap:8px}.navigation-vehicles{grid-column:1/-1}.navigation-vehicles button{flex:1}.navigation-external{margin-left:0}.navigation-footer button{font-size:14px}.navigation-footer .navigation-stop{justify-content:center}}
@media(prefers-reduced-motion:reduce){.bottom-hud-slide-enter-active,.bottom-hud-slide-leave-active{transition:none}.navigation-loading svg{animation:none}}
</style>
