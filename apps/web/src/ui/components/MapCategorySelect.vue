<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Check, ChevronDown, LayoutGrid } from 'lucide-vue-next'
interface Option { value:string; label:string; icon?:any }
const props=defineProps<{label:string;modelValue:string;options:Option[]}>()
const emit=defineEmits<{(e:'update:modelValue',value:string):void}>()
const trigger=ref<HTMLButtonElement|null>(null),list=ref<HTMLElement|null>(null),open=ref(false),position=ref({left:'0px',top:'0px',width:'240px'})
const selected=computed(()=>props.options.find(o=>o.value===props.modelValue))
function close(){open.value=false}
async function toggle(){
 if(open.value){close();return}
 const r=trigger.value!.getBoundingClientRect(),width=Math.min(280,window.innerWidth-24)
 position.value={left:Math.max(12,Math.min(r.left,window.innerWidth-width-12))+'px',top:(r.bottom+8)+'px',width:width+'px'}
 open.value=true;await nextTick();list.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
}
function choose(value:string){emit('update:modelValue',value);close();trigger.value?.focus()}
function outside(e:PointerEvent){if(!trigger.value?.contains(e.target as Node)&&!list.value?.contains(e.target as Node))close()}
function key(e:KeyboardEvent){
 if(e.key==='Escape'){e.preventDefault();close();trigger.value?.focus()}
 if(e.key==='Tab')close()
 if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
 e.preventDefault();const items=[...list.value!.querySelectorAll<HTMLElement>('[role=option]')],i=items.indexOf(document.activeElement as HTMLElement)
 items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus()
 }
}
watch(open,value=>{if(value){document.addEventListener('pointerdown',outside);window.addEventListener('resize',close)}else{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',close)}})
onBeforeUnmount(()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',close)})
</script>
<template>
 <button ref="trigger" type="button" class="map-category-select-trigger" :aria-label="`${label}: ${selected?.label || 'Tất cả'}`" aria-haspopup="listbox" :aria-expanded="open" @click="toggle" @keydown.down.prevent="toggle">
  <component :is="selected?.icon || LayoutGrid" :size="16"/><span><small>{{label}}</small>{{selected?.label || 'Tất cả'}}</span><ChevronDown :size="15"/>
 </button>
 <Teleport to="body"><div v-if="open" ref="list" class="map-category-select-list" role="listbox" :aria-label="label" :style="position" @keydown="key">
  <button v-for="option in options" :key="option.value" type="button" role="option" :aria-selected="modelValue===option.value" @click="choose(option.value)"><component :is="option.icon || LayoutGrid" :size="16"/><span>{{option.label}}</span><Check v-if="modelValue===option.value" :size="16"/></button>
 </div></Teleport>
</template>
<style>
.map-category-select-trigger{display:flex;align-items:center;gap:9px;min-width:180px;padding:5px 10px;border-radius:8px;background:var(--bg-surface-subtle);color:var(--text-main);text-align:left;font-size:12px;cursor:pointer}.map-category-select-trigger>span{flex:1;line-height:16px}.map-category-select-trigger small{display:block;color:var(--text-muted);font-size:10px;line-height:13px}.map-category-select-list{position:fixed;z-index:2000;max-height:min(350px,55dvh);overflow-y:auto;padding:5px;background:var(--bg-surface);color:var(--text-main);border:1px solid var(--border-subtle);border-radius:10px;box-shadow:0 8px 28px #0002}.map-category-select-list button{display:flex;align-items:center;gap:10px;width:100%;padding:10px;border-radius:6px;font-size:13px;text-align:left;cursor:pointer}.map-category-select-list button span{flex:1}.map-category-select-list button[aria-selected=true]{color:var(--map-primary-text);background:var(--color-primary-subtle)}.map-category-select-list button:hover,.map-category-select-list button:focus-visible{background:var(--bg-surface-subtle);outline:2px solid var(--map-primary-text);outline-offset:-2px}
</style>
