<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { Paperclip, ExternalLink } from "lucide-vue-next";
import { API_BASE_URL, ADMIN_ACCESS_TOKEN_KEY, authenticatedFetch } from "../../services/api";

const props = defineProps<{ reference: string; index: number }>();
const id = () => /^media:([a-f0-9-]{36})$/.exec(props.reference)?.[1];
const isHttpUrl = () => /^https?:\/\//i.test(props.reference.trim());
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
  <div class="feedback-media">
    <template v-if="id()">
      <div v-if="url && mime.startsWith('image/')" class="feedback-media-preview">
        <img :src="url" :alt="`Tệp đính kèm ${index + 1}`" />
      </div>
      <div v-else-if="url" class="feedback-media-preview">
        <video :src="url" controls playsinline />
      </div>
      <button v-else type="button" class="admin-button feedback-media-btn" :disabled="busy" @click="open">
        <Paperclip :size="14" aria-hidden="true" />
        <span>{{ busy ? "Đang tải tệp…" : `Xem tệp đính kèm #${index + 1}` }}</span>
      </button>
      <small v-if="error" class="feedback-media-error" role="alert">{{ error }}</small>
    </template>
    <a
      v-else-if="isHttpUrl()"
      :href="reference"
      target="_blank"
      rel="noopener noreferrer"
      class="feedback-media-link"
    >
      <ExternalLink :size="14" aria-hidden="true" />
      <span>{{ reference }}</span>
    </a>
    <span v-else class="feedback-media-text">{{ reference }}</span>
  </div>
</template>

<style scoped>
.feedback-media {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.feedback-media-btn {
  align-self: flex-start;
  min-height: 32px;
  padding: 5px 10px;
  font-size: 12px;
}
.feedback-media-preview {
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  overflow: hidden;
  background: var(--bg-surface);
  max-width: 100%;
}
.feedback-media-preview img,
.feedback-media-preview video {
  display: block;
  max-width: 100%;
  max-height: 320px;
  object-fit: contain;
}
.feedback-media-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-primary-ink);
  font-size: 13px;
  overflow-wrap: anywhere;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.feedback-media-text {
  font-size: 13px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.feedback-media-error {
  color: var(--color-danger);
  font-size: 12px;
}
</style>
