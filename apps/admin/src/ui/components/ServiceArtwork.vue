<script setup lang="ts">
import { computed, ref } from 'vue'
import { API_BASE_URL } from '@/services/api'

const props = defineProps<{ src?: string | null; cover?: boolean; fallbackSrc?: string }>()
const failed = ref('')
const url = computed(() => {
  if (!props.src || !/^(https?:\/\/|\/uploads\/)/i.test(props.src)) return ''
  try { return new URL(props.src, API_BASE_URL).href } catch { return '' }
})
</script>

<template>
  <div class="service-artwork" :class="{ cover }" aria-hidden="true">
    <img v-if="url && failed !== url" :src="url" alt="" @error="failed = url" />
    <img v-else-if="fallbackSrc" :src="fallbackSrc" alt="" />
  </div>
</template>

<style scoped>
.service-artwork { display: grid; place-items: center; flex: none; width: 48px; height: 48px; overflow: hidden; border-radius: 9px; border: 1px solid var(--border-hover); background: var(--bg-surface-subtle); }
.service-artwork.cover { width: 100%; height: 164px; border: 0; border-radius: 0; }
.service-artwork img { width: 100%; height: 100%; object-fit: cover; }
</style>
