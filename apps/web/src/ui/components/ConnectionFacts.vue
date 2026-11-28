<script setup lang="ts">
import RouteStopDetails from './connection/RouteStopDetails.vue'
import ServiceRouteMap from './connection/ServiceRouteMap.vue'
import { computed, ref } from 'vue'
import { UtensilsCrossed } from 'lucide-vue-next'
import { API_BASE_URL } from '../../services/api'
import { stopsForPoints } from '../../utils/service-route-stops'
const props = defineProps<{ details?: Record<string, any> | null; hideSummary?: boolean; hideRouteMap?: boolean; hideMenu?: boolean }>()
const emit = defineEmits<{ (e: 'select-stop', waypointIndex: number): void }>()
const failedImages = ref<Record<string,boolean>>({})
const languageNames:Record<string,string>={vi:'Tiếng Việt',en:'English',zh:'中文',ko:'한국어',ja:'日本語',fr:'Français',ru:'Русский',th:'ไทย',de:'Deutsch',es:'Español'}
const dayNames=['Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy','Chủ nhật']
const vehicleNames:Record<string,string>={motorbike:'Xe máy',car:'Ô tô',taxi:'Taxi',van:'Xe nhiều chỗ',bicycle:'Xe đạp',bus:'Xe buýt / Xe khách',electric:'Xe điện',cyclo:'Xích lô',boat:'Tàu / Thuyền',truck:'Xe tải',other:'Khác'}
const menu = computed(()=>props.details?.group==='food' && props.details?.schemaVersion===2 && Array.isArray(props.details.menu)?props.details.menu:[])
function imageUrl(value:unknown){
  if(typeof value!=='string'||!(/^https?:\/\//i.test(value)||/^\/uploads\//.test(value)))return null
  try{return new URL(value,API_BASE_URL).href}catch{return null}
}
function formatScheduleHours(d: Record<string, any>): string {
  if (d.schedule) {
    const opens = String(d.schedule.opensAt || '').trim()
    const closes = String(d.schedule.closesAt || '').trim()
    if ((!opens && !closes) || (opens === '00:00' && closes === '23:59')) {
      return 'Cả ngày (24h)'
    }
    return `${opens}–${closes}${closes < opens ? ' (qua ngày hôm sau)' : ''}`
  }
  if (d.hours) return String(d.hours)
  return d.schemaVersion === 2 ? 'Cả ngày (24h)' : ''
}

const rows = computed(() => {
  const d = props.details
  if (!d || ![1,2].includes(d.schemaVersion) || !['food','transport','generic'].includes(d.group)) return []
  const values: [string, unknown][] = [
    ['Cách kết nối', 'Liên hệ trực tiếp'],
    ['Loại hình cụ thể', d.businessType],
    ['Ngôn ngữ', Array.isArray(d.languages) ? d.languages.map((v:string)=>languageNames[v]||v).join(', ') : ''],
    ['Ngày phục vụ', d.schedule?.days?.map((v:number)=>dayNames[v-1]).join(', ')],
    ['Giờ phục vụ', formatScheduleHours(d)],
    ...(d.group === 'transport' ? [
      ['Cách vận hành',({free:'Di động',itinerary:'Lộ trình',line:'Tuyến'} as Record<string,string>)[d.movementPattern]],
      ['Loại phương tiện', vehicleNames[d.vehicleType]], ['Phương tiện', d.vehicle], ['Số khách phục vụ', d.seats], ['Khu vực phục vụ', d.serviceAreaMode==='route'?'':d.serviceArea],
      ['Tuyến phục vụ', props.hideRouteMap && d.serviceAreaMode==='route' && Array.isArray(d.serviceRoute?.waypoints) ? d.movementPattern==='itinerary'?'Xuất phát → Kết thúc':`${d.serviceRoute.waypoints.length} điểm định hướng theo thứ tự` : ''],
      ['Số trạm dừng', props.hideRouteMap && d.serviceAreaMode==='route' && d.movementPattern!=='itinerary'
        ? stopsForPoints(d.serviceRoute?.stops, d.serviceRoute?.waypoints?.length ?? 0).length
        : ''],
    ] as [string, unknown][] : d.group === 'food' ? [
      ['Món / thức uống nổi bật', d.highlights],
      ['Hình thức phục vụ', Array.isArray(d.diningOptions) ? d.diningOptions.map((v:string) => ({eat_in:'Dùng tại chỗ',takeaway:'Mang đi'})[v]).filter(Boolean).join(', ') : ''],
    ] as [string, unknown][] : []),
    ['Giá cơ bản',d.deliveryBasePrice!=null?Number(d.deliveryBasePrice).toLocaleString('vi-VN')+' đ':''],
    ['Số km tương ứng',d.deliveryBaseDistanceKm!=null?d.deliveryBaseDistanceKm+' km':''],
    ['Giá vượt số km tương ứng',d.deliveryExtraPricePerKm!=null?Number(d.deliveryExtraPricePerKm).toLocaleString('vi-VN')+' đ/km':''],
    ['Giá tham khảo', d.deliveryBasePrice==null && (d.priceFrom != null || d.priceTo != null)
      ? `${d.priceFrom != null ? Number(d.priceFrom).toLocaleString('vi-VN') : '—'}${d.priceTo != null ? ' – '+Number(d.priceTo).toLocaleString('vi-VN') : ''} đ / ${d.priceUnit || 'lượt'}` : ''],
    ['Lưu ý trước khi liên hệ', d.notes],
  ]
  return values.filter(([label, v]) => v !== undefined && v !== null && v !== '' && !(props.hideSummary && ['Ngôn ngữ','Ngày phục vụ','Giờ phục vụ'].includes(label)))
})
</script>
<template>
  <section v-if="rows.length" class="connection-facts" aria-label="Thông tin kết nối địa phương">
    <h3>Thông tin phục vụ</h3>
    <dl><div v-for="[label,value] in rows" :key="label"><dt>{{label}}</dt><dd>{{value}}</dd></div></dl>
    <div v-if="!hideRouteMap && details?.group==='transport' && details?.serviceAreaMode==='route' && details?.serviceRoute?.geometry" class="public-menu"><h4>{{details.movementPattern==='itinerary'?'Lộ trình':'Tuyến phục vụ'}}</h4><ServiceRouteMap :model-value="details.serviceRoute" :movement-pattern="details.movementPattern" readonly /></div>
    <RouteStopDetails v-if="hideRouteMap && details?.movementPattern!=='itinerary'" :route="details?.serviceRoute" @select-stop="emit('select-stop', $event)"/>
    <div v-if="!hideMenu && menu.length" class="public-menu"><h4>Thực đơn tham khảo</h4><article v-for="(dish,index) in menu" :key="index" class="public-dish">
      <img v-if="imageUrl(dish.imageUrl) && !failedImages[dish.imageUrl]" :src="imageUrl(dish.imageUrl)!" :alt="dish.name" @error="failedImages[dish.imageUrl]=true"/>
      <div v-else class="dish-fallback" role="img" aria-label="Biểu tượng món ăn mặc định"><UtensilsCrossed :size="24"/></div>
      <div class="dish-copy"><strong>{{dish.name}}</strong><p v-if="dish.description">{{dish.description}}</p></div><span class="dish-price">{{dish.price!=null ? Number(dish.price).toLocaleString('vi-VN')+' đ' : 'Liên hệ giá'}}</span>
    </article><p>Giá món do chủ dịch vụ cung cấp để tham khảo. Liên hệ để xác nhận trước khi sử dụng.</p></div>
    <p v-if="details?.priceFrom != null || details?.priceTo != null">Giá do chủ dịch vụ cung cấp để tham khảo. Liên hệ để xác nhận trước khi sử dụng.</p>
  </section>
</template>
<style scoped>
.connection-facts{padding:16px 0;min-width:0}.connection-facts h3{font-size:16px;font-weight:600;margin-bottom:12px}.connection-facts dl{display:grid;gap:12px}.connection-facts dt{font-size:12px;color:var(--text-muted)}.connection-facts dd{margin:4px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px}.connection-facts p{font-size:12px;color:var(--text-muted);margin-top:12px;line-height:1.5}
.public-menu{margin-top:20px}.public-menu h4{font-size:15px;font-weight:600;margin-bottom:8px}.public-dish{display:grid;grid-template-columns:48px minmax(0,1fr) auto;align-items:start;gap:12px;padding:12px 0;border-bottom:1px solid var(--border-subtle)}.public-dish img,.dish-fallback{width:48px;height:48px;border-radius:6px;object-fit:cover}.dish-fallback{display:grid;place-items:center;background:var(--bg-surface-subtle);color:var(--text-muted)}.dish-copy{min-width:0;overflow-wrap:anywhere}.dish-copy strong{font-size:14px;font-weight:600}.public-dish .dish-copy p{margin-top:4px}.dish-price{font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap;padding-top:2px}@media(max-width:420px){.public-dish{grid-template-columns:40px minmax(0,1fr)}.public-dish img,.dish-fallback{width:40px;height:40px}.dish-price{grid-column:2}}
</style>
