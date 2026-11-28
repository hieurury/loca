<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import ActionModal from './ActionModal.vue'
import {CheckCircle2,MapPin,Store,Clock,X} from 'lucide-vue-next'
const props=defineProps<{session:any}>()
const emit=defineEmits<{(e:'confirm'):void;(e:'cancel',reason:string):void;(e:'progress',progress:string):void;(e:'focus',point:{lat:number;lng:number}):void}>()
const isCustomer=computed(()=>props.session.request.customerId===props.session.actorId)
const ownConfirmed=computed(()=>!!(isCustomer.value?props.session.booking?.customerConfirmedAt:props.session.booking?.providerConfirmedAt))
const otherConfirmed=computed(()=>!!(isCustomer.value?props.session.booking?.providerConfirmedAt:props.session.booking?.customerConfirmedAt))
const cancelOpen=ref(false),reason=ref(''),confirmation=ref<'confirm'|'cancel'|'progress'|null>(null)
watch([()=>props.session.request.id,()=>props.session.actorId,()=>props.session.request.status],()=>{confirmation.value=null;cancelOpen.value=false;reason.value=''},{flush:'sync'})
const stage=computed(()=>props.session.category?.slug==='an-uong'?'READY':['di-chuyen','van-tai','di-chuyen-van-tai','sua-chua-cuu-ho'].includes(props.session.category?.slug)?'ARRIVED':null)
const progressText=computed(()=>props.session.request.progress==='READY'?'Quán đã xác nhận chuẩn bị xong món.':props.session.request.progress==='ARRIVED'?(props.session.request.requestKind==='ASSISTANCE'?'Người hỗ trợ đã xác nhận đến chỗ khách.':'Tài xế đã xác nhận đến điểm đón.'):'')
const blocked=computed(()=>props.session.busy || !props.session.online)
function submit(){
 const action=confirmation.value;confirmation.value=null
 if(blocked.value)return
 if(action==='cancel')emit('cancel',reason.value.trim())
 else if(action==='progress' && stage.value)emit('progress',stage.value)
 else if(action==='confirm')emit('confirm')
}

</script>
<template>
 <section class="public-request-session" aria-label="Yêu cầu dịch vụ đang thực hiện">
  <div class="public-session-body">
  <div class="public-session-state"><CheckCircle2 :size="18"/>Đã kết nối dịch vụ</div>
  <h3>{{session.request.requirement || (session.request.requestKind==='ASSISTANCE'?'Yêu cầu hỗ trợ trực tiếp':'Kết nối di chuyển trực tiếp')}}</h3>
  <p class="public-session-provider"><Store :size="16"/>{{session.service?.name || 'Dịch vụ đã được chọn'}}</p>
  <div class="public-session-details">
   <p><Clock :size="16"/>{{ownConfirmed?(session.request.requestKind==='ASSISTANCE'?'Bạn đã xác nhận gặp nhau':'Bạn đã xác nhận hoàn tất'):'Hai bên đang thực hiện yêu cầu'}}</p>
   <p><MapPin :size="16"/>{{session.address || (session.request.categoryId ? 'Thực hiện tại vị trí khách đã công khai' : (session.request.requestKind==='ASSISTANCE' ? 'Điểm đến hỗ trợ đã chọn' : 'Điểm đón đã chọn'))}}</p>
   <button v-if="session.request?.pickup" type="button" class="public-session-focus" @click="emit('focus', session.request.pickup)"><MapPin :size="15"/>Xem vị trí trên bản đồ</button>
  </div>
  <p>{{session.request.requestKind==='ASSISTANCE'?'Hai bên xác nhận đã gặp nhau khi người hỗ trợ đến chỗ khách.':isCustomer?'Dịch vụ đã nhận thực hiện nhu cầu của bạn. Xác nhận khi dịch vụ đã hoàn tất.':'Khách đã chọn đề nghị của bạn. Thực hiện đúng nội dung và xác nhận khi hoàn tất.'}}</p>
  <p v-if="otherConfirmed" role="status" class="public-session-notice">{{isCustomer?'Dịch vụ':'Khách hàng'}} đã xác nhận {{session.request.requestKind==='ASSISTANCE'?'gặp nhau':'hoàn tất'}}.</p>
  <p class="public-session-notice">Bạn có thể đóng bảng và dùng bản đồ. Yêu cầu vẫn tiếp tục trong Đang xử lý.</p>
  <p v-if="session.service?.categorySlug==='an-uong' && session.service?.operatingStatus==='BUSY' && session.request.progress!=='READY' && !ownConfirmed && !otherConfirmed" role="status">Quán đang đông đúc, bạn có thể phải chờ.</p>
  <section v-if="session.routePreview || session.routeLoading || session.routeError" class="public-session-route" aria-label="Đường đến yêu cầu"><h4>Đường đến {{session.request.requestKind==='ASSISTANCE'?'chỗ khách':'vị trí yêu cầu'}}</h4><p v-if="session.routeLoading" role="status">Đang tính đường đi…</p><p v-else-if="session.routePreview"><strong>{{session.routePreview.durationText}}</strong> · {{session.routePreview.distanceText}}</p><p v-if="session.routeError" role="status">{{session.routeError}}</p></section>
  <p v-if="progressText" role="status">{{progressText}}</p>
  <p v-if="!session.online" role="alert">Đang ngoại tuyến. Tiến độ sẽ được cập nhật khi có kết nối.</p>
  <p v-if="session.error" role="alert">{{session.error}}</p>
  </div>
  <footer class="public-session-footer">
  <button v-if="!isCustomer && stage && !session.request.progress" class="public-session-confirm" type="button" :disabled="blocked" @click="confirmation='progress'">{{stage==='READY'?'Đã chuẩn bị xong món':(session.request.requestKind==='ASSISTANCE'?'Đã đến chỗ khách':'Đã đến điểm đón')}}</button>
  <button class="public-session-confirm" type="button" :disabled="blocked || ownConfirmed" @click="confirmation='confirm'"><CheckCircle2 :size="18"/>{{ownConfirmed?'Chờ bên còn lại xác nhận':session.request.requestKind==='ASSISTANCE'?'Xác nhận đã gặp nhau':'Xác nhận hoàn tất'}}</button>
  <button v-if="!cancelOpen" class="public-session-cancel" type="button" :disabled="blocked" @click="cancelOpen=true">Hủy kết nối</button>
  <form v-else @submit.prevent="confirmation='cancel'"><label>Lý do hủy<textarea v-model="reason" required maxlength="1000" rows="3"/></label><div class="public-session-cancel-actions"><button type="button" @click="cancelOpen=false"><X :size="15"/>Quay lại</button><button type="submit" :disabled="blocked || !reason.trim()">Xác nhận hủy</button></div></form>
  </footer>
  <ActionModal :is-open="!!confirmation" :type="confirmation==='cancel'?'danger':'confirm'" :title="confirmation==='cancel'?'Hủy yêu cầu đang xử lý?':confirmation==='progress'?'Xác nhận tiến độ?':'Xác nhận hoàn tất?'" :message="confirmation==='cancel'?'Kết nối với dịch vụ sẽ kết thúc. Chỉ hủy khi bạn không tiếp tục thực hiện; việc hủy sau ghép nối được ghi nhận.':confirmation==='progress'?'Chỉ xác nhận khi việc này đã diễn ra. Khách hàng sẽ nhận được thông báo.':session.request.requestKind==='ASSISTANCE'?'Hai bên xác nhận đã gặp nhau để kết thúc phiên kết nối và chuyển vào Lịch sử.':'Chỉ xác nhận khi yêu cầu đã thực hiện xong. Khi cả hai bên xác nhận, phiên kết thúc và chuyển vào Lịch sử.'" confirm-text="Xác nhận" cancel-text="Quay lại" :is-loading="blocked" @confirm="submit" @cancel="confirmation=null" @close="confirmation=null"/>
 </section>
</template>
<style scoped>
.public-request-session{padding:24px 20px;overflow:auto;flex:1;color:var(--text-main)}.public-session-state{display:flex;align-items:center;gap:8px;color:var(--map-primary-text);font-size:12px;font-weight:600}.public-request-session h3{font-size:20px;line-height:28px;font-weight:650;margin:18px 0 12px}.public-session-provider{display:flex;align-items:center;gap:8px;font-weight:600}.public-request-session p{font-size:13px;line-height:21px;margin:12px 0;color:var(--text-muted)}.public-session-details{padding:14px 0;margin:22px 0;border-block:1px solid var(--border-subtle)}.public-session-details p{display:flex;align-items:center;gap:8px}.public-session-confirm{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:13px;border-radius:8px;background:var(--color-primary);color:white;font-size:13px;font-weight:600;margin-top:26px}.public-session-confirm:disabled{opacity:.6}.public-session-cancel{display:block;margin:14px auto;font-size:12px;color:var(--text-muted)}.public-session-notice{color:var(--map-primary-text)!important}.public-request-session label{display:block;font-size:13px}.public-request-session textarea{width:100%;margin-top:8px;padding:10px;border:1px solid var(--border-subtle);border-radius:8px}.public-session-cancel-actions{display:flex;justify-content:space-between;gap:12px;margin-top:10px;font-size:12px}
</style>

<style scoped>
.public-request-session{padding:0;overflow:hidden;display:flex;flex-direction:column;min-height:0}.public-session-body{padding:20px;overflow-y:auto;min-height:0;flex:1;overscroll-behavior:contain}.public-session-body h3{padding:18px;background:var(--bg-surface-subtle);border-radius:12px;font-size:19px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}.public-session-footer{padding:16px 20px;border-top:1px solid var(--border-subtle);flex:none;max-height:45%;overflow-y:auto}.public-session-footer .public-session-confirm{margin-top:0;min-height:48px}.public-session-footer .public-session-confirm+.public-session-confirm{margin-top:10px}.public-session-footer .public-session-cancel{min-height:44px;margin:8px auto 0}.public-session-footer button:focus-visible{outline:2px solid var(--color-primary);outline-offset:3px}
</style>

<style scoped>.public-session-route{padding:16px;background:var(--bg-surface-subtle);border-radius:12px;margin:20px 0}.public-session-route h4{font-size:14px}.public-session-route strong{font-size:24px;color:var(--text-main)}.public-session-focus{display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:6px 0;font-size:13px;font-weight:600;color:var(--map-primary-text);cursor:pointer}</style>
