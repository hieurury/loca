import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h, nextTick, reactive } from "vue";
import { parse, NodeTypes, type TemplateChildNode } from "@vue/compiler-dom";

const web = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), upload: vi.fn() }));
const admin = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("../src/services/api", () => ({
  api: web,
  ApiError: class ApiError extends Error {
    constructor(
      public statusCode: number,
      message: string,
    ) {
      super(message);
    }
  },
}));
vi.mock("../../admin/src/services/api", () => ({
  adminApi: admin,
  ApiError: class ApiError extends Error {
    constructor(
      public statusCode: number,
      message: string,
    ) {
      super(message);
    }
  },
}));
vi.mock("../src/store/auth", () => ({ useAuthStore: () => auth }));
vi.mock("../../admin/src/store/auth", () => ({
  useAdminAuthStore: () => adminAuth,
}));
vi.mock("vue-router", () => ({
  useRoute: () => ({ query: {}, fullPath: "/feedback" }),
}));
import ConnectionFeedback from "../src/ui/components/ConnectionFeedback.vue";
import AdminFeedbackPage from "../../admin/src/pages/FeedbackPage.vue";
import { ApiError as AdminApiError } from "../../admin/src/services/api";

const CUSTOMER = "10000000-0000-4000-8000-000000000001";
const PROVIDER = "10000000-0000-4000-8000-000000000002";
const REQUEST = "10000000-0000-4000-8000-000000000003";
const SERVICE = "10000000-0000-4000-8000-000000000004";
const auth = reactive({ isAuthenticated: true, user: { id: CUSTOMER } });
const adminAuth = reactive({ user: { id: "independent-admin" } });
const mounted: { unmount(): void }[] = [];
let eligibility: any[], reports: any[], reviews: any[];

type Host = {
  type: string;
  text: string;
  props: Record<string, any>;
  children: Host[];
  parent?: Host;
  [key: string]: any;
};
function node(type: string, text = ""): Host {
  return {
    type,
    text,
    props: {},
    children: [],
    tagName: type.toUpperCase(),
    showModal() {},
    close() {},
    addEventListener() {},
    removeEventListener() {},
    getRootNode: () => ({ activeElement: null }),
    get options() {
      return this.children.filter((n: Host) => n.type === "option");
    },
  };
}
function insert(child: Host, parent: Host, anchor?: Host | null) {
  if (child.parent)
    child.parent.children.splice(child.parent.children.indexOf(child), 1);
  child.parent = parent;
  const index = anchor ? parent.children.indexOf(anchor) : -1;
  if (index < 0) parent.children.push(child);
  else parent.children.splice(index, 0, child);
}
let dialogRoot: Host;
function staticHost(ast: TemplateChildNode): Host {
  if (ast.type === NodeTypes.TEXT) return node("text", ast.content);
  if (ast.type === NodeTypes.COMMENT) return node("comment", ast.content);
  if (ast.type !== NodeTypes.ELEMENT)
    throw new Error("Unexpected dynamic node in static HTML");
  const result = node(ast.tag);
  for (const attribute of ast.props)
    if (attribute.type === NodeTypes.ATTRIBUTE)
      result.props[attribute.name] = attribute.value?.content ?? "";
  ast.children.forEach((child) => insert(staticHost(child), result));
  return result;
}
const renderer = createRenderer<Host, Host>({
  querySelector: () => dialogRoot,
  createElement: (type) => node(type),
  createText: (value) => node("text", value),
  createComment: (value) => node("comment", value),
  setText: (host, value) => {
    host.text = value;
  },
  setElementText: (host, value) => {
    host.text = value;
    host.children = [];
  },
  patchProp: (host, key, _old, value) => {
    host.props[key] = value;
  },
  insert,
  insertStaticContent(content, parent, anchor) {
    const children = parse(content).children.map(staticHost);
    if (!children.length) children.push(node("text"));
    children.forEach((child) => insert(child, parent, anchor));
    return [children[0]!, children.at(-1)!];
  },
  remove(host) {
    if (host.parent)
      host.parent.children.splice(host.parent.children.indexOf(host), 1);
  },
  parentNode: (host) => host.parent ?? null,
  nextSibling: (host) =>
    host.parent?.children[host.parent.children.indexOf(host) + 1] ?? null,
});
const text = (host: Host): string =>
  host.type === "comment" ? "" : host.text + host.children.map(text).join("");
const all = (host: Host): Host[] => [host, ...host.children.flatMap(all)];
async function flush() {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
    await nextTick();
  }
}
async function mount(component: any = ConnectionFeedback) {
  dialogRoot = node("body");
  const root = node("root"),
    app = renderer.createApp({ render: () => component === ConnectionFeedback && auth.user.id !== CUSTOMER
      ? h("p", "Đã đổi tài khoản")
      : h(component, component === ConnectionFeedback ? { sourceId: REQUEST, sourceKind: "REQUEST", customer: true } : {}) });
  app.component("RouterLink", {
    setup:
      (_: unknown, { slots }: any) =>
      () =>
        h("a", slots.default?.()),
  });
  app.mount(root);
  mounted.push(app);
  await flush();
  return root;
}
function button(root: Host, label: string) {
  const result = all(root).find(
    (host) => host.type === "button" &&
      (host.text + host.children.filter(child => child.props.class !== "fb-tab-count").map(text).join("")).trim() === label,
  );
  expect(result, `button ${label}`).toBeTruthy();
  return result!;
}
async function click(root: Host, label: string) {
  const target = button(root, label);
  expect(target.props.disabled).not.toBe(true);
  await target.props.onClick();
  await flush();
}
async function model(root: Host, type: string, index: number, value: unknown) {
  const target = all(root).filter((host) => host.type === type)[index];
  expect(target, `${type} ${index}`).toBeTruthy();
  target!.props["onUpdate:modelValue"](value);
  await flush();
}
async function submit(root: Host, index = 0) {
  const form = all(root).filter((host) => host.type === "form")[index];
  expect(form).toBeTruthy();
  await form!.props.onSubmit({ preventDefault() {}, stopPropagation() {} });
  await flush();
}
function source(canReview = true) {
  return {
    sourceKind: "REQUEST",
    sourceId: REQUEST,
    serviceId: SERVICE,
    serviceName: "Dịch vụ đã sử dụng",
    customerId: CUSTOMER, providerId: PROVIDER, completed: canReview,
    status: canReview ? "COMPLETED" : "ACCEPTED",
    canReview,
    canReport: true,
    reviewReason: canReview ? "" : "Hai bên chưa xác nhận hoàn tất.",
  };
}
function complaint() {
  return {
    id: "report-1",
    sourceKind: "REQUEST",
    sourceId: REQUEST,
    serviceId: SERVICE,
    serviceName: "Dịch vụ đã sử dụng",
    sourceStatus: "COMPLETED",
    reporterId: CUSTOMER,
    subjectId: PROVIDER,
    reporterName: "Khách hàng",
    subjectName: "Chủ dịch vụ",
    reason: "SERVICE_QUALITY",
    statement: "Không thực hiện đúng nội dung đã thống nhất",
    status: "OPEN",
    version: 3,
    evidence: [],
    history: [],
    createdAt: "2026-11-02T08:00:00Z",
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  auth.isAuthenticated = true;
  auth.user.id = CUSTOMER;
  adminAuth.user.id = "independent-admin";
  eligibility = [source()];
  reports = [];
  reviews = [];
  web.get.mockImplementation(async (path: string) =>
    path === "/feedback/capabilities"
      ? { schemaReady: true }
      : path.startsWith("/service-connections/reports/mine") ? { reports: [] }
      : path.startsWith("/feedback/forms/") ? {
          serviceName: "Dịch vụ đã sử dụng", subjectId: PROVIDER, subjectName: "Chủ dịch vụ",
          canReview: true, canReport: true, canTrackReport: false,
          targets: [{ target: "SERVICE", reasons: [{ code: "NO_SHOW", label: "Không có mặt" }, { code: "OTHER", label: "Khác" }] }],
        }
      : {
          eligibility,
          reports,
          reviews,
          pagination: {
            eligibilityTotal: eligibility.length,
            reportsTotal: reports.length,
            reviewsTotal: reviews.length,
          },
        },
  );
  web.post.mockResolvedValue({});
  admin.get.mockImplementation(async (path: string) =>
    path === "/feedback/capabilities"
      ? { schemaReady: true }
      : {
          reports,
          reviews,
          pagination: {
            reportsTotal: reports.length,
            reviewsTotal: reviews.length,
          },
        },
  );
  admin.post.mockResolvedValue({});
});
afterEach(() => {
  mounted.splice(0).forEach((app) => app.unmount());
  vi.unstubAllGlobals();
});

describe("service feedback composition", () => {
  it("discards a prior actor's delayed submission result after an account switch", async () => {
    let resolveSubmission!: (value: unknown) => void;
    web.post.mockReturnValueOnce(new Promise(resolve => { resolveSubmission = resolve; }));
    const root = await mount();
    await click(root, "Báo cáo");
    await model(dialogRoot, "select", 0, "NO_SHOW");
    const form = all(dialogRoot).find(host => host.type === "form")!;
    const sending = form.props.onSubmit({ preventDefault() {}, stopPropagation() {} });
    await flush();
    expect(web.post).toHaveBeenCalledTimes(1);
    eligibility = [{ ...source(), sourceId: "new-session", serviceName: "Dịch vụ của tài khoản mới" }];
    auth.user.id = PROVIDER;
    await flush();
    resolveSubmission({ id: "previous-account-report" });
    await sending;
    await flush();
    expect(text(root)).toContain("Đã đổi tài khoản");
    expect(text(root)).not.toContain("Đã gửi báo cáo");
  });

  it("reports an unavailable form without enabling submit", async () => {
    web.get.mockRejectedValue(new Error("Chức năng phản hồi chưa được kích hoạt"));
    const root = await mount();
    await click(root, "Báo cáo");
    expect(text(dialogRoot)).toContain("Chức năng phản hồi chưa được kích hoạt");
    expect(text(dialogRoot)).not.toContain("Gửi báo cáo");
    expect(web.post).not.toHaveBeenCalled();
  });

  it("submits stars with optional comment and no client actor claims", async () => {
    const root = await mount();
    await click(root, "Đánh giá");
    await model(dialogRoot, "input", 3, 4);
    await submit(dialogRoot);
    expect(web.post).toHaveBeenCalledWith(
      "/feedback/reviews",
      { sourceKind: "REQUEST", sourceId: REQUEST, rating: 4, comment: "" },
      { headers: { "Idempotency-Key": expect.any(String) } },
    );
    expect(text(root)).toContain("Đánh giá đã được đăng.");
  });

  it("loads existing review content when opening the form from a connection", async () => {
    web.get.mockResolvedValue({
      serviceName: "Dịch vụ đã sử dụng", canReview: true, canReport: true,
      review: { rating: 3, comment: "Nhận xét đã lưu" }, targets: [],
    });
    const root = await mount();
    await click(root, "Đánh giá");
    expect(text(dialogRoot)).toContain("Sửa đánh giá");
    expect(text(dialogRoot)).toContain("Lưu thay đổi");
    await submit(dialogRoot);
    expect(web.post).toHaveBeenCalledWith(
      "/feedback/reviews",
      { sourceKind: "REQUEST", sourceId: REQUEST, rating: 3, comment: "Nhận xét đã lưu", media: [] },
      { headers: { "Idempotency-Key": expect.any(String) } },
    );
  });

  it("requires details for Other and reuses the command key on retry", async () => {
    const root = await mount();
    expect(text(root)).not.toContain("Theo dõi báo cáo");
    await click(root, "Báo cáo");
    expect(text(dialogRoot)).toContain("Đối tượng · Dịch vụ");
    await model(dialogRoot, "select", 0, "OTHER");
    await submit(dialogRoot);
    expect(web.post).not.toHaveBeenCalled();
    await model(dialogRoot, "textarea", 0, "Dịch vụ không thực hiện như đã thống nhất.");
    web.post.mockRejectedValueOnce(new Error("Mất phản hồi")).mockResolvedValueOnce({});
    await submit(dialogRoot);
    expect(text(dialogRoot)).toContain("Mất phản hồi");
    await submit(dialogRoot);
    expect(web.post).toHaveBeenCalledTimes(2);
    expect(web.post.mock.calls[0]).toEqual(web.post.mock.calls[1]);
    expect(web.post.mock.calls[0]?.[1]).toMatchObject({ target: "SERVICE", reason: "OTHER" });
    expect(text(root)).toContain("Theo dõi báo cáo");
  });
});

describe("administrative feedback safeguards", () => {
  it("keeps unavailable moderation honest when feedback schema is absent", async () => {
    admin.get.mockResolvedValue({ schemaReady: false });
    const root = await mount(AdminFeedbackPage);
    expect(text(root)).toContain("Chức năng phản hồi chưa được kích hoạt");
    expect(admin.get).toHaveBeenCalledTimes(1);
    expect(admin.post).not.toHaveBeenCalled();
  });
  it("uses expectedHidden with a reason and preserves the moderation draft after conflict", async () => {
    reviews = [
      {
        id: "review-1",
        serviceId: SERVICE,
        sourceId: REQUEST,
        serviceName: "Dịch vụ đã sử dụng",
        rating: 4,
        comment: "Nội dung cần xem xét",
        hidden: false,
        createdAt: "2026-11-02T08:00:00Z",
      },
    ];
    const root = await mount(AdminFeedbackPage);
    await click(root, "Đánh giá");
    const row = all(root).find(host => host.type === "tr" && text(host).includes("Nội dung cần xem xét"));
    await row!.props.onClick();
    await flush();
    expect(button(root, "Xác nhận ẩn đánh giá").props.disabled).toBe(true);
    await model(
      root,
      "textarea",
      0,
      "  Nội dung tiết lộ thông tin cá nhân của bên liên quan.  ",
    );
    admin.post.mockRejectedValueOnce(
      new AdminApiError(409, "Đánh giá đã thay đổi, tải lại để kiểm tra."),
    );
    await submit(root);
    expect(admin.post).toHaveBeenCalledWith(
      "/feedback/reviews/review-1/moderation",
      {
        hidden: true,
        expectedHidden: false,
        reason: "Nội dung tiết lộ thông tin cá nhân của bên liên quan.",
      },
      { adminPrefix: false },
    );
    expect(text(root)).toContain("Đánh giá đã thay đổi");
    expect(button(root, "Xác nhận ẩn đánh giá").props.disabled).toBe(false);
    await submit(root);
    expect(admin.post.mock.calls[1]![1]).toMatchObject({
      expectedHidden: false,
      reason: "Nội dung tiết lộ thông tin cá nhân của bên liên quan.",
    });
  });
  it("prevents an involved administrator from judging their own complaint", async () => {
    reports = [complaint()];
    adminAuth.user.id = PROVIDER;
    const root = await mount(AdminFeedbackPage);
    const row = all(root).find(
      (host) =>
        host.type === "tr" &&
        text(host).includes("Không thực hiện đúng nội dung"),
    )!;
    await row.props.onClick();
    await flush();
    expect(text(root)).toContain("Bạn là bên liên quan trong hồ sơ này.");
    expect(
      all(root).some(
        (host) =>
          host.type === "button" && text(host).includes("Ghi quyết định"),
      ),
    ).toBe(false);
    expect(admin.post).not.toHaveBeenCalled();
  });
  it('applies rating and review source before pagination and clears them when switching tabs',async()=>{
    const root=await mount(AdminFeedbackPage);await click(root,'Đánh giá');
    all(root).find(n=>n.type==='select'&&n.props['aria-label']==='Lọc đánh giá theo số sao')!.props['onUpdate:modelValue']('2');
    all(root).find(n=>n.type==='select'&&n.props['aria-label']==='Nguồn đánh giá')!.props['onUpdate:modelValue']('CONNECTION');
    await submit(root);
    const request=admin.get.mock.calls.filter(([url])=>url.startsWith('/feedback/admin?')).at(-1)![0];
    expect(new URLSearchParams(request.split('?')[1]).get('rating')).toBe('2');expect(new URLSearchParams(request.split('?')[1]).get('reviewSource')).toBe('CONNECTION');
    await click(root,'Báo cáo dịch vụ');
    const reset=admin.get.mock.calls.filter(([url])=>url.startsWith('/feedback/admin?')).at(-1)![0];expect(reset).not.toContain('rating=');expect(reset).not.toContain('reviewSource=');
  });

});
