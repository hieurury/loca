<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAdminAuthStore } from './store/auth'

const auth = useAdminAuthStore(), route = useRoute(), router = useRouter()
const canView = computed(() => route.meta.requiresAuth === false || (auth.isAuthenticated && auth.isAdmin))
watch([canView, () => route.fullPath], () => {
  if (canView.value || !route.matched.length) return
  void router.replace({ name: 'AdminLogin', query: {
    redirect: route.fullPath,
    ...(auth.errorMessage ? { reason: 'expired' } : {}),
  } })
}, { immediate: true })
</script>

<template>
  <router-view v-if="canView" />
</template>
