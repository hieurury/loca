import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useAppStore = defineStore('app', () => {
  const isServerOnline = ref<boolean | null>(null)
  const lastPingTime = ref<string | null>(null)

  function setServerStatus(online: boolean, time?: string) {
    isServerOnline.value = online
    if (time) {
      lastPingTime.value = time
    }
  }

  return {
    isServerOnline,
    lastPingTime,
    setServerStatus,
  }
})
