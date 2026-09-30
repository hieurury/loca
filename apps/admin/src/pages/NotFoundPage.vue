<script setup lang="ts">
import { useRouter } from 'vue-router'
const router = useRouter()
</script>

<template>
  <div class="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-app)] p-4">
    <div class="text-center">
      <p class="text-8xl font-black text-[var(--color-primary)] opacity-20 mb-4">404</p>
      <h1 class="text-2xl font-bold text-[var(--text-main)] mb-2">Trang không tìm thấy</h1>
      <p class="text-sm text-[var(--text-muted)] mb-6">Đường dẫn này không tồn tại trong Admin Dashboard.</p>
      <button
        class="px-5 py-2.5 rounded-[var(--radius-sm)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-medium admin-transition"
        @click="router.push('/dashboard')"
      >
        Về trang Tổng quan
      </button>
    </div>
  </div>
</template>
