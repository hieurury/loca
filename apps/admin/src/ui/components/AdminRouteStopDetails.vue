<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from "vue";
import { ChevronDown, ChevronUp, MapPin } from "lucide-vue-next";
import { reverseAdminMapAddress } from "../../utils/reverse-address";
import { stopsForPoints } from "../../utils/service-route-stops";

const props = defineProps<{
  route?: Record<string, any>;
  activeWaypointIndex?: number | null;
}>();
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

const activityLabels: Record<string, string> = {
  pickup: "Đón khách",
  dropoff: "Trả khách",
  rest: "Dừng nghỉ",
};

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
  return (
    addresses.value[coordKey(pt)] ||
    `${pt[1].toFixed(5)}, ${pt[0].toFixed(5)}`
  );
}

function stopSummary(stop: ReturnType<typeof stopsForPoints>[number]): string {
  const parts: string[] = [];
  const activities = (stop.activities ?? [])
    .map((a) => activityLabels[a])
    .filter(Boolean);
  if (activities.length) parts.push(activities.join(" · "));
  if (stop.dwellSeconds != null) {
    parts.push(`Dừng ${stop.dwellSeconds} giây`);
  }
  return parts.join(" · ");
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
      const addr = await reverseAdminMapAddress(pt);
      if (disposed || gen !== addressGeneration) return;
      addresses.value = { ...addresses.value, [key]: addr };
    } catch {
      break;
    }
  }
}

watch([expanded, stops], ([isOpen]) => {
  if (isOpen) void resolveExpandedAddresses();
});
</script>
<template>
  <section
    v-if="stops.length"
    class="admin-stop-details"
    aria-label="Thông tin điểm dừng"
  >
    <button
      type="button"
      class="admin-stop-toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="admin-stop-toggle-main">
        <strong>Điểm dừng và điểm đón</strong>
        <span class="admin-stop-count">{{ stops.length }} trạm</span>
      </span>
      <span class="admin-stop-toggle-action">
        <span>{{ expanded ? "Thu gọn" : "Xem danh sách" }}</span>
        <ChevronUp v-if="expanded" :size="15" />
        <ChevronDown v-else :size="15" />
      </span>
    </button>
    <ol v-show="expanded" class="admin-stop-list">
      <li
        v-for="(stop, index) in stops"
        :key="stop.id || stop.waypointIndex"
        class="admin-stop-row"
      >
        <button
          type="button"
          class="admin-stop-item-btn"
          :class="{ 'is-active': activeWaypointIndex === stop.waypointIndex }"
          :aria-pressed="activeWaypointIndex === stop.waypointIndex"
          @click="emit('select-stop', stop.waypointIndex)"
        >
          <span class="admin-stop-badge">{{ index + 1 }}</span>
          <span class="admin-stop-text">
            <strong>{{ stop.label || `Trạm ${index + 1}` }}</strong>
            <small class="admin-stop-address">
              <MapPin :size="12" aria-hidden="true" />
              <span>{{ stopAddressText(stop.waypointIndex) }}</span>
            </small>
            <small v-if="stopSummary(stop)" class="admin-stop-meta">
              {{ stopSummary(stop) }}
            </small>
          </span>
        </button>
      </li>
    </ol>
    <p v-show="expanded" class="admin-stop-hint">
      Chọn một trạm để phóng tới vị trí và xem chi tiết trên bản đồ.
    </p>
  </section>
</template>
<style scoped>
.admin-stop-details {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.admin-stop-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  cursor: pointer;
  text-align: left;
}
.admin-stop-toggle:hover {
  border-color: var(--border-hover);
  background: var(--bg-surface-subtle);
}
.admin-stop-toggle-main {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.admin-stop-toggle-main strong {
  font-size: 13px;
  font-weight: 600;
}
.admin-stop-count {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--color-primary-subtle);
  color: var(--color-primary-ink);
  white-space: nowrap;
}
.admin-stop-toggle-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-primary-ink);
  white-space: nowrap;
}
.admin-stop-list {
  padding: 0;
  margin: 0;
  list-style: none;
  display: grid;
  gap: 6px;
}
.admin-stop-row {
  margin: 0;
}
.admin-stop-item-btn {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  text-align: left;
  cursor: pointer;
}
.admin-stop-item-btn:hover,
.admin-stop-item-btn.is-active {
  border-color: var(--color-primary);
  background: var(--color-primary-subtle);
}
.admin-stop-badge {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: var(--color-primary);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
}
.admin-stop-text {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.admin-stop-text strong {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
}
.admin-stop-address,
.admin-stop-meta {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  font-size: 11.5px;
  line-height: 1.35;
  color: var(--text-muted);
  overflow-wrap: anywhere;
}
.admin-stop-address :deep(svg) {
  flex: none;
  margin-top: 2px;
}
.admin-stop-hint {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--text-muted);
}
</style>
