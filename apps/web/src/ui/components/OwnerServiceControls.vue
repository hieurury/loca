<script setup lang="ts">
import {ref,watch,onUnmounted} from 'vue'
import {Power,Car} from 'lucide-vue-next'
import {api} from '../../services/api'
import {serviceApiService,type NearbyServiceItem} from '../../services/service.service'
import {useAuthStore} from '../../store/auth'
const props=defineProps<{service:NearbyServiceItem}>()
const emit=defineEmits<{(e:'updated',service:NearbyServiceItem):void}>()
const auth=useAuthStore(),detail=ref<NearbyServiceItem|null>(null),config=ref<any>(null),loading=ref(true),saving=ref(false),error=ref(''),notice=ref(''),capacity=ref(1)
let generation=0,mutation=0,closed=false
async function load(silent=false){
 const g=++generation;if(!silent)loading.value=true
 try {
  const [service,configuration]=await Promise.all([serviceApiService.getServiceById(props.service.id),api.get<any>('/connections/configuration')])
  if(closed||g!==generation)return false
  if(service.ownerId!==auth.user?.id)throw Error('Không có quyền quản lý dịch vụ này')
  const next=configuration.services.find((s:any)=>s.id===service.id&&s.ownerId===auth.user?.id)??null
  if(!silent||capacity.value===Number(config.value?.capacity))capacity.value=Number(next?.capacity||1)
  detail.value=service;config.value=next;error.value='';emit('updated',service);return true
 }catch(e:any){if(g===generation)error.value=e.message||'Không tải được cấu hình dịch vụ';return false}finally{if(g===generation)loading.value=false}
}
function occupied(){return Math.max(config.value?.occupied?.length||0,config.value?.activeBookings||0)}
function approved(){return detail.value?.approvalStatus?.toUpperCase()==='APPROVED'}
function canConfigure(){return approved()&&Number(config.value?.capacity)>0&&Number(config.value?.capacityCeiling)>0}
async function save(kind:'active'|'booking'|'capacity'|'ready'){
 if(saving.value||loading.value)return
 const id=props.service.id,m=++mutation;saving.value=true;error.value='';notice.value=''
 try {
  if(!await load(true)||closed||m!==mutation||id!==props.service.id)return
  const current=detail.value
  if(!current||current.ownerId!==auth.user?.id||!approved())throw Error('Dịch vụ chưa được duyệt hoặc không có quyền quản lý')
  if(kind==='active'&&occupied())throw Error('Đang có chuyến phục vụ. Bạn có thể tắt nhận đặt xe mới.')
  const chosen=kind==='booking'||kind==='ready'?Number(config.value?.capacity):capacity.value
  if(kind!=='active'&&(!canConfigure()||!Number.isInteger(chosen)||chosen<Math.max(1,occupied())||chosen>config.value.capacityCeiling))throw Error('Sức chứa phải nằm trong giới hạn được cấp và không thấp hơn số chuyến đang phục vụ')
  if(kind==='ready'){
    if(occupied()||!config.value?.enabled||!current.isActive)throw Error('Chưa thể nhận khách khi còn chuyến hoặc dịch vụ đang tắt')
    await api.post('/connections/commands',{command:{type:'ready',serviceId:id}},{headers:{'Idempotency-Key':crypto.randomUUID()}})
  }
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
   <div class="control-row"><div><strong class="owner-control-label"><Power :size="18" />Hoạt động</strong><p>{{detail.isActive?'Đang hiển thị trên bản đồ':'Đã tắt hiển thị công khai'}}</p></div><button type="button" role="switch" aria-label="Hoạt động dịch vụ" :aria-checked="detail.isActive===true" :disabled="saving||!!error||!approved()||occupied()>0" class="owner-switch" @click="save('active')"><span/></button></div>
   <p v-if="!approved()" class="control-help">{{detail.approvalStatus?.toUpperCase()==='SUSPENDED'?'Dịch vụ đang bị đình chỉ':'Cần được phê duyệt trước khi bật hoạt động'}}</p>
   <p v-if="occupied()>0" class="control-help">Đang phục vụ {{occupied()}} chuyến. Tắt nhận đặt xe mới nếu cần tạm ngừng nhận khách.</p>
   <template v-if="config">
    <div class="control-row"><div><strong class="owner-control-label"><Car :size="18" />Nhận đặt xe</strong><p>{{config.enabled?'Đã bật chức năng đặt xe':'Không nhận đặt xe mới'}}</p></div><button type="button" role="switch" aria-label="Nhận đặt xe" :aria-checked="!!config.enabled" :disabled="saving||!!error||!canConfigure()" class="owner-switch" @click="save('booking')"><span/></button></div>
    <p v-if="!canConfigure()" class="control-help">{{!approved()?'Cần được phê duyệt trước khi cấu hình':'Chưa được cấp khả năng nhận đặt xe'}}</p>
    <button v-if="canConfigure()&&config.enabled&&detail.isActive&&occupied()===0&&detail.operatingStatus?.toUpperCase()==='BUSY'" type="button" :disabled="saving||!!error" @click="save('ready')">Sẵn sàng nhận khách</button>
    <p v-if="canConfigure()" class="control-help">Đang phục vụ {{occupied()}} / {{config.capacity}} chuyến</p><template v-if="canConfigure() && Number(config.capacityCeiling)>1"><label class="capacity-row">Số chuyến cùng lúc<input v-model.number="capacity" type="number" :min="Math.max(1,occupied())" :max="config.capacityCeiling" :disabled="saving||!!error"/></label><p class="control-help">Tối đa {{config.capacityCeiling}} chuyến theo giới hạn được cấp.</p><button type="button" :disabled="saving||!!error||capacity===Number(config.capacity)" @click="save('capacity')">Lưu sức chứa</button></template>
   </template>
  </template>
  <p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>
<style scoped>
.owner-controls{display:grid;gap:12px;margin:24px 0;padding:16px;border-radius:var(--radius-md);background:var(--bg-surface-subtle)}
h3{font-size:15px;font-weight:600}.control-row{display:flex;align-items:center;justify-content:space-between;gap:16px}.control-row strong{font-size:14px}.control-row p,.control-help{font-size:12px;line-height:1.6;color:var(--text-muted);margin-top:4px}
button{min-height:44px;padding:8px 12px;border-radius:var(--radius-sm);background:var(--bg-surface);font-size:14px;cursor:pointer}button:disabled{opacity:.5;cursor:not-allowed}button:focus-visible,input:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}
.owner-switch{position:relative;min-width:56px;height:44px;padding:0;background:transparent;flex-shrink:0}.owner-switch::before{content:'';position:absolute;inset:8px 0;border-radius:var(--radius-full);background:var(--border-hover)}.owner-switch span{position:absolute;width:20px;height:20px;top:12px;left:4px;border-radius:var(--radius-full);background:var(--marker-outline);transition:transform .15s}.owner-switch[aria-checked=true]::before{background:var(--color-primary)}.owner-switch[aria-checked=true] span{transform:translateX(28px)}.capacity-row{display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:14px}.capacity-row input{width:80px;padding:8px;border:1px solid var(--border-subtle);border-radius:var(--radius-sm);background:var(--bg-surface);color:var(--text-main)}.control-error{font-size:14px;color:var(--color-accent)}@media(prefers-reduced-motion:reduce){.owner-switch span{transition:none}}
</style>
