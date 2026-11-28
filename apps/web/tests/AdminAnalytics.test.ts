import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { h } from "vue";
import { renderer, node, all, text, flush } from "./helpers/renderer";
const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("../../admin/src/services/api", () => ({ adminApi: api }));
import Analytics from "../../admin/src/ui/components/AdminAnalytics.vue";
let app: ReturnType<typeof renderer.createApp>;
beforeEach(() => {
  api.get.mockReset();
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  vi.stubGlobal("document", { activeElement: null });
});
afterEach(() => {
  app?.unmount();
  vi.unstubAllGlobals();
});
async function mount(scope = "users") {
  const root = node("root");
  app = renderer.createApp({
    render: () => h(Analytics, { scope, expanded: true }),
  });
  app.component("RouterLink", {
    setup:
      (_: unknown, { slots }: any) =>
      () =>
        h("a", slots.default?.()),
  });
  app.mount(root);
  await flush();
  return root;
}
it("distinguishes unavailable sources from real zeros and exposes chart data as a table", async () => {
  api.get.mockResolvedValue({
    scope: "users",
    days: 7,
    through: "2026-11-05",
    generatedAt: "2026-11-05T14:00:00Z",
    cards: [
      {
        key: "users",
        label: "Tài khoản",
        path: "/users",
        available: true,
        total: 0,
        distribution: [],
        daily: [{ date: "2026-11-05", count: 0 }],
      },
    ],
  });
  const root = await mount();
  expect(text(root)).toContain("Không có bản ghi mới");
  expect(text(root)).toContain("0");
  const button = all(root).find(
    (n) => n.type === "button" && text(n) === "Xem bảng số liệu theo ngày",
  )!;
  button.props.onClick();
  await flush();
  expect(all(root).some((n) => n.type === "table")).toBe(true);
});
it("does not invent a timeline for sources without creation timestamps", async () => {
  api.get.mockResolvedValue({
    days: 30,
    through: "2026-11-05",
    generatedAt: "2026-11-05T14:00:00Z",
    cards: [
      {
        key: "types",
        label: "Loại hình",
        path: "/catalog",
        available: true,
        hasTimeline: false,
        total: 2,
        distribution: [],
        daily: [],
      },
    ],
  });
  const root = await mount();
  expect(text(root)).toContain("chưa lưu thời điểm tạo");
  expect(text(root)).not.toContain("Không có bản ghi mới");
});
it("shows missing schema and allows retry on errors", async () => {
  api.get.mockResolvedValueOnce({
    days: 30,
    through: "2026-11-05",
    generatedAt: "2026-11-05T14:00:00Z",
    cards: [
      {
        key: "users",
        label: "Tài khoản",
        path: "/users",
        available: false,
        total: null,
        distribution: [],
        daily: [],
      },
    ],
  });
  const root = await mount();
  expect(text(root)).toContain("Nguồn chưa khả dụng");
  expect(text(root)).toContain("chưa được chuẩn bị");
  api.get.mockRejectedValueOnce(new Error("Không thể tải"));
  all(root)
    .find((n) => n.props["aria-label"] === "Làm mới thống kê")!
    .props.onClick();
  await flush();
  expect(text(root)).toContain("Không thể tải");
});
it("submits independent state and role filters for the selected source and resets them", async () => {
  api.get.mockResolvedValue({
    days: 30,
    through: "2026-11-05",
    generatedAt: "2026-11-05T14:00:00Z",
    cards: [
      {
        key: "users",
        label: "Tài khoản",
        path: "/users",
        available: true,
        total: 2,
        states: [{ key: "ACTIVE", label: "Hoạt động" }],
        dimensions: [
          {
            key: "role",
            label: "Vai trò",
            options: [{ key: "ADMIN", label: "Quản trị viên" }],
          },
        ],
        distribution: [{ key: "ACTIVE", label: "Hoạt động", count: 2 }],
        daily: [],
      },
    ],
  });
  const root = await mount();
  all(root)
    .find((n) => n.type === "select" && n.props["aria-label"] === "Vai trò")!
    .props["onUpdate:modelValue"]("ADMIN");
  all(root)
    .find((n) => n.type === "select" && n.props["aria-label"] === "Trạng thái")!
    .props["onUpdate:modelValue"]("ACTIVE");
  all(root)
    .find((n) => n.type === "form")!
    .props.onSubmit({ preventDefault() {} });
  await flush();
  const query = new URLSearchParams(api.get.mock.calls.at(-1)[0].split("?")[1]);
  expect(query.get("source")).toBe("users");
  expect(query.get("state")).toBe("ACTIVE");
  expect(JSON.parse(query.get("criteria")!)).toEqual({ role: "ADMIN" });
  all(root)
    .find((n) => n.type === "button" && text(n).trim() === "Đặt lại")!
    .props.onClick();
  await flush();
  const reset = new URLSearchParams(api.get.mock.calls.at(-1)[0].split("?")[1]);
  expect(reset.has("state")).toBe(false);
  expect(reset.has("criteria")).toBe(false);
});
it("defaults dimension select filters to empty 'Tất cả' on overview load, card switch and reset without duplicate API calls", async () => {
  api.get.mockResolvedValue({
    scope: "overview",
    days: 30,
    through: "2026-11-25",
    generatedAt: "2026-11-25T14:00:00Z",
    cards: [
      {
        key: "services",
        label: "Dịch vụ",
        path: "/services",
        available: true,
        total: 3,
        states: [{ key: "APPROVED", label: "Đã duyệt" }],
        dimensions: [
          {
            key: "category",
            label: "Danh mục",
            options: [{ key: "cat-1", label: "Di chuyển" }],
          },
          {
            key: "type",
            label: "Loại hình",
            options: [{ key: "type-1", label: "Xe buýt" }],
          },
        ],
        distribution: [{ key: "APPROVED", label: "Đã duyệt", count: 3 }],
        daily: [{ date: "2026-11-25", count: 1 }],
      },
      {
        key: "users",
        label: "Tài khoản",
        path: "/users",
        available: true,
        total: 2,
        states: [{ key: "ACTIVE", label: "Hoạt động" }],
        dimensions: [
          {
            key: "role",
            label: "Vai trò",
            options: [{ key: "ADMIN", label: "Quản trị viên" }],
          },
        ],
        distribution: [{ key: "ACTIVE", label: "Hoạt động", count: 2 }],
        daily: [{ date: "2026-11-25", count: 0 }],
      },
    ],
  });
  const root = await mount("overview");
  expect(api.get).toHaveBeenCalledTimes(1);
  const categorySelect = all(root).find(
    (n) => n.type === "select" && n.props["aria-label"] === "Danh mục",
  )!;
  const typeSelect = all(root).find(
    (n) => n.type === "select" && n.props["aria-label"] === "Loại hình",
  )!;
  expect(categorySelect._modelValue).toBe("");
  expect(typeSelect._modelValue).toBe("");

  all(root)
    .find((n) => n.type === "button" && n.props["data-metric"] === "users")!
    .props.onClick();
  await flush();
  const roleSelectAfterSwitch = all(root).find(
    (n) => n.type === "select" && n.props["aria-label"] === "Vai trò",
  )!;
  expect(roleSelectAfterSwitch._modelValue).toBe("");

  roleSelectAfterSwitch.props["onUpdate:modelValue"]("ADMIN");
  await flush();
  expect(
    all(root).find(
      (n) => n.type === "select" && n.props["aria-label"] === "Vai trò",
    )!._modelValue,
  ).toBe("ADMIN");

  all(root)
    .find((n) => n.type === "button" && text(n).trim() === "Đặt lại")!
    .props.onClick();
  await flush();
  expect(
    all(root).find(
      (n) => n.type === "select" && n.props["aria-label"] === "Vai trò",
    )!._modelValue,
  ).toBe("");
});
