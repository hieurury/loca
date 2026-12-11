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
  ApiError: class ApiError extends Error { statusCode:number; constructor(statusCode:number,message:string){super(message);this.statusCode=statusCode} },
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
// Keep the confirmation contract while excluding DOM CSS transitions from the custom renderer.
vi.mock('./ActionModal.vue',()=>({default:{props:['isOpen','isLoading','title'],emits:['confirm','cancel'],setup:(props:any,{emit}:any)=>()=>props.isOpen?h('div',{role:'dialog'},[h('p',props.title),h('button',{disabled:props.isLoading,onClick:()=>emit('confirm')},'Xác nhận'),h('button',{onClick:()=>emit('cancel')},'Quay lại')]):null}}));
import ServiceOnlinePresence from "./ServiceOnlinePresence.vue";
import PublicRequestSession from "./PublicRequestSession.vue";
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
  style: {},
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
function mount(initialProps: Record<string,any> = {}, focusExisting = true) {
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
        onFreightRequest: () => events.push(["freight"]),
        onRoute: (v: any) => events.push(["route", v]),
        onFocusMeeting: (v:any) => events.push(["focus",v]),
        onDraftPoints: (v:any) => events.push(["draft",v]),
        onPreviewRoutes: (v: any) => events.push(["preview", v]),
        onPublicRequests:(v:any)=>events.push(["public",v]),
        onWaitingMap: (v: any) => events.push(["waiting", v]),
        onEnded: () => events.push(["ended"]),
        onMapSession: (v: any) => {events.push(["session", v]);session.value=v;},
        onMapFocus: (v: any) => events.push(["mapFocus", v]),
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
  if(focusExisting)void Promise.resolve().then(async()=>{
    const value=await mocks.get.mock.results[0]?.value;
    const r=value?.requests?.find((r:any)=>r.status==='ACCEPTED' || (r.customerId===testAuth.user.id && r.status.startsWith('PENDING')) || r.status==='REJECTED');
    if(r)panel.value?.openHubRequest(r.id);
  });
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
  it("clears the waiting map when the customer closes the request", async () => {
    mocks.get.mockResolvedValue(snapshot("PENDING_ACCEPTANCE"));
    const { app, panel, events } = mount({ embedded: true }, false);
    await flush();
    await panel.value.openHubRequest("request");
    await flush();
    expect(events.filter(([name]) => name === "waiting").at(-1)?.[1].request.id).toBe("request");
    panel.value.closePanel();
    await flush();
    expect(events.filter(([name]) => name === "waiting").at(-1)).toEqual(["waiting", null]);
    app.unmount();
  });

  it("restores the current location after the customer chooses a different pickup", async () => {
    mocks.get.mockResolvedValue({ ...snapshot(), requests: [], bookings: [], positions: {} });
    const currentLocation = { lat: 10.03, lng: 105.77 };
    const { root, app, panel } = mount({ currentLocation }, false);
    await flush();
    panel.value.start({ id: "service", name: "Taxi LOCA" });
    await flush();
    expect(button(root, "Vị trí của tôi")).toBeDefined();
    await button(root, "Chọn trên map").props.onClick();
    panel.value.pickPoint({ lat: 10.04, lng: 105.78 });
    await flush();
    await button(root, "Vị trí của tôi").props.onClick();
    await flush();
    await button(root, "Đặt phương tiện").props.onClick();
    expect(mocks.post).toHaveBeenCalledWith("/connections/commands", {
      command: expect.objectContaining({ pickup: currentLocation }),
    }, expect.anything());
    app.unmount();
  });

  it("opens the selected ride even with a public request pending and emits its end once", async () => {
    const active = snapshot();
    const publicRequest = {
      ...active.requests[0]!, id: "public", serviceId: null,
      status: "PENDING_OFFERS", requirement: "Tìm xe cho nhóm",
    };
    mocks.get.mockResolvedValue({ ...active, requests: [...active.requests, publicRequest] });
    const { root, app, panel, events } = mount({ embedded: true }, false);
    await flush();
    await panel.value.openHubRequest("request");
    await flush();
    expect(text(root)).not.toContain(publicRequest.requirement);
    expect(events.filter(([name]) => name === "session").at(-1)?.[1].request.id).toBe("request");

    const completed = snapshot("COMPLETED");
    mocks.get.mockResolvedValue({ ...completed, requests: [...completed.requests, publicRequest] });
    await mocks.handlers["connections:changed"]();
    await mocks.handlers["connections:changed"]();
    await flush();
    expect(events.filter(([name]) => name === "ended")).toHaveLength(1);
    expect(events.filter(([name]) => name === "session").at(-1)).toEqual(["session", null]);
    app.unmount();
  });

  it('requires confirmation for progress and completion, and does not submit while offline',async()=>{
    const root=node('root'),progress=vi.fn(),confirm=vi.fn();
    const session=reactive<any>({request:{id:'public',customerId:'customer',categoryId:'food'},actorId:'provider',category:{slug:'an-uong'},booking:{},service:{name:'Quán'},online:true,busy:false});
    const app=renderer.createApp({setup:()=>()=>h(PublicRequestSession,{session,onProgress:progress,onConfirm:confirm})});app.mount(root);await flush();
    expect(button(root,'Xác nhận hoàn tất')).toBeUndefined();
    await button(root,'Đã chuẩn bị xong món').props.onClick();await flush();expect(progress).not.toHaveBeenCalled();
    const accept=()=>all(root).find(n=>n.type==='button' && text(n).trim()==='Xác nhận')!;
    await accept().props.onClick();await flush();expect(progress).toHaveBeenCalledWith('READY');
    session.request.progress='READY';await flush();
    expect(button(root,'Đã chuẩn bị xong món')).toBeUndefined();
    await button(root,'Xác nhận hoàn tất').props.onClick();await flush();expect(confirm).not.toHaveBeenCalled();
    session.online=false;await flush();await accept().props.onClick();await flush();expect(confirm).not.toHaveBeenCalled();
    session.online=true;await button(root,'Xác nhận hoàn tất').props.onClick();await flush();session.request.id='different-request';await flush();expect(accept()).toBeUndefined();expect(confirm).not.toHaveBeenCalled();app.unmount();
  });

  it('does not reopen a matched request after close, background refresh or selecting history',async()=>{
    const {app,panel,events}=mount({},false);await flush();
    expect(events.filter(([n])=>n==='session').at(-1)?.[1]).toBeFalsy();
    await panel.value.openHubRequest('request');await flush();
    expect(events.filter(([n])=>n==='session').at(-1)?.[1]?.request.status).toBe('ACCEPTED');
    panel.value.closePanel();await flush();
    await mocks.handlers['connections:changed']();await flush();
    expect(events.filter(([n])=>n==='session').at(-1)?.[1]).toBeNull();
    panel.value.openHub('history');await flush();
    expect(events.filter(([n])=>n==='session').at(-1)?.[1]).toBeNull();
    await panel.value.openHubRequest('request');await flush();
    expect(events.filter(([n])=>n==='session').at(-1)?.[1]?.request.id).toBe('request');
    expect(mocks.post).not.toHaveBeenCalled();app.unmount();
  });

  it('allows a public ride with pickup only after removing the optional destination',async()=>{
    mocks.get.mockImplementation(async(path:string)=>path.startsWith('/geocode/reverse')?{address:'Địa chỉ đã chọn'}:{...snapshot(),requests:[],bookings:[],positions:{},requestCategories:[{id:'travel',name:'Di chuyển',slug:'di-chuyen'}]});
    const {root,app,panel,events}=mount({embedded:true,currentLocation:{lat:12.03,lng:107.77}});await flush();await panel.value.startFromRoute({lat:12,lng:107},{lat:13,lng:108});await flush();
    expect(text(root)).toContain('Điểm đến (không bắt buộc)');button(root,'Bỏ điểm đến').props.onClick();await flush();
    expect(events.filter(([name])=>name==='draft').at(-1)?.[1].some((point:any)=>point.id==='draft-destination')).toBe(false);
    all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Cần xe đón tại đây');await flush();expect(button(root,'Công khai yêu cầu').props.disabled).toBe(false);
    await button(root,'Công khai yêu cầu').props.onClick();await flush();const command=mocks.post.mock.calls.at(-1)?.[1].command;expect(command).toMatchObject({type:'create',pickup:{lat:12.03,lng:107.77}});expect(command).not.toHaveProperty('destination');app.unmount();
  });
  it('seeds a route ride with current pickup and the selected destination without targeting a service',async()=>{
    mocks.get.mockImplementation(async(path:string)=>path.startsWith('/geocode/reverse')?{address:path.includes('lat=11')?'Địa chỉ điểm đến':'Địa chỉ điểm đón'}:{...snapshot(),requests:[],bookings:[],positions:{},requestCategories:[{id:'travel',name:'Di chuyển',slug:'di-chuyen'}]});
    const {root,app,panel}=mount({embedded:true,currentLocation:{lat:10.03,lng:105.77}});await flush();await panel.value.startFromRoute({lat:10,lng:105},{lat:11,lng:106});await flush();
    expect(text(root)).toContain('11.000000, 106.000000');expect(all(root).filter(n=>n.type==='input').map(n=>n.value)).toEqual(['Địa chỉ điểm đón','Địa chỉ điểm đến']);expect(all(root).filter(n=>n.type==='button'&&text(n).includes('Vị trí của tôi'))).toHaveLength(2);expect(mocks.post).not.toHaveBeenCalled();all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Cần xe đi theo tuyến');await flush();await button(root,'Công khai yêu cầu').props.onClick();await flush();expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:expect.objectContaining({categoryId:'travel',pickup:{lat:10.03,lng:105.77},destination:{lat:11,lng:106}})},expect.anything());expect(mocks.post.mock.calls[0][1].command.serviceId).toBeUndefined();app.unmount();
  });
  it('edits both ride addresses independently and previews the selected trip',async()=>{
    const state={...snapshot(),requests:[],bookings:[],positions:{},requestCategories:[{id:'travel',name:'Di chuyển',slug:'di-chuyen'}]};
    mocks.get.mockImplementation(async(path:string)=>path.startsWith('/geocode/reverse')?{address:'Địa chỉ đã chọn'}:state);
    mocks.directions.mockImplementation(async(a:number[],b:number[])=>({coordinates:[a,b],distanceMeters:1000,durationSeconds:300,distanceText:'1 km',durationText:'5 phút'}));
    const {root,app,panel,events}=mount({embedded:true,currentLocation:{lat:12.03,lng:107.77}},false);await flush();
    await panel.value.startFromRoute({lat:12,lng:107},{lat:13,lng:108});await flush();
    expect(events.filter(([name])=>name==='preview').at(-1)?.[1]).toContainEqual(expect.objectContaining({role:'trip',coordinates:[[107.77,12.03],[108,13]]}));
    const locate=all(root).filter(n=>n.type==='button'&&text(n).includes('Vị trí của tôi'));
    await locate[1]!.props.onClick();await flush();
    let points=events.filter(([name])=>name==='draft').at(-1)?.[1];
    expect(points.find((p:any)=>p.id==='draft-pickup')).toMatchObject({latitude:12.03,longitude:107.77});
    expect(points.find((p:any)=>p.id==='draft-destination')).toMatchObject({latitude:12.03,longitude:107.77});
    all(root).filter(n=>n.type==='button'&&text(n).includes('Chọn trên map'))[1]!.props.onClick();panel.value.pickPoint({lat:13.1,lng:108.1});await flush();
    await all(root).filter(n=>n.type==='button'&&text(n).includes('Vị trí của tôi'))[0]!.props.onClick();await flush();
    points=events.filter(([name])=>name==='draft').at(-1)?.[1];
    expect(points.find((p:any)=>p.id==='draft-pickup')).toMatchObject({latitude:12.03,longitude:107.77});
    expect(points.find((p:any)=>p.id==='draft-destination')).toMatchObject({latitude:13.1,longitude:108.1});
    expect(mocks.post).not.toHaveBeenCalled();app.unmount();
  });
  it('hands freight to the two-point delivery workflow',async()=>{
    mocks.get.mockResolvedValue({...snapshot(),requests:[],bookings:[],positions:{},requestCategories:[{id:'freight',name:'Vận chuyển',slug:'van-tai'}]});
    const {root,app,panel,events}=mount({embedded:true});await flush();
    panel.value.openHub('new');await flush();
    await button(root,'Vận chuyển').props.onClick();await flush();
    expect(events).toContainEqual(['freight']);
    expect(text(root)).not.toContain('Nội dung yêu cầu');
    expect(mocks.post).not.toHaveBeenCalled();app.unmount();
  });
  it("creates a public request through the parent category without selecting a child type",async()=>{
    const state:any={...snapshot(),requests:[],bookings:[],positions:{},requestCategories:[{id:'travel',name:'Di chuyển',slug:'di-chuyen'}],serviceTypes:[{id:'taxi',name:'Taxi',categoryId:'travel',categoryName:'Di chuyển'}]};
    mocks.get.mockResolvedValue(state);const {root,app,panel}=mount({embedded:true,currentLocation:{lat:10.03,lng:105.77}});await flush();
    panel.value.openHub('new');await flush();
    expect(text(root)).toContain('Chọn danh mục');expect(text(root)).not.toContain('Ăn uống');
    await button(root,'Di chuyển').props.onClick();await flush();
    expect(text(root)).not.toContain('Taxi');
    expect(button(root,'Công khai yêu cầu').props.disabled).toBe(true);
    all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Cần xe đón tại cổng');
    await button(root,'10 phút').props.onClick();await flush();
    await button(root,'Công khai yêu cầu').props.onClick();await flush();
    expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:expect.objectContaining({type:'create',categoryId:'travel',requirement:'Cần xe đón tại cổng',durationSeconds:600,pickup:{lat:10.03,lng:105.77}})},expect.anything());
    expect(mocks.post.mock.calls[0][1].command.serviceId).toBeUndefined();
    expect(mocks.directions).not.toHaveBeenCalled();app.unmount();
  });
  it("creates a public request for the food category (an-uong) without forcing destination",async()=>{
    const state:any={...snapshot(),requests:[],bookings:[],positions:{},requestCategories:[{id:'food',name:'Ăn uống',slug:'an-uong'},{id:'travel',name:'Di chuyển',slug:'di-chuyen'}],serviceTypes:[]};
    mocks.get.mockResolvedValue(state);const {root,app,panel}=mount({embedded:true,currentLocation:{lat:10.03,lng:105.77}});await flush();
    panel.value.openHub('new');await flush();
    expect(text(root)).toContain('Ăn uống');
    await button(root,'Ăn uống').props.onClick();await flush();
    expect(text(root)).toContain('Vị trí yêu cầu');
    expect(text(root)).not.toContain('Điểm đến');
    all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Cần tìm quán cơm còn nhận khách');
    await button(root,'5 phút').props.onClick();await flush();
    await button(root,'Công khai yêu cầu').props.onClick();await flush();
    expect(mocks.post).toHaveBeenCalledWith('/connections/commands',{command:expect.objectContaining({type:'create',categoryId:'food',requirement:'Cần tìm quán cơm còn nhận khách',durationSeconds:300,pickup:{lat:10.03,lng:105.77}})},expect.anything());
    app.unmount();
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
    panel.value.closePanel();await flush();expect(events.filter(([name])=>name==='preview').at(-1)?.[1]).toEqual([]);app.unmount();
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
    await button(root, "Chọn trên map").props.onClick();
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
    expect(button(root,"Chọn trên map")).toBeDefined();
    for(const label of ["Điểm đến","Tìm xe khác","Tìm xe phù hợp"])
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
    expect(text(root)).toContain("Đang chờ tài xế phản hồi");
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
    await button(root, "Chọn trên map").props.onClick();
    panel.value.pickPoint({ lat: 10, lng: 105 });
    await flush();
    const waiting = snapshot("PENDING_ACCEPTANCE");
    waiting.requests[0]!.id = "new-request";
    mocks.get.mockResolvedValue(waiting);
    await button(root, "Đặt phương tiện").props.onClick();
    await flush();
    expect(text(root)).toContain("Đang chờ tài xế phản hồi");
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
 await button(root,"Chọn trên map").props.onClick();panel.value.pickPoint({lat:10.05,lng:105.79});await flush();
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
 const service=()=>({id:"own",ownerId:"customer",name:"Xanh SM",categorySlug:"di-chuyen",approvalStatus:"APPROVED",operatingStatus:"AVAILABLE",isActive:true,address:"Cần Thơ"} as any);
 const cfg=(extra:any={})=>({services:[{id:"own",ownerId:"customer",enabled:true,capacity:1,capacityCeiling:2,occupied:[],...extra}]});
 const mountOwner=(value:any=cfg())=>{
  mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?service():value));
  const root=node('root'),events:any[]=[];
  const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:service(),onUpdated:(s:any)=>events.push(s)})});app.mount(root);return{root,app,events};
 };
 for(const pending of [{pendingRequests:1},{pendingOffers:1}])it(`locks owner availability for pending matching ${JSON.stringify(pending)}`,async()=>{
  const {root,app}=mountOwner(cfg(pending));await flush();
  for(const label of ['Hoạt động dịch vụ','Trạng thái phục vụ','Nhận đặt xe'])expect(all(root).find(n=>n.props['aria-label']===label)?.props.disabled).toBe(true);
  expect(text(root)).toContain('Hãy phản hồi yêu cầu hoặc rút đề nghị');
  // Revalidate at mutation time too: a pending request can arrive after the last poll.
  await all(root).find(n=>n.props['aria-label']==='Hoạt động dịch vụ')!.props.onClick();await flush();
  expect(mocks.patch).not.toHaveBeenCalled();expect(mocks.post).not.toHaveBeenCalled();app.unmount();
 });
 it("own detail hides customer-only actions and distance",async()=>{
  mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?service():cfg()));
  const root=node('root');const app=renderer.createApp({setup:()=>()=>h(ServiceDetailBottomPanel,{isOpen:true,service:{...service(),distanceMeters:0,phone:'0123456789'},bookingEnabled:true,bookingAvailable:true})});app.mount(root);await flush();
  expect(text(root)).toContain('Quản lý dịch vụ');for(const label of ['Gọi điện','Đặt phương tiện','Mở trong bản đồ ngoài','Cách bạn'])expect(text(root)).not.toContain(label);
  expect(all(root).find(n=>n.props['aria-label']==='Hoạt động dịch vụ')).toBeDefined();app.unmount();
 });
 it('owner serving dropdown uses the existing state API without altering booking configuration',async()=>{
  const {root,app}=mountOwner();await flush();const select=all(root).find(n=>n.type==='select' && n.props['aria-label']==='Trạng thái phục vụ')!;
  expect(select).toBeDefined();await select.props.onChange({target:{value:'PAUSED'}});await flush();
  expect(mocks.patch).toHaveBeenCalledWith('/services/own/operating-status',{status:'PAUSED'});expect(mocks.post).not.toHaveBeenCalled();app.unmount();
 });
 it("booking toggle uses granted capacity and never writes a ceiling or ready command",async()=>{
  mocks.post.mockResolvedValue({configured:true});const {root,app}=mountOwner();await flush();
  await all(root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.onClick();await flush();
  expect(mocks.post).toHaveBeenCalledWith('/connections/services/own/configuration',{capacity:1,enabled:false});
  expect(mocks.patch).not.toHaveBeenCalled();expect(mocks.post.mock.calls.some(c=>c[0]==='/connections/commands')).toBe(false);app.unmount();
 });
 it("ungranted capacity is disabled; an occupied service may go offline without forcing AVAILABLE",async()=>{
  let mounted=mountOwner(cfg({capacity:null,capacityCeiling:null}));await flush();expect(all(mounted.root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.disabled).toBe(true);mounted.app.unmount();
  mounted=mountOwner(cfg({occupied:['booking'],activeBookings:1}));await flush();expect(all(mounted.root).find(n=>n.props['aria-label']==='Hoạt động dịch vụ')!.props.disabled).toBe(false);expect(all(mounted.root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.disabled).toBe(false);mounted.app.unmount();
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
it('owner may go offline during a request without canceling it or forcing AVAILABLE',async()=>{
 let configCalls=0;const owner={id:'own-fresh',ownerId:'customer',name:'Xe',categorySlug:'di-chuyen',approvalStatus:'APPROVED',operatingStatus:'AVAILABLE',isActive:true};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?owner:{services:[{id:owner.id,ownerId:'customer',enabled:true,capacity:1,capacityCeiling:2,occupied:++configCalls>1?['accepted']:[]}]}));
 const root=node('root');const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:owner as any})});app.mount(root);await flush();await all(root).find(n=>n.props['aria-label']==='Hoạt động dịch vụ')!.props.onClick();await flush();expect(mocks.patch).toHaveBeenCalledWith('/services/own-fresh/operating-status',{isActive:false});expect(mocks.post).not.toHaveBeenCalled();expect(text(root)).toContain('yêu cầu đang xử lý vẫn được giữ');app.unmount();
});
it('uses the approved capacity with no separate proposal controls',async()=>{
 const owner={id:'own-draft',ownerId:'customer',name:'Xe',categorySlug:'di-chuyen',approvalStatus:'APPROVED',operatingStatus:'AVAILABLE',isActive:true};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?owner:{services:[{id:owner.id,ownerId:'customer',enabled:true,capacity:1,capacityCeiling:2,occupied:[]}]}));mocks.post.mockResolvedValue({configured:true});
 const root=node('root');const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:owner as any})});app.mount(root);await flush();expect(all(root).find(n=>n.type==='input'&&n.props.type==='number')).toBeUndefined();await all(root).find(n=>n.props['aria-label']==='Nhận đặt xe')!.props.onClick();await flush();expect(mocks.post).toHaveBeenCalledWith('/connections/services/own-draft/configuration',{capacity:1,enabled:false});app.unmount();
});

it('ready requires an explicit owner action and uses the guarded booking command',async()=>{
 const owner={id:'own-ready',ownerId:'customer',name:'Xe',categorySlug:'di-chuyen',approvalStatus:'APPROVED',operatingStatus:'BUSY',isActive:true};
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

describe('application online heartbeat',()=>{
 it('renews in the background, stops on logout, and ignores a late response after changing actor',async()=>{
  vi.stubGlobal('window',{addEventListener:vi.fn(),removeEventListener:vi.fn()});vi.stubGlobal('navigator',{onLine:true});vi.stubGlobal('document',{visibilityState:'hidden',addEventListener:vi.fn(),removeEventListener:vi.fn()});
  testAuth.user.services=[{id:'shop',isActive:true}];mocks.post.mockResolvedValue({serviceIds:['shop']});
  const root=node('root'),app=renderer.createApp({setup:()=>()=>h(ServiceOnlinePresence)});app.mount(root);await flush();
  expect(mocks.post).toHaveBeenCalledWith('/services/presence/heartbeat',{});expect(testAuth.user.services[0].online).toBe(true);
  await vi.advanceTimersByTimeAsync(20_000);expect(mocks.post).toHaveBeenCalledTimes(2);
  let resolve!:(value:any)=>void;mocks.post.mockImplementationOnce(()=>new Promise(r=>resolve=r));
  await vi.advanceTimersByTimeAsync(20_000);testAuth.isAuthenticated=false;await flush();resolve({serviceIds:[]});await flush();
  expect(testAuth.user.services[0].online).toBe(true);await vi.advanceTimersByTimeAsync(40_000);expect(mocks.post).toHaveBeenCalledTimes(3);app.unmount();
 });
});

it('an older heartbeat cannot overwrite a newly saved serving state',async()=>{
 vi.stubGlobal('window',{addEventListener:vi.fn(),removeEventListener:vi.fn()});vi.stubGlobal('navigator',{onLine:true});vi.stubGlobal('document',{addEventListener:vi.fn(),removeEventListener:vi.fn()});
 testAuth.user.services=[{id:'shop',isActive:true,status:'AVAILABLE'}];let resolve!:(v:any)=>void;mocks.post.mockImplementationOnce(()=>new Promise(r=>resolve=r));
 const app=renderer.createApp({setup:()=>()=>h(ServiceOnlinePresence)});app.mount(node('root'));await flush();
 testAuth.user.services=[{id:'shop',isActive:true,status:'PAUSED'}];resolve({serviceIds:['shop'],services:[{id:'shop',status:'AVAILABLE'}]});await flush();expect(testAuth.user.services[0].status).toBe('PAUSED');app.unmount();
});

describe('Technical assistance UI semantics',()=>{
 const assistance=()=>({...snapshot(),serviceTypes:[{id:'repair-type',name:'Vá lốp lưu động',categorySlug:'sua-chua-cuu-ho'}],services:[{id:'repair',name:'Dịch vụ vá lốp',serviceTypeId:'repair-type',categorySlug:'sua-chua-cuu-ho',bookingEnabled:true,available:true,mine:false}],requests:[],bookings:[],positions:{}});
 it('sends an issue and one support destination without ride vocabulary',async()=>{
  mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?{id:'repair',name:'Dịch vụ vá lốp',categorySlug:'sua-chua-cuu-ho',latitude:10.03,longitude:105.77}:assistance()));
  const {root,app,panel}=mount({embedded:true,currentLocation:{lat:10.03,lng:105.77}},false);await flush();
  panel.value.start({id:'repair',name:'Dịch vụ vá lốp',categorySlug:'sua-chua-cuu-ho'});await flush();
  expect(text(root)).toContain('Điểm đến hỗ trợ');
  expect(text(root)).not.toContain('Tài xế');expect(text(root)).not.toContain('Điểm đón');
  expect(button(root,'Gửi yêu cầu hỗ trợ').props.disabled).toBe(true);
  all(root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Xe thủng lốp cần vá tại chỗ');await flush();
  await button(root,'Gửi yêu cầu hỗ trợ').props.onClick();await flush();
  expect(mocks.post.mock.calls[0][1].command).toMatchObject({type:'create',serviceId:'repair',serviceTypeId:'repair-type',pickup:{lat:10.03,lng:105.77},requirement:'Xe thủng lốp cần vá tại chỗ'});
  expect(mocks.post.mock.calls[0][1].command.destination).toBeUndefined();app.unmount();
 });
});

function assistanceDetailState(){
 const state:any=snapshot('PENDING_OFFERS');
 state.requestCategories=[{id:'repair',name:'Sửa chữa & Cứu hộ',slug:'sua-chua-cuu-ho'}];
 state.services[0]={...state.services[0],mine:true,publicRequestAvailable:true,categoryId:'repair',categorySlug:'sua-chua-cuu-ho',name:'Cứu hộ 24h'};
 state.requests[0]={...state.requests[0],serviceId:null,customerId:'another-customer',categoryId:'repair',requestKind:'ASSISTANCE',eligibleServiceIds:['service'],requirement:'Cần vá lốp tại chỗ',expiresAt:Date.now()+600000};
 return state;
}
const detailDirections={coordinates:[[105.01,10.01],[105,10]],durationText:'4 phút',distanceText:'1,2 km',distanceMeters:1200,durationSeconds:240,vehicle:'car'};
it('shows one identity header, highlighted intent and provider actions in the footer with an automatic route',async()=>{
 const state=assistanceDetailState();mocks.get.mockResolvedValue(state);mocks.directions.mockResolvedValue(detailDirections);
 const {root,app,panel,events}=mount({embedded:true,serviceLocations:[{id:'service',name:'Cứu hộ 24h',latitude:10.01,longitude:105.01}]},false);await flush();
 await panel.value.openHubRequest('request');await flush();
 const sidebar=all(root).find(n=>n.type==='aside')!;
 expect(sidebar.children.filter(n=>['header','div','footer'].includes(n.type)).map(n=>n.type)).toEqual(['header','div','footer']);
 expect(all(sidebar).filter(n=>n.type==='header').length).toBe(1);
 expect(text(sidebar.children.find(n=>n.type==='header')!)).toContain('Sửa chữa & Cứu hộ');
 expect(text(sidebar.children.find(n=>n.type==='footer')!)).toContain('Gửi đề nghị');
 expect(text(sidebar.children.find(n=>n.props.class==='panel-body')!)).not.toContain('Gửi đề nghị');
 expect(mocks.directions).toHaveBeenCalledWith([105.01,10.01],[105,10],'car');
 expect(text(root)).toContain('4 phút');expect(text(root)).toContain('Điểm đến hỗ trợ');
 expect(events.filter(([name,value])=>name==='preview'&&value.length).at(-1)?.[1][0].coordinates).toEqual(detailDirections.coordinates);
 app.unmount();
});
it('discards a late detail route after closing and clears its markers',async()=>{
 const state=assistanceDetailState();mocks.get.mockResolvedValue(state);let finish!:(route:any)=>void;mocks.directions.mockImplementation(()=>new Promise(resolve=>finish=resolve));
 const {app,panel,events}=mount({embedded:true,currentLocation:{lat:10.01,lng:105.01}},false);await flush();await panel.value.openHubRequest('request');await flush();
 panel.value.closePanel();await flush();finish(detailDirections);await flush();
 expect(events.filter(([name])=>name==='preview').at(-1)).toEqual(['preview',[]]);
 expect(events.filter(([name])=>name==='draft').at(-1)).toEqual(['draft',[]]);
 app.unmount();
});
it('keeps the destination visible with recovery text when directions fail and does not fake a route',async()=>{
 const state=assistanceDetailState();mocks.get.mockResolvedValue(state);mocks.directions.mockRejectedValue(Error('unavailable'));
 const {root,app,panel,events}=mount({embedded:true,currentLocation:{lat:10.01,lng:105.01}},false);await flush();await panel.value.openHubRequest('request');await flush();
 expect(text(root)).toContain('Chưa tính được đường đi');expect(button(root,'Tính lại đường đi')).toBeDefined();
 expect(events.filter(([name])=>name==='draft').at(-1)?.[1][0].id).toBe('request-detail-request');
 expect(events.some(([name,value])=>name==='preview'&&value.length)).toBe(false);app.unmount();
});
it('does not start directions for historical requests',async()=>{
 const state=assistanceDetailState();state.requests[0].status='EXPIRED';mocks.get.mockResolvedValue(state);
 const {app,panel}=mount({embedded:true,currentLocation:{lat:10.01,lng:105.01}},false);await flush();await panel.value.openHubRequest('request');await flush();
 expect(mocks.directions).not.toHaveBeenCalled();app.unmount();
});
it('uses the same address input with map and current-location controls for direct assistance',async()=>{
 const state=assistanceDetailState();state.requests=[];state.services[0].mine=false;mocks.get.mockResolvedValue(state);
 const {root,app,panel}=mount({embedded:true,currentLocation:{lat:10.01,lng:105.01}},false);await flush();panel.value.start({id:'service',name:'Cứu hộ 24h',categorySlug:'sua-chua-cuu-ho'});await flush();
 expect(all(root).some(n=>n.type==='input'&&n.props.role==='combobox'&&n.props['aria-label']==='Điểm đến hỗ trợ')).toBe(true);
 expect(button(root,'Vị trí của tôi')).toBeDefined();expect(button(root,'Chọn trên map')).toBeDefined();
 const header=all(root).find(n=>n.type==='header')!;expect(text(header)).toContain('Cứu hộ 24h');expect(all(root).filter(n=>n.type==='h3'&&text(n)==='Cứu hộ 24h').length).toBe(0);app.unmount();
});
it('does not recalculate detail directions on each countdown tick or unchanged snapshot poll',async()=>{
 const state=assistanceDetailState();mocks.get.mockResolvedValue(state);mocks.directions.mockResolvedValue(detailDirections);
 const {app,panel}=mount({embedded:true,serviceLocations:[{id:'service',name:'Cứu hộ 24h',latitude:10.01,longitude:105.01}]},false);await flush();await panel.value.openHubRequest('request');await flush();
 const calls=mocks.directions.mock.calls.length;await vi.advanceTimersByTimeAsync(3000);await flush();
 expect(mocks.directions.mock.calls.length).toBe(calls);app.unmount();
});
it('does not redraw a previous request when its route finishes after another request is selected',async()=>{
 const state=assistanceDetailState();state.requests.push({...state.requests[0],id:'second',pickup:{lat:10.02,lng:105.02}});mocks.get.mockResolvedValue(state);
 const finishes=new Map<string,(value:any)=>void>();mocks.directions.mockImplementation((_from:any,to:any)=>new Promise(resolve=>finishes.set(to.join(','),resolve)));
 const {app,panel,events}=mount({embedded:true,serviceLocations:[{id:'service',name:'Cứu hộ 24h',latitude:10.01,longitude:105.01}]},false);await flush();await panel.value.openHubRequest('request');await flush();await panel.value.openHubRequest('second');await flush();
 const latest={...detailDirections,coordinates:[[105.01,10.01],[105.02,10.02]]};finishes.get('105.02,10.02')!(latest);await flush();finishes.get('105,10')!(detailDirections);await flush();
 expect(events.filter(([name,value])=>name==='preview'&&value.length).at(-1)?.[1][0].coordinates).toEqual(latest.coordinates);app.unmount();
});
it('routes a direct provider request from its matching service even without public eligible-service ids',async()=>{
 const state=assistanceDetailState();state.requests[0].serviceId='service';state.requests[0].status='PENDING_ACCEPTANCE';delete state.requests[0].eligibleServiceIds;mocks.get.mockResolvedValue(state);mocks.directions.mockResolvedValue(detailDirections);
 const {root,app,panel}=mount({embedded:true,serviceLocations:[{id:'service',name:'Cứu hộ 24h',latitude:10.01,longitude:105.01}]},false);await flush();await panel.value.openHubRequest('request');await flush();
 expect(mocks.directions).toHaveBeenCalledWith([105.01,10.01],[105,10],'car');expect(text(all(root).find(n=>n.type==='footer')!)).toContain('Nhận yêu cầu');app.unmount();
});
it('keeps typed location text after the parent clears the previously selected point',async()=>{
 const state=assistanceDetailState();state.requests=[];state.services[0].mine=false;mocks.get.mockResolvedValue(state);
 const {root,app,panel}=mount({embedded:true,currentLocation:{lat:10.01,lng:105.01}},false);await flush();panel.value.start({id:'service',name:'Cứu hộ 24h',categorySlug:'sua-chua-cuu-ho'});await flush();
 const field=all(root).find(n=>n.type==='input'&&n.props.role==='combobox')!;field.props['onUpdate:modelValue']('Đường Trần Văn Hoài');await field.props.onInput();await flush();
 expect(field.value).toBe('Đường Trần Văn Hoài');expect(button(root,'Gửi yêu cầu hỗ trợ').props.disabled).toBe(true);app.unmount();
});
it('clears the preview route when its pending request expires',async()=>{
 const state=assistanceDetailState();state.requests[0].expiresAt=Date.now()+1000;mocks.get.mockResolvedValue(state);mocks.directions.mockResolvedValue(detailDirections);
 const {app,panel,events}=mount({embedded:true,serviceLocations:[{id:'service',name:'Cứu hộ 24h',latitude:10.01,longitude:105.01}]},false);await flush();await panel.value.openHubRequest('request');await flush();await vi.advanceTimersByTimeAsync(2000);await flush();
 expect(events.filter(([name])=>name==='preview').at(-1)).toEqual(['preview',[]]);app.unmount();
});
it('keeps a route to the customer visible after a public assistance request is accepted',async()=>{
 const state=assistanceDetailState();state.requests[0].status='ACCEPTED';state.requests[0].serviceId='service';state.positions={request:{owner:{point:{lat:10.012,lng:105.012},at:Date.now()}}};mocks.get.mockResolvedValue(state);mocks.directions.mockResolvedValue(detailDirections);
 const {app,panel,events}=mount({embedded:true,serviceLocations:[{id:'service',name:'Cứu hộ 24h',latitude:10.01,longitude:105.01}]},false);await flush();await panel.value.openHubRequest('request');await flush();
 expect(events.filter(([name,value])=>name==='preview'&&value.length).at(-1)?.[1][0].coordinates).toEqual(detailDirections.coordinates);
 expect(events.filter(([name,value])=>name==='session'&&value).at(-1)?.[1].routePreview.durationText).toBe('4 phút');app.unmount();
});
it('keeps direct accepted assistance in the shared non-locking session with category, route and focus action',async()=>{
 vi.setSystemTime(Date.now()+70_000);
 const state=assistanceDetailState();
 state.requests[0]={...state.requests[0],categoryId:null,serviceId:'service',serviceTypeId:'rescue-type',status:'ACCEPTED',requestKind:'ASSISTANCE',pickup:{lat:10.0312,lng:105.7812}};
 state.serviceTypes=[{id:'rescue-type',name:'Vá lốp lưu động',categoryId:'repair',categoryName:'Sửa chữa & Cứu hộ',categorySlug:'sua-chua-cuu-ho'}];
 state.services[0]={...state.services[0],serviceTypeId:'rescue-type',categoryId:'repair',categorySlug:'sua-chua-cuu-ho',name:'Cứu hộ 24h'};
 mocks.get.mockImplementation(async(path:string)=>path.startsWith('/geocode/reverse')?{address:'Đường 30/4, Ninh Kiều'}:state);
 mocks.directions.mockResolvedValue(detailDirections);
 const {app,panel,events}=mount({embedded:true,serviceLocations:[{id:'service',name:'Cứu hộ 24h',latitude:10.01,longitude:105.01}]},false);
 await flush();
 await panel.value.openHubRequest('request');
 await flush();await flush();
 const sessionPayload=events.filter(([name,value])=>name==='session'&&value).at(-1)?.[1];
 expect(sessionPayload?.category?.slug).toBe('sua-chua-cuu-ho');
 expect(sessionPayload?.address).toBe('Đường 30/4, Ninh Kiều');
 expect(sessionPayload?.routePreview?.durationText).toBe('4 phút');

 const sessionRoot=node('root'),focus=vi.fn();
 const sessionApp=renderer.createApp({setup:()=>()=>h(PublicRequestSession,{session:{...sessionPayload,actorId:'service-owner',online:true,busy:false,request:{...sessionPayload.request,customerId:'other'},booking:{}},onFocus:focus})});
 sessionApp.mount(sessionRoot);
 await flush();
 expect(text(sessionRoot)).toContain('Đường 30/4, Ninh Kiều');
 expect(text(sessionRoot)).toContain('Đã đến chỗ khách');
 expect(button(sessionRoot,'Xác nhận đã gặp nhau')).toBeUndefined();
 await button(sessionRoot,'Xem vị trí trên bản đồ').props.onClick();
 expect(focus).toHaveBeenCalledWith(state.requests[0].pickup);
 sessionApp.unmount();
 app.unmount();
});
it('locks owner status select during an active two-sided connection but keeps food status editable',async()=>{
 const twoSided={id:'rescue-1',ownerId:'customer',name:'Cứu hộ 24h',categorySlug:'sua-chua-cuu-ho',approvalStatus:'APPROVED',operatingStatus:'BUSY',isActive:true};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?twoSided:{services:[{id:twoSided.id,ownerId:'customer',enabled:true,capacity:1,capacityCeiling:1,occupied:['req-1'],activeBookings:1}]}));
 const root=node('root');const app=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:twoSided as any})});
 app.mount(root);await flush();
 expect(all(root).find(n=>n.type==='select'&&n.props['aria-label']==='Trạng thái phục vụ')?.props.disabled).toBe(true);
 expect(text(root)).toContain('Đang bận do có kết nối hoạt động');
 app.unmount();

 const food={id:'food-1',ownerId:'customer',name:'Quán cơm',categorySlug:'an-uong',approvalStatus:'APPROVED',operatingStatus:'BUSY',isActive:true};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?food:{services:[]}));
 const foodRoot=node('root');const foodApp=renderer.createApp({setup:()=>()=>h(OwnerServiceControls,{service:food as any})});
 foodApp.mount(foodRoot);await flush();
 expect(all(foodRoot).find(n=>n.type==='select'&&n.props['aria-label']==='Trạng thái phục vụ')?.props.disabled).toBe(false);
 foodApp.unmount();
});

function mountNavigationHud219(overrides:Record<string,any>={}){
 const root=node('root'),events:any[]=[];
 const session=reactive({isActive:true,isLoading:false,vehicle:'bike',durationText:'1 giờ 12 phút',distanceText:'38,4 km',distanceMeters:38400,isNearApproach:false,errorMessage:null,service:{id:'navigation-service',name:'Dịch vụ hỗ trợ tại chỗ',categorySlug:'sua-chua-cuu-ho',locationType:'fixed',address:'Địa chỉ đích đến'},...overrides});
 const app=renderer.createApp({setup:()=>()=>h(NavigationHudBar,{session:session as any,onStop:()=>events.push(['stop']),onSwitchVehicle:(vehicle:string)=>events.push(['vehicle',vehicle]),onNavigateExternal:(service:any)=>events.push(['external',service.id])})});app.mount(root);
 return {root,app,session,events};
}
it('navigation dock keeps the full multi-unit duration, destination and distance readable',async()=>{
 const m=mountNavigationHud219();await flush();expect(text(m.root)).toContain('1 giờ 12 phút');expect(text(m.root)).toContain('38,4 km');expect(text(m.root)).toContain('Địa chỉ đích đến');
 const panel=all(m.root).find(n=>n.props['aria-label']==='Bảng điều hướng hành trình')!;expect(panel.children.filter(n=>['header','div','footer'].includes(n.type)).map(n=>n.type)).toEqual(['header','div','footer']);m.app.unmount();
});
it('navigation dock exposes selected vehicle and emits only a different enabled choice',async()=>{
 const m=mountNavigationHud219();await flush();expect(button(m.root,'Xe máy').props['aria-pressed']).toBe(true);expect(button(m.root,'Ô tô').props['aria-pressed']).toBe(false);
 button(m.root,'Xe máy').props.onClick();button(m.root,'Ô tô').props.onClick();expect(m.events).toEqual([['vehicle','car']]);m.app.unmount();
});
it('loading navigation keeps stop and external navigation usable without exposing stale estimates',async()=>{
 const m=mountNavigationHud219({isLoading:true});await flush();expect(text(m.root)).toContain('Đang tính đường đi');expect(text(m.root)).not.toContain('38,4 km');expect(button(m.root,'Ô tô').props.disabled).toBe(true);
 button(m.root,'Ô tô').props.onClick();button(m.root,'Dừng').props.onClick();button(m.root,'Bản đồ ngoài').props.onClick();expect(m.events).toEqual([['stop'],['external','navigation-service']]);m.app.unmount();
});
it('navigation errors replace stale estimates and preserve the stop control',async()=>{
 const m=mountNavigationHud219({errorMessage:'Chưa tải được đường đi.'});await flush();expect(text(m.root)).toContain('Chưa tải được đường đi.');expect(text(m.root)).not.toContain('38,4 km');expect(all(m.root).some(n=>n.props.role==='alert')).toBe(true);expect(button(m.root,'Dừng')).toBeDefined();m.app.unmount();
});
it('near-arrival navigation does not claim an outdated route distance is below 100 metres',async()=>{
 const m=mountNavigationHud219({isNearApproach:true,distanceMeters:1200});await flush();expect(text(m.root)).toContain('Bạn đang ở gần điểm đến');expect(text(m.root)).not.toContain('Còn 1200 m');
 m.session.distanceMeters=84.6;await flush();expect(text(m.root)).toContain('Còn 85 m đến điểm đến');m.app.unmount();
});
it('inactive navigation renders no dock',async()=>{
 const m=mountNavigationHud219({isActive:false});await flush();expect(all(m.root).some(n=>n.props['aria-label']==='Bảng điều hướng hành trình')).toBe(false);m.app.unmount();
});
it('shows cancellation actor, stage and fallback/explicit reasons clearly in request history cards',async()=>{
 const base:any=snapshot('CANCELLED');
 const state={
  ...base,
  requests:[
   {
    ...base.requests[0],
    id:'req-before',
    serviceId:null,
    status:'CANCELLED',
    cancelledBy:'customer',
    cancelledAfterMatching:false,
    cancellationReason:'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)',
    updatedAt:Date.now()-5000,
   },
   {
    ...base.requests[0],
    id:'req-after',
    serviceId:'service',
    status:'CANCELLED',
    cancelledBy:'driver',
    cancelledAfterMatching:true,
    cancellationReason:'Xe gặp sự cố lốp',
    updatedAt:Date.now()-2000,
   },
  ],
  cancellations:[
   {requestId:'req-before',actorId:'customer',afterMatching:false,reason:'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)',at:Date.now()-5000},
   {requestId:'req-after',actorId:'provider',afterMatching:true,reason:'Xe gặp sự cố lốp',at:Date.now()-2000},
  ],
 };
 mocks.get.mockResolvedValue(state);
 const {root,app,panel}=mount();
 await flush();
 panel.value.openHub('history');
 await flush();
 const output=text(root);
 expect(output).toContain('Bạn (Khách hàng)');
 expect(output).toContain('Hủy trước khi kết nối');
 expect(output).toContain('Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)');
 expect(output).toContain('Hủy sau khi đã kết nối');
 expect(output).toContain('Xe gặp sự cố lốp');
 app.unmount();
});
it('expands compact route stops on toggle and emits select-stop with waypointIndex',async()=>{
 const {default:RouteStopDetails}=await import('./connection/RouteStopDetails.vue');
 const selected:number[]=[];
 const root=node('root');
 const app=renderer.createApp({
  setup:()=>()=>h(RouteStopDetails,{
   route:{waypoints:[[105.78,10.03],[105.79,10.04]],stops:[{waypointIndex:0,label:'Trạm A'},{waypointIndex:1,label:'Trạm B'}]},
   onSelectStop:(idx:number)=>selected.push(idx),
  }),
 });
 app.mount(root);
 await flush();
 const toggle=all(root).find(n=>n.type==='button'&&n.props.class==='stop-toggle')!;
 expect(toggle.props['aria-expanded']).toBe(false);
 expect(text(toggle)).toContain('Xem danh sách');
 toggle.props.onClick();
 await flush();
 expect(toggle.props['aria-expanded']).toBe(true);
 expect(text(toggle)).toContain('Thu gọn');
 const itemBtns=all(root).filter(n=>n.type==='button'&&n.props.class==='stop-item-btn');
 expect(itemBtns).toHaveLength(2);
 itemBtns[1]!.props.onClick();
 expect(selected).toEqual([1]);
 app.unmount();
});
it('creates independent converging legs for stop navigation and keeps destination fixed when bus moves',async()=>{
 const {navigationService}=await import('@/services/navigation.service');
 mocks.directions.mockReset();
 mocks.directions
  .mockResolvedValueOnce({coordinates:[[105.77,10.03],[105.78,10.035]],distanceMeters:2400,durationSeconds:420,distanceText:'2,4 km',durationText:'7 phút',vehicle:'bike'})
  .mockResolvedValueOnce({coordinates:[[105.79,10.04],[105.78,10.035]],distanceMeters:1800,durationSeconds:300,distanceText:'1,8 km',durationText:'5 phút',vehicle:'car'})
  .mockResolvedValueOnce({coordinates:[[105.795,10.042],[105.78,10.035]],distanceMeters:2100,durationSeconds:360,distanceText:'2,1 km',durationText:'6 phút',vehicle:'car'});
 const stopSvc:any={
  id:'bus-14',name:'Xe buýt 14 - Trạm 5',address:'Đường 3/2',latitude:10.035,longitude:105.78,
  operatingStatus:'available',approvalStatus:'approved',categoryId:'transport',categorySlug:'transport',
  navigationStop:{waypointIndex:4,label:'Trạm 5',number:'5',color:'#0f766e',latitude:10.035,longitude:105.78,vehicleId:'bus-14',vehicleName:'Xe buýt 14',vehicleLatitude:10.04,vehicleLongitude:105.79,vehicleType:'car'},
 };
 const ok=await navigationService.startNavigation(stopSvc,[105.77,10.03],'bike');
 expect(ok).toBe(true);
 expect(mocks.directions).toHaveBeenNthCalledWith(1,[105.77,10.03],[105.78,10.035],'bike');
 expect(mocks.directions).toHaveBeenNthCalledWith(2,[105.79,10.04],[105.78,10.035],'car');
 expect(navigationService.session.value.legs?.map(l=>l.label)).toEqual(['Bạn → Trạm 5','Xe buýt 14 → Trạm 5']);
 expect(navigationService.session.value.vehicleLeg).toMatchObject({distanceText:'1,8 km',durationText:'5 phút'});
 await vi.advanceTimersByTimeAsync(6500);
 await navigationService.handleServiceMoved('bus-14',[105.795,10.042]);
 expect(navigationService.session.value.destinationCoords).toEqual([105.78,10.035]);
 expect(navigationService.session.value.vehicleLeg?.originCoords).toEqual([105.795,10.042]);
 navigationService.stopNavigation();
});
it('navigation dock renders distance and ETA for both user and vehicle legs when present',async()=>{
 const m=mountNavigationHud219({
  legs:[
   {id:'user-to-dest',role:'customer',label:'Bạn → Trạm 5',originLabel:'Bạn',destinationLabel:'Trạm 5',originCoords:[105.77,10.03],destinationCoords:[105.78,10.035],vehicle:'bike',coordinates:[[105.77,10.03],[105.78,10.035]],distanceMeters:38400,durationSeconds:4320,distanceText:'38,4 km',durationText:'1 giờ 12 phút'},
   {id:'vehicle-to-stop',role:'driver',label:'Xe buýt 14 → Trạm 5',originLabel:'Xe buýt 14',destinationLabel:'Trạm 5',originCoords:[105.79,10.04],destinationCoords:[105.78,10.035],vehicle:'car',coordinates:[[105.79,10.04],[105.78,10.035]],distanceMeters:1800,durationSeconds:300,distanceText:'1,8 km',durationText:'5 phút'},
  ],
  vehicleLeg:{id:'vehicle-to-stop',role:'driver',label:'Xe buýt 14 → Trạm 5',originLabel:'Xe buýt 14',destinationLabel:'Trạm 5',originCoords:[105.79,10.04],destinationCoords:[105.78,10.035],vehicle:'car',coordinates:[[105.79,10.04],[105.78,10.035]],distanceMeters:1800,durationSeconds:300,distanceText:'1,8 km',durationText:'5 phút'},
 });
 await flush();
 const output=text(m.root);
 expect(output).toContain('Bạn → Trạm 5');
 expect(output).toContain('Xe buýt 14 → Trạm 5');
 expect(output).toContain('1 giờ 12 phút');
 expect(output).toContain('38,4 km');
 expect(output).toContain('5 phút');
 expect(output).toContain('1,8 km');
 m.app.unmount();
});
it('emits all converging and trip legs for a pending direct request when pickup differs from user location',async()=>{
 const state:any=snapshot('PENDING_ACCEPTANCE');
 state.requests[0]={
  ...state.requests[0],
  pickup:{lat:10.04,lng:105.76},
  destination:{lat:10.05,lng:105.77},
 };
 state.services[0]={...state.services[0],latitude:10.035,longitude:105.755};
 mocks.get.mockImplementation((path:string)=>Promise.resolve(path.startsWith('/services/')?state.services[0]:state));
 mocks.directions.mockImplementation((from:any,to:any)=>{
  if(Math.abs(from[0]-105.755)<0.001)return Promise.resolve({coordinates:[from,to],distanceMeters:3950,durationSeconds:420,distanceText:'3,95 km',durationText:'7 phút'});
  if(Math.abs(from[0]-105.768795)<0.001)return Promise.resolve({coordinates:[from,to],distanceMeters:1600,durationSeconds:240,distanceText:'1,6 km',durationText:'4 phút'});
  return Promise.resolve({coordinates:[from,to],distanceMeters:2200,durationSeconds:300,distanceText:'2,2 km',durationText:'5 phút'});
 });
 const {app,events}=mount({embedded:true,currentLocation:{lat:10.030595,lng:105.768795},serviceLocations:[state.services[0]]});
 await flush();await flush();await flush();
 const emitted=events.filter(([name])=>name==='preview').at(-1)?.[1] || [];
 expect(emitted.map((leg:any)=>leg.role).sort()).toEqual(['customer','driver','trip']);
 expect(emitted.find((leg:any)=>leg.role==='customer')).toMatchObject({label:'Bạn đến điểm đón',distanceText:'1,6 km',durationText:'4 phút'});
 expect(emitted.find((leg:any)=>leg.role==='driver')).toMatchObject({label:'Tài xế đến điểm đón',distanceText:'3,95 km',durationText:'7 phút'});
 expect(emitted.find((leg:any)=>leg.role==='trip')).toMatchObject({label:'Chuyến đi dự kiến',distanceText:'2,2 km',durationText:'5 phút'});
 app.unmount();
});
it('coalesces overlapping refresh calls so initial categories populate and rejects stale responses after connections:changed',async()=>{
 let resolveFirst!:(value:any)=>void;
 const base=snapshot();
 const cats=[{id:'travel',name:'Di chuyển',slug:'di-chuyen'}];
 mocks.get.mockImplementationOnce(()=>new Promise(r=>{resolveFirst=r;}));
 const {root,app,panel}=mount({embedded:true});
 panel.value.openHub('new');
 await flush();
 expect(mocks.get).toHaveBeenCalledTimes(1);
 resolveFirst({...base,requestCategories:cats,requests:[]});
 await flush();
 expect(text(root)).toContain('Di chuyển');
 let resolvePre!:(value:any)=>void;
 mocks.get.mockImplementationOnce(()=>new Promise(r=>{resolvePre=r;}))
  .mockImplementationOnce(()=>Promise.resolve({...base,requestCategories:cats,serverTime:base.serverTime+200,requests:[{...base.requests[0],requirement:'Yêu cầu mới sau socket'}]}));
 panel.value.openHub('new');
 await flush();
 await mocks.handlers['connections:changed']();
 await flush();
 resolvePre({...base,requestCategories:cats,serverTime:base.serverTime+100,requests:[]});
 await flush();
 panel.value.openHub('current');
 await flush();
 expect(text(root)).toContain('Yêu cầu mới sau socket');
 app.unmount();
});
it('keeps PublicRequestSession confirmation dialog and cancel draft open across session snapshot refreshes',async()=>{
 const root=node('root'),confirm=vi.fn();
 const session=ref<any>({request:{id:'req-1',status:'ACCEPTED',progress:'ARRIVED',customerId:'cust-1',categoryId:'ride'},actorId:'cust-1',category:{slug:'di-chuyen'},booking:{},service:{name:'Xe thử'},serverTime:1000,online:true,busy:false});
 const app=renderer.createApp({setup:()=>()=>h(PublicRequestSession,{session:session.value,onConfirm:confirm})});
 app.mount(root);await flush();
 await button(root,'Xác nhận đã gặp nhau').props.onClick();await flush();
 const accept=()=>all(root).find(n=>n.type==='button'&&text(n).trim()==='Xác nhận');
 expect(accept()).toBeDefined();
 session.value={...session.value,serverTime:4000,address:'Đường 30 Tháng 4',routePreview:{durationText:'3 phút',distanceText:'1.13 km'}};
 await flush();
 expect(accept()).toBeDefined();
 await accept()!.props.onClick();await flush();
 expect(confirm).toHaveBeenCalledTimes(1);
 await button(root,'Hủy kết nối').props.onClick();await flush();
 const ta=all(root).find(n=>n.type==='textarea')!;
 ta.props['onUpdate:modelValue']('Khách bận đột xuất');await flush();
 session.value={...session.value,serverTime:7000};
 await flush();
 expect(all(root).find(n=>n.type==='textarea')?.value).toBe('Khách bận đột xuất');
 session.value={...session.value,request:{...session.value.request,status:'COMPLETED'}};
 await flush();
 expect(all(root).find(n=>n.type==='textarea')).toBeUndefined();
 app.unmount();
});

it('highlights milestone progress notice prominently without client-side confirmation blocking and displays server errors in footer',async()=>{
 const root=node('root'),confirm=vi.fn(),progress=vi.fn();
 const pickup={lat:10.0299,lng:105.7706};
 const far={lat:10.045,lng:105.785};
 const session=ref<any>({
  request:{id:'req-prox',status:'ACCEPTED',customerId:'cust-1',requestKind:'ASSISTANCE',pickup},
  actorId:'cust-1',
  category:{slug:'sua-chua-cuu-ho'},
  booking:{},
  service:{name:'Cứu hộ 24h',point:far},
  positions:{},
  online:true,
  busy:false,
 });
 const app=renderer.createApp({setup:()=>()=>h(PublicRequestSession,{session:session.value,onConfirm:confirm,onProgress:progress})});
 app.mount(root);await flush();
 // Customer must wait for ARRIVED before meeting confirmation appears
 expect(button(root,'Xác nhận đã gặp nhau')).toBeUndefined();
 expect(text(root)).toContain('Đang chờ người hỗ trợ xác nhận đã đến chỗ khách.');

 // Once ARRIVED + peer confirmed, milestones show prominently and confirm appears
 session.value={
  ...session.value,
  request:{...session.value.request,progress:'ARRIVED'},
  booking:{providerConfirmedAt:1000},
 };
 await flush();
 const milestones=all(root).filter(n=>String(n.props.class||'').includes('public-session-milestone'));
 expect(milestones).toHaveLength(2);
 expect(text(milestones[0])).toContain('Người hỗ trợ đã xác nhận đến chỗ khách.');
 expect(text(milestones[1])).toContain('Dịch vụ đã xác nhận gặp nhau.');
 expect(text(root)).not.toContain('phạm vi 100 m');
 expect(button(root,'Xác nhận đã gặp nhau').props.disabled).toBe(false);
 session.value={...session.value,error:'Hệ thống xác nhận vị trí hiện tại của bạn không hợp lệ để hoàn thành thao tác này.'};
 await flush();
 const errorBox=all(root).find(n=>String(n.props.class||'').includes('public-session-error'));
 expect(errorBox).toBeDefined();
 expect(errorBox!.props.role).toBe('alert');
 expect(text(errorBox!)).toContain('Hệ thống xác nhận vị trí hiện tại của bạn không hợp lệ');
 app.unmount();
});

it('emits map-focus with the connected serviceId when viewing a connection detail and emits null when closed', async () => {
 const activeSnapshot = snapshot('ACCEPTED');
 mocks.get.mockResolvedValue(activeSnapshot);
 const { app, panel, events } = mount({ embedded: true }, false);
 await flush();
 expect(events.filter(([name]) => name === 'mapFocus').at(-1)).toEqual(['mapFocus', null]);

 await panel.value.openHubRequest('request');
 await flush();
 expect(events.filter(([name]) => name === 'mapFocus').at(-1)?.[1]).toMatchObject({
  active: true,
  serviceIds: ['service'],
 });

 panel.value.closePanel();
 await flush();
 expect(events.filter(([name]) => name === 'mapFocus').at(-1)).toEqual(['mapFocus', null]);
 app.unmount();
});
