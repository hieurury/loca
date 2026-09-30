<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

onMounted(() => {
  router.replace({ name: 'AdminServiceDetail', params: { id: route.params.id } })
})
</script>

<template>
  <div class="flex items-center justify-center h-32">
    <p class="text-[var(--text-muted)] text-sm">Đang chuyển hướng...</p>
  </div>
</template>
