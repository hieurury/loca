<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {useRoute} from 'vue-router'
import {RefreshCw} from 'lucide-vue-next'
import {adminApi} from '@/services/api'
const route=useRoute(),data=ref<any>(null),error=ref(''),notice=ref(''),busy=ref(false),loading=ref(false)
const incidentMode = computed(() => route.name === 'AdminBookingIncidents')
const policyModule = ref<'ride_hailing' | 'order_food' | 'delivery'>('ride_hailing')
const policyTabs = { ride_hailing: 'Đặt xe & Hỗ trợ', order_food: 'Đặt món', delivery: 'Giao hàng' }
const ridePolicyGroups = [
  { title: 'Thời gian phản hồi', fields: [
    ['directSeconds','Phản hồi yêu cầu trực tiếp','giây'],
    ['offerSeconds','Thời gian chọn đề nghị','giây'],
  ] },
  { title: 'Thời hạn yêu cầu công khai', fields: [
    ['publicMinSeconds','Tối thiểu','giây'],
    ['publicDefaultSeconds','Mặc định','giây'],
    ['publicMaxSeconds','Tối đa','giây'],
  ] },
  { title: 'Xét hạn chế kết nối', fields: [
    ['violationThreshold','Số vi phạm để xét hạn chế','lần'],
    ['violationWindowDays','Khoảng thống kê vi phạm','ngày'],
    ['restrictionMinutes','Thời gian hạn chế','phút'],
  ] },
]
const policyGroups = computed(() => {
  if (policyModule.value === 'ride_hailing') return ridePolicyGroups
  if (policyModule.value === 'order_food') return [
    {
      title: 'Xác nhận đặt món',
      fields: [['responseSeconds', 'Thời gian quán nhận hoặc từ chối đơn', 'giây']],
    },
    {
      title: 'Sau khi món sẵn sàng',
      fields: [['confirmHours', 'Thời gian chờ khách xác nhận đã lấy món', 'giờ']],
    },
  ]
  return [
    { title: 'Gửi yêu cầu giao hàng', fields: [
      ['directSeconds', 'Thời gian phản hồi yêu cầu trực tiếp', 'giây'],
      ['publicShortMinutes', 'Thời hạn công khai ngắn (mặc định)', 'phút'],
      ['publicMediumMinutes', 'Thời hạn công khai trung bình', 'phút'],
      ['publicLongMinutes', 'Thời hạn công khai dài', 'phút'],
    ] },
    { title: 'Sau khi giao hàng', fields: [
      ['confirmHours', 'Thời gian chờ khách xác nhận đã nhận', 'giờ'],
    ] },
  ]
})
const currentPolicy = computed(() => policyModule.value === 'ride_hailing'
  ? data.value?.policy : data.value?.policies?.[policyModule.value],
)
const invalidDeliveryDurations = computed(() => {
  const policy = data.value?.policies?.delivery
  return policy && !(policy.publicShortMinutes < policy.publicMediumMinutes &&
    policy.publicMediumMinutes < policy.publicLongMinutes)
})
const invalidPolicy = computed(() => policyModule.value === 'ride_hailing' ? invalidPublicDuration.value
  : policyModule.value === 'delivery' && invalidDeliveryDurations.value)
function savePolicy() {
  if (!currentPolicy.value || invalidPolicy.value) return
  const module = policyModule.value
  const endpoint = module === 'ride_hailing' ? '/connections/admin/policy' : '/service-connections/admin/policies/' + module
  void save(endpoint, { policy: currentPolicy.value }, 'Đã lưu chính sách ' + policyTabs[module].toLowerCase() + '.')
}
const cancellationFilter = ref('pending')
const restrictionFilter = ref('active')
const invalidPublicDuration = computed(() => data.value &&
  (data.value.policy.publicMinSeconds > data.value.policy.publicDefaultSeconds ||
   data.value.policy.publicDefaultSeconds > data.value.policy.publicMaxSeconds),
)
const allCancellations=computed(()=>data.value?.cancellations.filter((c:any)=>c.afterMatching)??[])
const cancellations=computed(()=>allCancellations.value.filter((c:any)=>!cancellationFilter.value||(cancellationFilter.value==='reviewed')===data.value.assessments.some((a:any)=>a.request_id===c.requestId)))
const restrictions=computed(()=>data.value?.restrictions.filter((r:any)=>!restrictionFilter.value||(r.revoked_at?'revoked':new Date(r.expires_at)>new Date()?'active':'expired')===restrictionFilter.value)??[])
const short=(id:string)=>id?.slice(0,8)
const time=(v:any)=>new Date(v).toLocaleString('vi-VN')
async function load() {
  loading.value = true
  error.value = ''
  try {
    const next = await adminApi.get<any>('/connections/configuration', { adminPrefix: false })
    if (!next.admin) throw Error('Cần quyền quản trị')
    data.value = next
    if (!incidentMode.value) {
      const capabilities = await adminApi.get<any>('/service-connections/capabilities', { adminPrefix: false })
      data.value = { ...next, policies: capabilities.policies }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Không thể tải chính sách'
  } finally {
    loading.value = false
  }
}
async function save(path:string,body:any,message:string){if(busy.value)return;busy.value=true;error.value='';notice.value='';try{await adminApi.post(path,body,{adminPrefix:false,headers:{'Idempotency-Key':crypto.randomUUID()}});notice.value=message;await load()}catch(e:any){error.value=e.message}finally{busy.value=false}}
function assess(c:any){save('/connections/admin/assess',{requestId:c.requestId,responsibleId:c.responsibleId,qualified:!!c.qualified,applyRestriction:!!c.applyRestriction,reason:c.reviewReason},'Đã lưu quyết định xét duyệt.')}
watch(incidentMode, load, { immediate: true })
</script>
<template>
 <div class="admin-page booking-control">
  <header class="admin-heading">
    <div>
      <h1>{{ incidentMode ? 'Hủy & hạn chế dịch vụ' : 'Chính sách dịch vụ' }}</h1>
      <p>{{ incidentMode ? 'Xác minh các ca hủy sau ghép nối và quản lý hạn chế tài khoản.' : 'Thiết lập thời hạn theo từng chức năng dịch vụ.' }}</p>
    </div>
    <button class="admin-button" type="button" :disabled="busy || loading" @click="load"><RefreshCw :size="16"/>Làm mới</button>
  </header>
  <p v-if="error" role="alert" class="admin-notice admin-error">{{error}}</p>
  <p v-if="notice" role="status" class="admin-notice">{{notice}}</p>
  <p v-if="loading && !data" role="status" class="admin-empty">Đang tải cấu hình…</p>
  <template v-if="data">
   <template v-if="!incidentMode">
    <nav class="admin-tabs" aria-label="Chọn chính sách dịch vụ">
      <button v-for="(label, module) in policyTabs" :key="module" type="button"
        :aria-current="policyModule===module?'page':undefined" :disabled="busy || loading"
        @click="policyModule=module; notice=''">{{label}}</button>
    </nav>
    <form v-if="currentPolicy" :key="policyModule" class="policy-form" @submit.prevent="savePolicy">
     <p v-if="policyModule==='order_food'">Thời hạn xác nhận tính từ khi khách gửi đơn; đơn món sẵn sàng tự hoàn tất khi hết hạn nếu khách chưa gửi phản ánh.</p>
     <p v-if="policyModule==='delivery'">Đơn tự hoàn tất khi hết hạn xác nhận nếu khách chưa gửi phản ánh.</p>
     <fieldset v-for="group in policyGroups" :key="group.title">
       <legend>{{ group.title }}</legend>
       <div class="policy-grid">
         <label v-for="[key, label, unit] in group.fields" :key="key">
           {{label}}
           <span class="policy-input">
             <input v-model.number="currentPolicy[key!]" type="number" min="1" step="1" required :disabled="busy" />
             <span>{{unit}}</span>
           </span>
         </label>
       </div>
     </fieldset>
     <p v-if="policyModule==='ride_hailing' && invalidPublicDuration" role="alert" class="error">Thời hạn mặc định phải nằm giữa mức tối thiểu và tối đa.</p>
     <p v-if="policyModule==='delivery' && invalidDeliveryDurations" role="alert" class="error">Ba thời hạn công khai phải tăng dần.</p>
     <button class="admin-button primary" :disabled="busy || loading || invalidPolicy">Lưu chính sách {{policyTabs[policyModule].toLowerCase()}}</button>
    </form>
    <p v-else-if="!loading" class="admin-empty">Chưa tải được chính sách này.</p>
   </template>
   <section v-else><h2>Xét duyệt hủy sau ghép nối</h2><p>Người thực hiện hủy không mặc nhiên là người chịu trách nhiệm. Xác minh từng trường hợp trước khi tính vi phạm.</p><div class="admin-filterbar"><label class="admin-filter">Xét duyệt hủy<select v-model="cancellationFilter"><option value="">Tất cả sự kiện</option><option value="pending">Chưa xét duyệt</option><option value="reviewed">Đã có quyết định</option></select></label></div><p v-if="!cancellations.length" class="admin-empty">Không có trường hợp hủy phù hợp.</p><form v-for="c in cancellations" :key="c.requestId" class="service" @submit.prevent="assess(c)"><h3>Yêu cầu {{short(c.requestId)}}</h3><p>{{c.reason}}</p><p class="case-links"><RouterLink v-if="c.customerId" :to="'/users/'+c.customerId">Tài khoản khách</RouterLink><RouterLink v-if="c.providerId" :to="'/users/'+c.providerId">Tài khoản chủ dịch vụ</RouterLink></p><p v-for="a in data.assessments.filter((a:any)=>a.request_id===c.requestId)" :key="a.responsible_id">{{short(a.responsible_id)}} · {{a.qualified?'Tính vi phạm':'Không tính vi phạm'}} · {{a.reason}}</p><label>Bên chịu trách nhiệm<select v-model="c.responsibleId" required><option disabled value="">Chọn bên đã xác minh</option><option :value="c.customerId">Khách · {{short(c.customerId)}}</option><option v-if="c.providerId" :value="c.providerId">Chủ dịch vụ · {{short(c.providerId)}}</option></select></label><label class="check"><input v-model="c.qualified" type="checkbox">Xác nhận vi phạm hợp lệ</label><label class="check"><input v-model="c.applyRestriction" type="checkbox" :disabled="!c.qualified">Phê duyệt hạn chế nếu đủ ngưỡng</label><label>Lý do quyết định<textarea v-model="c.reviewReason" required maxlength="1000"/></label><button class="admin-button primary" :disabled="busy||!c.responsibleId||!c.reviewReason?.trim()||c.applyRestriction&&!c.qualified">Ghi quyết định</button></form>
    <h2 class="restriction-heading">Hạn chế dịch vụ</h2><div class="admin-filterbar"><label class="admin-filter">Hiệu lực hạn chế<select v-model="restrictionFilter"><option value="">Tất cả hạn chế</option><option value="active">Còn hiệu lực</option><option value="expired">Hết hạn</option><option value="revoked">Đã gỡ</option></select></label></div><p v-if="!restrictions.length" class="admin-empty">Không có hạn chế phù hợp.</p><form v-for="r in restrictions" :key="r.id" class="service" @submit.prevent="save(`/connections/admin/restrictions/${r.id}/revoke`,{reason:r.reviewReason},'Đã gỡ hạn chế.')"><p>{{r.module_code==='technical_assistance'?'Hỗ trợ kỹ thuật':'Đặt xe'}} · {{short(r.user_id)}} · Đến {{time(r.expires_at)}} · {{r.revoked_at?'Đã gỡ':new Date(r.expires_at)>new Date()?'Còn hiệu lực':'Hết hạn'}}</p><p>{{r.reason}}</p><template v-if="!r.revoked_at&&new Date(r.expires_at)>new Date()"><label>Lý do gỡ<textarea v-model="r.reviewReason" required maxlength="1000"/></label><button class="admin-button" :disabled="busy||!r.reviewReason?.trim()">Gỡ hạn chế</button></template></form>
   </section>
  </template>
 </div>
</template>
<style scoped>
h2 { font-size: 18px; font-weight: 650; }
h3 { font-weight: 650; }
p { margin: 6px 0; color: var(--text-muted); }
.service { padding: 16px 0; border-bottom: 1px solid var(--border-subtle); }
.restriction-heading { margin-top: 32px; }
.policy-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr)); gap: 12px 20px; max-width: 880px; margin: 16px 0; }
label:not(.admin-filter) { display: flex; flex-direction: column; gap: 6px; font-size: 14px; }
.service label { max-width: 640px; margin: 10px 0; }
.service .check { flex-direction: row; align-items: center; }
label:not(.admin-filter) :is(input:not([type=checkbox]), select, textarea) { padding: 8px 12px; background: var(--bg-app); color: var(--text-main); border: 1px solid var(--border-subtle); border-radius: 6px; }
.policy-form fieldset { margin: 0 0 20px; padding: 12px 0; border-bottom: 1px solid var(--border-subtle); }
.policy-form legend { font-size: 17px; font-weight: 650; }
.policy-input { display: flex; align-items: center; gap: 8px; }
.policy-input input { width: 100%; min-width: 0; }
.policy-input span { color: var(--text-muted); }
.case-links { display: flex; flex-wrap: wrap; gap: 12px; }
.case-links a { text-decoration: underline; }
.error { color: var(--color-danger); }
</style>
