<script setup lang="ts">
import { onMounted,onBeforeUnmount,watch,ref } from 'vue'
import goongjs from '@goongmaps/goong-js'
import '@goongmaps/goong-js/dist/goong-js.css'
import { adminApi } from '../services/api'
const props=defineProps<{modelValue:number[]|null}>(),emit=defineEmits<{(e:'update:modelValue',v:number[]):void}>()
const host=ref<HTMLElement|null>(null),error=ref('');let map:any,marker:any
function mark(p:number[]){if(!map)return;if(marker)marker.setLngLat(p);else {marker=new goongjs.Marker({draggable:true,color:'#0d766e'}).setLngLat(p as [number,number]).addTo(map);marker.on('dragend',()=>{const p=marker.getLngLat();emit('update:modelValue',[p.lng,p.lat])})}}
onMounted(async()=>{try{const c=await adminApi.get<any>('/map',{adminPrefix:false});goongjs.accessToken=c.mapTilesKey;map=new goongjs.Map({container:host.value!,style:c.styleUrl||'https://tiles.goong.io/assets/goong_map_web.json',center:(props.modelValue||[105.7831,10.0347]) as [number,number],zoom:13});map.addControl(new goongjs.NavigationControl(),'top-right');map.on('click',(e:any)=>{const p=[e.lngLat.lng,e.lngLat.lat];mark(p);emit('update:modelValue',p)});map.on('load',()=>{if(props.modelValue)mark(props.modelValue)});map.on('error',()=>{error.value='Chưa tải được một phần bản đồ. Bạn vẫn có thể nhập tọa độ bên dưới.'})}catch(e){error.value=e instanceof Error?e.message:'Chưa tải được bản đồ'}})
watch(()=>props.modelValue,p=>{if(p&&map){mark(p)}})
onBeforeUnmount(()=>{map?.remove()})
</script>
<template><div><div ref="host" style="height:280px;border-radius:10px;overflow:hidden" aria-label="Chọn vị trí địa điểm trên bản đồ"/><p style="font-size:12px;color:var(--text-muted)">{{error||'Chạm bản đồ để ghim địa điểm; kéo ghim để điều chỉnh.'}}</p></div></template>
