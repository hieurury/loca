<script lang="ts">
export interface TourismPlaceFeature {
  type: "Feature";
  id: string;
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: {
    name: string;
    categories?: { id?: string; code?: string; name: string }[];
    address?: string | null;
    summary?: string | null;
    description?: string | null;
    visit_notes?: string | null;
    operation_status?: "UNKNOWN" | "OPEN" | "TEMPORARILY_CLOSED" | "CLOSED";
    phone?: string | null;
    email?: string | null;
    website?: string | null;
    opening_hours?: {
      weekdays: number[];
      opens_at?: string | null;
      closes_at?: string | null;
      is_closed: boolean;
      valid_from?: string | null;
      valid_to?: string | null;
      note?: string | null;
    }[];
    admission?: {
      kind: "UNKNOWN" | "FREE" | "PAID";
      minimum_amount?: number | null;
      maximum_amount?: number | null;
      currency?: string | null;
      note?: string | null;
    } | null;
    media?: {
      id?: string;
      url: string;
      caption?: string | null;
      credit?: string | null;
      usage_rights?: string | null;
      source_url?: string | null;
      sort_order?: number;
      is_cover?: boolean;
    }[];
  };
}
</script>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  ArrowLeft,
  X,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Navigation,
  Clock3,
  Ticket,
  Phone,
  Globe,
  Mail,
  Flag,
  ImageOff,
  Plus,
  TriangleAlert,
} from "lucide-vue-next";

const props = withDefaults(
  defineProps<{
    feature: TourismPlaceFeature | null;
    isOpen?: boolean;
    navigationMessage?: string;
    notice?: string;
    canAddToTour?: boolean;
  }>(),
  { isOpen: true, navigationMessage: "", notice: "", canAddToTour: false },
);
const emit = defineEmits<{
  (e: "close"): void;
  (e: "back"): void;
  (e: "navigate"): void;
  (e: "report"): void;
  (e: "pick-origin"): void;
  (e: "add-to-tour", feature: TourismPlaceFeature): void;
}>();
const photoIndex = ref(0);
const failedPhotos = ref<string[]>([]);
const expanded = ref(false);
const hoursExpanded = ref(false);

function safeUrl(value?: string | null) {
  if (!value) return null;
  try {
    const parsed = new URL(value, window.location.origin);
    return ["https:", "http:"].includes(parsed.protocol) &&
      !parsed.username &&
      !parsed.password
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

// Source records are not visitor content. Keep practical notes, omit provenance copied into legacy imports.
function visitorText(value?: string | null) {
  if (!value) return "";
  return value
    .split(/\n+|(?<=[.!?])\s+/u)
    .filter(
      (part) =>
        !/https?:\/\/|\b(?:Goong|Geocode|GeoJSON)\b|^\s*(?:Nguồn|Thông tin tham khảo|Tài liệu tham khảo|Tham khảo)\s*:|tọa độ.*(?:đối chiếu|đại diện)|chưa xác minh.*thực địa/iu.test(
          part,
        ),
    )
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n");
}

const place = computed(() => props.feature?.properties);
const photos = computed(() =>
  (place.value?.media || [])
    .filter(
      (item) => safeUrl(item.url) && !failedPhotos.value.includes(item.url),
    )
    .sort(
      (a, b) =>
        Number(!!b.is_cover) - Number(!!a.is_cover) ||
        (a.sort_order || 0) - (b.sort_order || 0),
    ),
);
const currentPhoto = computed(
  () =>
    photos.value[
      Math.min(photoIndex.value, Math.max(0, photos.value.length - 1))
    ],
);
const summary = computed(() => visitorText(place.value?.summary));
const description = computed(() => visitorText(place.value?.description));
const notes = computed(() => visitorText(place.value?.visit_notes));
const website = computed(() => safeUrl(place.value?.website));
const websiteLabel = computed(() =>
  website.value ? new URL(website.value).hostname.replace(/^www\./, "") : "",
);
const phone = computed(() => (place.value?.phone || "").trim());
const email = computed(() =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(place.value?.email || "")
    ? place.value?.email
    : null,
);
const categories = computed(() =>
  [...new Set((place.value?.categories || []).map((c) => c.name))].join(" · "),
);
const admission = computed(() => {
  const value = place.value?.admission;
  if (!value || value.kind === "UNKNOWN") return "Chưa có thông tin giá vé";
  if (value.kind === "FREE") return "Miễn phí tham quan";
  const amount = (n: number) =>
    new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(n);
  const min = value.minimum_amount,
    max = value.maximum_amount;
  if (min == null && max == null) return "Liên hệ để biết giá vé";
  const range =
    min != null && max != null && min !== max
      ? `${amount(min)} – ${amount(max)}`
      : min != null
        ? max == null
          ? `Từ ${amount(min)}`
          : amount(min)
        : `Đến ${amount(max!)}`;
  return `${range}${value.currency ? ` ${value.currency}` : ""}`;
});
const openingHours = computed(() => place.value?.opening_hours || []);
const shownHours = computed(() =>
  hoursExpanded.value ? openingHours.value : openingHours.value.slice(0, 2),
);
function days(values: number[]) {
  const ordered = [...new Set(values)].sort((a, b) => a - b);
  if (ordered.length === 7) return "Hằng ngày";
  if (ordered.join(",") === "1,2,3,4,5") return "Thứ 2 – Thứ 6";
  if (ordered.join(",") === "6,7") return "Thứ 7, Chủ nhật";
  return ordered
    .map((day) => (day === 7 ? "Chủ nhật" : `Thứ ${day + 1}`))
    .join(", ");
}
function hours(value: (typeof openingHours.value)[number]) {
  if (value.is_closed) return "Đóng cửa";
  if (!value.opens_at || !value.closes_at) return "Chưa có giờ cụ thể";
  return `${value.opens_at} – ${value.closes_at}${value.closes_at < value.opens_at ? " (qua ngày)" : ""}`;
}
function changePhoto(direction: number) {
  photoIndex.value =
    (photoIndex.value + direction + photos.value.length) % photos.value.length;
}
function failedPhoto(url: string) {
  failedPhotos.value.push(url);
  photoIndex.value = Math.min(
    photoIndex.value,
    Math.max(0, photos.value.length - 1),
  );
}
watch(
  () => props.feature?.id,
  () => {
    photoIndex.value = 0;
    failedPhotos.value = [];
    expanded.value = false;
    hoursExpanded.value = false;
  },
);
</script>

<template>
  <aside
    v-if="feature && isOpen"
    class="tourism-place-detail"
    aria-labelledby="tourism-place-title"
  >
    <nav class="place-detail-nav" aria-label="Điều hướng chi tiết địa điểm">
      <button type="button" @click="emit('back')">
        <ArrowLeft :size="17" />Danh sách địa điểm
      </button>
      <button
        type="button"
        class="place-close"
        aria-label="Đóng chi tiết địa điểm"
        @click="emit('close')"
      >
        <X :size="19" />
      </button>
    </nav>

    <div class="place-detail-scroll">
      <section
        v-if="currentPhoto"
        class="place-gallery"
        aria-label="Ảnh địa điểm"
      >
        <img
          :src="safeUrl(currentPhoto.url)!"
          :alt="currentPhoto.caption || place?.name"
          class="place-gallery-main"
          @error="failedPhoto(currentPhoto.url)"
        />
        <p v-if="currentPhoto.credit" class="place-photo-credit">
          <a
            v-if="safeUrl(currentPhoto.source_url)"
            :href="safeUrl(currentPhoto.source_url)!"
            target="_blank"
            rel="noopener noreferrer"
            >Ảnh: {{ currentPhoto.credit }}</a
          ><span v-else>Ảnh: {{ currentPhoto.credit }}</span
          ><a
            v-if="currentPhoto.usage_rights?.includes('CC BY-SA 3.0')"
            href="https://creativecommons.org/licenses/by-sa/3.0/"
            target="_blank"
            rel="noopener noreferrer"
          >
            · CC BY-SA 3.0</a
          ><a
            v-else-if="currentPhoto.usage_rights?.includes('CC BY 3.0')"
            href="https://creativecommons.org/licenses/by/3.0/"
            target="_blank"
            rel="noopener noreferrer"
          >
            · CC BY 3.0</a
          >
        </p>
        <template v-if="photos.length > 1">
          <button
            class="gallery-arrow gallery-prev"
            type="button"
            aria-label="Ảnh trước"
            @click="changePhoto(-1)"
          >
            <ChevronLeft :size="20" />
          </button>
          <button
            class="gallery-arrow gallery-next"
            type="button"
            aria-label="Ảnh tiếp theo"
            @click="changePhoto(1)"
          >
            <ChevronRight :size="20" />
          </button>
          <span class="gallery-count" aria-live="polite"
            >{{ photoIndex + 1 }} / {{ photos.length }}</span
          >
        </template>
        <div v-if="photos.length > 1" class="gallery-thumbnails">
          <button
            v-for="(photo, index) in photos.slice(0, 5)"
            :key="photo.id || photo.url"
            type="button"
            :aria-label="`Xem ảnh ${index + 1}`"
            :aria-pressed="photoIndex === index"
            @click="photoIndex = index"
          >
            <img
              :src="safeUrl(photo.url)!"
              alt=""
              loading="lazy"
              @error="failedPhoto(photo.url)"
            />
          </button>
        </div>
      </section>
      <div v-else class="place-no-photo">
        <ImageOff :size="19" /><span>Ảnh địa điểm đang được bổ sung</span>
      </div>

      <div class="place-detail-content">
        <header class="place-identity">
          <h1 id="tourism-place-title">{{ place?.name }}</h1>
          <p v-if="categories" class="place-categories">{{ categories }}</p>
          <p class="place-address">
            <MapPin :size="16" aria-hidden="true" /><span>{{
              place?.address || "Chưa có địa chỉ chi tiết"
            }}</span>
          </p>
          <p
            v-if="
              place?.operation_status === 'TEMPORARILY_CLOSED' ||
              place?.operation_status === 'CLOSED'
            "
            class="place-closed"
          >
            <TriangleAlert :size="16" />{{
              place.operation_status === "CLOSED"
                ? "Địa điểm đã ngừng hoạt động"
                : "Địa điểm đang tạm đóng cửa"
            }}
          </p>
          <p v-if="summary" class="place-summary">{{ summary }}</p>
        </header>

        <section
          class="place-section place-practical"
          aria-labelledby="tourism-visit-title"
        >
          <h2 id="tourism-visit-title">Thông tin tham quan</h2>
          <div class="place-fact">
            <Clock3 :size="18" aria-hidden="true" />
            <div>
              <h3>Giờ tham quan</h3>
              <p v-if="!openingHours.length" class="place-unknown">
                Chưa có lịch tham quan
              </p>
              <div
                v-for="(record, index) in shownHours"
                :key="index"
                class="place-hours"
              >
                <span>{{ days(record.weekdays) }}</span
                ><strong>{{ hours(record) }}</strong
                ><small v-if="record.valid_from || record.valid_to"
                  >{{ record.valid_from ? `Từ ${record.valid_from}` : ""
                  }}{{
                    record.valid_to ? ` đến ${record.valid_to}` : ""
                  }}</small
                ><small v-if="visitorText(record.note)">{{
                  visitorText(record.note)
                }}</small>
              </div>
              <button
                v-if="openingHours.length > 2"
                type="button"
                class="place-text-action"
                @click="hoursExpanded = !hoursExpanded"
              >
                {{ hoursExpanded ? "Thu gọn lịch" : "Xem toàn bộ lịch" }}
              </button>
            </div>
          </div>
          <div class="place-fact">
            <Ticket :size="18" aria-hidden="true" />
            <div>
              <h3>Vé tham quan</h3>
              <p
                :class="{
                  'place-unknown':
                    !place?.admission || place.admission.kind === 'UNKNOWN',
                }"
              >
                {{ admission }}
              </p>
              <small v-if="visitorText(place?.admission?.note)">{{
                visitorText(place?.admission?.note)
              }}</small>
            </div>
          </div>
        </section>

        <section
          v-if="description && description !== summary"
          class="place-section"
          aria-labelledby="tourism-about-title"
        >
          <h2 id="tourism-about-title">Về địa điểm</h2>
          <p
            class="place-description"
            :class="{ 'is-collapsed': description.length > 500 && !expanded }"
          >
            {{ description }}
          </p>
          <button
            v-if="description.length > 500"
            class="place-text-action"
            type="button"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
          >
            {{ expanded ? "Thu gọn" : "Đọc thêm" }}
          </button>
        </section>

        <section
          v-if="notes"
          class="place-section"
          aria-labelledby="tourism-notes-title"
        >
          <h2 id="tourism-notes-title">Lưu ý khi đến</h2>
          <p class="place-description">{{ notes }}</p>
        </section>
        <section
          v-if="phone || website || email"
          class="place-section place-contact"
          aria-labelledby="tourism-contact-title"
        >
          <h2 id="tourism-contact-title">Liên hệ</h2>
          <a v-if="phone" :href="`tel:${phone.replace(/[^+\d]/g, '')}`"
            ><Phone :size="17" /><span>{{ phone }}</span></a
          >
          <a
            v-if="website"
            :href="website"
            target="_blank"
            rel="noopener noreferrer"
            ><Globe :size="17" /><span>{{ websiteLabel }}</span></a
          >
          <a v-if="email" :href="`mailto:${email}`"
            ><Mail :size="17" /><span>{{ email }}</span></a
          >
        </section>
        <button class="place-report" type="button" @click="emit('report')">
          <Flag :size="16" />Báo cáo thông tin chưa đúng
        </button>
      </div>
    </div>

    <footer class="place-detail-footer">
      <p v-if="notice" class="place-feedback" role="status">{{ notice }}</p>
      <p v-if="navigationMessage" class="place-feedback" role="status">
        {{ navigationMessage }}
      </p>
      <button type="button" class="place-directions" @click="emit('navigate')">
        <Navigation :size="18" />Chỉ đường đến đây
      </button>
      <button
        v-if="canAddToTour && feature"
        type="button"
        class="place-add-tour"
        @click="emit('add-to-tour', feature)"
      >
        <Plus :size="16" />Thêm vào chuyến tham quan
      </button>
      <button type="button" class="place-origin" @click="emit('pick-origin')">
        Chọn điểm xuất phát trên bản đồ
      </button>
    </footer>
  </aside>
</template>

<style scoped>
.tourism-place-detail {
  position: fixed;
  z-index: 40;
  left: 24px;
  top: 150px;
  bottom: 24px;
  width: 400px;
  max-width: calc(100vw - 48px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--border-subtle, #dce4e0);
  border-radius: 16px;
  background: var(--bg-surface, #fff);
  color: var(--text-main, #183b36);
  font: inherit;
}
.place-detail-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-subtle, #dce4e0);
  flex-shrink: 0;
}
.tourism-place-detail button {
  font: inherit;
  cursor: pointer;
  color: inherit;
}
.place-detail-nav button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  border: 0;
  background: none;
  font-size: 13px;
}
.place-detail-nav .place-close {
  padding: 5px;
}
.tourism-place-detail :is(button, a):focus-visible {
  outline: 2px solid var(--color-primary, #0f6e56);
  outline-offset: 4px;
}
.place-detail-scroll {
  overflow-y: auto;
  overscroll-behavior: contain;
  min-height: 0;
  scrollbar-width: thin;
  scrollbar-color: var(--border-subtle, #dce4e0) transparent;
}
.place-gallery {
  position: relative;
  flex-shrink: 0;
}
.place-gallery-main {
  display: block;
  width: 100%;
  height: 224px;
  object-fit: cover;
}
.gallery-arrow {
  position: absolute;
  top: 92px;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 50%;
  background: #fff;
  color: #183b36 !important;
}
.gallery-prev {
  left: 12px;
}
.gallery-next {
  right: 12px;
}
.gallery-count {
  position: absolute;
  top: 187px;
  right: 12px;
  padding: 3px 8px;
  border-radius: 20px;
  background: #183b36dd;
  color: #fff;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.gallery-thumbnails {
  display: flex;
  gap: 7px;
  padding: 10px 20px 0;
}
.gallery-thumbnails button {
  width: 51px;
  height: 39px;
  padding: 0;
  overflow: hidden;
  border: 2px solid transparent;
  border-radius: 5px;
  background: var(--bg-app, #f1f5f3);
}
.gallery-thumbnails button[aria-pressed="true"] {
  border-color: var(--color-primary, #0f6e56);
}
.gallery-thumbnails img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.place-no-photo {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 72px;
  padding: 20px;
  background: var(--bg-app, #f2f5f3);
  color: var(--text-muted, #52655e);
  font-size: 13px;
}
.place-detail-content {
  padding: 21px 22px 12px;
}
.place-identity h1 {
  margin: 0;
  font-size: 26px;
  line-height: 1.2;
  letter-spacing: -0.025em;
  font-weight: 700;
  text-wrap: balance;
}
.place-categories {
  margin: 9px 0 0;
  color: var(--text-muted, #52655e);
  font-size: 13px;
  line-height: 1.45;
}
.place-address {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 14px 0 0;
  font-size: 14px;
  line-height: 1.5;
}
.place-address svg {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--text-muted, #52655e);
}
.place-summary {
  margin: 17px 0 0;
  font-size: 15px;
  line-height: 1.55;
}
.place-closed {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
  margin: 14px 0 0;
  color: var(--color-danger, #a63b2c);
}
.place-closed svg {
  flex-shrink: 0;
}
.place-section {
  margin-top: 25px;
  padding-top: 22px;
  border-top: 1px solid var(--border-subtle, #dce4e0);
}
.place-section h2 {
  margin: 0 0 15px;
  font-size: 16px;
  line-height: 1.35;
  font-weight: 650;
}
.place-fact {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-top: 17px;
}
.place-fact > svg {
  flex-shrink: 0;
  color: var(--text-muted, #52655e);
  margin-top: 1px;
}
.place-fact > div {
  min-width: 0;
  flex: 1;
}
.place-fact h3 {
  margin: 0 0 5px;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.35;
}
.place-fact p {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
}
.place-unknown {
  color: var(--text-muted, #52655e);
}
.place-fact small {
  display: block;
  margin-top: 4px;
  color: var(--text-muted, #52655e);
  font-size: 12px;
  line-height: 1.5;
}
.place-hours {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 3px 10px;
  margin-top: 5px;
  font-size: 13px;
  line-height: 1.5;
}
.place-hours strong {
  font-weight: 500;
}
.place-hours small {
  flex-basis: 100%;
}
.place-description {
  margin: 0;
  white-space: pre-line;
  font-size: 14px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.place-description.is-collapsed {
  display: -webkit-box;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.place-text-action {
  border: 0;
  background: none;
  padding: 7px 0 0;
  font-size: 13px !important;
  font-weight: 600 !important;
  color: var(--color-primary, #0f6e56) !important;
}
.place-contact a {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-top: 13px;
  font-size: 14px;
  text-decoration: none;
  color: inherit;
}
.place-contact a span {
  overflow-wrap: anywhere;
}
.place-contact a:hover span {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.place-contact a svg {
  flex-shrink: 0;
  color: var(--text-muted, #52655e);
}
.place-report {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 26px;
  padding: 8px 0;
  border: 0;
  background: none;
  font-size: 12px !important;
  color: var(--text-muted, #52655e) !important;
}
.place-report:hover {
  color: var(--text-main, #183b36) !important;
}
.place-detail-footer {
  flex-shrink: 0;
  padding: 13px 20px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--border-subtle, #dce4e0);
  background: var(--bg-surface, #fff);
}
.place-directions {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 12px 18px;
  border: 0;
  border-radius: 24px;
  background: var(--color-primary, #0f6e56);
  color: #fff !important;
  font-size: 14px !important;
  font-weight: 650 !important;
}
.place-directions:hover {
  background: var(--color-primary-hover, #08503e);
}
.place-feedback {
  margin: 0 0 11px;
  font-size: 13px;
  line-height: 1.5;
}
.tourism-place-detail ::selection {
  background: var(--color-primary-subtle, #dcece6);
  color: var(--text-main, #183b36);
}
@media (max-width: 767px) {
  .tourism-place-detail {
    left: 0;
    right: 0;
    top: auto;
    bottom: 0;
    width: auto;
    max-width: none;
    max-height: 70dvh;
    border-radius: 18px 18px 0 0;
    border-bottom: 0;
  }
  .place-detail-nav {
    padding: 11px 17px;
  }
  .place-gallery-main {
    height: 190px;
  }
  .gallery-arrow {
    top: 76px;
  }
  .gallery-count {
    top: 155px;
  }
  .place-detail-content {
    padding: 19px 20px 12px;
  }
  .place-identity h1 {
    font-size: 24px;
  }
  .place-section {
    margin-top: 23px;
    padding-top: 20px;
  }
  .place-detail-footer {
    padding: 11px 18px calc(12px + env(safe-area-inset-bottom, 0px));
  }
}
@media (prefers-reduced-motion: reduce) {
  .tourism-place-detail * {
    scroll-behavior: auto;
  }
}
</style>

<style scoped>
.place-photo-credit {
  font-size: 11px;
  color: var(--text-muted);
  margin: 7px 0 0;
  line-height: 1.4;
}
.place-photo-credit a {
  color: inherit;
  text-decoration: none;
}
.place-photo-credit a:hover {
  text-decoration: underline;
}
</style>

<style scoped>
.place-origin {
  display: block;
  width: 100%;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
  padding: 8px 0 0;
  cursor: pointer;
  background: transparent;
  border: 0;
}
.place-add-tour {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-top: 8px;
  padding: 10px 16px;
  border: 1px solid var(--border-subtle, #dce4e0);
  border-radius: 20px;
  background: var(--bg-surface-subtle, #f2f5f3);
  color: var(--map-primary-text, #0f6e56) !important;
  font-size: 13px !important;
  font-weight: 650 !important;
}
.place-add-tour:hover {
  border-color: var(--color-primary, #0f6e56);
}
</style>
