<script setup lang="ts">
import {computed, ref, watch, nextTick, onBeforeUnmount} from 'vue'
import {X, AlertTriangle} from 'lucide-vue-next'
const props=withDefaults(defineProps<{action:string;busy:boolean;received?:boolean;error?:string;cancelTitle?:string;maxLength?:number;requireReason?:boolean}>(),{requireReason:true})
const title=computed(()=>({reject:'Từ chối yêu cầu',endConnection:'Kết thúc kết nối',report:'Báo vấn đề'} as Record<string,string>)[props.action]||(props.cancelTitle ?? 'Hủy yêu cầu giao hàng'))
const emit=defineEmits<{(e:'close'):void;(e:'confirm',reason:string):void}>()
const dialog=ref<HTMLDialogElement|null>(null),field=ref<HTMLTextAreaElement|null>(null),reason=ref('')
watch(()=>props.action,async value=>{if(!value){dialog.value?.close?.();return}reason.value='';await nextTick();dialog.value?.showModal?.();field.value?.focus?.()},{immediate:true})
onBeforeUnmount(()=>dialog.value?.close?.())
</script>
<template>
 <dialog ref="dialog" class="delivery-reason-dialog" aria-labelledby="delivery-reason-title" @cancel.prevent="!busy&&emit('close')" @click="e=>{if(e.target===dialog&&!busy)emit('close')}">
  <form @submit.prevent="(!requireReason||reason.trim())&&!busy&&emit('confirm',reason.trim())">
   <header><h2 id="delivery-reason-title"><AlertTriangle :size="20"/>{{title}}</h2><button type="button" aria-label="Đóng hộp thoại xác nhận" :disabled="busy" @click="emit('close')"><X :size="20"/></button></header>
   <p>{{!requireReason?'Yêu cầu chưa được kết nối. Bạn có muốn hủy yêu cầu này?':action==='endConnection'?'Dừng trao đổi và chia sẻ vị trí trong LOCA. Hai bên vẫn cần tự giải quyết thỏa thuận dịch vụ.':action==='report'?'Nêu vấn đề để được xem xét. Phản ánh không tự kết thúc kết nối hay xác định bên vi phạm.':received?'Hàng đã được lấy. Yêu cầu sẽ chuyển sang cần xử lý; hãy ghi rõ tình trạng hàng.':'Lý do sẽ được gửi đến bên còn lại.'}}</p>
   <template v-if="requireReason"><label for="delivery-reason">Lý do <span>(bắt buộc)</span></label>
   <textarea id="delivery-reason" ref="field" v-model="reason" required :maxlength="maxLength ?? 1000" rows="4" placeholder="Nhập lý do và thông tin cần trao đổi…" :disabled="busy"/></template>
   <p v-if="error" class="reason-error" role="alert">{{error}}</p>
   <footer><button type="button" :disabled="busy" @click="emit('close')">Quay lại</button><button class="danger" type="submit" :disabled="busy||(requireReason&&!reason.trim())">{{busy?'Đang gửi…':action==='reject'?'Xác nhận từ chối':action==='endConnection'?'Xác nhận kết thúc':action==='report'?'Gửi phản ánh':'Xác nhận hủy'}}</button></footer>
  </form>
 </dialog>
</template>
<style scoped>
.delivery-reason-dialog{position:fixed;inset:0;margin:auto;width:min(440px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;border:0;border-radius:16px;padding:24px;background:var(--bg-surface);color:var(--text-main);box-shadow:0 16px 48px #0003}.delivery-reason-dialog::backdrop{background:#112b2866}.delivery-reason-dialog header{display:flex;align-items:start;gap:12px;justify-content:space-between}.delivery-reason-dialog h2{font-size:18px;font-weight:650;display:flex;gap:8px;align-items:center}.delivery-reason-dialog header button{padding:4px}.delivery-reason-dialog p{font-size:14px;line-height:1.6;margin:16px 0}.delivery-reason-dialog label{display:block;font-size:14px;font-weight:600;margin-bottom:8px}.delivery-reason-dialog label span{font-weight:400;color:var(--text-muted)}.delivery-reason-dialog textarea{width:100%;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-surface-subtle);color:var(--text-main);padding:12px;font:inherit;resize:vertical}.delivery-reason-dialog footer{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:10px;margin-top:20px}.delivery-reason-dialog button{cursor:pointer;min-height:40px;border-radius:8px;padding:8px 14px}.delivery-reason-dialog .danger{background:#b42318;color:white}.delivery-reason-dialog button:disabled{opacity:.5;cursor:default}.delivery-reason-dialog :focus-visible{outline:2px solid var(--color-primary);outline-offset:3px}.reason-error{color:#b42318}
</style>
<style>
.dark .delivery-reason-dialog .reason-error{color:#ffb4ab}
</style>
