<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  LayoutDashboard,
  Map,
  Layers,
  Users,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
  Flag,
  SlidersHorizontal,
  BookOpen,
  History,
  ChevronRight,
  Sparkles,
} from "lucide-vue-next";
import { useAdminAuthStore } from "@/store/auth";
import { useAdminBadgesStore } from "@/store/badges";
import { useAdminSimulationStore } from "@/store/simulation";
import AdminAnalytics from '@/ui/components/AdminAnalytics.vue';
import ConfirmDialog from "@/ui/components/ConfirmDialog.vue";
const auth = useAdminAuthStore(),
  badges = useAdminBadgesStore(),
  simulation = useAdminSimulationStore(),
  route = useRoute(),
  router = useRouter();
const menuOpen = ref(false),
  dark = ref(false),
  logoutOpen = ref(false),
  loggingOut = ref(false);
let badgeMutationTimer: ReturnType<typeof setTimeout> | undefined;
let badgePollTimer: ReturnType<typeof setInterval> | undefined;
function handleAdminMutated() {
  if (!auth.isAuthenticated || !auth.isAdmin) return;
  clearTimeout(badgeMutationTimer);
  badgeMutationTimer = setTimeout(() => {
    void badges.refresh(true);
  }, 250);
}
function handleWindowFocus() {
  if (auth.isAuthenticated && auth.isAdmin) {
    void badges.refresh();
  }
}
onMounted(() => {
  dark.value =
    localStorage.getItem("loca_admin_theme") === "dark" ||
    (!localStorage.getItem("loca_admin_theme") &&
      matchMedia("(prefers-color-scheme: dark)").matches);
  applyTheme();
  if (auth.isAuthenticated && auth.isAdmin) {
    void simulation.syncStatus();
    void badges.refresh(true);
  }
  window.addEventListener("loca-admin:mutated", handleAdminMutated);
  window.addEventListener("focus", handleWindowFocus);
  badgePollTimer = setInterval(() => {
    if (auth.isAuthenticated && auth.isAdmin) {
      void badges.refresh();
    }
  }, 30_000);
});
onUnmounted(() => {
  clearTimeout(badgeMutationTimer);
  clearInterval(badgePollTimer);
  window.removeEventListener("loca-admin:mutated", handleAdminMutated);
  window.removeEventListener("focus", handleWindowFocus);
});
watch(
  () => auth.user?.id,
  () => {
    if (auth.isAuthenticated && auth.isAdmin) {
      void simulation.syncStatus();
      void badges.refresh(true);
    } else {
      badges.reset();
    }
  },
);
function applyTheme() {
  document.documentElement.classList.toggle("dark", dark.value);
}
function toggleTheme() {
  dark.value = !dark.value;
  localStorage.setItem("loca_admin_theme", dark.value ? "dark" : "light");
  applyTheme();
}
watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
    if (auth.isAuthenticated && auth.isAdmin) {
      void badges.refresh();
    }
  },
);
const groups = [
  {name:'Hỗ trợ kiểm thử',items:[{label:'Giả lập thực tế',path:'/simulation',icon:SlidersHorizontal}]},
  {
    name: "Vận hành",
    items: [
      { label: "Tổng quan", path: "/dashboard", icon: LayoutDashboard },
      { label: "Bản đồ hệ thống", path: "/map", icon: Map },
    ],
  },
  {
    name: "Quản lý",
    items: [
      { label: "Dịch vụ", path: "/services", icon: Layers },
      {label:"Hàng đợi xét duyệt",path:"/services?review=pending",icon:BookOpen},
      { label: "Người dùng", path: "/users", icon: Users },
      { label: "Địa điểm du lịch", path: "/tourism", icon: Map },
      { label: "Lịch sử kết nối", path: "/connection-history", icon: History },
    ],
  },
  {
    name: "Báo cáo và xử lý",
    items: [
      { label: "Báo cáo & đánh giá", path: "/feedback", icon: Flag },
      { label: "Báo cáo kết nối", path: "/connection-reports", icon: BookOpen },
      { label: "Hủy & hạn chế đặt xe", path: "/booking-incidents", icon: SlidersHorizontal },
    ],
  },
  {
    name: "Hệ thống",
    items: [
      { label: "Danh mục & chức năng", path: "/catalog", icon: BookOpen },
      {
        label: "Chính sách dịch vụ",
        path: "/booking",
        icon: SlidersHorizontal,
      },
      { label: "Nhật ký quản trị", path: "/audit", icon: History },
      { label: "Quản lý AI", path: "/ai", icon: Sparkles },
    ],
  },
];
const analyticsScope = computed(() => {
  const path = route.path;
  if (path === '/catalog') return 'catalog';
  if (path === '/booking' || path === '/booking-incidents') return 'requests';
  if (path === '/audit') return 'audit';
  if (path === '/feedback' || path === '/connection-reports') return 'feedback';
  return null;
});
const title = computed(() => String(route.meta.title || "Quản trị LOCA"));
const name = computed(() => auth.user?.fullName || "Quản trị viên");
function active(path: string) {
  if(path.includes('?'))return route.fullPath===path;
  if(path==='/services' && route.query.review)return false;
  return route.path === path || route.path.startsWith(path + '/');
}
async function logout() {
  loggingOut.value = true;
  try {
    await simulation.stopForLogout();
    badges.reset();
    await auth.logout();
    await router.push("/login");
  } finally {
    loggingOut.value = false;
    logoutOpen.value = false;
  }
}
</script>
<template>
  <div class="admin-shell" data-ui="admin">
    <button
      v-if="menuOpen"
      class="admin-nav-backdrop"
      aria-label="Đóng điều hướng"
      @click="menuOpen = false"
    />
    <aside @keydown.esc="menuOpen=false" class="admin-sidebar" :class="{ 'is-open': menuOpen }">
      <RouterLink to="/dashboard" class="admin-brand" @click="menuOpen = false"
        ><svg viewBox="0 0 36 36" aria-hidden="true">
          <path
            d="M18 2C10.8 2 5 7.8 5 15c0 8.5 11.2 18.2 13 19.1C19.8 33.2 31 23.5 31 15 31 7.8 25.2 2 18 2Z"
            fill="var(--color-primary)"
          />
          <circle cx="18" cy="14.5" r="5.5" fill="white" />
          <path
            d="m18 11 2.5 3.5L18 18l-2.5-3.5Z"
            fill="var(--color-accent)"
          /></svg
        ><span
          >LOCA<span class="admin-brand-scope">Quản trị hệ thống</span></span
        ></RouterLink
      >
      <button
        class="admin-mobile-close admin-icon-button"
        aria-label="Đóng menu"
        @click="menuOpen = false"
      >
        <X :size="20" />
      </button>
      <nav aria-label="Điều hướng quản trị">
        <section v-for="group in groups" :key="group.name">
          <p>{{ group.name }}</p>
          <RouterLink
            v-for="item in group.items"
            :key="item.path"
            :to="item.path"
            :class="{ active: active(item.path) }"
            :aria-current="active(item.path) ? 'page' : undefined"
            ><component :is="item.icon" :size="17" /><span class="admin-nav-label">{{
              item.label
            }}</span><span
              v-if="item.path === '/simulation' && simulation.control"
              class="admin-nav-sim-dot"
              aria-label="Giả lập đang chạy"
              title="Giả lập đang chạy"
            /><span
              v-else-if="badges.countForPath(item.path) > 0"
              class="admin-count-badge"
              :title="`${badges.countForPath(item.path)} mục cần xử lý`"
              >{{ badges.formatCount(badges.countForPath(item.path)) }}</span
            ></RouterLink
          >
        </section>
      </nav>
      <footer>
        <div class="admin-account">
          <span class="admin-avatar">{{ name.charAt(0).toUpperCase() }}</span>
          <div>
            <strong>{{ name }}</strong
            ><small>{{ auth.user?.email || "Quản trị viên" }}</small>
          </div>
        </div>
        <button @click="logoutOpen = true">
          <LogOut :size="16" />Đăng xuất
        </button>
      </footer>
    </aside>
    <div class="admin-shell-body">
      <header class="admin-topbar">
        <button
          class="admin-menu-button admin-icon-button"
          aria-label="Mở điều hướng"
          :aria-expanded="menuOpen"
          @click="menuOpen = true"
        >
          <Menu :size="20" />
        </button>
        <span class="admin-breadcrumb"
          >Quản trị <ChevronRight :size="14" />
          <strong>{{ title }}</strong></span
        >
        <div
          v-if="simulation.control"
          class="admin-sim-status"
          role="status"
          aria-live="polite"
        >
          <RouterLink
            v-if="route.path !== '/simulation'"
            to="/simulation"
            class="admin-sim-link"
            title="Quay lại trang giả lập"
          >
            <span class="admin-sim-dot" aria-hidden="true" />
            <span>Giả lập đang chạy</span>
            <span
              v-if="simulation.activeMotionCount > 0"
              class="admin-sim-motion"
            >
              · {{ simulation.activeMotionCount }} đang di chuyển
            </span>
          </RouterLink>
          <span v-else class="admin-sim-link">
            <span class="admin-sim-dot" aria-hidden="true" />
            <span>Giả lập đang chạy</span>
            <span
              v-if="simulation.activeMotionCount > 0"
              class="admin-sim-motion"
            >
              · {{ simulation.activeMotionCount }} đang di chuyển
            </span>
          </span>
          <button
            type="button"
            class="admin-sim-stop"
            :disabled="simulation.busy"
            @click="simulation.stopSimulation()"
          >
            Dừng
          </button>
        </div>
        <button
          class="admin-icon-button"
          :aria-label="
            dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'
          "
          @click="toggleTheme"
        >
          <Sun v-if="dark" :size="18" /><Moon v-else :size="18" />
        </button>
      </header>
      <main
        class="admin-canvas"
        :class="{ 'is-fullscreen': route.meta.fullscreen }"
      >
        <div v-if="analyticsScope" class="admin-page admin-scoped-analytics">
          <AdminAnalytics :scope="analyticsScope" />
        </div>
        <router-view v-slot="{ Component }">
          <KeepAlive include="SystemMapPage">
            <component :is="Component" />
          </KeepAlive>
        </router-view>
      </main>
    </div>
    <ConfirmDialog
      :open="logoutOpen"
      title="Đăng xuất quản trị"
      message="Kết thúc phiên quản trị trên thiết bị này?"
      confirm-label="Đăng xuất"
      :loading="loggingOut"
      @confirm="logout"
      @cancel="logoutOpen = false"
    />
  </div>
</template>
<style scoped>
/* At 1440: 232px navigation + 8px sheet inset + 1200px workspace; 24px inner gutters. */
.admin-shell {
  display: flex;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg-app);
  color: var(--text-main);
}
.admin-sidebar {
  width: 232px;
  flex: none;
  display: flex;
  flex-direction: column;
  padding: 20px 12px 12px;
}
.admin-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px 22px;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.2;
}
.admin-brand svg {
  width: 29px;
  height: 32px;
  flex: none;
}
.admin-brand-scope {
  display: block;
  font-size: 12px;
  font-weight: 400;
  color: var(--text-muted);
  margin-top: 5px;
}
.admin-sidebar nav {
  flex: 1;
  overflow: auto;
}
.admin-sidebar nav section {
  margin-bottom: 24px;
}
.admin-sidebar nav p {
  font-size: 12px;
  color: var(--text-muted);
  padding: 0 12px;
  margin: 0 0 8px;
}
.admin-sidebar nav a {
  display: flex;
  gap: 10px;
  align-items: center;
  min-height: 40px;
  padding: 8px 12px;
  border-radius: 6px;
  color: var(--text-muted);
  font-size: 13px;
}
.admin-nav-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-sidebar nav a:hover,
.admin-sidebar nav a.active {
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}
.admin-sidebar nav a.active {
  font-weight: 600;
}
.admin-sidebar footer {
  border-top: 1px solid var(--border-subtle);
  padding-top: 16px;
}
.admin-account {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 0 8px 12px;
}
.admin-avatar {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: var(--bg-surface-subtle);
  flex: none;
}
.admin-account div {
  min-width: 0;
}
.admin-account strong,
.admin-account small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}
.admin-account small {
  color: var(--text-muted);
  margin-top: 3px;
}
.admin-sidebar footer button {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  padding: 8px 12px;
  color: var(--text-muted);
  cursor: pointer;
}
.admin-shell-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.admin-topbar {
  height: 48px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 20px;
}
.admin-breadcrumb {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-muted);
  min-width: 0;
  flex: 1;
}
.admin-breadcrumb strong {
  font-weight: 500;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--text-main);
}
.admin-nav-sim-dot {
  width: 7px;
  height: 7px;
  margin-left: auto;
  border-radius: 50%;
  background: var(--color-primary);
  flex: none;
}
.admin-sim-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  padding: 0 4px 0 10px;
  border: 1px solid var(--border-subtle);
  border-radius: 6px;
  background: var(--bg-surface);
  font-size: 12px;
  color: var(--text-main);
  flex: none;
}
.admin-sim-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-main);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
}
a.admin-sim-link:hover {
  color: var(--color-primary-ink);
  text-decoration: underline;
}
.admin-sim-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-primary);
  flex: none;
}
.admin-sim-motion {
  color: var(--text-muted);
  font-weight: 400;
}
.admin-sim-stop {
  min-height: 24px;
  padding: 2px 8px;
  border: 1px solid var(--border-subtle);
  border-radius: 4px;
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.admin-sim-stop:hover:not(:disabled) {
  border-color: var(--border-hover);
}
.admin-sim-stop:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.admin-icon-button {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  flex: none;
  border-radius: 6px;
  cursor: pointer;
  color: var(--text-muted);
}
.admin-icon-button:hover {
  background: var(--bg-surface-subtle);
}
.admin-canvas {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin: 0 8px 8px 0;
  padding: 24px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 16px;
}
.admin-canvas.is-fullscreen {
  padding: 0;
  overflow: hidden;
  position: relative;
  display: flex;
  flex-direction: column;
}
.admin-scoped-analytics {
  margin-bottom: 4px;
}
.admin-menu-button,
.admin-mobile-close,
.admin-nav-backdrop {
  display: none;
}
@media (max-width: 1100px) {
  .admin-sidebar {
    display: none;
  }
  .admin-sidebar.is-open {
    display: flex;
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 60;
    width: min(320px, 90vw);
    background: var(--bg-app);
  }
  .admin-menu-button {
    display: grid;
  }
  .admin-mobile-close {
    display: grid;
    position: absolute;
    right: 12px;
    top: 20px;
  }
  .admin-nav-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: #0006;
    z-index: 50;
  }
  .admin-canvas {
    margin-left: 8px;
  }
  .admin-topbar {
    padding: 0 12px;
  }
  .admin-sidebar nav a {
    min-height: 44px;
    font-size: 14px;
  }
}
@media (max-width: 640px) {
  .admin-canvas {
    margin: 0;
    border: 0;
    border-radius: 0;
    padding: 20px 16px;
  }
  .admin-topbar {
    height: 52px;
  }
  .admin-sidebar.is-open {
    width: 100%;
    max-width: none;
  }
  .admin-sidebar nav section {
    margin-bottom: 20px;
  }
  .admin-sidebar nav a {
    font-size: 14px;
  }
  .admin-breadcrumb {
    font-size: 12px;
  }
  .admin-sim-motion {
    display: none;
  }
  .admin-sim-status {
    gap: 6px;
    padding-left: 8px;
  }
}
</style>
