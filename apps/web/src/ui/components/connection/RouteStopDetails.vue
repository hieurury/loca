<script setup lang="ts">
import { computed, ref } from "vue";
import { API_BASE_URL } from "../../../services/api";
import { stopsForPoints } from "../../../utils/service-route-stops";
const props = defineProps<{ route?: Record<string, any> }>();
const stops = computed(() =>
  stopsForPoints(props.route?.stops, props.route?.waypoints?.length ?? 0),
);
const failed = ref<Record<string, boolean>>({});
const activities: Record<string, string> = {
  pickup: "Đón khách",
  dropoff: "Trả khách",
  rest: "Dừng nghỉ",
};
function imageUrl(url: string) {
  try {
    const u = new URL(url, API_BASE_URL);
    return ["https:", "http:"].includes(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
}
</script>
<template>
  <section
    v-if="stops.length"
    class="stop-details"
    aria-label="Thông tin điểm dừng"
  >
    <h4>Điểm dừng và điểm đón</h4>
    <ol>
      <li v-for="(stop, index) in stops" :key="stop.id || stop.waypointIndex">
        <strong
          >{{ index + 1 }}. {{ stop.label || `Trạm ${index + 1}` }}</strong
        >
        <p v-if="stop.description">{{ stop.description }}</p>
        <p v-if="stop.activities?.length">
          {{
            stop.activities
              .map((a) => activities[a])
              .filter(Boolean)
              .join(" · ")
          }}
        </p>
        <p>
          {{
            stop.dwellSeconds == null
              ? "Chưa khai báo thời gian dừng"
              : `Dừng dự kiến ${stop.dwellSeconds} giây`
          }}
        </p>
        <p v-if="route?.waypoints?.[stop.waypointIndex]">
          Vị trí: {{ route.waypoints[stop.waypointIndex][1] }},
          {{ route.waypoints[stop.waypointIndex][0] }}
        </p>
        <div class="stop-images">
          <template v-for="url in stop.imageUrls || []" :key="url"
            ><img
              v-if="imageUrl(url) && !failed[url]"
              :src="imageUrl(url)"
              :alt="`Nhận diện ${stop.label || `trạm ${index + 1}`}`"
              loading="lazy"
              @error="failed[url] = true"
            /><span v-else>Chưa tải được ảnh điểm đón</span></template
          >
        </div>
      </li>
    </ol>
    <p>Thông tin và ảnh do đơn vị cung cấp; chưa xác minh trạm thực tế.</p>
  </section>
</template>
<style scoped>
.stop-details {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.stop-details h4 {
  font-size: 15px;
  font-weight: 600;
}
.stop-details ol {
  padding: 0;
  margin: 0;
  list-style: none;
}
.stop-details li {
  padding: 12px 0;
  border-bottom: 1px solid var(--border-subtle);
}
.stop-details p {
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--text-muted);
  margin: 6px 0;
}
.stop-images {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.stop-images img {
  width: 140px;
  max-width: 100%;
  height: 90px;
  object-fit: cover;
  border-radius: 6px;
}
</style>
