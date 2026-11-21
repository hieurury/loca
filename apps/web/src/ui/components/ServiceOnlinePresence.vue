<script setup lang="ts">
import { onMounted, onUnmounted, watch } from "vue";
import { api } from "../../services/api";
import { useAuthStore } from "../../store/auth";
const auth = useAuthStore();
let timer: ReturnType<typeof setInterval> | undefined,
  inFlight = false,
  epoch = 0;
async function heartbeat() {
  if (
    inFlight ||
    !auth.isAuthenticated ||
    !auth.user?.id ||
    !auth.user.services?.length ||
    navigator.onLine === false
  )
    return;
  const id = auth.user.id,
    g = epoch;
  const initial=new Map(auth.user.services.map(service=>[service.id,{service,status:service.status}]));
  inFlight = true;
  try {
    const result = await api.post<{
      serviceIds: string[];
      services?: { id: string; status: string }[];
    }>("/services/presence/heartbeat", {});
    if (g !== epoch || !auth.isAuthenticated || auth.user?.id !== id) return;
    const online = new Set(result.serviceIds);
    for (const service of auth.user.services || []) {
      service.online = service.isActive!==false && online.has(service.id);
      const before=initial.get(service.id);
      if(service.isTogglingStatus || before?.service!==service || before.status!==service.status)continue;
      service.status = service.online
        ? result.services?.find((s) => s.id === service.id)?.status ||
          service.status
        : "OFFLINE";
    }
  } catch {
    /* Network/auth failures never renew the server lease. Keep retrying without turning services on. */
  } finally {
    inFlight = false;
  }
}
watch(
  () => [auth.isAuthenticated, auth.user?.id],
  () => {
    epoch++;
    void heartbeat();
  },
  { immediate: true },
);
onMounted(() => {
  timer = setInterval(heartbeat, 20_000);
  window.addEventListener("online", heartbeat);
  document.addEventListener("visibilitychange", heartbeat);
});
onUnmounted(() => {
  epoch++;
  if (timer) clearInterval(timer);
  window.removeEventListener("online", heartbeat);
  document.removeEventListener("visibilitychange", heartbeat);
});
</script>
<template></template>
