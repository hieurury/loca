<script setup lang="ts">
import {ref,watch,onUnmounted,computed} from 'vue'
import {Power,Car} from 'lucide-vue-next'
import {localConnections} from '../../services/local-connections'
import {api} from '../../services/api'
import {serviceApiService,type NearbyServiceItem} from '../../services/service.service'
import {useAuthStore} from '../../store/auth'
const props=defineProps<{service:NearbyServiceItem}>()
const emit=defineEmits<{(e:'updated',service:NearbyServiceItem):void}>()
const auth=useAuthStore(),detail=ref<NearbyServiceItem|null>(null),config=ref<any>(null),loading=ref(true),saving=ref(false),error=ref(''),notice=ref('')
let generation=0,mutation=0,closed=false
async function load(silent=false){
 const g=++generation;if(!silent)loading.value=true
 try {
  const [service,configuration]=await Promise.all([serviceApiService.getServiceById(props.service.id),api.get<any>('/connections/configuration')])
  if(closed||g!==generation)return false
  if(service.ownerId!==auth.user?.id)throw Error('Không có quyền quản lý dịch vụ này')
  const next=configuration.services.find((s:any)=>s.id===service.id&&s.ownerId===auth.user?.id)??null
  detail.value=service;config.value=next;error.value='';emit('updated',service);return true
 }catch(e:any){if(g===generation)error.value=e.message||'Không tải được cấu hình dịch vụ';return false}finally{if(g===generation)loading.value=false}
}
const assistance=computed(()=>detail.value?.categorySlug==='sua-chua-cuu-ho');
const serviceModules = [
 { code: 'order_food', label: 'Nhận đặt món' },
 { code: 'delivery', label: 'Nhận giao hàng' },
] as const
const assignedModules = computed(() => serviceModules.filter(module => detail.value?.modules?.includes(module.code)))
async function toggleModule(code: (typeof serviceModules)[number]['code']) {
 if (saving.value || !detail.value || !approved()) return
 const id = detail.value.id
 const change = ++mutation
 saving.value = true
 error.value = ''
 try {
  await localConnections.module(id, code, !detail.value.enabledModules?.includes(code), crypto.randomUUID())
  if (!closed && change === mutation) await load()
 } catch (e) {
  if (!closed && change === mutation) error.value = e instanceof Error ? e.message : 'Không lưu được chức năng'
 } finally {
  if (change === mutation) saving.value = false
 }
}
function occupied(){return Math.max(config.value?.occupied?.length||0,config.value?.activeBookings||0)}
const activeConnectionLocked=computed(()=>detail.value?.categorySlug!=='an-uong'&&occupied()>=Number(config.value?.capacity||1))
const pendingConnections=computed(()=>Number(config.value?.pendingRequests||0)+Number(config.value?.pendingOffers||0))
function approved(){return detail.value?.approvalStatus?.toUpperCase()==='APPROVED'}
function canConfigure(){return approved()&&Number(config.value?.capacity)>0}
async function save(kind:'active'|'booking'|'ready'|'status',state?:string){
 if(saving.value||loading.value)return
 const id=props.service.id,m=++mutation;saving.value=true;error.value='';notice.value=''
 try {
  if(!await load(true)||closed||m!==mutation||id!==props.service.id)return
  const current=detail.value
  if(!current||current.ownerId!==auth.user?.id||!approved())throw Error('Dịch vụ chưa được duyệt hoặc không có quyền quản lý')
  if(pendingConnections.value && (kind==='active'||kind==='booking'||(kind==='status'&&state!=='AVAILABLE')))throw Error('Hãy phản hồi yêu cầu hoặc rút đề nghị đang chờ trước khi đổi trạng thái tiếp nhận.')
  if(kind==='status'&&activeConnectionLocked.value)throw Error('Đang có kết nối 2 phía hoạt động; trạng thái sẽ tự mở lại khi kết thúc.')
  const chosen=Number(config.value?.capacity)
  if(['booking','ready'].includes(kind)&&!canConfigure())throw Error('Sức chứa chưa được duyệt')
  if(kind==='ready'){
    if(occupied()||!config.value?.enabled||!current.isActive)throw Error('Chưa thể nhận khách khi còn yêu cầu hoặc dịch vụ đang tắt')
    await api.post('/connections/commands',{command:{type:'ready',serviceId:id}},{headers:{'Idempotency-Key':crypto.randomUUID()}})
  }
  else if(kind==='status')await serviceApiService.updateOperatingStatus(id,{status:state})
  else if(kind==='active')await serviceApiService.updateOperatingStatus(id,{isActive:!current.isActive})
  else await api.post(`/connections/services/${id}/configuration`,{capacity:chosen,enabled:kind==='booking'?!config.value.enabled:config.value.enabled})
  if(closed||m!==mutation||id!==props.service.id)return
  if(await load())notice.value='Đã lưu cấu hình'
 }catch(e:any){if(!closed&&m===mutation&&id===props.service.id)error.value=e.message||'Không lưu được cấu hình'}finally{if(m===mutation)saving.value=false}
}
watch(()=>props.service.id,()=>{mutation++;saving.value=false;detail.value=null;config.value=null;notice.value='';void load()},{immediate:true})
const poll=setInterval(()=>{if(!loading.value&&!saving.value&&!error.value)void load(true)},10000)
onUnmounted(()=>{closed=true;generation++;mutation++;clearInterval(poll)})
</script>
<template>
 <section class="owner-controls" aria-label="Quản lý dịch vụ của bạn" :aria-busy="loading||saving">
  <h3>Quản lý dịch vụ</h3>
  <p v-if="loading" role="status">Đang tải cấu hình…</p>
  <p v-if="error" role="alert" class="control-error">{{error}}</p>
  <button v-if="error&&!saving" type="button" @click="load()">Thử tải lại</button>
  <template v-if="detail&&!loading">
   <div class="control-row"><div><strong class="owner-control-label"><Power :size="18" />Trực tuyến</strong><p>{{detail.isActive?(detail.online===false?'Đang chờ kết nối lại':'Đang trực tuyến trên bản đồ'):'Đang ngoại tuyến'}}</p></div><button type="button" role="switch" aria-label="Hoạt động dịch vụ" :aria-checked="detail.isActive===true" :disabled="saving||!!error||!approved()||pendingConnections>0" class="owner-switch" @click="save('active')"><span/></button></div>
   <div class="control-row serving-state-row"><div><strong>Trạng thái phục vụ</strong><p>{{activeConnectionLocked?'Đang bận do có kết nối hoạt động; tự động mở lại khi kết thúc':detail.operatingStatus?.toUpperCase()==='PAUSED'?'Tạm dừng nhận mới, vẫn hiện trên bản đồ':detail.categorySlug==='an-uong'&&detail.operatingStatus?.toUpperCase()==='BUSY'?'Quán đông, khách được báo cần chờ':'Áp dụng cho yêu cầu mới; giữ các yêu cầu đang xử lý'}}</p></div><select aria-label="Trạng thái phục vụ" :value="detail.operatingStatus?.toUpperCase() || 'OFFLINE'" :disabled="saving||!!error||!approved()||!detail.isActive||pendingConnections>0||activeConnectionLocked" @change="save('status',($event.target as HTMLSelectElement).value)"><option value="AVAILABLE">{{detail.categorySlug==='an-uong'?'Có thể phục vụ ngay':'Có thể tiếp nhận'}}</option><option value="BUSY">{{detail.categorySlug==='an-uong'?'Đông đúc · cần chờ':'Đang bận'}}</option><option value="PAUSED">Tạm dừng nhận yêu cầu</option><option value="OFFLINE" disabled>Offline</option></select></div>
   <p v-if="!approved()" class="control-help">{{detail.approvalStatus?.toUpperCase()==='SUSPENDED'?'Dịch vụ đang bị đình chỉ':'Cần được phê duyệt trước khi bật hoạt động'}}</p>
   <p v-if="pendingConnections>0" class="control-help" role="status">Có {{pendingConnections}} yêu cầu hoặc đề nghị đang chờ. Hãy phản hồi yêu cầu hoặc rút đề nghị trước khi đổi trạng thái tiếp nhận.</p>
   <p v-if="occupied()>0" class="control-help">Đang phục vụ {{occupied()}} {{assistance?'yêu cầu hỗ trợ':'chuyến'}}. Tắt trực tuyến sẽ ngừng hiện trên bản đồ; yêu cầu đang xử lý vẫn được giữ.</p>
   <div v-for="module in assignedModules" :key="module.code" class="control-row">
    <strong>{{module.label}}</strong>
    <button type="button" role="switch" :aria-label="module.label" :aria-checked="!!detail.enabledModules?.includes(module.code)"
      :disabled="saving || !!error || !approved()" class="owner-switch" @click="toggleModule(module.code)"><span/></button>
   </div>
   <template v-if="config">
    <div class="control-row"><div><strong class="owner-control-label"><Car :size="18" />{{assistance?'Nhận yêu cầu hỗ trợ':'Nhận đặt xe'}}</strong><p>{{config.enabled?'Đã bật tiếp nhận yêu cầu':'Không nhận yêu cầu mới'}}</p></div><button type="button" role="switch" :aria-label="assistance?'Nhận yêu cầu hỗ trợ':'Nhận đặt xe'" :aria-checked="!!config.enabled" :disabled="saving||!!error||!canConfigure()||pendingConnections>0" class="owner-switch" @click="save('booking')"><span/></button></div>
    <p v-if="!canConfigure()" class="control-help">{{!approved()?'Cần được phê duyệt trước khi cấu hình':'Khai sức chứa trong hồ sơ dịch vụ để gửi duyệt'}}</p>
    <button v-if="canConfigure()&&config.enabled&&detail.isActive&&occupied()===0&&detail.operatingStatus?.toUpperCase()==='BUSY'" type="button" :disabled="saving||!!error" @click="save('ready')">{{assistance?'Sẵn sàng nhận hỗ trợ':'Sẵn sàng nhận khách'}}</button>
    <p v-if="canConfigure()" class="control-help">Đang phục vụ {{occupied()}} / {{config.capacity}} {{assistance?'yêu cầu hỗ trợ':'chuyến'}}</p>
   </template>
  </template>
  <p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>
<style scoped>
.serving-state-row{align-items:flex-start;flex-wrap:wrap}.serving-state-row select{width:100%;min-height:44px;padding:10px;border:1px solid var(--border-subtle);border-radius:var(--radius-sm);background:var(--bg-surface);color:var(--text-main);font:inherit;font-size:13px}.serving-state-row select:disabled{opacity:.5}
.owner-controls{display:grid;gap:12px;margin:24px 0;padding:16px;border-radius:var(--radius-md);background:var(--bg-surface-subtle)}
h3{font-size:15px;font-weight:600}.control-row{display:flex;align-items:center;justify-content:space-between;gap:16px}.control-row strong{font-size:14px}.control-row p,.control-help{font-size:12px;line-height:1.6;color:var(--text-muted);margin-top:4px}
button{min-height:44px;padding:8px 12px;border-radius:var(--radius-sm);background:var(--bg-surface);font-size:14px;cursor:pointer}button:disabled{opacity:.5;cursor:not-allowed}button:focus-visible,input:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}
.owner-switch{position:relative;min-width:56px;height:44px;padding:0;background:transparent;flex-shrink:0}.owner-switch::before{content:'';position:absolute;inset:8px 0;border-radius:var(--radius-full);background:var(--border-hover)}.owner-switch span{position:absolute;width:20px;height:20px;top:12px;left:4px;border-radius:var(--radius-full);background:var(--marker-outline);transition:transform .15s}.owner-switch[aria-checked=true]::before{background:var(--color-primary)}.owner-switch[aria-checked=true] span{transform:translateX(28px)}.control-error{font-size:14px;color:var(--color-accent)}@media(prefers-reduced-motion:reduce){.owner-switch span{transition:none}}
</style>
