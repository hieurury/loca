<script setup lang="ts">
import ScheduleLanguages from './ScheduleLanguages.vue'
import { vehicles } from './options'
const props=defineProps<{modelValue:Record<string,any>}>()
const emit=defineEmits<{'update:modelValue':[Record<string,any>]}>()
function set(k:string,v:unknown){emit('update:modelValue',{...props.modelValue,[k]:v})}
</script>
<template>
 <section class="category-config" aria-label="Cấu hình Di chuyển"><header><h3>Thông tin di chuyển</h3><p>Cho khách biết phương tiện, phạm vi và cách tính giá trước khi liên hệ.</p></header>
 <fieldset class="config-section"><legend>Phương tiện phục vụ</legend><div class="choice-buttons"><button v-for="vehicle in vehicles" :key="vehicle.value" type="button" :aria-pressed="modelValue.vehicleType===vehicle.value" @click="set('vehicleType',modelValue.vehicleType===vehicle.value?undefined:vehicle.value)">{{vehicle.label}}</button></div>
 <div class="config-grid"><label>Thông tin phương tiện<input :value="modelValue.vehicle||''" maxlength="200" placeholder="Ví dụ: ô tô 4 chỗ, có điều hòa" @input="set('vehicle',($event.target as HTMLInputElement).value)"/></label><label>Số khách có thể phục vụ<input type="number" min="1" max="60" step="1" :value="modelValue.seats" @input="set('seats',($event.target as HTMLInputElement).value===''?undefined:Number(($event.target as HTMLInputElement).value))"/></label></div>
 <label>Khu vực phục vụ<textarea rows="2" maxlength="200" :value="modelValue.serviceArea||''" placeholder="Ví dụ: Ninh Kiều, Cái Răng; có đón tại sân bay" @input="set('serviceArea',($event.target as HTMLTextAreaElement).value)"/></label></fieldset>
 <fieldset class="config-section"><legend>Giá di chuyển tham khảo</legend><div class="config-grid"><label>Từ (đ)<input type="number" min="0" max="1000000000" :value="modelValue.priceFrom" @input="set('priceFrom',($event.target as HTMLInputElement).value===''?undefined:Number(($event.target as HTMLInputElement).value))"/></label><label>Đến (đ)<input type="number" min="0" max="1000000000" :value="modelValue.priceTo" @input="set('priceTo',($event.target as HTMLInputElement).value===''?undefined:Number(($event.target as HTMLInputElement).value))"/></label></div><label>Đơn vị tính<select :value="modelValue.priceUnit||''" @change="set('priceUnit',($event.target as HTMLSelectElement).value)"><option value="">Chọn đơn vị</option><option v-for="unit in ['lượt','km','giờ','ngày']" :key="unit" :value="unit">{{unit}}</option><option v-if="modelValue.priceUnit && !['lượt','km','giờ','ngày'].includes(modelValue.priceUnit)" :value="modelValue.priceUnit">{{modelValue.priceUnit}}</option></select></label></fieldset>
 <ScheduleLanguages :model-value="modelValue" @update:model-value="emit('update:modelValue',$event)"/><p>Thông tin giúp khách liên hệ và thỏa thuận trực tiếp; không tự tạo chuyến đi.</p></section>
</template>
