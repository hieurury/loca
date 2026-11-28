<script setup lang="ts">
import ServiceOnlinePresence from '@/ui/components/ServiceOnlinePresence.vue'
import LocalConnectionUpdates from '@/ui/components/LocalConnectionUpdates.vue'
import AppToastHost from '@/ui/components/AppToastHost.vue'
import { onMounted } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useThemeStore } from '@/store/theme'

const themeStore = useThemeStore()

onMounted(() => {
  themeStore.initTheme()
})
</script>

<template>
  <DefaultLayout>
    <router-view v-slot="{Component}"><KeepAlive include="MapWorkspace"><component :is="Component" /></KeepAlive></router-view>
    <LocalConnectionUpdates />
    <ServiceOnlinePresence />
    <AppToastHost />
  </DefaultLayout>
</template>
