<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'
import { Plus, Trash2, UtensilsCrossed, ImagePlus } from 'lucide-vue-next'
import { api, API_BASE_URL } from '../../../services/api'
import ScheduleLanguages from './ScheduleLanguages.vue'
const props=defineProps<{modelValue:Record<string,any>}>()
const emit=defineEmits<{'update:modelValue':[Record<string,any>],busy:[boolean]}>()
const error=ref(''),uploading=ref<number|null>(null)
const failedImages=ref<Record<string,boolean>>({})
let active=true
onBeforeUnmount(()=>{active=false;emit('busy',false)})
function set(k:string,v:unknown){emit('update:modelValue',{...props.modelValue,[k]:v})}
function item(index:number,key:string,value:unknown){set('menu',(props.modelValue.menu||[]).map((m:any,i:number)=>i===index?{...m,[key]:value}:m))}
function add(){set('menu',[...(props.modelValue.menu||[]),{name:''}])}
function remove(index:number){set('menu',props.modelValue.menu.filter((_:unknown,i:number)=>i!==index))}
function toggle(value:string){const current=props.modelValue.diningOptions||[];set('diningOptions',current.includes(value)?current.filter((v:string)=>v!==value):[...current,value])}
async function upload(e:Event,index:number){
  const target=e.target as HTMLInputElement,file=target.files?.[0];if(!file)return
  error.value=''
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){error.value='Chọn ảnh JPG, PNG hoặc WebP không quá 5 MB.';target.value='';return}
  uploading.value=index;emit('busy',true)
  try{const data=new FormData();data.append('file',file);data.append('type','menu');const r=await api.upload<{url?:string,path?:string}>('/upload/image',data);const url=r.url||r.path;if(!url)throw new Error('Máy chủ chưa trả ảnh');if(active)item(index,'imageUrl',new URL(url,API_BASE_URL).href)}catch{error.value='Chưa tải được ảnh. Bạn có thể thử lại hoặc dùng biểu tượng mặc định.'}finally{uploading.value=null;emit('busy',false);target.value=''}
}
</script>
<template>
 <section class="category-config" aria-label="Cấu hình Ăn uống">
  <header><h3>Thông tin ăn uống</h3><p>Giới thiệu món và cách phục vụ để khách dễ lựa chọn trước khi liên hệ.</p></header>
  <fieldset class="config-section"><legend>Thực đơn tham khảo</legend><p>Thêm từng món với giá và ảnh tùy chọn. Không có ảnh sẽ dùng biểu tượng món ăn mặc định.</p>
   <div v-if="!modelValue.menu?.length" class="menu-empty"><UtensilsCrossed :size="24"/><span>Chưa thêm món nào. Bạn có thể bổ sung sau.</span></div>
   <article v-for="(dish,index) in modelValue.menu||[]" :key="index" class="menu-editor" :aria-label="`Món ${Number(index)+1}`">
    <div class="menu-photo"><img v-if="dish.imageUrl && !failedImages[dish.imageUrl]" :src="dish.imageUrl" alt="Ảnh món" @error="failedImages[dish.imageUrl]=true"/><UtensilsCrossed v-else :size="26" aria-label="Biểu tượng món ăn mặc định"/>
     <label class="upload-label"><ImagePlus :size="16"/>{{uploading===index?'Đang tải…':'Chọn ảnh'}}<input type="file" accept="image/jpeg,image/png,image/webp" :disabled="uploading!==null" :aria-label="`Ảnh món ${Number(index)+1}`" @change="upload($event,Number(index))"/></label>
     <button v-if="dish.imageUrl" type="button" class="text-action" :disabled="uploading!==null" @click="item(Number(index),'imageUrl',undefined)">Bỏ ảnh</button>
    </div>
    <div class="menu-fields"><div class="config-grid"><label>Tên món *<input :value="dish.name" maxlength="120" placeholder="Ví dụ: Cơm tấm sườn" @input="item(Number(index),'name',($event.target as HTMLInputElement).value)"/></label><label>Giá (đ)<input type="number" min="0" max="1000000000" :value="dish.price" placeholder="Chưa niêm yết" @input="item(Number(index),'price',($event.target as HTMLInputElement).value===''?undefined:Number(($event.target as HTMLInputElement).value))"/></label></div>
    <label>Mô tả ngắn<textarea rows="2" maxlength="500" :value="dish.description||''" placeholder="Thành phần, khẩu phần hoặc điểm đặc biệt" @input="item(Number(index),'description',($event.target as HTMLTextAreaElement).value)"/></label>
    <button type="button" class="text-action remove-dish" :disabled="uploading!==null" @click="remove(Number(index))"><Trash2 :size="16"/>Xóa món {{Number(index)+1}}</button></div>
   </article>
   <p v-if="error" role="alert" class="config-error">{{error}}</p>
   <button type="button" class="add-dish" :disabled="(modelValue.menu?.length||0)>=50 || uploading!==null" @click="add"><Plus :size="18"/>Thêm món</button>
  </fieldset>
  <fieldset class="config-section"><legend>Hình thức phục vụ</legend><div class="choice-buttons"><button v-for="option in [{value:'eat_in',label:'Dùng tại chỗ'},{value:'takeaway',label:'Mang đi'}]" :key="option.value" type="button" :aria-pressed="(modelValue.diningOptions||[]).includes(option.value)" @click="toggle(option.value)">{{option.label}}</button></div></fieldset>
  <ScheduleLanguages :model-value="modelValue" @update:model-value="emit('update:modelValue',$event)"/>
  <p>Giá gắn với từng món để tham khảo. Khách liên hệ trực tiếp để xác nhận giá và khả năng phục vụ.</p>
 </section>
</template>
