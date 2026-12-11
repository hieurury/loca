<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { api, API_BASE_URL } from "../../services/api";

const props = defineProps<{ reference: string; public?: boolean; index: number }>();
const url = ref(""), mime = ref(""), busy = ref(false), error = ref(""), publicVideo = ref(false);
const id = () => /^media:([a-f0-9-]{36})$/.exec(props.reference)?.[1];
const publicUrl = computed(() => {
  const mediaId = id();
  return mediaId ? `${API_BASE_URL}/feedback/media/${mediaId}` : "";
});
let generation = 0;
function clear() {
  generation++;
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = "";
  mime.value = "";
  publicVideo.value = false;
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
  <div v-if="id() && public" class="public-media">
    <a v-if="!publicVideo" :href="publicUrl" target="_blank" rel="noopener" class="public-media-link">
      <img :src="publicUrl" :alt="`Ảnh đính kèm ${index + 1}`" loading="lazy" @error="publicVideo = true">
    </a>
    <video v-else :src="publicUrl" controls playsinline preload="metadata" />
  </div>
  <template v-else-if="id()">
    <img v-if="url && mime.startsWith('image/')" :src="url" :alt="`Minh chứng ${index + 1}`">
    <video v-else-if="url" :src="url" controls playsinline />
    <button v-else type="button" :disabled="busy" @click="open">{{ busy ? "Đang tải…" : `Xem tệp ${index + 1}` }}</button>
    <small v-if="error" role="alert">{{ error }}</small>
  </template>
  <span v-else>{{ reference }}</span>
</template>
<style scoped>
.public-media { display: inline-block; }
.public-media-link { display: inline-block; border-radius: 8px; overflow: hidden; border: 1px solid var(--border-subtle, #e2e8f0); }
.public-media img { display: block; width: 88px; height: 88px; object-fit: cover; }
.public-media video { display: block; max-width: 240px; max-height: 160px; border-radius: 8px; }
img, video { display: block; max-width: 100%; max-height: 340px; }
a { text-decoration: underline; }
</style>
