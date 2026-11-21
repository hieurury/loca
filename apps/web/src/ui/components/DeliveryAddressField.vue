<script setup lang="ts">
import {ref,watch,onUnmounted,nextTick,useId} from 'vue'
import {MapPin,LocateFixed,Search} from 'lucide-vue-next'
import {serviceApiService} from '../../services/service.service'
import {reverseMapAddress} from '../../utils/live-address'
const props=withDefaults(defineProps<{label:string;point:{lat:number;lng:number}|null;address:string;draggable?:boolean}>(),{draggable:true})
const emit=defineEmits<{(e:'point',v:{lat:number;lng:number}|null):void;(e:'address',v:string):void;(e:'pick'):void;(e:'locate'):void}>()
const coordinates=(point:{lat:number;lng:number})=>`${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`
const query=ref(props.address||(props.point?coordinates(props.point):'')),suggestions=ref<any[]>([]),loading=ref(false),error=ref('')
const listId=useId(),activeIndex=ref(-1)
let timer:ReturnType<typeof setTimeout>|undefined,generation=0,closed=false
watch(()=>props.address,v=>{query.value=v})
watch(()=>props.point,async (p,previous)=>{
 clearTimeout(timer);const g=++generation;loading.value=false;if(!p)return
 if(previous===undefined&&props.address.trim()){query.value=props.address;return}
 const fallback=coordinates(p)
 query.value=fallback;emit('address',fallback);loading.value=true;error.value=''
 try{const address=await reverseMapAddress([p.lng,p.lat]);if(g!==generation)return;query.value=address||fallback;emit('address',query.value)}
 catch{if(g===generation)error.value='Chưa tra được địa chỉ. Bạn có thể ghi tên địa chỉ cho điểm đã chọn.'}
 finally{if(g===generation)loading.value=false}
},{deep:true,immediate:true})
async function input(){
 const value=query.value;generation++;clearTimeout(timer);emit('point',null);emit('address',value);error.value='';suggestions.value=[];activeIndex.value=-1
 await nextTick()
 if(closed||query.value!==value)return
 clearTimeout(timer);const g=++generation;if(value.trim().length<3)return
 timer=setTimeout(async()=>{if(g!==generation)return;loading.value=true;try{const rows=await serviceApiService.placeAutocomplete(value);if(g===generation){suggestions.value=rows;activeIndex.value=-1}}catch{if(g===generation)error.value='Chưa tải được gợi ý. Bạn có thể tìm lại hoặc chọn trên bản đồ.'}finally{if(g===generation)loading.value=false}},450)
}
async function choose(item:any){clearTimeout(timer);const g=++generation;loading.value=true;try{const data=await serviceApiService.placeDetail(item.place_id);if(g!==generation)return;const p=(data?.result||data)?.geometry?.location;if(!Number.isFinite(p?.lat)||!Number.isFinite(p?.lng))throw Error();suggestions.value=[];activeIndex.value=-1;query.value=item.description||item.name;emit('address',query.value);emit('point',{lat:p.lat,lng:p.lng})}catch{if(g===generation)error.value='Không tìm được tọa độ. Hãy chọn trên bản đồ.'}finally{if(g===generation)loading.value=false}}
async function resolve(){clearTimeout(timer);const g=++generation;loading.value=false;suggestions.value=[];activeIndex.value=-1;error.value='';const match=query.value.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);if(match){const lat=Number(match[1]),lng=Number(match[2]);if(Math.abs(lat)<=90&&Math.abs(lng)<=180){emit('point',{lat,lng});return}}loading.value=true;try{const p=await serviceApiService.forwardGeocode(query.value);if(g!==generation)return;if(!p)throw Error();emit('point',{lat:p.latitude,lng:p.longitude});emit('address',p.formattedAddress||query.value)}catch{if(g===generation)error.value='Không xác định được điểm từ địa chỉ. Hãy chọn trên bản đồ.'}finally{if(g===generation)loading.value=false}}
function dismiss(){clearTimeout(timer);generation++;suggestions.value=[];activeIndex.value=-1;loading.value=false}
function keydown(event:KeyboardEvent){
 if(event.isComposing)return
 if(event.key==='Escape'){event.preventDefault();event.stopPropagation?.();dismiss()}
 else if(['ArrowDown','ArrowUp'].includes(event.key) && suggestions.value.length){event.preventDefault();activeIndex.value=(activeIndex.value+(event.key==='ArrowDown'?1:-1)+suggestions.value.length)%suggestions.value.length}
 else if(event.key==='Enter'){event.preventDefault();const item=suggestions.value[activeIndex.value];void (item?choose(item):resolve())}
}
onUnmounted(()=>{closed=true;clearTimeout(timer);generation++})
</script>
<template>
 <section class="delivery-address">
  <label>{{label}}<span class="address-input"><Search :size="18" aria-hidden="true"/><input v-model="query" type="text" role="combobox" aria-autocomplete="list" :aria-expanded="suggestions.length>0" :aria-controls="suggestions.length?listId:undefined" :aria-activedescendant="activeIndex>=0?`${listId}-${activeIndex}`:undefined" :aria-label="label" placeholder="Nhập địa chỉ hoặc tọa độ" autocomplete="off" @input="input" @keydown="keydown" @blur="dismiss"/></span></label>
  <small v-if="point" class="coordinates">{{point.lat.toFixed(6)}}, {{point.lng.toFixed(6)}} · {{draggable?'Kéo ghim trên bản đồ để chỉnh vị trí':'Đã đánh dấu trên bản đồ'}}</small>
  <small v-if="loading" role="status">Đang tìm địa chỉ…</small><p v-if="error" role="alert">{{error}}</p>
  <ul v-if="suggestions.length" :id="listId" role="listbox" :aria-label="'Gợi ý '+label"><li v-for="(s,index) in suggestions" :key="s.place_id" role="presentation"><button :id="`${listId}-${index}`" type="button" role="option" :aria-selected="index===activeIndex" tabindex="-1" @pointerdown.prevent @click="choose(s)">{{s.description||s.name}}</button></li></ul>
  <div class="address-actions"><button type="button" @click="emit('pick')"><MapPin :size="16"/>Chọn trên map</button><button type="button" @click="emit('locate')"><LocateFixed :size="16"/>Vị trí của tôi</button><button type="button" :disabled="!query.trim()||loading" @click="resolve"><Search :size="16"/>Tìm</button></div>
 </section>
</template>
<style scoped>
.delivery-address{position:relative;margin:18px 0}.delivery-address label{display:grid;gap:9px;font-weight:650}.address-input{display:flex;align-items:center;gap:8px;border:1px solid var(--border-subtle);border-radius:8px;padding:0 10px;background:var(--bg-surface)}.address-input input{width:100%;min-width:0;padding:13px 0;background:transparent;border:0;outline:none;color:var(--text-main);font:inherit}.address-input:focus-within{outline:2px solid var(--color-primary)}.coordinates{display:block;margin-top:7px;color:var(--text-muted);font-size:11px;line-height:1.5}.address-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.address-actions button{display:flex;align-items:center;gap:5px;color:var(--color-primary);font:inherit;font-size:13px;padding:9px 8px;cursor:pointer;min-height:44px}.delivery-address ul{max-height:180px;overflow:auto;border:1px solid var(--border-subtle);border-radius:8px;margin:8px 0}.delivery-address li button{padding:12px;text-align:left;width:100%;cursor:pointer}.delivery-address li+li{border-top:1px solid var(--border-subtle)}.delivery-address p{font-size:12px;color:var(--text-muted)}
</style>

<style scoped>
.address-actions{justify-content:space-between}.address-actions button{border-radius:8px;background:var(--bg-surface-subtle);color:var(--text-main)}.address-actions button:hover,.delivery-address [aria-selected=true]{background:var(--color-primary-subtle,var(--bg-surface-subtle));color:var(--text-main)}.address-actions button:focus-visible,.delivery-address li button:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}.address-actions button:disabled{opacity:.5;cursor:not-allowed}.delivery-address input{font-weight:450;caret-color:var(--color-primary)}.delivery-address input::placeholder{color:var(--text-muted)}.coordinates{font-size:12px;overflow-wrap:anywhere}.delivery-address label{font-size:14px}.delivery-address p{line-height:1.6}.delivery-address ul{list-style:none;padding:0}.delivery-address li button{font-size:14px;line-height:1.5;min-height:44px;color:var(--text-main)}
</style>
