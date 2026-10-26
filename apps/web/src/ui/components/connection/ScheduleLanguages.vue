<script setup lang="ts">
import { days, languages } from './options'
const props=defineProps<{modelValue:Record<string,any>}>()
const emit=defineEmits<{'update:modelValue':[Record<string,any>]}>()
function set(k:string,v:unknown){emit('update:modelValue',{...props.modelValue,[k]:v})}
function schedule(k:string,v:unknown){set('schedule',{days:[],opensAt:'',closesAt:'',...props.modelValue.schedule,[k]:v})}
function toggleDay(day:number){const selected=props.modelValue.schedule?.days||[];schedule('days',selected.includes(day)?selected.filter((d:number)=>d!==day):[...selected,day].sort())}
function toggleLanguage(value:string){const selected=props.modelValue.languages||[];set('languages',selected.includes(value)?selected.filter((v:string)=>v!==value):[...selected,value])}
</script>
<template>
  <fieldset class="config-section"><legend>Lịch phục vụ</legend><p>Chọn các ngày hoạt động và một khung giờ chung. Có thể bỏ trống nếu chưa cố định.</p>
    <div class="choice-buttons"><button v-for="(day,i) in days" :key="day" type="button" :aria-pressed="(modelValue.schedule?.days||[]).includes(i+1)" @click="toggleDay(i+1)">{{day}}</button></div>
    <div class="config-grid"><label>Giờ bắt đầu<input type="time" :value="modelValue.schedule?.opensAt||''" @input="schedule('opensAt',($event.target as HTMLInputElement).value)" /></label><label>Giờ kết thúc<input type="time" :value="modelValue.schedule?.closesAt||''" @input="schedule('closesAt',($event.target as HTMLInputElement).value)" /></label></div>
    <p v-if="modelValue.schedule?.opensAt && modelValue.schedule?.closesAt && modelValue.schedule.closesAt < modelValue.schedule.opensAt">Khung giờ kéo dài qua ngày hôm sau.</p>
    <button v-if="modelValue.schedule" type="button" class="text-action" @click="set('schedule',undefined)">Xóa lịch phục vụ</button>
  </fieldset>
  <fieldset class="config-section"><legend>Ngôn ngữ có thể giao tiếp</legend><p>Chọn những ngôn ngữ bạn có thể hỗ trợ khách.</p><div class="choice-buttons"><button v-for="language in languages" :key="language.value" type="button" :aria-pressed="(modelValue.languages||[]).includes(language.value)" @click="toggleLanguage(language.value)">{{language.label}}</button></div></fieldset>
  <label class="config-section">Lưu ý trước khi liên hệ<textarea rows="3" maxlength="1000" :value="modelValue.notes||''" placeholder="Ví dụ: vui lòng liên hệ trước khi đến" @input="set('notes',($event.target as HTMLTextAreaElement).value)" /></label>
</template>
