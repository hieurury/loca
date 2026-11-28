<script setup lang="ts">
import { ref } from 'vue'
const props=defineProps<{modelValue?:number;label?:string;invalid?:boolean}>()
const emit=defineEmits<{'update:modelValue':[number|undefined]}>()
const error=ref('')
function input(event:Event){
 const el=event.target as HTMLInputElement,raw=el.value.replace(/\./g,'').trim()
 error.value=''
 if(!raw){emit('update:modelValue',undefined);return}
 if(!/^\d+$/.test(raw)){error.value='Chỉ nhập số từ 0 đến 1.000.000.000 đ.';el.value=props.modelValue==null?'':props.modelValue.toLocaleString('vi-VN');return}
 const value=Number(raw),bounded=Math.min(1000000000,value)
 if(value>1000000000)error.value='Giá tối đa 1.000.000.000 đ.'
 el.value=bounded.toLocaleString('vi-VN');emit('update:modelValue',bounded)
}
</script>
<template><span class="price-control"><input :aria-label="label" type="text" inputmode="numeric" autocomplete="off" :value="modelValue==null?'':modelValue.toLocaleString('vi-VN')" :aria-invalid="!!error || !!invalid" placeholder="Chưa niêm yết" @input="input"/><span v-if="error" role="alert" class="config-error">{{error}}</span></span></template>
<style scoped>.price-control{display:grid;gap:6px;min-width:0}.config-error{font-size:12px;line-height:1.5}</style>
