<script setup lang="ts">
import { useId } from "vue";
import { CircleHelp } from "lucide-vue-next";

defineProps<{ label: string; text: string }>();
const id = useId();
</script>

<template>
  <span class="analytics-help">
    <span tabindex="0" :aria-label="label" :aria-describedby="id"><CircleHelp :size="16" /></span>
    <span :id="id" class="analytics-help-text" role="tooltip">{{ text }}</span>
  </span>
</template>

<style scoped>
.analytics-help { position: relative; display: inline-flex; vertical-align: middle; color: var(--text-muted); }
.analytics-help > span:first-child { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 6px; }
.analytics-help > span:focus-visible { outline: 2px solid var(--color-primary); }
.analytics-help-text {
  display: none;
  position: absolute;
  z-index: 4;
  inset-inline-start: 0;
  top: 100%;
  width: min(248px, 65vw);
  border: 1px solid var(--border-hover);
  border-radius: 8px;
  padding: 10px 12px;
  background: var(--bg-surface);
  color: var(--text-main);
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
}
.analytics-help:hover .analytics-help-text,
.analytics-help:focus-within .analytics-help-text { display: block; }
</style>
