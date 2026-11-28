<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { ChevronDown, ChevronUp, MapPin } from "lucide-vue-next";
import { reverseMapAddress } from "../../../utils/live-address";
import { stopsForPoints } from "../../../utils/service-route-stops";

const props = defineProps<{ route?: Record<string, any> }>();
const emit = defineEmits<{
  (e: "select-stop", waypointIndex: number): void;
}>();

const stops = computed(() =>
  stopsForPoints(props.route?.stops, props.route?.waypoints?.length ?? 0),
);
const expanded = ref(false);
const addresses = ref<Record<string, string>>({});
let disposed = false;
let addressGeneration = 0;

onUnmounted(() => {
  disposed = true;
  addressGeneration += 1;
});

function stopPoint(waypointIndex: number): [number, number] | null {
  const pt = props.route?.waypoints?.[waypointIndex];
  if (
    Array.isArray(pt) &&
    pt.length === 2 &&
    Number.isFinite(pt[0]) &&
    Number.isFinite(pt[1])
  ) {
    return [pt[0], pt[1]];
  }
  return null;
}

function coordKey(pt: [number, number]) {
  return `${pt[0].toFixed(4)},${pt[1].toFixed(4)}`;
}

function stopAddressText(waypointIndex: number) {
  const pt = stopPoint(waypointIndex);
  if (!pt) return "Chưa có tọa độ điểm dừng";
  return addresses.value[coordKey(pt)] || `${pt[1].toFixed(5)}, ${pt[0].toFixed(5)}`;
}

async function resolveExpandedAddresses() {
  if (!expanded.value || typeof window === "undefined") return;
  const gen = ++addressGeneration;
  for (const stop of stops.value) {
    if (disposed || gen !== addressGeneration || !expanded.value) return;
    const pt = stopPoint(stop.waypointIndex);
    if (!pt) continue;
    const key = coordKey(pt);
    if (addresses.value[key]) continue;
    try {
      const addr = await reverseMapAddress(pt);
      if (disposed || gen !== addressGeneration) return;
      addresses.value = { ...addresses.value, [key]: addr };
    } catch {
      // Fall back to coordinate label and stop prefetching if rate-limited.
      break;
    }
  }
}

watch(
  [expanded, stops],
  ([isOpen]) => {
    if (isOpen) void resolveExpandedAddresses();
  },
);
</script>
<template>
  <section
    v-if="stops.length"
    class="stop-details"
    aria-label="Thông tin điểm dừng"
  >
    <button
      type="button"
      class="stop-toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="stop-toggle-main">
        <strong>Điểm dừng và điểm đón</strong>
        <span class="stop-count">{{ stops.length }} trạm</span>
      </span>
      <span class="stop-toggle-action">
        <span>{{ expanded ? "Thu gọn" : "Xem danh sách" }}</span>
        <ChevronUp v-if="expanded" :size="16" />
        <ChevronDown v-else :size="16" />
      </span>
    </button>
    <ol v-show="expanded" class="stop-list">
      <li
        v-for="(stop, index) in stops"
        :key="stop.id || stop.waypointIndex"
        class="stop-row"
      >
        <button
          type="button"
          class="stop-item-btn"
          @click="emit('select-stop', stop.waypointIndex)"
        >
          <span class="stop-badge">{{ index + 1 }}</span>
          <span class="stop-text">
            <strong>{{ stop.label || `Trạm ${index + 1}` }}</strong>
            <small class="stop-address">
              <MapPin :size="12" aria-hidden="true" />
              <span>{{ stopAddressText(stop.waypointIndex) }}</span>
            </small>
          </span>
        </button>
      </li>
    </ol>
    <p v-show="expanded" class="stop-hint">
      Chọn một trạm để xem chi tiết, ảnh và chỉ đường trên bản đồ.
    </p>
  </section>
</template>
<style scoped>
.stop-details {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.stop-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle, rgba(15, 118, 110, 0.05));
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
}
.stop-toggle:hover {
  border-color: var(--color-primary, #0f766e);
}
.stop-toggle-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.stop-toggle-main strong {
  font-size: 14px;
  font-weight: 600;
}
.stop-count {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.12);
  color: #0f766e;
  white-space: nowrap;
}
.stop-toggle-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-primary, #0f766e);
  white-space: nowrap;
}
.stop-list {
  padding: 0;
  margin: 0;
  list-style: none;
  display: grid;
  gap: 6px;
}
.stop-row {
  margin: 0;
}
.stop-item-btn {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface, #fff);
  color: var(--text-main);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.stop-item-btn:hover {
  border-color: var(--color-primary, #0f766e);
  background: rgba(15, 118, 110, 0.06);
}
.stop-badge {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: #0f766e;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
}
.stop-text {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.stop-text strong {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
}
.stop-address {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  font-size: 11.5px;
  line-height: 1.35;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}
.stop-address :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.stop-hint {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}
</style>
