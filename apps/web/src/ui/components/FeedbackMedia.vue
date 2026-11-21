<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { api, API_BASE_URL } from "../../services/api";

const props = defineProps<{ reference: string; public?: boolean; index: number }>();
const url = ref(""), mime = ref(""), busy = ref(false), error = ref("");
const id = () => /^media:([a-f0-9-]{36})$/.exec(props.reference)?.[1];
let generation = 0;
function clear() {
  generation++;
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = "";
  mime.value = "";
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
    const blob = await api.get<Blob>(`/feedback/media/${mediaId}/private`, { responseType: "blob" });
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
  <a v-if="id() && public" :href="`${API_BASE_URL}/feedback/media/${id()}`" target="_blank" rel="noopener">Tệp {{ index + 1 }}</a>
  <template v-else-if="id()">
    <img v-if="url && mime.startsWith('image/')" :src="url" :alt="`Minh chứng ${index + 1}`">
    <video v-else-if="url" :src="url" controls playsinline />
    <button v-else type="button" :disabled="busy" @click="open">{{ busy ? "Đang tải…" : `Xem tệp ${index + 1}` }}</button>
    <small v-if="error" role="alert">{{ error }}</small>
  </template>
  <span v-else>{{ reference }}</span>
</template>
<style scoped>
img, video { display: block; max-width: 100%; max-height: 340px; }
a { text-decoration: underline; }
</style>
