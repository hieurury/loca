<script setup lang="ts">
import {serviceStatus} from "../../utils/service-status"
import { localConnections } from "../../services/local-connections";

import ConnectionFacts from "./ConnectionFacts.vue";
import MenuDishList from "./MenuDishList.vue";
import ServiceReviews from "./ServiceReviews.vue";
import FieldHelp from "./FieldHelp.vue";
import { menuDishes } from "../../utils/menu-display";
import { servingRoute } from "../../utils/serving-route";
// Service details: left panel on desktop, bottom sheet on small screens.
import { computed, ref, watch, nextTick, onActivated, onUnmounted } from "vue";
import {
  X,
  MapPin,
  Phone,
  Navigation,
  ExternalLink,
  Car, Store, Plus, Package,
} from "lucide-vue-next";
import type { NearbyServiceItem } from "../../services/service.service";
import OwnerServiceControls from "./OwnerServiceControls.vue";
import { useAuthStore } from "../../store/auth";
import { useLiveAddress } from "../../utils/live-address";
import { getCategoryConfig } from "../../constants/categories";

interface Props {
  isOpen: boolean;
  service: NearbyServiceItem | null;
  isSidebarOpen?: boolean;
  bookingEnabled?: boolean;
  bookingAvailable?: boolean;
  showServiceRoute?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isOpen: false,
  service: null,
  isSidebarOpen: false,
  bookingEnabled: false,
  bookingAvailable: false,
  showServiceRoute: false,
});

const contactWebsite = computed(() => {
  try {
    const url = new URL(props.service?.website || "");
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "update:showServiceRoute", value: boolean): void;
  (e: "select-route-stop", waypointIndex: number): void;
  (e: "updated", service: NearbyServiceItem): void;
  (e: "request-service", service: NearbyServiceItem): void;
  (e: "request-preorder", service: NearbyServiceItem): void;
  (e: "request-delivery", service: NearbyServiceItem): void;
  (e: "navigate-loca", service: NearbyServiceItem): void;
  (e: "navigate-external", service: NearbyServiceItem): void;
  (e: "add-to-tour", service: NearbyServiceItem): void;
}>();

const detailTab = ref<"info" | "menu" | "about" | "reviews">("info");
const menu = computed(() => menuDishes(props.service?.connectionDetails?.menu));
watch(
  () => props.service?.id,
  () => {
    detailTab.value = "info";
  },
);
function switchTab(event: KeyboardEvent) {
  const tabs: ("info" | "menu" | "about" | "reviews")[] = menu.value.length
    ? ["info", "menu", "about", "reviews"]
    : ["info", "about", "reviews"];
  let index = tabs.indexOf(detailTab.value);
  if (event.key === "ArrowRight") index = (index + 1) % tabs.length;
  else if (event.key === "ArrowLeft")
    index = (index + tabs.length - 1) % tabs.length;
  else if (event.key === "Home") index = 0;
  else if (event.key === "End") index = tabs.length - 1;
  else return;
  event.preventDefault();
  detailTab.value = tabs[index]!;
  (event.currentTarget as HTMLElement)
    .querySelectorAll<HTMLButtonElement>("[role=tab]")
    [index]?.focus();
}
const availableServingRoute = computed(() =>
  servingRoute(props.service?.connectionDetails),
);
const auth = useAuthStore();
const isOwner = computed(
  () =>
    !!auth.user?.id &&
    (props.service?.ownerId === auth.user.id ||
      auth.user.services?.some((s) => s.id === props.service?.id)),
);
const connectionModules = ref<string[]>([]);
let capabilityGeneration = 0;
let loadedModulesServiceId = "";
let modulesRetryTimer: ReturnType<typeof setTimeout> | undefined;
async function loadConnectionModules(allowRetry = true) {
  if (modulesRetryTimer) {
    clearTimeout(modulesRetryTimer);
    modulesRetryTimer = undefined;
  }
  const generation = ++capabilityGeneration;
  if (
    !props.isOpen ||
    !props.service ||
    !auth.isAuthenticated ||
    isOwner.value
  ) {
    loadedModulesServiceId = "";
    connectionModules.value = [];
    return;
  }
  const id = props.service.id;
  if (loadedModulesServiceId !== id) {
    connectionModules.value = [];
  }
  try {
    const c = await localConnections.capabilities();
    if (generation !== capabilityGeneration) return;
    if (!c.schemaReady) {
      loadedModulesServiceId = id;
      connectionModules.value = [];
      return;
    }
    const catalog = await localConnections.services();
    if (generation === capabilityGeneration) {
      loadedModulesServiceId = id;
      connectionModules.value =
        catalog.services.find((s) => s.id === id)?.enabledModules || [];
    }
  } catch {
    if (generation === capabilityGeneration && allowRetry) {
      modulesRetryTimer = setTimeout(() => {
        if (generation === capabilityGeneration) {
          void loadConnectionModules(false);
        }
      }, 1500);
    }
  }
}
watch(
  () => [
    props.isOpen,
    props.service?.id,
    props.service?.operatingStatus,
    props.service?.online,
    props.service?.isActive,
    auth.isAuthenticated,
    auth.user?.id,
    isOwner.value,
  ],
  () => {
    void loadConnectionModules();
  },
  { immediate: true },
);
onActivated(() => {
  if (props.isOpen && props.service) void loadConnectionModules();
});
onUnmounted(() => {
  capabilityGeneration++;
  if (modulesRetryTimer) {
    clearTimeout(modulesRetryTimer);
    modulesRetryTimer = undefined;
  }
});

const mobile = computed(
  () =>
    props.service?.locationType === "mobile" ||
    props.service?.isLiveLocation === true,
);
const liveAddress = useLiveAddress(() => ({
  id: props.service?.id || "",
  point:
    props.service &&
    Number.isFinite(props.service.latitude) &&
    Number.isFinite(props.service.longitude) &&
    props.service.isLiveLocation
      ? [props.service.longitude, props.service.latitude]
      : null,
  enabled: props.isOpen && mobile.value,
}));
const currentAddress = computed(() =>
  mobile.value
    ? liveAddress.address.value ||
      liveAddress.message.value ||
      (liveAddress.loading.value
        ? "Đang cập nhật địa chỉ…"
        : "Chưa xác định vị trí hiện tại")
    : props.service?.address || "Chưa cập nhật địa chỉ",
);
const catConfig = computed(() => {
  if (!props.service) return null;
  return getCategoryConfig(props.service.categorySlug);
});

const coverImage = computed(() => {
  if (!props.service) return "";
  return (
    props.service.coverImageUrl ||
    (props.service as any).backgroundUrl ||
    ""
  );
});

const failedAvatar=ref('')
const avatarImage = computed(() => {
  if (!props.service) return "";
  return props.service.avatarUrl && failedAvatar.value!==props.service.avatarUrl ? props.service.avatarUrl : "";
});

const servingState=computed(()=>serviceStatus(props.service));
const isOpenStatus=computed(()=>servingState.value.accepting);
const canOrderFood = computed(
  () =>
    !isOwner.value &&
    (auth.isAuthenticated
      ? connectionModules.value.includes("order_food")
      : menu.value.length > 0 &&
        (props.service?.connectionDetails?.group === "food" ||
          props.service?.categorySlug === "an-uong")),
);

function handleNavigateLoca() {
  if (!props.service) return;
  emit("navigate-loca", props.service);
}

function handleNavigateExternal() {
  if (!props.service) return;
  emit("navigate-external", props.service);
}

const content = ref<HTMLElement | null>(null);
watch(
  () => [props.isOpen, props.service?.id, detailTab.value],
  async () => {
    await nextTick();
    if (props.isOpen && content.value) content.value.scrollTop = 0;
  },
);
function requestVehicle() {
  if (
    !isOwner.value &&
    props.service &&
    props.bookingEnabled &&
    props.bookingAvailable
  )
    emit("request-service", props.service);
}
</script>

<template>
  <Transition name="service-detail">
    <aside
      v-if="isOpen && service"
      class="service-detail"
      :class="{ 'is-owner-detail': isOwner }"
      aria-label="Chi tiết dịch vụ"
      @keydown.esc="emit('close')"
    >
      <header class="panel-heading">
        <span class="detail-heading-label"
          ><component :is="isOwner ? Car : MapPin" :size="18" />{{
            isOwner ? "Quản lý dịch vụ" : "Thông tin dịch vụ"
          }}</span
        >
        <button
          type="button"
          class="icon-button"
          aria-label="Đóng chi tiết dịch vụ"
          @click="emit('close')"
        >
          <X :size="20" />
        </button>
      </header>
      <div ref="content" class="panel-content">
        <div class="hero">
          <img v-if="coverImage" :src="coverImage" alt="" class="cover" />
          <div v-else class="cover cover-empty" aria-hidden="true">
            <MapPin :size="40" />
          </div>
          <div class="identity">
            <img
              v-if="avatarImage"
              :src="avatarImage"
              @error="failedAvatar=avatarImage"
              :alt="`Ảnh ${service.name}`"
              class="avatar"
            />
            <div v-if="!avatarImage" class="avatar avatar-empty" aria-label="Dịch vụ chưa có ảnh đại diện"><Store :size="25"/></div>
            <p class="category">
              {{ catConfig?.name || service.categoryName }}
            </p>
            <h2>{{ service.name }}</h2>
          </div>
          <div v-if="!isOwner" class="metadata">
            <span class="status" :class="{ available: isOpenStatus }">{{ servingState.label }}</span>
          </div>
        </div>
        <p v-if="servingState.waiting" class="serving-wait-notice" role="status">{{servingState.hint}}</p>
        <nav
          class="detail-tabs"
          aria-label="Nội dung dịch vụ"
          @keydown="switchTab"
          role="tablist"
        >
          <button
            role="tab"
            :aria-selected="detailTab === 'info'"
            @click="detailTab = 'info'"
          >
            Phục vụ</button
          ><button
            v-if="menu.length"
            role="tab"
            :aria-selected="detailTab === 'menu'"
            @click="detailTab = 'menu'"
          >
            Thực đơn <small>{{ menu.length }}</small></button
          ><button
            role="tab"
            :aria-selected="detailTab === 'about'"
            @click="detailTab = 'about'"
          >
            Giới thiệu
          </button>
          <button role="tab" :aria-selected="detailTab === 'reviews'" @click="detailTab = 'reviews'">Đánh giá</button>
        </nav>
        <div
          v-if="detailTab === 'info'"
          role="tabpanel"
          aria-label="Thông tin phục vụ"
        >
          <OwnerServiceControls
            v-if="isOwner"
            :service="service"
            @updated="emit('updated', $event)"
          />
          <div v-if="isOwner && service.locationType !== 'mobile'" class="actions">
            <button type="button" @click="handleNavigateLoca">
              <Navigation :size="18" />Chỉ đường
            </button>
          </div>
          <div
            v-if="!isOwner && (bookingEnabled || connectionModules.includes('delivery'))"
            class="booking-action"
          >
            <button
              v-if="connectionModules.includes('delivery')"
              type="button"
              class="primary"
              :disabled="service.operatingStatus !== 'AVAILABLE' || service.online === false"
              @click="emit('request-delivery', service)"
            >
              <Package :size="18" />{{
                service.operatingStatus !== 'AVAILABLE' || service.online === false
                  ? 'Hiện chưa nhận đơn'
                  : 'Đặt giao hàng'
              }}
            </button>
            <button
              v-if="bookingEnabled"
              type="button"
              class="primary"
              :disabled="!bookingAvailable"
              @click="requestVehicle"
            >
              <Car :size="18" />{{
                bookingAvailable ? (service.categorySlug==='sua-chua-cuu-ho' ? 'Yêu cầu hỗ trợ' : 'Đặt phương tiện') : (service.categorySlug==='sua-chua-cuu-ho'?'Hiện chưa tiếp nhận':'Hiện chưa nhận khách')
              }}
            </button>
          </div>
          <div v-if="!isOwner" class="actions">
            <button type="button" @click="handleNavigateLoca">
              <Navigation :size="16" />Chỉ đường
            </button>
            <a
              v-if="service.phone"
              :href="`tel:${service.phone}`"
              class="action"
              ><Phone :size="16" />Gọi điện</a
            >
            <button
              v-if="auth.isAuthenticated"
              type="button"
              class="action"
              @click="emit('add-to-tour', service)"
            >
              <Plus :size="16" />Thêm vào chuyến đi
            </button>
            <a
              v-if="contactWebsite"
              :href="contactWebsite"
              target="_blank"
              rel="noopener noreferrer"
              class="action"
              ><ExternalLink :size="16" />Trang liên hệ</a
            >
          </div>
          <dl class="details">
            <div>
              <MapPin :size="18" />
              <div>
                <dt>{{ mobile ? "Vị trí hiện tại" : "Địa chỉ" }}</dt>
                <dd>{{ currentAddress }}</dd>
                <small v-if="mobile && liveAddress.loading.value" role="status"
                  >Đang cập nhật từ bản đồ…</small
                >
              </div>
            </div>
            <div v-if="service.phone && !isOwner">
              <Phone :size="18" />
              <div>
                <dt>Liên hệ</dt>
                <dd>
                  <a :href="`tel:${service.phone}`">{{ service.phone }}</a>
                </dd>
              </div>
            </div>
          </dl>
          <button
            v-if="availableServingRoute"
            type="button"
            class="serving-route-switch"
            role="switch"
            :aria-checked="showServiceRoute"
            aria-label="Hiện tuyến phục vụ trên bản đồ"
            aria-describedby="serving-route-hint"
            @click="emit('update:showServiceRoute', !showServiceRoute)"
          >
            <span
              ><strong>Hiện tuyến phục vụ trên bản đồ</strong
              ><small id="serving-route-hint">{{
                showServiceRoute
                  ? "Tuyến đang hiển thị trên bản đồ chính"
                  : "Bật để xem toàn bộ đường phục vụ"
              }}</small></span
            ><span
              class="switch-track"
              :class="{ 'is-on': showServiceRoute }"
              aria-hidden="true"
              ><span
            /></span>
          </button>
          <section v-if="menu.length" class="menu-preview">
            <div class="section-title">
              <h3>Thực đơn</h3>
              <button
                type="button"
                class="text-button"
                @click="detailTab = 'menu'"
              >
                Xem chi tiết
              </button>
            </div>
            <MenuDishList :dishes="menu.slice(0, 3)" /><button
              v-if="canOrderFood"
              type="button"
              class="primary menu-order"
              :disabled="!servingState.accepting" @click="emit('request-preorder', service)"
            >
              Đặt món
            </button>
          </section>
          <ConnectionFacts
            :details="service.connectionDetails"
            hide-route-map
            hide-menu
            @select-stop="emit('select-route-stop', $event)"
          />
        </div>
        <section
          v-else-if="detailTab === 'menu'"
          role="tabpanel"
          aria-label="Thực đơn"
          class="full-menu"
        >
          <div class="section-title">
            <h3>Thực đơn</h3>
            <span class="menu-price-note"
              >Giá tham khảo<FieldHelp
                label="Giá thực đơn"
                text="Giá do cửa hàng cung cấp để tham khảo. Các bên xác nhận khi đặt."
            /></span>
          </div>
          <MenuDishList :dishes="menu" />
        </section>
        <section v-else-if="detailTab === 'reviews'" role="tabpanel" aria-label="Đánh giá">
          <ServiceReviews :service-id="service.id" :service-name="service.name" :owner="isOwner" />
        </section>
        <section
          v-else
          role="tabpanel"
          aria-label="Giới thiệu"
          class="description"
        >
          <h3>Giới thiệu</h3>
          <p>{{ service.description || "Chưa có thông tin giới thiệu." }}</p>
        </section>
        <button
          v-if="!isOwner && detailTab === 'info'"
          type="button"
          class="external"
          @click="handleNavigateExternal"
        >
          <ExternalLink :size="16" />Mở trong bản đồ ngoài
        </button>
      </div>
      <footer
        v-if="
          detailTab === 'menu' &&
          canOrderFood
        "
        class="detail-menu-footer"
      >
        <button
          type="button"
          class="primary"
          :disabled="!servingState.accepting" @click="emit('request-preorder', service)"
        >
          Đặt món
        </button>
      </footer>
    </aside>
  </Transition>
</template>

<style scoped>
.serving-wait-notice{padding:12px 20px;font-size:13px;line-height:1.6;color:var(--text-muted);border-block:1px solid var(--border-subtle)}
.service-detail {
  position: fixed;
  left: 16px;
  top: 144px;
  bottom: 24px;
  width: 384px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  background: var(--bg-surface);
  color: var(--text-main);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-subtle);
  font-size: 14px;
  font-weight: 600;
}
button,
.action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
button:hover,
.action:hover {
  background: var(--border-subtle);
}
button:focus-visible,
a:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.icon-button {
  padding: 8px;
  min-height: 40px;
  background: transparent;
}
.panel-content {
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--border-hover) transparent;
  overflow-y: auto;
  padding: 0 16px 24px;
  flex: 1;
  min-height: 0;
}
.hero {
  margin: 0 -16px;
  text-align: center;
}
.cover {
  display: block;
  width: 100%;
  height: 192px;
  object-fit: cover;
}
.cover-empty {
  display: grid;
  place-items: center;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}
.identity {
  position: relative;
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 8px;
  padding: 0 16px;
  margin-top: -40px;
}
.avatar {
  width: 80px;
  height: 80px;
  flex-shrink: 0;
  object-fit: cover;
  border-radius: var(--radius-full);
  border: 4px solid var(--bg-surface);
  box-shadow: var(--shadow-card);
}
h2 {
  font-size: 18px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.category,
dt {
  font-size: 12px;
  color: var(--text-muted);
}
.metadata {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 16px 0;
  font-size: 12px;
  color: var(--text-muted);
}
.status {
  font-weight: 600;
}
.available {
  color: var(--color-primary);
}
.actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 12px 0 14px;
}
.actions > * {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;
  padding: 10px 12px;
}
.actions > :last-child:nth-child(odd) {
  grid-column: 1 / -1;
}
.booking-action {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 16px 0 10px;
}
.booking-action button {
  width: 100%;
}
.primary {
  background: var(--color-primary);
  color: white;
}
.primary:hover {
  background: var(--color-primary-hover);
}
.details > div {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 0;
  border-bottom: 1px solid var(--border-subtle);
}
.details svg {
  flex-shrink: 0;
  color: var(--text-muted);
  margin-top: 4px;
}
dd,
.description p {
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
dd {
  margin-top: 4px;
}
h3 {
  font-size: 15px;
  font-weight: 600;
}
.description {
  padding-top: 24px;
}
.description p {
  margin-top: 8px;
  white-space: pre-line;
}
.external {
  margin-top: 24px;
  width: 100%;
  font-weight: 400;
  background: transparent;
}
.service-detail-enter-active,
.service-detail-leave-active {
  transition:
    transform 0.2s ease,
    opacity 0.2s ease;
}
.service-detail-enter-from,
.service-detail-leave-to {
  transform: translateX(-24px);
  opacity: 0;
}
@media (max-width: 767px) {
  .service-detail {
    top: auto;
    left: 12px;
    right: 12px;
    bottom: 16px;
    width: auto;
    max-height: 65dvh;
  }
  .service-detail-enter-from,
  .service-detail-leave-to {
    transform: translateY(24px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .service-detail-enter-active,
  .service-detail-leave-active {
    transition: none;
  }
}
.serving-route-switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 16px 0;
  border: 0;
  border-bottom: 1px solid var(--border-subtle);
  border-radius: 0;
  background: transparent;
  text-align: left;
  color: var(--text-main);
}
.serving-route-switch:hover {
  background: transparent;
}
.serving-route-switch:focus-visible {
  outline-offset: -2px;
}
.serving-route-switch strong {
  display: block;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
}
.serving-route-switch small {
  display: block;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.5;
  color: var(--text-muted);
  margin-top: 4px;
}
.switch-track {
  width: 40px;
  height: 24px;
  border-radius: 12px;
  background: var(--border-default, var(--border-subtle));
  padding: 3px;
  flex-shrink: 0;
  transition: background 0.15s ease;
}
.switch-track > span {
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--bg-surface);
  transform: translateX(0);
  transition: transform 0.15s ease;
}
.switch-track.is-on {
  background: var(--color-primary);
}
.switch-track.is-on > span {
  transform: translateX(16px);
}
@media (prefers-reduced-motion: reduce) {
  .switch-track,
  .switch-track > span {
    transition: none;
  }
}

.hero {
  margin: 0 -16px;
  text-align: left;
  position: relative;
  padding: 16px;
  background: var(--bg-surface-subtle);
}
.cover,
.cover-empty {
  display: none;
}
.identity {
  margin: 0;
  padding: 0 0 0 64px;
  min-height: 52px;
  align-items: flex-start;
  gap: 3px;
  justify-content: center;
}
.avatar {
  position: absolute;
  left: 0;
  top: 0;
  width: 52px;
  height: 52px;
  border: 0;
  box-shadow: none;
  border-radius: 12px;
}
.identity h2 {
  font-size: 17px;
}
.metadata {
  justify-content: flex-start;
  padding: 8px 0 0 64px;
}
.detail-tabs {
  display: flex;
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--bg-surface);
  margin: 0 -16px;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-subtle);
}
.detail-tabs button {
  flex: 1;
  border-radius: 0;
  min-height: 48px;
  padding: 12px 6px;
  font-size: 13px;
  font-weight: 500;
  background: transparent;
  border-bottom: 2px solid transparent;
}
.detail-tabs [aria-selected="true"] {
  color: var(--color-primary-ink);
  border-bottom-color: var(--color-primary);
  font-weight: 600;
}
.detail-tabs small {
  font-size: 11px;
  color: var(--text-muted);
}
.actions {
  margin: 10px 0 14px;
}
.actions > * {
  font-size: 13px;
  padding: 10px 12px;
}
.details > div {
  padding: 12px 0;
}
.menu-preview,
.full-menu {
  padding-top: 16px;
}
.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.text-button {
  padding: 8px;
  min-height: 44px;
  background: transparent;
  font-size: 12px;
  color: var(--color-primary-ink);
}
.menu-order {
  position: sticky;
  bottom: 0;
  margin-top: 12px;
  width: 100%;
  min-height: 48px;
}
.menu-price-note {
  font-size: 12px;
  color: var(--text-muted);
}
.description {
  padding-top: 16px;
}
.external {
  margin-top: 12px;
}
.panel-content :deep(.connection-facts) {
  margin-top: 16px;
}
.panel-content :deep(.connection-facts dl > div) {
  padding: 8px 0;
}
.panel-content :deep(.connection-facts h3) {
  display: none;
}
.panel-content :deep(.connection-facts dl) {
  grid-template-columns: 1fr 1fr;
  gap: 8px 16px;
}
.panel-content :deep(.connection-facts dl > div:last-child) {
  grid-column: 1/-1;
}
.detail-menu-footer {
  padding: 12px 16px;
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  flex-shrink: 0;
}
.detail-menu-footer button {
  width: 100%;
}
</style>

<style scoped>.avatar-empty{display:grid;place-items:center;background:var(--bg-surface-subtle);color:var(--text-muted)}</style>
