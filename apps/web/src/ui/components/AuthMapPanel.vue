<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import GoongMap from './GoongMap.vue'
import { serviceApiService, type NearbyServiceItem } from '../../services/service.service'

// Auth uses the same published services as discovery, without scripted businesses or ratings.
const services = ref<NearbyServiceItem[]>([])
let timer: ReturnType<typeof setInterval> | undefined
let closed = false
async function refresh() {
  try {
    const result = await serviceApiService.getNearbyServices({ lat: 10.030595, lng: 105.768795, radius: 3, limit: 100 })
    if (!closed) services.value = result.items
  } catch {
    if (!closed) services.value = []
  }
}
onMounted(() => { void refresh(); timer = setInterval(refresh, 5000) })
onUnmounted(() => { closed = true; clearInterval(timer) })
</script>

<template>
  <GoongMap :center="[105.768795, 10.030595]" :zoom="15" :services="services" />
</template>
