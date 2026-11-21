<script setup lang="ts">
import {ref,onMounted,onBeforeUnmount} from 'vue'
import {deliveryPrice,type DeliveryEstimate} from '../../utils/delivery-estimate'
import type {LocalConnection,ConnectionOffer} from '../../../../../packages/connections/src/model'
defineProps<{session:LocalConnection;offer:ConnectionOffer;serviceName?:string;busy:boolean;error?:string;estimate?:DeliveryEstimate|null}>()
const emit=defineEmits<{(e:'close'):void;(e:'confirm'):void}>()
const dialog=ref<HTMLDialogElement|null>(null)
onMounted(()=>dialog.value?.showModal?.())
onBeforeUnmount(()=>dialog.value?.close?.())
</script>
<template>
 <dialog ref="dialog" class="offer-review" aria-labelledby="offer-review-title" @cancel.prevent="!busy&&emit('close')">
  <h2 id="offer-review-title">Xác nhận kết nối dịch vụ</h2>
  <p v-if="serviceName">{{serviceName}}</p>
  <p><strong>{{session.details.summary}}</strong></p>
  <dl><div v-for="key in ['pickup','dropoff']" :key="key"><dt>{{key==='pickup'?'Điểm lấy':'Điểm giao'}}</dt><dd>{{session.details[key+'Address']||'Điểm đã chọn trên bản đồ'}}</dd></div></dl>
  <section><h3>Giá tham khảo của dịch vụ</h3><p><strong>{{deliveryPrice(estimate)}}</strong><template v-if="estimate"> · {{(estimate.distanceMeters/1000).toLocaleString('vi-VN',{maximumFractionDigits:1})}} km</template></p></section>
  <section><h3>Ghi chú của dịch vụ</h3><p>{{offer.terms}}</p></section>
  <p>Kết nối để trao đổi cách thực hiện và các khoản phát sinh với dịch vụ.</p>
  <p v-if="error" role="alert">{{error}}</p>
  <footer><button type="button" :disabled="busy" @click="emit('close')">Quay lại</button><button class="primary" type="button" :disabled="busy" @click="emit('confirm')">{{busy?'Đang kết nối…':'Chấp nhận và kết nối'}}</button></footer>
 </dialog>
</template>
<style scoped>
.offer-review{position:fixed;inset:0;margin:auto;padding:24px;width:min(460px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;background:var(--bg-surface);color:var(--text-main);border:1px solid var(--border-subtle);border-radius:16px}.offer-review::backdrop{background:#112b2866}.offer-review h2{font-size:19px;font-weight:650}.offer-review h3,.offer-review dt{font-size:12px;color:var(--text-muted)}.offer-review p{font-size:14px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0}.offer-review dl{display:grid;gap:10px}.offer-review dl>div,.offer-review section{padding:14px;background:var(--bg-surface-subtle);border:1px solid var(--border-subtle);border-radius:8px}.offer-review dd{font-size:14px;line-height:1.6;margin-top:4px}.offer-review section{margin-top:14px}.offer-review footer{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;margin-top:20px}.offer-review button{min-height:44px;padding:10px 14px;border-radius:8px;cursor:pointer}.offer-review .primary{background:var(--color-primary);color:white}.offer-review button:disabled{opacity:.5}.offer-review :focus-visible{outline:2px solid var(--color-primary);outline-offset:3px}
</style>
