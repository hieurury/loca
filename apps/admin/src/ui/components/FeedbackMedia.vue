<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { API_BASE_URL, ADMIN_ACCESS_TOKEN_KEY, authenticatedFetch } from "../../services/api";
const props = defineProps<{ reference: string; index: number }>();
const id = () => /^media:([a-f0-9-]{36})$/.exec(props.reference)?.[1];
const url = ref(""), mime = ref(""), error = ref(""), busy = ref(false);
let generation = 0;
function clear() {
  generation++;
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = "";
}
watch(() => props.reference, clear);
onBeforeUnmount(clear);
async function open() {
  const mediaId = id();
  if (!mediaId || busy.value) return;
  const current = generation;
  busy.value = true;
  error.value = "";
  try {
    const response = await authenticatedFetch(`${API_BASE_URL}/feedback/media/${mediaId}/private`, {
      headers: { Authorization: "Bearer " + localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY) },
    });
    if (!response.ok) throw new Error("Không tải được tệp đính kèm.");
    const blob = await response.blob();
    if (current !== generation) return;
    mime.value = blob.type;
    url.value = URL.createObjectURL(blob);
  } catch (e) {
    if (current === generation) error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <template v-if="id()">
    <img v-if="url && mime.startsWith('image/')" :src="url" :alt="`Tệp đính kèm ${index + 1}`">
    <video v-else-if="url" :src="url" controls playsinline />
    <button v-else type="button" :disabled="busy" @click="open">{{ busy ? "Đang tải…" : `Xem tệp ${index + 1}` }}</button>
    <small v-if="error" role="alert">{{ error }}</small>
  </template>
  <span v-else>{{ reference }}</span>
</template>
<style scoped>img, video { display: block; max-width: 100%; max-height: 340px; }</style>
