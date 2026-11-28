import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { h, reactive } from "vue";
import { createPinia, disposePinia, setActivePinia } from "pinia";
import { renderer, node, all, text, flush } from "./helpers/renderer";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

const auth = reactive({
  isAuthenticated: true,
  isAdmin: true,
  user: { id: "admin-1", role: "ADMIN", fullName: "Quản trị viên" } as any,
});

vi.mock("../../admin/src/services/api", () => ({
  adminApi: {
    get: mocks.get,
    post: mocks.post,
  },
  ApiError: class ApiError extends Error {
    readonly statusCode: number;
    readonly raw?: unknown;
    constructor(statusCode: number, message: string, raw?: unknown) {
      super(message);
      this.statusCode = statusCode;
      this.raw = raw;
    }
  },
}));

vi.mock("../../admin/src/store/auth", () => ({
  useAdminAuthStore: () => auth,
}));

vi.mock("@goongmaps/goong-js", () => ({
  default: {
    accessToken: "",
    Marker: class {
      setLngLat() {
        return this;
      }
      setDraggable() {
        return this;
      }
      addTo() {
        return this;
      }
      on() {
        return this;
      }
      remove() {}
    },
    NavigationControl: class {},
    Map: class {
      addControl() {}
      on() {}
      isStyleLoaded() {
        return false;
      }
      easeTo() {}
      getSource() {
        return null;
      }
      remove() {}
    },
  },
}));

import SimulationPage from "../../admin/src/pages/SimulationPage.vue";
import { useAdminSimulationStore } from "../../admin/src/store/simulation";

function makeSimState(active: boolean) {
  return {
    available: true,
    active,
    adminId: active ? "admin-1" : null,
    expiresAt: active ? Date.now() + 45_000 : null,
    users: [
      {
        id: "user-1",
        name: "Tài xế Minh",
        role: "USER",
        status: "ACTIVE",
        lat: 10.03,
        lng: 105.78,
        locationSource: "configuration",
      },
    ],
    services: [
      {
        id: "svc-1",
        ownerId: "user-1",
        name: "Xe buýt 14",
        isMobile: true,
        approvalStatus: "APPROVED",
        status: "AVAILABLE",
        online: true,
        lat: 10.03,
        lng: 105.78,
        locationSource: "configuration",
        configuredRoute: {
          vehicle: "car",
          waypoints: [
            { lat: 10.03, lng: 105.78 },
            { lat: 10.04, lng: 105.79 },
          ],
        },
        motion: active
          ? {
              mode: "configured",
              status: "running",
              speedKmh: 25,
              progress: 30,
              route: [
                { lat: 10.03, lng: 105.78 },
                { lat: 10.04, lng: 105.79 },
              ],
            }
          : undefined,
      },
    ],
    accountPoints: {},
    servicePoints: {},
  };
}

let pinia: ReturnType<typeof createPinia>;
let app: ReturnType<typeof renderer.createApp> | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  mocks.get.mockReset();
  mocks.post.mockReset();
  auth.isAuthenticated = true;
  auth.isAdmin = true;
  auth.user = { id: "admin-1", role: "ADMIN", fullName: "Quản trị viên" };

  pinia = createPinia();
  setActivePinia(pinia);

  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  vi.stubGlobal("document", { activeElement: null });
});

afterEach(() => {
  app?.unmount();
  app = undefined;
  disposePinia(pinia);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mountSimulationPage() {
  const root = node("root");
  app = renderer.createApp({
    render: () => h(SimulationPage),
  });
  app.use(pinia);
  app.component("RouterLink", {
    props: ["to"],
    setup:
      (_: unknown, { slots }: any) =>
      () =>
        h("a", slots.default?.()),
  });
  app.mount(root);
  return root;
}

it("keeps simulation running, preserves target selection and sends heartbeats after leaving the simulation page, and stops only on logout or explicit stop", async () => {
  let serverActive = false;
  mocks.get.mockImplementation(async (path: string) => {
    if (path === "/map") {
      return { mapTilesKey: "test-key", styleUrl: "https://example.invalid/style.json" };
    }
    return makeSimState(serverActive);
  });
  mocks.post.mockImplementation(async (path: string) => {
    if (path === "/simulation/start") {
      serverActive = true;
      return makeSimState(true);
    }
    if (path === "/simulation/stop") {
      serverActive = false;
      return makeSimState(false);
    }
    if (path === "/simulation/heartbeat") {
      return { active: serverActive };
    }
    return makeSimState(serverActive);
  });

  const store = useAdminSimulationStore(pinia);
  const root1 = mountSimulationPage();
  await flush();

  const toggleBtn = all(root1).find(
    (n) => n.type === "button" && text(n).includes("Bật chế độ giả lập"),
  )!;
  await toggleBtn.props.onClick();
  await flush();

  expect(store.control).toBe(true);
  expect(store.activeMotionCount).toBe(1);

  const serviceBtn = all(root1).find(
    (n) => n.type === "button" && text(n).includes("Xe buýt 14"),
  )!;
  serviceBtn.props.onClick();
  await flush();

  expect(store.selected).toBe("service:svc-1");

  // Simulate navigating away from SimulationPage to another admin route.
  app!.unmount();
  app = undefined;

  expect(
    mocks.post.mock.calls.some(([path]) => path === "/simulation/stop"),
  ).toBe(false);
  expect(store.control).toBe(true);
  expect(store.selected).toBe("service:svc-1");

  await vi.advanceTimersByTimeAsync(15_000);
  expect(
    mocks.post.mock.calls.filter(([path]) => path === "/simulation/heartbeat")
      .length,
  ).toBe(1);

  await vi.advanceTimersByTimeAsync(15_000);
  expect(
    mocks.post.mock.calls.filter(([path]) => path === "/simulation/heartbeat")
      .length,
  ).toBe(2);

  // Remount SimulationPage and verify state and controls are restored.
  const root2 = mountSimulationPage();
  await flush();
  expect(text(root2)).toContain("Admin đang điều khiển");
  expect(text(root2)).toContain("Dừng chế độ giả lập");
  expect(store.selected).toBe("service:svc-1");

  // Explicit logout cleanup stops simulation and clears heartbeats.
  const heartbeatCountBeforeLogout = mocks.post.mock.calls.filter(
    ([path]) => path === "/simulation/heartbeat",
  ).length;
  await store.stopForLogout();
  expect(
    mocks.post.mock.calls.filter(([path]) => path === "/simulation/stop").length,
  ).toBe(1);
  expect(store.control).toBe(false);

  await vi.advanceTimersByTimeAsync(30_000);
  expect(
    mocks.post.mock.calls.filter(([path]) => path === "/simulation/heartbeat")
      .length,
  ).toBe(heartbeatCountBeforeLogout);
});
