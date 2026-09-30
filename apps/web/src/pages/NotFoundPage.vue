<script setup lang="ts">
import { Compass } from 'lucide-vue-next'
</script>

<template>
  <div class="min-h-[60vh] flex flex-col items-center justify-center text-center px-4">
    <div class="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 mb-6">
      <Compass class="w-10 h-10 animate-pulse" />
    </div>
    <h1 class="text-4xl font-extrabold text-white mb-2">404</h1>
    <p class="text-slate-400 text-sm mb-6">Trang bạn tìm kiếm không tồn tại trên hệ thống LOCA.</p>
    <router-link
      to="/"
      class="px-5 py-2.5 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
    >
      Về trang chủ
    </router-link>
  </div>
</template>
