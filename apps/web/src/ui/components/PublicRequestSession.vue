<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import ActionModal from './ActionModal.vue'
import ConnectionChatRoom from './ConnectionChatRoom.vue'
import {AlertCircle,BellRing,CheckCircle2,MapPin,MessageCircle,Store,Clock,X} from 'lucide-vue-next'
import type {ConnectionEvent} from '../../../../../packages/connections/src/model'
const props=defineProps<{session:any}>()
const emit=defineEmits<{(e:'confirm'):void;(e:'cancel',reason:string):void;(e:'progress',progress:string):void;(e:'focus',point:{lat:number;lng:number}):void;(e:'send-message',text:string):void;(e:'refresh'):void;(e:'share-location'):void;(e:'stop-sharing'):void}>()
const isCustomer=computed(()=>props.session.request.customerId===props.session.actorId)
const isDirectBooking=computed(()=>!props.session.request.categoryId)
const isMeetingFlow=computed(()=>props.session.request.requestKind==='ASSISTANCE' || isDirectBooking.value || stage.value==='ARRIVED')
const ownConfirmed=computed(()=>!!(isCustomer.value?props.session.booking?.customerConfirmedAt:props.session.booking?.providerConfirmedAt))
const otherConfirmed=computed(()=>!!(isCustomer.value?props.session.booking?.providerConfirmedAt:props.session.booking?.customerConfirmedAt))
const cancelOpen=ref(false),reason=ref(''),confirmation=ref<'confirm'|'cancel'|'progress'|null>(null)
const chatOpen=ref(false),chatDraft=ref('')
watch([()=>props.session.request.id,()=>props.session.actorId,()=>props.session.request.status],()=>{confirmation.value=null;cancelOpen.value=false;reason.value='';chatOpen.value=false;chatDraft.value=''},{flush:'sync'})
const chatPeer=computed(()=>isCustomer.value?(props.session.service?.name||'Dịch vụ đã được chọn'):'Khách hàng')
const chatTitle=computed(()=>props.session.request.requirement||(props.session.request.requestKind==='ASSISTANCE'?'Yêu cầu hỗ trợ trực tiếp':'Kết nối dịch vụ trực tiếp'))
const chatMessages=computed<ConnectionEvent[]>(()=>
 (Array.isArray(props.session.booking?.messages)?props.session.booking.messages:[]).map((m:any,idx:number)=>({
  version:idx+1,
  actorId:String(m.actorId||''),
  type:'message',
  data:{text:String(m.text||'')},
  createdAt:m.at?new Date(m.at).toISOString():undefined,
 }))
)
function sendChat(text:string){
 if(blocked.value)return
 chatDraft.value=''
 emit('send-message',text)
}
const categorySlug=computed(()=>props.session.category?.slug ?? props.session.service?.categorySlug ?? null)
const stage=computed(()=>categorySlug.value==='an-uong'?'READY':(props.session.request?.requestKind==='ASSISTANCE' || ['di-chuyen','van-tai','di-chuyen-van-tai','sua-chua-cuu-ho'].includes(categorySlug.value))?'ARRIVED':null)
const readyForConfirm=computed(()=>!stage.value || props.session.request.progress===stage.value)
const waitingStageText=computed(()=>stage.value==='READY'?'Đang chờ quán xác nhận chuẩn bị xong món.':props.session.request?.requestKind==='ASSISTANCE'?'Đang chờ người hỗ trợ xác nhận đã đến chỗ khách.':'Đang chờ tài xế xác nhận đã đến điểm đón.')
const progressText=computed(()=>props.session.request.progress==='READY'?'Quán đã xác nhận chuẩn bị xong món.':props.session.request.progress==='ARRIVED'?(props.session.request.requestKind==='ASSISTANCE'?'Người hỗ trợ đã xác nhận đến chỗ khách.':'Tài xế đã xác nhận đến điểm đón.'):'')
const blocked=computed(()=>props.session.busy || !props.session.online)
function submit(){
 const action=confirmation.value;confirmation.value=null
 if(blocked.value)return
 if(action==='cancel')emit('cancel',reason.value.trim())
 else if(action==='progress' && stage.value && !readyForConfirm.value)emit('progress',stage.value)
 else if(action==='confirm' && readyForConfirm.value)emit('confirm')
}

</script>
<template>
 <section class="public-request-session" aria-label="Yêu cầu dịch vụ đang thực hiện">
  <ConnectionChatRoom
   v-if="chatOpen && session.request.status==='ACCEPTED'"
   :peer="chatPeer"
   :title="chatTitle"
   :actor-id="session.actorId || ''"
   :messages="chatMessages"
   :draft="chatDraft"
   :verified="session.request.status==='ACCEPTED'"
   :busy="blocked"
   :refreshing="false"
   :error="session.error"
   @update:draft="chatDraft=$event"
   @back="chatOpen=false"
   @refresh="emit('refresh')"
   @send="sendChat"
  />
  <template v-else>
  <div class="public-session-body">
  <div class="public-session-state"><CheckCircle2 :size="18"/>Đã kết nối dịch vụ</div>
  <h3>{{session.request.requirement || (session.request.requestKind==='ASSISTANCE'?'Yêu cầu hỗ trợ trực tiếp':'Kết nối di chuyển trực tiếp')}}</h3>
  <p class="public-session-provider"><Store :size="16"/>{{session.service?.name || 'Dịch vụ đã được chọn'}}</p>
  <button
   v-if="session.request.status==='ACCEPTED'"
   type="button"
   class="public-session-chat-btn"
   @click="chatOpen=true"
  >
   <MessageCircle :size="16"/>
   <span>Mở kênh chat với {{isCustomer?'dịch vụ':'khách hàng'}}</span>
   <b v-if="chatMessages.length">{{chatMessages.length}}</b>
  </button>
  <div class="public-session-details">
   <p><Clock :size="16"/>{{ownConfirmed?(isMeetingFlow?'Bạn đã xác nhận đã gặp nhau':'Bạn đã xác nhận hoàn tất'):'Hai bên đang thực hiện yêu cầu'}}</p>
   <p><MapPin :size="16"/>{{session.address || (session.request.categoryId ? 'Thực hiện tại vị trí khách đã công khai' : (session.request.requestKind==='ASSISTANCE' ? 'Điểm đến hỗ trợ đã chọn' : 'Điểm đón đã chọn'))}}</p>
   <button v-if="session.request?.pickup" type="button" class="public-session-focus" @click="emit('focus', session.request.pickup)"><MapPin :size="15"/>Xem vị trí trên bản đồ</button>
   <div v-if="isMeetingFlow && session.request.status==='ACCEPTED'" class="public-session-gps">
    <button v-if="!session.gpsSharing" type="button" class="public-session-focus" :disabled="blocked" @click="emit('share-location')"><MapPin :size="15"/>Chia sẻ vị trí riêng tư</button>
    <button v-else type="button" class="public-session-focus" :disabled="blocked" @click="emit('stop-sharing')"><X :size="15"/>Dừng chia sẻ vị trí</button>
   </div>
  </div>
  <div v-if="progressText" role="status" class="public-session-milestone public-session-milestone--progress">
   <span class="milestone-badge" aria-hidden="true"><BellRing :size="16"/></span>
   <div class="milestone-content">
    <span class="milestone-label">Cập nhật tiến độ</span>
    <strong class="milestone-text">{{progressText}}</strong>
   </div>
  </div>
  <div v-if="otherConfirmed" role="status" class="public-session-milestone public-session-milestone--confirmed">
   <span class="milestone-badge" aria-hidden="true"><CheckCircle2 :size="16"/></span>
   <div class="milestone-content">
    <span class="milestone-label">Xác nhận từ bên còn lại</span>
    <strong class="milestone-text">{{isCustomer?'Dịch vụ':'Khách hàng'}} đã xác nhận {{isMeetingFlow?'gặp nhau':'hoàn tất'}}.</strong>
   </div>
  </div>
  <p>{{session.request.requestKind==='ASSISTANCE'?'Hai bên xác nhận đã gặp nhau khi người hỗ trợ đến chỗ khách.':isCustomer?'Dịch vụ đã nhận thực hiện nhu cầu của bạn. Xác nhận khi hai bên đã gặp nhau hoặc hoàn tất.':isDirectBooking?'Bạn đã tiếp nhận yêu cầu trực tiếp từ khách hàng. Di chuyển đến điểm đón và xác nhận khi đã gặp nhau.':'Khách đã chọn đề nghị của bạn. Thực hiện đúng nội dung và xác nhận khi hoàn tất.'}}</p>
  <p class="public-session-notice">Bạn có thể đóng bảng và dùng bản đồ. Yêu cầu vẫn tiếp tục trong Đang xử lý.</p>
  <p v-if="session.service?.categorySlug==='an-uong' && session.service?.operatingStatus==='BUSY' && session.request.progress!=='READY' && !ownConfirmed && !otherConfirmed" role="status">Quán đang đông đúc, bạn có thể phải chờ.</p>
  <section v-if="session.routePreview || session.routeLoading || session.routeError" class="public-session-route" aria-label="Đường đến yêu cầu"><h4>Đường đến {{session.request.requestKind==='ASSISTANCE'?'chỗ khách':'vị trí yêu cầu'}}</h4><p v-if="session.routeLoading" role="status">Đang tính đường đi…</p><p v-else-if="session.routePreview"><strong>{{session.routePreview.durationText}}</strong> · {{session.routePreview.distanceText}}</p><p v-if="session.routeError" role="status">{{session.routeError}}</p></section>
  <p v-if="!session.online" role="alert">Đang ngoại tuyến. Tiến độ sẽ được cập nhật khi có kết nối.</p>
  </div>
  <footer class="public-session-footer">
  <div v-if="session.error" role="alert" class="public-session-error">
   <AlertCircle :size="16" class="error-icon"/>
   <span>{{session.error}}</span>
  </div>
  <button v-if="!readyForConfirm && !isCustomer && stage" class="public-session-confirm" type="button" :disabled="blocked" @click="confirmation='progress'">{{stage==='READY'?'Đã chuẩn bị xong món':(session.request.requestKind==='ASSISTANCE'?'Đã đến chỗ khách':'Đã đến điểm đón')}}</button>
  <p v-else-if="!readyForConfirm && isCustomer" role="status" class="public-session-waiting">{{waitingStageText}}</p>
  <button v-if="readyForConfirm" class="public-session-confirm" type="button" :disabled="blocked || ownConfirmed" @click="confirmation='confirm'"><CheckCircle2 :size="18"/>{{ownConfirmed?'Chờ bên còn lại xác nhận':isMeetingFlow?'Xác nhận đã gặp nhau':'Xác nhận hoàn tất'}}</button>
  <button v-if="!cancelOpen" class="public-session-cancel" type="button" :disabled="blocked" @click="cancelOpen=true">Hủy kết nối</button>
  <form v-else @submit.prevent="confirmation='cancel'"><label>Lý do hủy<textarea v-model="reason" required maxlength="1000" rows="3"/></label><div class="public-session-cancel-actions"><button type="button" @click="cancelOpen=false"><X :size="15"/>Quay lại</button><button type="submit" :disabled="blocked || !reason.trim()">Xác nhận hủy</button></div></form>
  </footer>
  </template>
  <ActionModal :is-open="!!confirmation" :type="confirmation==='cancel'?'danger':'confirm'" :title="confirmation==='cancel'?'Hủy yêu cầu đang xử lý?':confirmation==='progress'?'Xác nhận tiến độ?':isMeetingFlow?'Xác nhận đã gặp nhau?':'Xác nhận hoàn tất?'" :message="confirmation==='cancel'?'Kết nối với dịch vụ sẽ kết thúc. Chỉ hủy khi bạn không tiếp tục thực hiện; việc hủy sau ghép nối được ghi nhận.':confirmation==='progress'?'Chỉ xác nhận khi việc này đã diễn ra. Khách hàng sẽ nhận được thông báo.':isMeetingFlow?'Hai bên xác nhận đã gặp nhau để kết thúc phiên kết nối và chuyển vào Lịch sử.':'Chỉ xác nhận khi yêu cầu đã thực hiện xong. Khi cả hai bên xác nhận, phiên kết thúc và chuyển vào Lịch sử.'" confirm-text="Xác nhận" cancel-text="Quay lại" :is-loading="blocked" @confirm="submit" @cancel="confirmation=null" @close="confirmation=null"/>
 </section>
</template>
<style scoped>
.public-request-session{padding:0;overflow:hidden;display:flex;flex-direction:column;flex:1;height:100%;min-height:0;color:var(--text-main)}
.public-session-body{padding:20px;overflow-y:auto;min-height:0;flex:1;overscroll-behavior:contain}
.public-session-state{display:flex;align-items:center;gap:8px;color:var(--map-primary-text);font-size:12px;font-weight:600}
.public-request-session h3{font-size:19px;line-height:1.6;font-weight:650;margin:18px 0 12px;padding:18px;background:var(--bg-surface-subtle);border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.public-session-provider{display:flex;align-items:center;gap:8px;font-weight:600}
.public-session-chat-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin:12px 0 4px;padding:11px 14px;min-height:44px;border-radius:10px;border:1.5px solid color-mix(in srgb,var(--color-primary,#0f766e) 35%,transparent);background:color-mix(in srgb,var(--color-primary,#0f766e) 10%,var(--bg-surface,#ffffff));color:var(--map-primary-text,#0f6e56);font-size:13px;font-weight:650;cursor:pointer}
.public-session-chat-btn:hover{background:color-mix(in srgb,var(--color-primary,#0f766e) 16%,var(--bg-surface,#ffffff))}
.public-session-chat-btn b{min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--color-primary,#0f766e);color:#fff;font-size:11px;display:inline-flex;align-items:center;justify-content:center}
.public-request-session p{font-size:13px;line-height:21px;margin:12px 0;color:var(--text-muted)}
.public-session-details{padding:14px 0;margin:22px 0;border-block:1px solid var(--border-subtle)}
.public-session-details p{display:flex;align-items:center;gap:8px}
.public-session-focus{display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:6px 0;font-size:13px;font-weight:600;color:var(--map-primary-text);cursor:pointer}
.public-session-milestone{display:flex;align-items:flex-start;gap:12px;padding:13px 14px;margin:14px 0;border-radius:12px;background:#e6f7f2;background:color-mix(in srgb,var(--color-primary,#0f766e) 14%,var(--bg-surface,#ffffff));border:1.5px solid color-mix(in srgb,var(--color-primary,#0f766e) 45%,transparent);border-left:5px solid var(--color-primary,#0f766e);box-shadow:0 4px 12px color-mix(in srgb,var(--color-primary,#0f766e) 14%,transparent)}
.milestone-badge{width:30px;height:30px;border-radius:999px;background:var(--color-primary,#0f766e);color:#ffffff;display:flex;align-items:center;justify-content:center;flex:none;margin-top:1px}
.milestone-content{display:flex;flex-direction:column;gap:2px;min-width:0}
.milestone-label{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--map-primary-text,#0f6e56)}
.milestone-text{font-size:14px;font-weight:700;line-height:1.4;color:var(--text-main,#0f172a)}
.public-session-notice{color:var(--map-primary-text)!important}
.public-session-route{padding:16px;background:var(--bg-surface-subtle);border-radius:12px;margin:20px 0}
.public-session-route h4{font-size:14px}
.public-session-route strong{font-size:24px;color:var(--text-main)}
.public-session-footer{padding:16px 20px;border-top:1px solid var(--border-subtle);flex:none;max-height:45%;overflow-y:auto}
.public-session-error{display:flex;align-items:flex-start;gap:8px;padding:10px 12px;margin-bottom:10px;border-radius:10px;background:color-mix(in srgb,#dc2626 10%,var(--bg-surface,#ffffff));border:1.5px solid color-mix(in srgb,#dc2626 40%,transparent);border-left:4px solid #dc2626;color:#991b1b;font-size:13px;font-weight:600;line-height:1.45}
.error-icon{flex:none;margin-top:2px;color:#dc2626}
.public-session-waiting{font-size:13px!important;font-weight:600;text-align:center;color:var(--map-primary-text,#0f6e56)!important;padding:10px 12px;margin:0 0 8px!important;border-radius:8px;background:var(--bg-surface-subtle)}
.public-session-confirm{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:13px;min-height:48px;border-radius:8px;background:var(--color-primary);color:white;font-size:13px;font-weight:600;margin-top:0}
.public-session-confirm+.public-session-confirm{margin-top:10px}
.public-session-confirm:disabled{opacity:.6}
.public-session-cancel{display:block;min-height:44px;margin:8px auto 0;font-size:12px;color:var(--text-muted)}
.public-session-footer button:focus-visible{outline:2px solid var(--color-primary);outline-offset:3px}
.public-request-session label{display:block;font-size:13px}
.public-request-session textarea{width:100%;margin-top:8px;padding:10px;border:1px solid var(--border-subtle);border-radius:8px}
.public-session-cancel-actions{display:flex;justify-content:space-between;gap:12px;margin-top:10px;font-size:12px}
</style>
