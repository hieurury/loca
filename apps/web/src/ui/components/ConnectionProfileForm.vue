<script setup lang="ts">
import { watch } from 'vue'
import FoodProfileForm from './connection/FoodProfileForm.vue'
import TransportProfileForm from './connection/TransportProfileForm.vue'
import { upgradeDetails } from './connection/options'
import './connection/config.css'
const props=defineProps<{modelValue:Record<string,any>,group:'food'|'transport',showErrors?:boolean,freight?:boolean,locationType?:'fixed'|'mobile'}>()
const emit=defineEmits<{'update:modelValue':[Record<string,any>],busy:[boolean]}>()
watch(()=>[props.modelValue,props.group] as const,()=>{if(props.modelValue.schemaVersion!==2)emit('update:modelValue',upgradeDetails(props.modelValue,props.group))},{immediate:true})
</script>
<template><FoodProfileForm :show-errors="showErrors" v-if="group==='food'" :model-value="modelValue" @update:model-value="emit('update:modelValue',$event)" @busy="emit('busy',$event)"/><TransportProfileForm :show-errors="showErrors" :freight="freight" :location-type="locationType" v-else :model-value="modelValue" @update:model-value="emit('update:modelValue',$event)" @busy="emit('busy',$event)"/></template>
