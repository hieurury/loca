<script setup lang="ts">
/**
 * ServiceApprovePage.vue — Trang hành động duyệt nhanh /services/:id/approve
 * Redirect đến ServiceDetailPage và mở sẵn confirm dialog.
 * Hiện tại redirect về chi tiết để người dùng review trước khi duyệt.
 */
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

onMounted(() => {
  // Redirect về trang chi tiết — người dùng phải review trước khi hành động
  router.replace({ name: 'AdminServiceDetail', params: { id: route.params.id } })
})
</script>

<template>
  <div class="flex items-center justify-center h-32">
    <p class="text-[var(--text-muted)] text-sm">Đang chuyển hướng...</p>
  </div>
</template>
