<script setup lang="ts">
import { ref, watch } from 'vue'
import { ArrowRight } from 'lucide-vue-next'
const props=defineProps<{
 request:any; actorId:string; busy:boolean; provider:boolean; services:any[]; offers:any[];
 seconds:(at:number)=>number; action:(command:any)=>Promise<any>; radarKm:number;
}>()
const rejecting=ref(false), cancelling=ref(false), reason=ref('')
watch(()=>props.request.id,()=>{rejecting.value=false;cancelling.value=false;reason.value=''})
async function confirm(type:'reject'|'cancel'){
 const result=await props.action({type,requestId:props.request.id,...(type==='cancel'?{expectedStatus:props.request.status}:{}),reason:reason.value.trim()})
 if(result){rejecting.value=false;cancelling.value=false;reason.value=''}
}
</script>
<template>
 <div class="request-actions">
  <template v-if="request.status==='PENDING_ACCEPTANCE' && provider">
   <form v-if="rejecting" @submit.prevent="confirm('reject')">
    <label :for="'reject-reason-'+request.id">Lý do từ chối</label>
    <textarea :id="'reject-reason-'+request.id" v-model="reason" required maxlength="1000" rows="3" placeholder="Cho khách biết vì sao bạn chưa thể nhận yêu cầu"/>
    <div class="action-row"><button class="primary" :disabled="busy || !reason.trim() || !seconds(request.expiresAt)">Xác nhận từ chối</button><button type="button" :disabled="busy" @click="rejecting=false;reason=''">Quay lại</button></div>
   </form>
   <div v-else class="action-row"><button :disabled="busy || !seconds(request.expiresAt)" @click="rejecting=true;reason=''">Từ chối</button><button class="primary" :disabled="busy || !seconds(request.expiresAt)" @click="action({type:'accept',requestId:request.id})">Nhận yêu cầu<ArrowRight :size="18"/></button></div>
  </template>
  <template v-if="request.status==='PENDING_OFFERS' && request.customerId!==actorId">
   <button v-for="s in services" :key="s.id" class="primary wide" :disabled="busy || (request.categoryId?!s.publicRequestAvailable:!s.available) || !seconds(request.expiresAt) || offers.some(o=>o.serviceId===s.id && o.status==='PENDING')" @click="action({type:'offer',requestId:request.id,serviceId:s.id,radarKm})">{{services.length>1?`Gửi đề nghị · ${s.name}`:'Gửi đề nghị'}}<ArrowRight :size="18"/></button>
   <button v-for="offer in offers.filter(o=>o.status==='PENDING')" :key="offer.id" class="wide" :disabled="busy" @click="action({type:'withdrawOffer',offerId:offer.id})">Rút đề nghị</button>
  </template>
  <template v-if="(['PENDING_ACCEPTANCE','PENDING_OFFERS'].includes(request.status) && request.customerId===actorId) || request.status==='ACCEPTED'">
   <form v-if="cancelling" @submit.prevent="confirm('cancel')">
    <label>Lý do hủy<textarea v-model="reason" required maxlength="1000" rows="3"/></label>
    <p>Hủy sẽ đóng kết nối và chia sẻ vị trí; trường hợp hủy được xem xét riêng, không tự động tính phạt.</p>
    <div class="action-row"><button type="button" @click="cancelling=false">Giữ yêu cầu</button><button class="primary" :disabled="busy || !reason.trim()">Xác nhận hủy</button></div>
   </form>
   <button v-else class="wide" :disabled="busy" @click="request.status==='ACCEPTED'?(cancelling=true):(action({type:'cancel',requestId:request.id,expectedStatus:request.status}))">Hủy yêu cầu</button>
  </template>
 </div>
</template>
<style scoped>
.request-actions{display:grid;gap:10px}.action-row{display:flex;gap:10px;margin-top:10px}.action-row>button{flex:1}.wide{width:100%}button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:12px 14px;border-radius:8px;background:var(--bg-surface-subtle);color:var(--text-main);font-size:14px;font-weight:650;cursor:pointer}.primary{background:var(--color-primary);color:white}button:disabled{opacity:.5;cursor:not-allowed}button:focus-visible,textarea:focus-visible{outline:2px solid var(--color-primary);outline-offset:3px}label{display:grid;gap:8px;font-size:14px}textarea{width:100%;resize:vertical;max-height:120px;padding:12px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-app);color:var(--text-main);font:inherit}p{font-size:12px;line-height:1.5;margin:8px 0}
</style>
