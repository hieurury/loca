<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
defineProps<{label:string,text:string}>()
const open=ref(false),root=ref<HTMLElement|null>(null)
const position=ref({left:'0px',top:'0px'})
function toggle(){const rect=root.value?.getBoundingClientRect();if(rect)position.value={left:Math.max(12,Math.min(rect.left,window.innerWidth-264))+'px',top:Math.min(rect.bottom+6,window.innerHeight-160)+'px'};open.value=!open.value}
function closeOutside(e:PointerEvent){if(!root.value?.contains(e.target as Node))open.value=false}
function close(){open.value=false}
onMounted(()=>{document.addEventListener('pointerdown',closeOutside);window.addEventListener('scroll',close,true);window.addEventListener('resize',close)})
onBeforeUnmount(()=>{document.removeEventListener('pointerdown',closeOutside);window.removeEventListener('scroll',close,true);window.removeEventListener('resize',close)})
</script>
<template>
 <span ref="root" class="field-help" @keydown.esc.stop="open=false" @focusout="!root?.contains($event.relatedTarget as Node) && (open=false)">
  <button type="button" class="field-help-trigger" :aria-label="`Hướng dẫn: ${label}`" :aria-expanded="open" @click.prevent.stop="toggle">?</button>
  <span v-if="open" class="field-help-content" :style="position" role="note">{{text}}</span>
 </span>
</template>
<style scoped>
.field-help{display:inline-flex;position:relative;vertical-align:middle;margin-left:6px;font-weight:400;font-size:13px;line-height:1.5}.field-help-trigger{display:grid;place-items:center;width:28px;height:28px;border:0;background:none;color:var(--text-muted);font-size:12px;cursor:pointer;border-radius:50%}.field-help-trigger::before{content:'';position:absolute;width:17px;height:17px;border:1px solid currentColor;border-radius:50%;pointer-events:none}.field-help-trigger:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}.field-help-content{position:fixed;width:240px;max-width:70vw;padding:12px 14px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-surface);color:var(--text-main);box-shadow:0 4px 12px #00000012;z-index:50;white-space:normal;text-align:left;font-size:13px;font-weight:400}
</style>
