import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRenderer, h, nextTick, ref, reactive } from "vue";
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  directions: vi.fn(),
  simulation: true,
  handlers: {} as Record<string, Function>,
}));
vi.mock("@/utils/booking-location", () => ({
  get simulatedBookingLocation(){return mocks.simulation ? {lat:10.030595,lng:105.768795,label:"ĐH Cần Thơ · GPS mô phỏng"}:null;}
}));
vi.mock("@/store/auth", () => ({
  useAuthStore: () => testAuth,
}));
vi.mock("@/services/api", () => ({
  API_BASE_URL: "http://test",
  api: { get: mocks.get, post: mocks.post, patch:mocks.patch },
}));
vi.mock("@/services/map.service", () => ({
  mapService: { getDirections: mocks.directions },
}));
vi.mock("socket.io-client", () => ({
  io: () => ({
    on: (name: string, fn: Function) => {
      mocks.handlers[name] = fn;
    },
    disconnect: vi.fn(),
  }),
}));
import ServiceConnectionPanel from "./ServiceConnectionPanel.vue";
import ConnectionNavigation from "./ConnectionNavigation.vue";
import OwnerServiceControls from "./OwnerServiceControls.vue";
import ExternalNavWarningModal from "./ExternalNavWarningModal.vue";
import NavigationHudBar from "./NavigationHudBar.vue";
import {useLiveAddress,reverseMapAddress} from "@/utils/live-address";
import ServiceDetailBottomPanel from "./ServiceDetailBottomPanel.vue";
const testAuth = reactive({
  accessToken: "test-session",
  isAuthenticated: true,
  user: { id: "customer", services: [] as any[] },
});
type Host = {
  [key: string]: any;
  type: string;
  text: string;
  props: Record<string, any>;
  children: Host[];
  parent?: Host;
};
const node = (type: string, text = ""): Host => ({
  type,
  text,
  props: {},
  children: [],
  addEventListener() {},
  removeEventListener() {},
  focus() {},
  getRootNode() { return {activeElement:null}; },
  get options() {
    return this.children.filter((n: Host) => n.type === "option");
  },
  tagName: type.toUpperCase(),
});
const renderer = createRenderer<Host, Host>({
  createElement: (type) => node(type),
  createText: (text) => node("text", text),
  createComment: (text) => node("comment", text),
  setText: (n, text) => {
    n.text = text;
  },
  setElementText: (n, text) => {
    n.text = text;
    n.children = [];
  },
  patchProp: (n, key, _old, value) => {
    n.props[key] = value;
  },
  insert: (n, parent, anchor) => {
    if (n.parent) {
      const i = n.parent.children.indexOf(n);
      if (i >= 0) n.parent.children.splice(i, 1);
    }
    n.parent = parent;
    const i = anchor ? parent.children.indexOf(anchor) : -1;
    if (i < 0) parent.children.push(n);
    else parent.children.splice(i, 0, n);
  },
  remove: (n) => {
    if (n.parent) {
      const i = n.parent.children.indexOf(n);
      if (i >= 0) n.parent.children.splice(i, 1);
    }
  },
  parentNode: (n) => n.parent ?? null,
  nextSibling: (n) =>
    n.parent?.children[n.parent.children.indexOf(n) + 1] ?? null,
});
const text = (n: Host): string => n.text + n.children.map(text).join("");
const flush = async () => {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
  await nextTick();
};

function all(n: Host): Host[] {
  return [n, ...n.children.flatMap(all)];
}
const button = (root: Host, label: string) =>
  all(root).find((n) => n.type === "button" && text(n).includes(label))!;
const snapshot = (status = "ACCEPTED") => ({
  serverTime: Date.now(),
  policy: { directSeconds: 30 },
  serviceTypes: [{ id: "taxi", name: "Taxi" }],
  services: [
    {
      id: "service",
      name: "Taxi LOCA",
      serviceTypeId: "taxi",
      mine: false,
      available: true,
    },
  ],
  requests: [
    {
      id: "request",
      serviceId: "service",
      serviceTypeId: "taxi",
      customerId: "customer",
      status,
      pickup: { lat: 10, lng: 105 },
      expiresAt: Date.now() + 30000,
    },
  ],
  offers: [],
  bookings: [
    {
      requestId: "request",
      customerConfirmedAt: null,
      providerConfirmedAt: null,
    },
  ],
  positions:
    status === "ACCEPTED"
      ? {
          request: {
            customer: { point: { lat: 10, lng: 105 }, at:Date.now() },
            provider: { point: { lat: 10.01, lng: 105.01 }, at:Date.now() },
          },
        }
      : {},
});
function mount(initialProps: Record<string,any> = {}) {
  const panelProps = reactive(initialProps);
  const root = node("root"),
    panel = ref<any>(),
    events: any[] = [];
  const session=ref<any>(null);
  const app = renderer.createApp({
    setup: () => () =>
      h("main", [h(ServiceConnectionPanel, {
        ...panelProps,
        ref: panel,
        onRoute: (v: any) => events.push(["route", v]),
        onFocusMeeting: (v:any) => events.push(["focus",v]),
        onDraftPoints: (v:any) => events.push(["draft",v]),
        onPreviewRoutes: (v: any) => events.push(["preview", v]),
        onPublicRequests:(v:any)=>events.push(["public",v]),
        onWaitingMap: (v: any) => events.push(["waiting", v]),
        onMapSession: (v: any) => {events.push(["session", v]);session.value=v;},
      }), session.value ? h(ConnectionNavigation, {session:session.value,
        onScene:(v:any)=>events.push(["navigation",v]),
        onConfirm:()=>panel.value.confirmActive(),onCancel:(reason:string)=>panel.value.cancelActive(reason)
      }):null]),
  });
  app.component("RouterLink", {
    setup:
      (_: any, { slots }: any) =>
      () =>
        h("a", slots.default?.()),
  });
  app.mount(root);
  return { root, app, panel, events, panelProps };
}
beforeEach(() => {
  vi.stubGlobal("Document",class {});
  vi.stubGlobal("ShadowRoot",class {});
  testAuth.accessToken = "test-session";
  testAuth.user.id = "customer";
  testAuth.user.services = [];
  testAuth.isAuthenticated = true;
  vi.clearAllMocks();
  mocks.handlers = {};
  mocks.simulation = true;
  mocks.directions.mockReset();
  mocks.get.mockResolvedValue(snapshot());
  mocks.post.mockResolvedValue({ id: "new-request" });
  vi.useFakeTimers();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("Product map booking safety", () => {
  it("creates a public request through only server-granted categories and types",async()=>{
    const state:any={...snapshot(),requests:[],bookings:[],positions:{},serviceTypes:[{id:'taxi',name:'Taxi',categoryId:'travel',categoryName:'Di chuyển'}]};
    mocks.get.mockResolvedValue(state);const {root,app}=mount({currentLocation:{lat:10.03,lng:105.77}});await flush();
    await button(root,'Yêu cầu dịch vụ').props.onClick();await flush();
    expect(text(root)).toContain('Chọn danh mục');expect(text(root)).not.toContain('Ăn uống');
    await button(root,'Di chuyển').props.onClick();await flush();
    await button(root,'Taxi').props.onClick();await flush();
    expect(button(root,'Xác nhận yêu cầu').props.disabled).toBe(true);
    all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Cần xe đón tại cổng');
    await button(root,'10 phút').props.onClick();await flush();
    await button(root,'Xác nhận yêu cầu').props.onClick();await flush();
    expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:expect.objectContaining({type:'create',serviceTypeId:'taxi',requirement:'Cần xe đón tại cổng',durationSeconds:600,pickup:{lat:10.03,lng:105.77}})},expect.anything());
    expect(mocks.post.mock.calls[0][1].command.serviceId).toBeUndefined();
    expect(mocks.directions).not.toHaveBeenCalled();app.unmount();
  });
  it("does not reopen a hidden pending sidebar on polling and exposes its public marker",async()=>{
    const state:any=snapshot('PENDING_OFFERS');state.requests[0].serviceId=null;state.requests[0].requirement='Cần xe';state.serviceTypes=[{id:'taxi',name:'Taxi',categoryId:'travel',categoryName:'Di chuyển'}];
    mocks.get.mockResolvedValue(state);const {root,app,events}=mount();await flush();
    expect(events.filter(([name])=>name==='public').at(-1)?.[1]).toEqual([expect.objectContaining({markerKind:'request',requestOwner:true})]);
    const close=all(root).find(n=>n.props['aria-label']==='Đóng bảng đặt xe');
    if(close)await close.props.onClick();await flush();
    await mocks.handlers['connections:changed']();await flush();
    expect(all(root).some(n=>n.type==='aside')).toBe(false);
    expect(mocks.post).not.toHaveBeenCalled();app.unmount();
  });
  it("closes the sidebar and removes public markers after server cancellation",async()=>{
    const state:any=snapshot('PENDING_OFFERS');state.requests[0].serviceId=null;
    mocks.get.mockResolvedValue(state);const {root,app,events}=mount();await flush();
    mocks.get.mockResolvedValue({...state,requests:[{...state.requests[0],status:'CANCELLED'}]});
    await mocks.handlers['connections:changed']();await flush();
    expect(all(root).some(n=>n.type==='aside')).toBe(false);
    expect(events.filter(([name])=>name==='public').at(-1)?.[1]).toEqual([]);app.unmount();
  });

  it("closes a provider sidebar when the public request leaves its visible radar snapshot",async()=>{
    const state:any=snapshot('PENDING_OFFERS');state.requests[0].serviceId=null;state.requests[0].customerId=undefined;state.requests[0].eligibleServiceIds=['service'];state.services[0].mine=true;
    mocks.get.mockResolvedValue(state);const {root,app,panel}=mount();await flush();
    panel.value.focusRequest('request');await flush();expect(all(root).some(n=>n.type==='aside')).toBe(true);
    mocks.get.mockResolvedValue({...state,requests:[]});await mocks.handlers['connections:changed']();await flush();
    expect(all(root).some(n=>n.type==='aside')).toBe(false);app.unmount();
  });
  it("requires a refusal reason before sending the provider command",async()=>{
    const state:any=snapshot('PENDING_ACCEPTANCE');state.requests[0].customerId='other';state.services[0].mine=true;
    mocks.get.mockResolvedValue(state);const {root,app,panel}=mount();await flush();panel.value.focusRequest('request');await flush();
    await button(root,'Từ chối').props.onClick();await flush();expect(mocks.post).not.toHaveBeenCalled();
    expect(button(root,'Xác nhận từ chối').props.disabled).toBe(true);
    all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('  Đang bảo dưỡng xe.  ');await flush();
    await all(root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
    expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:{type:'reject',requestId:'request',reason:'Đang bảo dưỡng xe.'}},expect.anything());app.unmount();
  });
  it("keeps the customer sidebar open with the saved refusal reason",async()=>{
    const state:any=snapshot('PENDING_ACCEPTANCE');mocks.get.mockResolvedValue(state);const {root,app}=mount();await flush();
    mocks.get.mockResolvedValue({...state,requests:[{...state.requests[0],status:'REJECTED',rejectionReason:'Đang bảo dưỡng xe.'}]});
    await mocks.handlers['connections:changed']();await flush();
    expect(all(root).some(n=>n.type==='aside')).toBe(true);expect(text(root)).toContain('Lý do từ chối');expect(text(root)).toContain('Đang bảo dưỡng xe.');
    expect(button(root,'Hủy yêu cầu')).toBeUndefined();expect(button(root,'Đặt lại')).toBeDefined();app.unmount();
  });
  it("keeps valid preview geometry when submitting and hiding a pending request",async()=>{
    let state:any={...snapshot(),requests:[],bookings:[],positions:{}};
    mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?{id:'service',name:'Xanh SM',latitude:10.04,longitude:105.78}:state));
    mocks.directions.mockResolvedValue({coordinates:[[105.78,10.04],[105.77,10.03]],distanceMeters:1000,durationSeconds:180});
    const {root,app,panel,events}=mount({currentLocation:{lat:10.03,lng:105.77}});await flush();panel.value.start({id:'service',name:'Xanh SM',latitude:10.04,longitude:105.78});await flush();await flush();await flush();
    const route=events.filter(([name])=>name==='preview').at(-1)?.[1];expect(route.some((r:any)=>r.coordinates.length>1)).toBe(true);
    state=snapshot('PENDING_ACCEPTANCE');state.requests[0].pickup={lat:10.03,lng:105.77};
    mocks.post.mockResolvedValue(state.requests[0]);const index=events.length;
    await button(root,'Đặt phương tiện').props.onClick();await flush();await flush();
    expect(events.slice(index).some(([name,value])=>name==='preview'&&value.length===0)).toBe(false);
    expect(events.slice(index).some(([name,value])=>name==='route'&&value===null)).toBe(false);
    panel.value.closePanel();await flush();expect(events.filter(([name])=>name==='preview').at(-1)?.[1]).toEqual(route);app.unmount();
  });
  it("renders a compact public summary and cancels with no reason form",async()=>{
    const state:any=snapshot('PENDING_OFFERS');state.requests[0]={...state.requests[0],serviceId:null,requirement:'Cần xe đi bến Ninh Kiều',createdAt:Date.now()-1000};state.serviceTypes=[{id:'taxi',name:'Taxi',categoryId:'travel',categoryName:'Di chuyển'}];
    mocks.get.mockResolvedValue(state);const {root,app}=mount();await flush();
    expect(text(root)).toContain('Cần xe đi bến Ninh Kiều');expect(text(root)).not.toContain('giây còn lại');expect(text(root)).not.toContain('105.');
    expect(button(root,'Chi tiết danh sách yêu cầu')).toBeDefined();expect(button(root,'Chỉnh sửa')).toBeDefined();
    await button(root,'Hủy yêu cầu').props.onClick();await flush();
    expect(all(root).some(n=>n.type==='textarea')).toBe(false);
    expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:{type:'cancel',requestId:'request',expectedStatus:'PENDING_OFFERS'}},expect.anything());app.unmount();
  });
  it("edits the same request and keeps the editor open through polling",async()=>{
    const state:any=snapshot('PENDING_OFFERS');state.requests[0]={...state.requests[0],serviceId:null,requirement:'Nội dung ban đầu',createdAt:Date.now(),expiresAt:Date.now()+600000};state.serviceTypes=[{id:'taxi',name:'Taxi',categoryId:'travel',categoryName:'Di chuyển'}];
    mocks.get.mockResolvedValue(state);const {root,app}=mount();await flush();
    await button(root,'Chỉnh sửa').props.onClick();await flush();
    all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Nội dung đã sửa');await flush();
    await mocks.handlers['connections:changed']();await flush();expect(button(root,'Lưu thay đổi')).toBeDefined();
    await button(root,'Lưu thay đổi').props.onClick();await flush();
    expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:expect.objectContaining({type:'edit',requestId:'request',requirement:'Nội dung đã sửa'})},expect.anything());
    expect(mocks.post.mock.calls.some(([,body])=>body.command.type==='create')).toBe(false);app.unmount();
  });
  it("defaults to simulated Can Tho GPS and sends directly only after the booking click", async () => {
    mocks.get.mockResolvedValue({ ...snapshot(), requests: [], bookings: [], positions: {} });
    const { root, app, panel } = mount();
    await flush();
    panel.value.start({ id: "service", name: "Taxi LOCA" });
    await flush();
    expect(text(root)).toContain("GPS mô phỏng");
    expect(button(root, "Đặt phương tiện").props.disabled).toBe(false);
    expect(mocks.post).not.toHaveBeenCalled();
    await button(root, "Đặt phương tiện").props.onClick();
    expect(mocks.post).toHaveBeenCalledWith("/connections/commands", {
      command: {type: "create", serviceId: "service", serviceTypeId: "taxi", pickup: expect.objectContaining({lat: 10.030595, lng: 105.768795})}
    }, expect.anything());
    app.unmount();
  });
  it("previews driver and customer legs before submission and ignores stale route responses", async () => {
    const empty = { ...snapshot(), requests: [], bookings: [], positions: {} };
    mocks.get.mockImplementation((path: string) => Promise.resolve(path.startsWith("/services/") ? {
      id: "service", name: "Taxi LOCA", latitude: 10.035, longitude: 105.775
    } : empty));
    const pending: Array<(v:any)=>void> = [];
    mocks.directions.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
    const { root, app, panel, events } = mount();
    await flush();
    panel.value.start({id: "service"});
    await flush();
    expect(mocks.directions).toHaveBeenCalled();
    await button(root, "Chọn điểm đón").props.onClick();
    panel.value.pickPoint({lat: 10.032, lng: 105.772});
    await flush();
    const latest = pending.splice(-2);
    for (const resolve of pending) resolve({coordinates:[[1,1],[2,2]], distanceText:"cũ", durationText:"cũ"});
    await flush();
    expect(events.filter(([name]) => name === "preview").at(-1)?.[1]).toEqual([]);
    for (const resolve of latest) resolve({coordinates:[[105.775,10.035],[105.772,10.032]], distanceMeters:500, distanceText:"500 m", durationText:"2 phút"});
    await flush();
    expect(text(root)).toContain("2 phút");
    expect(events.filter(([name]) => name === "preview").at(-1)?.[1].map((r:any) => r.role)).toEqual(["driver", "customer"]);
    expect(mocks.post).not.toHaveBeenCalled();
    app.unmount();
    expect(events.filter(([name]) => name === "preview").at(-1)?.[1]).toEqual([]);
  });
  it("shows only current service requests and removes public-search and history controls", async () => {
    mocks.get.mockResolvedValue(snapshot("CANCELLED"));
    const {root,app,panel}=mount();
    await flush();
    panel.value.openActivity();
    await flush();
    expect(text(root)).toContain("Chưa có yêu cầu đang chờ");
    for(const label of ["Tìm phương tiện","Làm mới","Xem lịch sử yêu cầu","Đặt xe & yêu cầu"])
      expect(button(root,label)).toBeUndefined();
    app.unmount();
  });
  it("explains why an unconfigured service cannot receive a booking and simplifies pickup controls", async () => {
    mocks.get.mockResolvedValue({...snapshot(),requests:[],bookings:[],positions:{},services:[]});
    const {root,app,panel}=mount();
    await flush();
    panel.value.start({id:"unconfigured",name:"Xe ôm"});
    await flush();
    expect(button(root,"Đặt phương tiện").props.disabled).toBe(true);
    expect(text(root)).toContain("Dịch vụ chưa được bật tính năng đặt phương tiện");
    expect(button(root,"Chọn điểm đón")).toBeDefined();
    for(const label of ["Điểm đến","Dùng vị trí hiện tại","Tìm xe khác","Tìm xe phù hợp"])
      expect(button(root,label)).toBeUndefined();
    expect(mocks.post).not.toHaveBeenCalled();
    app.unmount();
  });
  it("removes private map data when server changes the request to COMPLETED", async () => {
    const { app, events } = mount();
    await flush();
    expect(
      events.some(
        ([name, value]) =>
          name === "session" && value?.request.id === "request",
      ),
    ).toBe(true);
    mocks.get.mockResolvedValue(snapshot("COMPLETED"));
    await mocks.handlers["connections:changed"]();
    await flush();
    expect(events.filter(([name]) => name === "session").at(-1)).toEqual([
      "session",
      null,
    ]);
    expect(events.filter(([name]) => name === "route").at(-1)).toEqual([
      "route",
      null,
    ]);
    app.unmount();
  });
  it("does not restore a delayed navigation route after unmount", async () => {
    let resolve!:(value:any)=>void;
    const state=snapshot();
    mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith("/services/")?{id:"service",latitude:10.035,longitude:105.775}:state));
    mocks.directions.mockImplementation(()=>new Promise(r=>resolve=r));
    const {app,events}=mount();
    await flush();await flush();
    app.unmount();
    resolve({coordinates:[[105,10],[105.01,10.01]],distanceText:"1km",durationText:"3phút",distanceMeters:1000,durationSeconds:180});
    await flush();
    expect(events.filter(([name])=>name==="navigation").at(-1)?.[1]).toBeNull();
  });
  it("reuses the same idempotency key when a meeting confirmation has an uncertain network result", async () => {
    mocks.post
      .mockRejectedValueOnce(new Error("network interrupted"))
      .mockResolvedValueOnce({ ok: true });
    const { root, app, panel } = mount();
    await flush();
    panel.value.openActivity();
    await flush();
    await button(root, "Xác nhận đã gặp nhau").props.onClick();
    await flush();
    await button(root, "Xác nhận đã gặp nhau").props.onClick();
    const calls = mocks.post.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][2].headers["Idempotency-Key"]).toEqual(
      calls[1][2].headers["Idempotency-Key"],
    );
    app.unmount();
  });
  it("does not reroute or leave dedicated navigation when only polling timestamps change", async () => {
    const state=snapshot();
    mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith("/services/")?{id:"service",latitude:10.035,longitude:105.775}:state));
    mocks.directions.mockResolvedValue({coordinates:[[105.775,10.035],[105.768795,10.030595]],distanceMeters:1000,durationSeconds:180,distanceText:"1km",durationText:"3 phút"});
    const {root,app}=mount();
    await flush();await flush();
    const count=mocks.directions.mock.calls.length;
    state.serverTime=Date.now()+1000;
    await mocks.handlers["connections:changed"]();await flush();
    expect(mocks.directions).toHaveBeenCalledTimes(count);
    expect(text(root)).toContain("Đã nhận chuyến");
    expect(button(root,"Yêu cầu dịch vụ")).toBeUndefined();
    app.unmount();
  });
  it("drops a real GPS route response if its endpoints changed while loading", async () => {
    mocks.simulation=false;
    let state=snapshot();
    (state.positions as any).request.customer.at=Date.now();
    (state.positions as any).request.provider.at=Date.now();
    mocks.get.mockImplementation(()=>Promise.resolve(state));
    let resolve!:(value:any)=>void;
    mocks.directions.mockImplementation(()=>new Promise(r=>resolve=r));
    const {root,app,events}=mount();
    await flush();await flush();
    state=structuredClone(state);
    (state.positions as any).request.provider.point={lat:10.05,lng:105.05};
    await mocks.handlers["connections:changed"]();await flush();
    resolve({coordinates:[[105,10],[105.01,10.01]],distanceMeters:1000,durationSeconds:180});
    await flush();
    expect(events.filter(([name])=>name==="navigation").at(-1)?.[1].coordinates).toEqual([]);
    expect(text(root)).toContain("Đang cập nhật tuyến đường");
    app.unmount();
  });
  it("expires stale private positions without ending the accepted connection", async () => {
    mocks.simulation=false;
    const state=snapshot();
    (state.positions as any).request.customer.at=Date.now();
    (state.positions as any).request.provider.at=Date.now();
    mocks.get.mockImplementation(()=>Promise.resolve({...state,serverTime:Date.now()}));
    mocks.directions.mockResolvedValue({coordinates:[[105,10],[105.01,10.01]],distanceMeters:1000,durationSeconds:180});
    const {root,app,events}=mount();await flush();await flush();
    await vi.advanceTimersByTimeAsync(31000);await flush();
    const scene=events.filter(([name])=>name==="navigation").at(-1)?.[1];
    expect(scene.own).toBeNull();expect(scene.peer).toBeNull();expect(scene.coordinates).toEqual([]);
    expect(text(root)).toContain("Đã nhận chuyến");
    app.unmount();
  });
  it("uses server positions without moving the actor as time passes", async () => {
    const state=snapshot();
    mocks.get.mockResolvedValue(state);
    mocks.directions.mockResolvedValue({coordinates:[[105.01,10.01],[105,10]],distanceMeters:1000,durationSeconds:180});
    const {app,events}=mount();await flush();await flush();
    const before=events.filter(([name])=>name==='navigation').at(-1)?.[1];
    await vi.advanceTimersByTimeAsync(15000);await flush();
    const after=events.filter(([name])=>name==='navigation').at(-1)?.[1];
    expect(after.peer).toEqual(before.peer);
    expect(after.own).toEqual(before.own);
    expect(mocks.get.mock.calls.some(([path])=>path.startsWith('/services/'))).toBe(false);
    app.unmount();
  });
  it("accepts a route returned while the provider moves a short distance", async () => {
    let state=snapshot();mocks.get.mockImplementation(()=>Promise.resolve(state));
    let resolve!:(value:any)=>void;
    mocks.directions.mockImplementation(()=>new Promise(r=>resolve=r));
    const {app,events}=mount();await flush();await flush();
    state=structuredClone(state);state.positions.request!.provider.point.lat+=0.0001;
    await mocks.handlers['connections:changed']();await flush();
    resolve({coordinates:[[105.01,10.01],[105,10]],distanceMeters:1000,durationSeconds:180});await flush();
    expect(events.filter(([name])=>name==='navigation').at(-1)?.[1].coordinates.length).toBeGreaterThan(1);
    app.unmount();
  });
  it("restores a customer waiting sidebar with countdown and allows hiding it", async () => {
    mocks.get.mockResolvedValue(snapshot("PENDING_ACCEPTANCE"));
    const { root, app } = mount();
    await flush();
    expect(text(root)).toContain("Đang yêu cầu dịch vụ");
    expect(text(root)).toContain("30");
    expect(
      all(root).some((n) => n.props["aria-label"] === "Đóng bảng đặt xe"),
    ).toBe(true);
    expect(
      all(root).some(
        (n) => n.type === "button" && text(n).includes("Tìm phương tiện"),
      ),
    ).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await flush();
    expect(text(root)).toContain("29");
    app.unmount();
  });
  it("keeps waiting at zero until server expiry, then retries the same trip as a new request", async () => {
    let state = snapshot("PENDING_ACCEPTANCE");
    mocks.get.mockImplementation(() => Promise.resolve({...state, serverTime:Date.now()}));
    const {root, app} = mount();
    await flush();
    await vi.advanceTimersByTimeAsync(31000);
    await flush();
    expect(text(root)).toContain("Đang kiểm tra phản hồi");
    expect(text(root)).not.toContain("Không nhận được phản hồi");
    state = snapshot("EXPIRED");
    await mocks.handlers["connections:changed"]();
    await flush();
    expect(text(root)).toContain("Không nhận được phản hồi");
    await button(root,"Đặt lại").props.onClick();
    expect(mocks.post).toHaveBeenCalledWith("/connections/commands", {command:{type:"create",serviceId:"service",serviceTypeId:"taxi",pickup:{lat:10,lng:105}}},expect.anything());
    app.unmount();
  });
  it("projects only the customer and public service for the waiting map and clears it on expiry", async () => {
    let state = snapshot("PENDING_ACCEPTANCE");
    mocks.get.mockImplementation((path:string) => Promise.resolve(path.startsWith("/services/") ? {id:"service",name:"Taxi LOCA",latitude:10.035,longitude:105.775} : state));
    const {app, events} = mount({currentLocation:{lat:10.04,lng:105.78}});
    await flush();
    const waiting = events.filter(([name])=>name==="waiting").at(-1)?.[1];
    expect(waiting.request.id).toBe("request");
    expect(waiting.service.latitude).toBe(10.035);
    expect(waiting.customer.lat).toBe(10.04);
    state=snapshot("EXPIRED");
    await mocks.handlers["connections:changed"]();
    await flush();
    expect(events.filter(([name])=>name==="waiting").at(-1)?.[1]).toBeNull();
    app.unmount();
  });
  it("cancels a pending request directly without a post-match cancellation form", async () => {
    mocks.get.mockResolvedValue(snapshot("PENDING_ACCEPTANCE"));
    const {root,app}=mount();
    await flush();
    await button(root,"Hủy yêu cầu").props.onClick();
    expect(mocks.post).toHaveBeenCalledWith("/connections/commands",{command:expect.objectContaining({type:"cancel",requestId:"request",expectedStatus:"PENDING_ACCEPTANCE"})},expect.anything());
    app.unmount();
  });
  it("notifies the provider without opening a sidebar or accepting until explicitly clicked", async () => {
    const state = snapshot("PENDING_ACCEPTANCE");
    state.requests[0]!.customerId = "other-customer";
    state.services[0]!.mine = true;
    mocks.get.mockResolvedValue(state);
    const { root, app } = mount();
    await flush();
    expect(text(root)).toContain("Yêu cầu dịch vụ mới");
    expect(all(root).some((n) => n.type === "aside")).toBe(false);
    expect(mocks.post).not.toHaveBeenCalled();
    await button(root, "Yêu cầu dịch vụ mới").props.onClick();
    await flush();
    expect(text(root)).toContain("Nhận yêu cầu");
    expect(mocks.post).not.toHaveBeenCalled();
    const accepted = snapshot();
    accepted.requests[0]!.customerId = "other-customer";
    accepted.services[0]!.mine = true;
    mocks.get.mockResolvedValue(accepted);
    await button(root, "Nhận yêu cầu").props.onClick();
    await flush();
    expect(mocks.post).toHaveBeenCalledWith(
      "/connections/commands",
      { command: { type: "accept", requestId: "request" } },
      expect.anything(),
    );
    expect(text(root)).toContain("Đã nhận chuyến");
    app.unmount();
  });
  it("keeps an accepted session after the search deadline and one-sided meeting confirmation", async () => {
    const state = snapshot();
    state.requests[0]!.expiresAt = Date.now() - 1000;
    state.bookings[0]!.customerConfirmedAt = Date.now() as any;
    mocks.get.mockResolvedValue(state);
    const { root, app, events } = mount();
    await flush();
    expect(text(root)).toContain("Đã nhận chuyến");
    expect(button(root, "Đã xác nhận gặp").props.disabled).toBe(true);
    expect(
      all(root).some((n) => n.props["aria-label"] === "Đóng bảng đặt xe"),
    ).toBe(false);
    await vi.advanceTimersByTimeAsync(4000);
    await flush();
    expect(
      events.filter(([name]) => name === "session").at(-1)?.[1]?.request.status,
    ).toBe("ACCEPTED");
    expect(text(root)).toContain("Hủy kết nối");
    app.unmount();
  });
  it("ends the private view when cancellation arrives from the server", async () => {
    const { root, app, events } = mount();
    await flush();
    expect(text(root)).toContain("Đã nhận chuyến");
    mocks.get.mockResolvedValue(snapshot("CANCELLED"));
    await mocks.handlers["connections:changed"]();
    await flush();
    expect(events.filter(([name]) => name === "session").at(-1)).toEqual([
      "session",
      null,
    ]);
    expect(
      all(root).some((n) => n.props["aria-label"] === "Đóng bảng đặt xe"),
    ).toBe(false);
    app.unmount();
  });
  it("preserves the private session while refreshing a token for the same account", async () => {
    const { root, app, events } = mount();
    await flush();
    let resolve!: (value: any) => void;
    mocks.get.mockImplementationOnce(() => new Promise((r) => (resolve = r)));
    const clears = events.filter(
      ([name, value]) => name === "session" && value === null,
    ).length;
    testAuth.accessToken = "renewed-session";
    await flush();
    expect(text(root)).toContain("Đã nhận chuyến");
    expect(
      events.filter(([name, value]) => name === "session" && value === null),
    ).toHaveLength(clears);
    resolve(snapshot());
    await flush();
    app.unmount();
  });
  it("keeps an accepted session visible during a temporary sync failure", async () => {
    const { root, app, events } = mount();
    await flush();
    mocks.get.mockRejectedValueOnce(new Error("offline"));
    await mocks.handlers["connections:changed"]();
    await flush();
    expect(text(root)).toContain("Đã nhận chuyến");
    expect(text(root)).toContain("Không đồng bộ được yêu cầu");
    expect(
      events.filter(([name]) => name === "session").at(-1)?.[1]?.request.id,
    ).toBe("request");
    app.unmount();
  });
  it("shows the waiting sidebar after the explicit create response and expiry result after polling", async () => {
    mocks.get.mockResolvedValue({
      ...snapshot(),
      requests: [],
      bookings: [],
      positions: {},
    });
    const { root, app, panel } = mount();
    await flush();
    panel.value.start({ id: "service", name: "Taxi LOCA" });
    await flush();
    panel.value.pickPoint({ lat: 10, lng: 105 });
    await flush();
    await button(root, "Chọn điểm đón").props.onClick();
    panel.value.pickPoint({ lat: 10, lng: 105 });
    await flush();
    const waiting = snapshot("PENDING_ACCEPTANCE");
    waiting.requests[0]!.id = "new-request";
    mocks.get.mockResolvedValue(waiting);
    await button(root, "Đặt phương tiện").props.onClick();
    await flush();
    expect(text(root)).toContain("Đang yêu cầu dịch vụ");
    expect(text(root)).toContain("30");
    const expired = snapshot("EXPIRED");
    expired.requests[0]!.id = "new-request";
    mocks.get.mockResolvedValue(expired);
    await mocks.handlers["connections:changed"]();
    await flush();
    expect(text(root)).toContain("Không nhận được phản hồi");
    expect(text(root)).toContain("Đặt lại");
    expect(
      all(root).some((n) => n.props["aria-label"] === "Đóng bảng đặt xe"),
    ).toBe(true);
    app.unmount();
  });
});

describe("Service detail booking capability", () => {
  const detail = (bookingEnabled?:boolean, bookingAvailable?:boolean) => {
    const root=node("root"), events:any[]=[];
    const app=renderer.createApp({setup:()=>()=>h(ServiceDetailBottomPanel,{
      isOpen:true,service:{id:"service",name:"Taxi LOCA",serviceTypeSlug:"taxi-xe-hop",operatingStatus:"available",address:"Cần Thơ"} as any,
      bookingEnabled,bookingAvailable,onRequestService:(s:any)=>events.push(s.id)
    })});
    app.mount(root);
    return {root,app,events};
  };
  it("does not infer booking permission from a taxi slug or AVAILABLE status",()=>{
    const {root,app}=detail();
    expect(button(root,"Đặt phương tiện")).toBeUndefined();
    app.unmount();
  });
  it("shows the action only for an enabled service and guards busy service actions",async()=>{
    const busy=detail(true,false);
    expect(button(busy.root,"Hiện chưa nhận khách").props.disabled).toBe(true);
    await button(busy.root,"Hiện chưa nhận khách").props.onClick();
    expect(busy.events).toEqual([]);
    busy.app.unmount();
    const ready=detail(true,true);
    await button(ready.root,"Đặt phương tiện").props.onClick();
    expect(ready.events).toEqual(["service"]);
    ready.app.unmount();
  });
});


describe("booking preview uses the same account location as the map",()=>{
  const empty=()=>({...snapshot(),requests:[],bookings:[],positions:{}});
  it("prefers provider/account coordinates over the shared DEV default",async()=>{
    mocks.get.mockResolvedValue(empty());
    const point={lat:10.04,lng:105.78};
    const {root,app,panel}=mount({currentLocation:point});await flush();
    panel.value.start({id:"service",name:"GrabBike",serviceTypeSlug:"xe-om"});await flush();
    expect(text(root)).not.toContain("ĐH Cần Thơ · GPS mô phỏng");
    await button(root,"Đặt phương tiện").props.onClick();
    expect(mocks.post).toHaveBeenCalledWith("/connections/commands",{command:expect.objectContaining({pickup:point})},expect.anything());
    app.unmount();
  });
  it("a moving account updates its origin but does not drag the chosen pickup",async()=>{
    mocks.get.mockResolvedValue(empty());
    mocks.directions.mockResolvedValue({coordinates:[[105.78,10.04],[105.77,10.03]],distanceMeters:500,distanceText:"500 m",durationText:"2 phút"});
    const {root,app,panel,panelProps}=mount({currentLocation:{lat:10.04,lng:105.78}});await flush();
    panel.value.start({id:"service",name:"GrabBike",serviceTypeSlug:"xe-om"});await flush();
    panelProps.currentLocation={lat:10.041,lng:105.781};await flush();await vi.advanceTimersByTimeAsync(6000);await flush();
    expect(mocks.directions).toHaveBeenCalledWith([105.781,10.041],[105.78,10.04],"bike");
    expect(text(root)).not.toContain("Bạn đang ở điểm đón");
    await button(root,"Đặt phương tiện").props.onClick();
    expect(mocks.post).toHaveBeenCalledWith("/connections/commands",{command:expect.objectContaining({pickup:{lat:10.04,lng:105.78}})},expect.anything());
    app.unmount();
  });
  it("preview driver stays a live vehicle and does not add another marker for the account",async()=>{
    mocks.get.mockResolvedValue(empty());
    mocks.directions.mockResolvedValue({coordinates:[[105.78,10.04],[105.77,10.03]],distanceMeters:500,distanceText:"500 m",durationText:"2 phút"});
    const {app,panel,events,panelProps}=mount({currentLocation:{lat:10.03,lng:105.77},serviceLocations:[{id:"service",name:"GrabBike",latitude:10.04,longitude:105.78,serviceTypeSlug:"xe-om"}]});await flush();
    panel.value.start({id:"service",name:"GrabBike",latitude:10.035,longitude:105.775,serviceTypeSlug:"xe-om"});await flush();await flush();
    expect(mocks.directions).toHaveBeenCalledWith([105.78,10.04],[105.77,10.03],"bike");
    let points=events.filter(([name])=>name==="draft").at(-1)?.[1];
    expect(points.map((p:any)=>p.id)).toEqual(["preview-driver","draft-pickup"]);
    expect(points[0]).toMatchObject({markerKind:"vehicle",serviceTypeSlug:"xe-om",latitude:10.04});
    panelProps.serviceLocations[0].latitude=10.041;await flush();
    points=events.filter(([name])=>name==="draft").at(-1)?.[1];expect(points[0].latitude).toBe(10.041);
    expect(mocks.post).not.toHaveBeenCalled();app.unmount();
  });
});

it("provider không bị gán CTU khi vị trí đến chậm, và điểm đã chọn không bị ghi đè",async()=>{
 mocks.get.mockResolvedValue({...snapshot(),requests:[],bookings:[],positions:{}});
 testAuth.user.services=[{id:"own"}];
 const {root,app,panel,panelProps}=mount({currentLocation:null});await flush();panel.value.start({id:"service",name:"GrabBike"});await flush();
 expect(text(root)).not.toContain("ĐH Cần Thơ");expect(button(root,"Đặt phương tiện").props.disabled).toBe(true);
 panelProps.currentLocation={lat:10.04,lng:105.78};await flush();
 expect(text(root)).toContain("Vị trí hiện tại của bạn");
 await button(root,"Chọn điểm đón").props.onClick();panel.value.pickPoint({lat:10.05,lng:105.79});await flush();
 panelProps.currentLocation={lat:10.041,lng:105.781};await flush();
 await button(root,"Đặt phương tiện").props.onClick();
 expect(mocks.post).toHaveBeenCalledWith("/connections/commands",{command:expect.objectContaining({pickup:{lat:10.05,lng:105.79}})},expect.anything());app.unmount();
});
it("khách đứng yên vẫn tính lại tuyến xe live sau ngưỡng60m/6s",async()=>{
 mocks.get.mockResolvedValue({...snapshot(),requests:[],bookings:[],positions:{}});
 mocks.directions.mockResolvedValue({coordinates:[[105.78,10.04],[105.77,10.03]],distanceMeters:500,distanceText:"500 m",durationText:"2 phút"});
 const {app,panel,panelProps}=mount({currentLocation:{lat:10.03,lng:105.77},serviceLocations:[{id:"service",name:"GrabBike",latitude:10.04,longitude:105.78,serviceTypeSlug:"xe-om"}]});await flush();panel.value.start({id:"service",name:"GrabBike",serviceTypeSlug:"xe-om"});await flush();await flush();mocks.directions.mockClear();
 panelProps.serviceLocations[0].latitude=10.041;await flush();expect(mocks.directions).not.toHaveBeenCalled();
 await vi.advanceTimersByTimeAsync(6000);await flush();expect(mocks.directions).toHaveBeenCalledWith([105.78,10.041],[105.77,10.03],"bike");app.unmount();
});

describe("owner service controls",()=>{
 const service=()=>({id:"own",ownerId:"customer",name:"Xanh SM",approvalStatus:"APPROVED",operatingStatus:"AVAILABLE",isActive:true,address:"Cần Thơ"} as any);
 const cfg=(extra:any={})=>({services:[{id:"own",ownerId:"customer",enabled:true,capacity:1,capacityCeiling:2,occupied:[],...extra}]});
 const mountOwner=(value:any=cfg())=>{
  mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?service():value));
  const root=node('root'),events:any[]=[];
  const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:service(),onUpdated:(s:any)=>events.push(s)})});app.mount(root);return{root,app,events};
 };
 it("own detail hides customer-only actions and distance",async()=>{
  mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?service():cfg()));
  const root=node('root');const app=renderer.createApp({setup:()=>()=>h(ServiceDetailBottomPanel,{isOpen:true,service:{...service(),distanceMeters:0,phone:'0123456789'},bookingEnabled:true,bookingAvailable:true})});app.mount(root);await flush();
  expect(text(root)).toContain('Quản lý dịch vụ');for(const label of ['Chỉ đường','Gọi điện','Đặt phương tiện','Mở trong bản đồ ngoài','Cách bạn'])expect(text(root)).not.toContain(label);
  expect(all(root).find(n=>n.props['aria-label']==='Hoạt động dịch vụ')).toBeDefined();app.unmount();
 });
 it("booking toggle uses granted capacity and never writes a ceiling or ready command",async()=>{
  mocks.post.mockResolvedValue({configured:true});const {root,app}=mountOwner();await flush();
  await all(root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.onClick();await flush();
  expect(mocks.post).toHaveBeenCalledWith('/connections/services/own/configuration',{capacity:1,enabled:false});
  expect(mocks.patch).not.toHaveBeenCalled();expect(mocks.post.mock.calls.some(c=>c[0]==='/connections/commands')).toBe(false);app.unmount();
 });
 it("ungranted capacity is disabled; occupied service cannot force AVAILABLE",async()=>{
  let mounted=mountOwner(cfg({capacity:null,capacityCeiling:null}));await flush();expect(all(mounted.root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.disabled).toBe(true);mounted.app.unmount();
  mounted=mountOwner(cfg({occupied:['booking'],activeBookings:1}));await flush();expect(all(mounted.root).find(n=>n.props['aria-label']==='Hoạt động dịch vụ')!.props.disabled).toBe(true);expect(all(mounted.root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.disabled).toBe(false);mounted.app.unmount();
 });
 it("failed save keeps the server switch state and shows a retry",async()=>{
  mocks.post.mockRejectedValue(new Error('Lưu thất bại'));const {root,app}=mountOwner();await flush();await all(root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.onClick();await flush();
  expect(text(root)).toContain('Lưu thất bại');expect(all(root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props['aria-checked']).toBe(true);app.unmount();
 });
});
describe('live map address',()=>{
 it('never shows a registered address as a mobile current address and rejects a late result after switching service',async()=>{
  const props=reactive({id:'first',point:[105.112,10.112] as [number,number],enabled:true});const pending:Array<(v:any)=>void>=[];
  mocks.get.mockImplementation(()=>new Promise(r=>pending.push(r)));
  const root=node('root');const app=renderer.createApp({setup:()=>{const live=useLiveAddress(()=>props);return()=>h('div',live.address.value)}});app.mount(root);await flush();
  props.id='second';props.point=[105.114,10.114];await flush();pending[0]!({address:'Cũ'});await flush();expect(text(root)).not.toContain('Cũ');pending[1]!({address:'Địa chỉ mới'});await flush();expect(text(root)).toContain('Địa chỉ mới');app.unmount();
 });
 it('throttles repeated movement lookups and updates to the newest coordinate',async()=>{
  const props=reactive({id:'moving',point:[105.225,10.225] as [number,number],enabled:true});mocks.get.mockResolvedValue({address:'Địa chỉ live'});
  const root=node('root');const app=renderer.createApp({setup:()=>{useLiveAddress(()=>props);return()=>h('div')}});app.mount(root);await flush();expect(mocks.get).toHaveBeenCalledTimes(1);
  props.point=[105.226,10.226];await flush();props.point=[105.227,10.227];await flush();expect(mocks.get).toHaveBeenCalledTimes(1);await vi.advanceTimersByTimeAsync(8000);await flush();expect(mocks.get).toHaveBeenLastCalledWith('/geocode/reverse?lat=10.227&lng=105.227');app.unmount();
 });
});
it('owner mutation rechecks fresh occupancy and does not apply an activity change from an old empty panel',async()=>{
 let configCalls=0;const owner={id:'own-fresh',ownerId:'customer',name:'Xe',approvalStatus:'APPROVED',operatingStatus:'AVAILABLE',isActive:true};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?owner:{services:[{id:owner.id,ownerId:'customer',enabled:true,capacity:1,capacityCeiling:2,occupied:++configCalls>1?['accepted']:[]}]}));
 const root=node('root');const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:owner as any})});app.mount(root);await flush();await all(root).find(n=>n.props['aria-label']==='Hoạt động dịch vụ')!.props.onClick();await flush();expect(mocks.patch).not.toHaveBeenCalled();expect(text(root)).toContain('Đang có chuyến phục vụ');app.unmount();
});
it('booking toggle does not silently persist a capacity draft',async()=>{
 const owner={id:'own-draft',ownerId:'customer',name:'Xe',approvalStatus:'APPROVED',operatingStatus:'AVAILABLE',isActive:true};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?owner:{services:[{id:owner.id,ownerId:'customer',enabled:true,capacity:1,capacityCeiling:2,occupied:[]}]}));mocks.post.mockResolvedValue({configured:true});
 const root=node('root');const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:owner as any})});app.mount(root);await flush();const input=all(root).find(n=>n.type==='input'&&n.props.type==='number')!;input.props['onUpdate:modelValue'](2);await flush();await all(root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.onClick();await flush();expect(mocks.post).toHaveBeenCalledWith('/connections/services/own-draft/configuration',{capacity:1,enabled:false});app.unmount();
});

it('ready requires an explicit owner action and uses the guarded booking command',async()=>{
 const owner={id:'own-ready',ownerId:'customer',name:'Xe',approvalStatus:'APPROVED',operatingStatus:'BUSY',isActive:true};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?owner:{services:[{id:owner.id,ownerId:'customer',enabled:true,capacity:1,capacityCeiling:1,occupied:[]}]}));mocks.post.mockResolvedValue({ready:true});
 const root=node('root');const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:owner as any})});app.mount(root);await flush();expect(mocks.post).not.toHaveBeenCalled();await button(root,'Sẵn sàng nhận khách').props.onClick();await flush();expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:{type:'ready',serviceId:'own-ready'}},expect.objectContaining({headers:expect.objectContaining({'Idempotency-Key':expect.any(String)})}));app.unmount();
});
it('Goong429 backs off shared live-address lookups instead of retrying every GPS tick',async()=>{
 mocks.get.mockRejectedValue(new Error('Goong Reverse Geocode API loi: 429'));
 await expect(reverseMapAddress([105.3331,10.3331])).rejects.toThrow('giới hạn');
 await expect(reverseMapAddress([105.3341,10.3341])).rejects.toThrow('giới hạn');expect(mocks.get).toHaveBeenCalledTimes(1);
 await vi.advanceTimersByTimeAsync(60000);mocks.get.mockResolvedValue({address:'Địa chỉ đã phục hồi'});expect(await reverseMapAddress([105.3351,10.3351])).toBe('Địa chỉ đã phục hồi');
});

it('keeps provider requests focused on customer intent without owner controls or coordinates',async()=>{
 const state:any=snapshot('PENDING_OFFERS');const r=state.requests[0];r.serviceId=null;r.customerId=undefined;r.eligibleServiceIds=['service'];r.requirement='Cần xe đi Bến Ninh Kiều';state.services[0].mine=true;
 mocks.get.mockResolvedValue(state);const {root,app,panel,events}=mount();await flush();panel.value.focusRequest('request');await flush();
 expect(text(root)).toContain(r.requirement);expect(text(root)).toContain('Gửi đề nghị');
 for(const hidden of ['Dịch vụ của bạn','Đã phục vụ xong','Vị trí yêu cầu 10.','105.','Đang tìm dịch vụ'])expect(text(root)).not.toContain(hidden);
 await button(root,'Xem vị trí yêu cầu').props.onClick();expect(events.some(([name,value])=>name==='focus' && value.lat===r.pickup.lat && value.lng===r.pickup.lng)).toBe(true);app.unmount();
});

it('replaces a sent provider offer with its state and withdrawal action',async()=>{
 const state:any=snapshot('PENDING_OFFERS');const r=state.requests[0];r.serviceId=null;r.customerId=undefined;r.eligibleServiceIds=['service'];state.services[0].mine=true;
 state.offers=[{id:'offer',requestId:r.id,serviceId:'service',status:'PENDING',expiresAt:r.expiresAt}];
 mocks.get.mockResolvedValue(state);const {root,app,panel}=mount();await flush();panel.value.focusRequest('request');await flush();
 expect(text(root)).toContain('Đã gửi đề nghị');expect(text(root)).toContain('Rút đề nghị');expect(text(root)).not.toContain('Taxi LOCA');expect(all(root).some(n=>n.type==='button' && text(n).includes('Gửi đề nghị'))).toBe(false);app.unmount();
});

it('external-map choices emit the documented actions and close without leaving a dead modal',async()=>{
 const root=node('root'),events:any[]=[];const service={id:'mobile',name:'Xe',locationType:'mobile'};
 const app=renderer.createApp({setup:()=>()=>h(ExternalNavWarningModal,{isOpen:true,service:service as any,onClose:()=>events.push('close'),onUseLoca:(s:any)=>events.push(['loca',s.id]),onProceedExternal:(s:any)=>events.push(['external',s.id])})});app.mount(root);await flush();
 await button(root,'Theo dõi trên LOCA').props.onClick();await button(root,'Mở Google Maps').props.onClick();await all(root).find(n=>n.props['aria-label']==='Đóng thông báo bản đồ ngoài')!.props.onClick();expect(events).toEqual([['loca','mobile'],['external','mobile'],'close']);app.unmount();
});

it('navigation for a mobile service shows the current map address instead of the registered address',async()=>{
 // Let the shared cooldown from the quota regression test expire before this independent case.
 await vi.advanceTimersByTimeAsync(120000);
 mocks.get.mockResolvedValue({address:'Địa chỉ từ vị trí hiện tại'});
 const root=node('root');const session={isActive:true,isLoading:false,vehicle:'car',service:{id:'hud-live',name:'Xe',locationType:'mobile',isLiveLocation:true,latitude:10.4444,longitude:105.4444,address:'Địa chỉ đăng ký cũ'}};
 const app=renderer.createApp({setup:()=>()=>h(NavigationHudBar,{session:session as any})});app.mount(root);await flush();expect(text(root)).toContain('Địa chỉ từ vị trí hiện tại');expect(text(root)).not.toContain('Địa chỉ đăng ký cũ');app.unmount();
});

it('public discovery remains on the map without a direct incoming notification',async()=>{
 const state:any=snapshot('PENDING_OFFERS');state.requests[0].serviceId=null;state.requests[0].customerId=undefined;state.requests[0].eligibleServiceIds=['service'];state.services[0].mine=true;
 mocks.get.mockResolvedValue(state);const {root,app,panel,events}=mount();await flush();
 expect(text(root)).not.toContain('Yêu cầu dịch vụ mới');expect(all(root).some(n=>n.type==='aside')).toBe(false);
 expect(events.filter(([name])=>name==='public').at(-1)?.[1]).toEqual(expect.arrayContaining([expect.objectContaining({id:'public-request-request'})]));
 panel.value.focusRequest('request');await flush();expect(text(root)).toContain('Gửi đề nghị');app.unmount();
});
