import {describe,it,expect,vi,afterEach,beforeEach} from 'vitest'
import {createRenderer,h,nextTick,ref} from 'vue'
const mock=vi.hoisted(()=>({statusChanged:vi.fn(),serviceMoved:vi.fn(),getService:vi.fn(),unavailable:vi.fn(),pickPoint:vi.fn(),routeSummary:vi.fn(),positions:vi.fn(),points:vi.fn(),publicRequests:vi.fn(),routes:vi.fn(),courierGps:vi.fn(),mapFocus:vi.fn(),directions:vi.fn(),ended:vi.fn(),report:vi.fn(),command:vi.fn(),mine:vi.fn(),services:vi.fn(),discovery:vi.fn(),detail:vi.fn(),saveLocation:vi.fn(),actor:'customer'}))
vi.mock('../../store/auth',()=>({useAuthStore:()=>({isAuthenticated:true,user:{id:mock.actor}})}))
vi.mock('../../services/local-connections',()=>({localConnections:mock}))
vi.mock('../../services/account-location.service',()=>({accountLocation:{save:mock.saveLocation}}))
vi.mock('../../utils/live-address',()=>({reverseMapAddress:async()=> 'Địa chỉ đã chọn'}))
vi.mock('../../services/service.service',()=>({serviceApiService:{getServiceById:mock.getService,placeAutocomplete:async()=>[],placeDetail:async()=>null,forwardGeocode:async()=>null}}))
vi.mock('../../services/tracking.socket',()=>({trackingSocketService:{onStatusChanged:mock.statusChanged,onServiceMoved:mock.serviceMoved}}))
vi.mock('../../services/map.service',()=>({mapService:{getDirections:mock.directions}}))
import Panel from './MapDeliveryPanel.vue'
import { ApiError } from '../../services/api'
type Node={type:string;text:string;props:Record<string,any>;children:Node[];parent?:Node;[key:string]:any}
const node=(type:string,text=''):Node=>({type,text,props:{},children:[],addEventListener(){},removeEventListener(){},getRootNode(){return {activeElement:null}},tagName:type.toUpperCase(),get options(){return this.children.filter(c=>c.type==='option')}})
const renderer=createRenderer<Node,Node>({createElement:node,createText:t=>node('text',t),createComment:t=>node('comment',t),setText:(n,t)=>{n.text=t},setElementText:(n,t)=>{n.text=t;n.children=[]},patchProp:(n,k,_p,v)=>{n.props[k]=v},insert:(n,p,a)=>{if(n.parent)n.parent.children.splice(n.parent.children.indexOf(n),1);n.parent=p;const i=a?p.children.indexOf(a):-1;if(i<0)p.children.push(n);else p.children.splice(i,0,n)},remove:n=>{if(n.parent)n.parent.children.splice(n.parent.children.indexOf(n),1)},parentNode:n=>n.parent!,nextSibling:n=>n.parent?.children[n.parent.children.indexOf(n)+1]||null})
const all=(n:Node):Node[]=>[n,...n.children.flatMap(all)]
const text=(n:Node):string=>n.text+n.children.map(text).join('')
const flush=async()=>{for(let i=0;i<8;i++)await nextTick()}
beforeEach(()=>{mock.actor='customer';mock.getService.mockResolvedValue({id:'ship',name:'Shipper',online:true,isActive:true,operatingStatus:'AVAILABLE'});mock.positions.mockResolvedValue({positions:[]});mock.saveLocation.mockImplementation(async point=>({...point,source:'gps'}));vi.stubGlobal('Document',class {});vi.stubGlobal('ShadowRoot',class {});vi.stubGlobal('document',{hidden:false})})
let app:ReturnType<typeof renderer.createApp>|undefined
function mount(currentLocation?:{lat:number;lng:number},serviceLocations=ref<Array<{id:string;latitude:number;longitude:number}>>([])){mock.mine.mockResolvedValue({sessions:[]});mock.services.mockResolvedValue({services:[{id:'ship',name:'Shipper',ownerId:'provider',enabledModules:['delivery']}]});mock.discovery.mockResolvedValue({sessions:[]});const root=node('root');let instance:any;app=renderer.createApp({render:()=>h(Panel,{onPublicRequests:mock.publicRequests,onDraftUnavailable:mock.unavailable,onPickPoint:mock.pickPoint,onRouteSummary:mock.routeSummary,onEnded:mock.ended,onPoints:mock.points,onRoutes:mock.routes,onCourierGps:mock.courierGps,onMapFocus:mock.mapFocus,currentLocation,serviceLocations:serviceLocations.value,directService:'ship',ref:(v:any)=>{instance=v}})});app.mount(root);return{root,get instance(){return instance}}}
afterEach(()=>{app?.unmount();vi.useRealTimers();vi.clearAllMocks();vi.unstubAllGlobals()})
describe('map delivery points and submit',()=>{
 it('keeps the direct courier at the approach origin while editing delivery points and steps',async()=>{
  vi.useFakeTimers();
  const locations=ref([{id:'ship',latitude:10.01,longitude:105.01}]);
  const m=mount(undefined,locations);await flush();m.instance.start('ship');await flush();
  const servicePoint=()=>mock.points.mock.lastCall?.[0].find((point:{id:string})=>point.id==='delivery-service');
  expect(servicePoint()).toMatchObject({name:'Shipper',latitude:10.01,longitude:105.01});
  const choose=(index:number,point:{lat:number;lng:number})=>{
   all(m.root).filter(n=>n.type==='button'&&text(n).includes('Chọn trên map'))[index]!.props.onClick();
   m.instance.pickPoint(point);
  };
  mock.directions.mockImplementation(async(a:number[],b:number[])=>({coordinates:[a,b],distanceMeters:1800,durationSeconds:480}));
  choose(0,{lat:10.02,lng:105.02});await flush();choose(1,{lat:10.03,lng:105.03});await flush();
  await vi.advanceTimersByTimeAsync(650);await flush();
  expect(mock.routes.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({role:'approach',coordinates:[[105.01,10.01],[105.02,10.02]]}));
  expect(servicePoint()).toMatchObject({latitude:10.01,longitude:105.01});
  locations.value=[{id:'ship',latitude:10.015,longitude:105.015}];await flush();
  expect(servicePoint()).toMatchObject({latitude:10.015,longitude:105.015});
  await vi.advanceTimersByTimeAsync(650);await flush();
  expect(mock.routes.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({role:'approach',coordinates:[[105.015,10.015],[105.02,10.02]]}));
  await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
  all(m.root).find(n=>n.type==='input')!.props['onUpdate:modelValue']('Tài liệu');
  await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
  expect(servicePoint()).toMatchObject({latitude:10.015,longitude:105.015});
  expect(mock.command).not.toHaveBeenCalled();
  m.instance.close();await flush();expect(mock.points.mock.lastCall?.[0]).toEqual([]);
 })
 it('falls back to shared courier coordinates when the nearby point is invalid',async()=>{
  const m=mount(undefined,ref([{id:'ship',latitude:NaN,longitude:105}]));await flush();
  mock.services.mockResolvedValue({services:[{id:'ship',name:'Shipper',ownerId:'provider',enabledModules:['delivery'],latitude:10.01,longitude:105.01}]});
  m.instance.start('ship');await flush();
  expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-service',latitude:10.01,longitude:105.01}));
 })
 it('prefills a route delivery with the user at the receiving end',async()=>{const m=mount({lat:10.5,lng:105.5});await flush();m.instance.startFromRoute({lat:10,lng:105},{lat:11,lng:106});await flush();expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-pickup',latitude:11,longitude:106}));expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-dropoff',latitude:10.5,longitude:105.5}));expect(all(m.root).filter(n=>n.type==='input').map(n=>n.value)).toEqual(['Địa chỉ đã chọn','Địa chỉ đã chọn']);expect(mock.command).not.toHaveBeenCalled()})
 it('keeps selected route endpoints when current location is unavailable',async()=>{const m=mount();await flush();m.instance.startFromRoute({lat:10,lng:105},{lat:11,lng:106});await flush();expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-pickup',latitude:11,longitude:106}));expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-dropoff',latitude:10,longitude:105}));expect(mock.command).not.toHaveBeenCalled()})
 it('normalizes map click events and sends one collection with two independent points',async()=>{
 const m=mount();await flush();m.instance.start('ship');await flush();
 let buttons=all(m.root).filter(n=>n.type==='button'&&text(n).includes('Chọn trên map'));buttons[0]!.props.onClick();m.instance.pickPoint({lat:10,lng:105,originalEvent:{secret:'DOM event'}});await flush();buttons=all(m.root).filter(n=>n.type==='button'&&text(n).includes('Chọn trên map'));buttons[1]!.props.onClick();m.instance.pickPoint({lat:11,lng:106,originalEvent:{}});await flush();
 await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
 const fields=all(m.root);fields.find(n=>n.type==='input')!.props['onUpdate:modelValue']('Túi tài liệu');fields.find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Thỏa thuận khi nhận');
 mock.command.mockResolvedValue({id:'session',kind:'COLLECTION',status:'PENDING',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+60000).toISOString(),version:1,customerId:'customer',serviceId:'ship',details:{},offers:[]});mock.detail.mockResolvedValue({session:{id:'session',kind:'COLLECTION',status:'PENDING',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+60000).toISOString(),version:1,details:{},offers:[]}});
 await fields.find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
 expect(mock.command).toHaveBeenCalledWith(expect.objectContaining({type:'createCollection',pickup:{lat:10,lng:105},dropoff:{lat:11,lng:106},serviceId:'ship'}),expect.any(String));
 expect(mock.command.mock.calls[0]![0].pickup).not.toHaveProperty('originalEvent')
 })
 it('sends the chosen public duration and renders the full countdown',async()=>{
  const m=mount();await flush();
  m.instance.startFromRoute({lat:10,lng:105},{lat:11,lng:106});await flush();
  const submit=()=>all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});
  await submit();await flush();
  all(m.root).find(n=>n.type==='input')!.props['onUpdate:modelValue']('Tài liệu');
  all(m.root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Đã đóng gói');
  await submit();await flush();
  all(m.root).find(n=>n.type==='button'&&text(n)==='10 phút')!.props.onClick();await flush();
  const session={id:'public-duration',kind:'COLLECTION',status:'PENDING',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+600000).toISOString(),version:1,customerId:'customer',details:{},offers:[]};
  mock.command.mockResolvedValue(session);
  mock.detail.mockResolvedValue({session});
  await submit();await flush();
  expect(mock.command).toHaveBeenCalledWith(expect.objectContaining({type:'createCollection',durationSeconds:600}),expect.any(String));
  expect(mock.command.mock.calls[0]![0]).not.toHaveProperty('serviceId');
  expect(all(m.root).find(n=>n.type==='progress')?.props.max).toBe(600);
  expect(text(m.root)).toContain('10:00');
 })
 it('blocks submission until both points and goods are provided',async()=>{const m=mount();await flush();m.instance.start();await flush();await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});expect(mock.command).not.toHaveBeenCalled();expect(text(m.root)).toContain('Chọn đủ điểm lấy')})
 it('reuses the command identity when retrying an ambiguous create failure',async()=>{
  const m=mount();await flush();m.instance.start('ship');await flush();
  const points=all(m.root).filter(n=>n.type==='button'&&text(n).includes('Chọn trên map'));
  points[0]!.props.onClick();m.instance.pickPoint({lat:10,lng:105});await flush();
  all(m.root).filter(n=>n.type==='button'&&text(n).includes('Chọn trên map'))[1]!.props.onClick();m.instance.pickPoint({lat:11,lng:106});await flush();
  await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
  all(m.root).find(n=>n.type==='input')!.props['onUpdate:modelValue']('Tài liệu');all(m.root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Phí thỏa thuận');
  await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
  mock.command.mockRejectedValue(Error('Network lost'));
  const submit=()=>all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});
  await submit();await flush();
  mock.statusChanged.mock.lastCall![0]({serviceId:'ship',isActive:false});await flush();
  expect(mock.unavailable).not.toHaveBeenCalled();expect(all(m.root).some(n=>n.type==='form')).toBe(true);
  await submit();await flush();
  expect(mock.command).toHaveBeenCalledTimes(2);expect(mock.command.mock.calls[0]![1]).toBe(mock.command.mock.calls[1]![1]);
 })

 for(const actor of ['customer','provider'])it(`shows a countdown and only role-appropriate pending actions for ${actor}`,async()=>{
  vi.useFakeTimers();const start=Date.now();vi.setSystemTime(start);mock.actor=actor;
  const m=mount();await flush();
  const session={id:'pending',kind:'COLLECTION',status:'PENDING',createdAt:new Date(start).toISOString(),expiresAt:new Date(start+60000).toISOString(),version:1,customerId:'customer',providerId:'provider',serviceId:'ship',details:{summary:'Hai bó hoa',terms:'Giữ thẳng đứng'},offers:[]};
  mock.detail.mockResolvedValue({session});
  await m.instance.openHubRequest('pending');await flush();
  expect(text(m.root)).toContain('01:00');
  expect(all(m.root).find(n=>n.props.role==='timer')?.props['aria-label']).toBe('Thời gian phản hồi còn lại');
  await vi.advanceTimersByTimeAsync(46000);await flush();
  expect(text(m.root)).toContain('00:14');
  expect(all(m.root).find(n=>n.props.role==='timer')?.props.class).toContain('is-urgent');
  if(actor==='provider')expect(all(m.root).some(n=>n.type==='button'&&text(n)==='Hủy yêu cầu')).toBe(false);
  const cancel=all(m.root).find(n=>n.type==='button'&&text(n)===(actor==='provider'?'Từ chối':'Hủy yêu cầu'))!;
  expect(cancel.props.class).toContain('danger-action');cancel.props.onClick();await flush();
  expect(all(m.root).some(n=>n.type==='dialog')).toBe(true);
  const confirm=()=>all(m.root).find(n=>n.type==='button'&&text(n)===(actor==='provider'?'Xác nhận từ chối':'Xác nhận hủy'))!;
  if(actor==='provider'){
   expect(confirm().props.disabled).toBe(true);
   all(m.root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('  Không thể nhận hàng  ');await flush();
  }else expect(all(m.root).some(n=>n.type==='textarea')).toBe(false);
  expect(confirm().props.disabled).toBe(false);
  mock.command.mockResolvedValue({...session,status:'CANCELLED',version:2});
  await all(m.root).find(n=>n.type==='dialog')!.children.find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
  expect(mock.command).toHaveBeenCalledWith(expect.objectContaining({type:actor==='provider'?'reject':'cancel',sessionId:'pending',expectedVersion:1,...(actor==='provider'?{reason:'Không thể nhận hàng'}:{})}),expect.any(String));
  if(actor==='customer')expect(mock.command.mock.calls.at(-1)![0]).not.toHaveProperty('reason');
  expect(all(m.root).some(n=>n.type==='dialog')).toBe(false);
  expect(all(m.root).some(n=>n.props.role==='timer')).toBe(false);
  app?.unmount();app=undefined;vi.useRealTimers();
 })

 it('keeps a picked-up cancellation in a separate resolution dialog and allows backing out',async()=>{
  const m=mount();await flush();mock.detail.mockResolvedValue({session:{id:'in-transit',kind:'COLLECTION',status:'PICKED_UP',createdAt:new Date().toISOString(),version:3,customerId:'customer',providerId:'provider',serviceId:'ship',details:{summary:'Hoa sinh nhật'},offers:[]}});
  await m.instance.openHubRequest('in-transit');await flush();
  all(m.root).find(n=>n.type==='button'&&text(n)==='Hủy yêu cầu')!.props.onClick();await flush();
  expect(text(m.root)).toContain('Hàng đã được lấy. Yêu cầu sẽ chuyển sang cần xử lý');
  all(m.root).find(n=>n.type==='button'&&text(n)==='Quay lại')!.props.onClick();await flush();
  expect(all(m.root).some(n=>n.type==='dialog')).toBe(false);expect(mock.command).not.toHaveBeenCalled();
 })

})


describe('connection-only transport workspace',()=>{
 for(const actor of ['customer','provider'])it(`shows the right footer actions and a separate chat for ${actor}`,async()=>{
  mock.actor=actor;const m=mount();await flush();
  const session={id:'connection',kind:'COLLECTION',status:'ACCEPTED',createdAt:new Date().toISOString(),version:2,customerId:'customer',providerId:'provider',serviceId:'ship',details:{workflow:'CONNECTION_ONLY',providerBusy:true,summary:'Trái cây'},acceptedTerms:'Phí 20.000đ, nhận tại cổng',offers:[]};
  mock.detail.mockResolvedValue({session,events:[{type:'message',actorId:'customer',data:{text:'Xin báo khi tới'}}]});
  await m.instance.openHubRequest(session.id);await flush();
  expect(text(m.root)).toContain('Đã kết nối');
  const footer=all(m.root).find(n=>n.props['aria-label']==='Thao tác giao hàng')!;
  expect(text(footer)).toContain(actor==='provider'?'Đã lấy hàng':'Chờ shipper lấy hàng');
  expect(text(footer)).toContain('Mở kênh chat');
  expect(text(m.root)).not.toContain('Ngừng nhận yêu cầu mới.');
  all(m.root).find(n=>n.type==='button'&&text(n).toLowerCase().includes('mở kênh chat'))!.props.onClick();await flush();
  expect(text(m.root)).toContain('Xin báo khi tới');expect(all(m.root).some(n=>n.props['aria-label']==='Cửa sổ nhắn tin')).toBe(true);
  for(const label of ['Đã lấy hàng','Đã giao đến điểm nhận','Xác nhận đã nhận hàng','Hủy yêu cầu'])expect(all(m.root).some(n=>n.type==='button'&&text(n)===label)).toBe(false);
  all(m.root).find(n=>n.type==='button'&&text(n).includes('Quay lại kết nối'))!.props.onClick();await flush();
  expect(text(m.root)).toContain('Phí 20.000đ');expect(text(m.root)).not.toContain('Xin báo khi tới');
  const end=all(m.root).find(n=>n.type==='button'&&text(n)==='Kết thúc kết nối')!;end.props.onClick();await flush();
  expect(text(m.root)).toContain('Hai bên vẫn cần tự giải quyết');
  all(m.root).find(n=>n.type==='textarea'&&n.props.id==='delivery-reason')!.props['onUpdate:modelValue']('Đã trao đổi xong');await flush();
  mock.command.mockResolvedValue({...session,status:'COMPLETED',version:3});mock.detail.mockResolvedValue({session:{...session,status:'COMPLETED',version:3},events:[]});
  await all(m.root).find(n=>n.type==='dialog')!.children.find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();
  expect(mock.command).toHaveBeenCalledWith(expect.objectContaining({type:'endConnection',reason:'Đã trao đổi xong'}),expect.any(String));
  expect(text(m.root)).toContain('Kết nối đã kết thúc');
  expect(text(m.root)).not.toContain('Tôi đã sẵn sàng nhận yêu cầu mới');
 })
 it('requires an explicit review before selecting an offer',async()=>{
  const m=mount();await flush();const session={id:'public',kind:'COLLECTION',status:'PENDING',createdAt:new Date().toISOString(),version:2,customerId:'customer',details:{workflow:'CONNECTION_ONLY',pickupAddress:'Tiệm trái cây',dropoffAddress:'Nhà khách'},offers:[{id:'offer',providerId:'provider',serviceId:'ship',status:'PENDING',terms:'25.000đ, khoảng 5 phút'}]};
  mock.detail.mockResolvedValue({session,events:[]});await m.instance.openHubRequest(session.id);await flush();
  all(m.root).find(n=>n.type==='button'&&text(n)==='Xem và chấp nhận đề nghị')!.props.onClick();await flush();
  expect(mock.command).not.toHaveBeenCalled();expect(text(m.root)).toContain('Xác nhận kết nối dịch vụ');expect(text(m.root)).toContain('25.000đ, khoảng 5 phút');expect(text(m.root)).toContain('Nhà khách');
  mock.command.mockResolvedValue({...session,status:'ACCEPTED',version:3});
  all(m.root).find(n=>n.type==='button'&&text(n)==='Chấp nhận và kết nối')!.props.onClick();await flush();
  expect(mock.command).toHaveBeenCalledWith(expect.objectContaining({type:'selectOffer',offerId:'offer'}),expect.any(String));
 })
})


describe('connection records and reports',()=>{
 it('hides the closed conversation and preserves only connection facts',async()=>{
  const m=mount();await flush();mock.detail.mockResolvedValue({session:{id:'ended',kind:'COLLECTION',status:'COMPLETED',version:3,createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY',endReason:'Đã trao đổi'},offers:[]},events:[{type:'message',actorId:'provider',data:{text:'Thông tin đã thống nhất'}}]});
  await m.instance.openHubRequest('ended');await flush();expect(text(m.root)).not.toContain('Lịch sử trao đổi');expect(text(m.root)).not.toContain('Thông tin đã thống nhất');expect(text(m.root)).toContain('Chỉ Admin được xem lại lịch sử');expect(text(m.root)).toContain('Kết nối đã kết thúc');expect(all(m.root).some(n=>n.type==='textarea')).toBe(false);expect(all(m.root).some(n=>n.type==='button'&&text(n)==='Xác nhận đã nhận hàng')).toBe(false);
 })
 it('mounts standard ConnectionFeedback for delivered collection orders without altering connection state',async()=>{
  const m=mount();await flush();mock.detail.mockResolvedValue({session:{id:'connected',kind:'COLLECTION',status:'DELIVERED',version:2,createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY'},offers:[]},events:[]});
  await m.instance.openHubRequest('connected');await flush();
  expect(text(m.root)).toContain('Chờ khách xác nhận');
  expect(all(m.root).some(n=>n.type==='button'&&text(n)==='Báo cáo')).toBe(true);
  expect(mock.command).not.toHaveBeenCalled();
 })
})


it('leaves the draft unchanged on return and ignores map clicks after cancelling point selection',async()=>{
 const m=mount({lat:10,lng:105});await flush();m.instance.startFromRoute({lat:10,lng:105},{lat:11,lng:106});await flush();
 all(m.root).find(n=>n.type==='button'&&text(n).includes('Chọn trên map'))!.props.onClick();await flush();
 m.instance.cancelPointPick();m.instance.pickPoint({lat:12,lng:107});await flush();
 expect(text(m.root)).toContain('10.000000, 105.000000');expect(text(m.root)).not.toContain('12.000000, 107.000000');expect(mock.command).not.toHaveBeenCalled();
 all(m.root).find(n=>n.type==='button'&&text(n).includes('Chọn trên map'))!.props.onClick();m.instance.pickPoint({lat:12,lng:107});await flush();
 expect(text(m.root)).toContain('12.000000, 107.000000');
});


it('revokes the open channel and emits a sidebar reset when the other party ends it',async()=>{
 vi.useFakeTimers();const m=mount();await flush();const active={id:'remote-close',kind:'COLLECTION',status:'ACCEPTED',version:2,createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY'},offers:[]};
 mock.detail.mockResolvedValue({session:active,events:[{type:'message',actorId:'provider',data:{text:'PRIVATE active text'}}]});await m.instance.openHubRequest(active.id,'chat');await flush();expect(text(m.root)).toContain('PRIVATE active text');
 const ended={...active,status:'COMPLETED',version:3};mock.mine.mockResolvedValue({sessions:[ended]});mock.detail.mockResolvedValue({session:ended,events:[{type:'message',data:{text:'PRIVATE active text'}}]});
 await vi.advanceTimersByTimeAsync(5000);await flush();expect(mock.ended).toHaveBeenCalledWith(active.id);expect(text(m.root)).not.toContain('PRIVATE active text');expect(all(m.root).some(n=>n.type==='textarea')).toBe(false);expect(text(m.root)).toContain('Chỉ Admin được xem lại lịch sử');
});


it('uses the chat composer and keeps unsent draft when returning to the connection',async()=>{
 const m=mount();await flush();const session={id:'compose',kind:'COLLECTION',status:'ACCEPTED',version:2,createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY'},offers:[]};
 mock.detail.mockResolvedValue({session,events:[]});await m.instance.openHubRequest(session.id,'chat');await flush();
 all(m.root).find(n=>n.type==='textarea')!.props.onInput({target:{value:'Bản nháp riêng'}});await flush();
 all(m.root).find(n=>n.type==='button'&&text(n).includes('Quay lại kết nối'))!.props.onClick();await flush();expect(all(m.root).some(n=>n.props['aria-label']==='Cửa sổ nhắn tin')).toBe(false);
 all(m.root).find(n=>n.type==='button'&&text(n).toLowerCase().includes('mở kênh chat'))!.props.onClick();await flush();expect(all(m.root).find(n=>n.type==='textarea')!.props.value).toBe('Bản nháp riêng');
 mock.command.mockResolvedValue({...session,version:3});mock.detail.mockResolvedValue({session:{...session,version:3},events:[{type:'message',actorId:'customer',data:{text:'Bản nháp riêng'}}]});
 await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();expect(mock.command).toHaveBeenCalledWith(expect.objectContaining({type:'message',text:'Bản nháp riêng'}),expect.any(String));expect(all(m.root).find(n=>n.type==='textarea')!.props.value).toBe('');
});


for(const actor of ['customer','provider'])it(`keeps configured price separate from notes after connection for ${actor}`,async()=>{
 vi.useFakeTimers();mock.actor=actor;const m=mount();await flush();
 mock.services.mockResolvedValue({services:[{id:'ship',name:'Shipper',ownerId:'provider',enabledModules:['delivery'],connectionDetails:{deliveryBasePrice:15000,deliveryBaseDistanceKm:4,deliveryExtraPricePerKm:3000}}]});
 await vi.advanceTimersByTimeAsync(5000);await flush();
 mock.directions.mockResolvedValue({distanceMeters:4000,durationSeconds:600,coordinates:[[105,10],[105.01,10.01]]});
 const session={id:'priced',kind:'COLLECTION',status:'ACCEPTED',version:2,serviceId:'ship',createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY',summary:'Trái cây',pickup:{lat:10,lng:105},dropoff:{lat:10.01,lng:105.01},terms:'Có phí gửi xe, xíu anh tip thêm'},acceptedTerms:'Có phí gửi xe, xíu anh tip thêm',offers:[]};
 mock.detail.mockResolvedValue({session,events:[]});await m.instance.openHubRequest(session.id);await flush();await vi.advanceTimersByTimeAsync(700);await flush();
 expect(text(m.root)).toContain('Giá tham khảo');expect(text(m.root)).toContain('15.000đ');expect(text(m.root)).toContain('4 km đầu');expect(text(m.root)).toContain('Ghi chú');expect(text(m.root)).toContain('Có phí gửi xe, xíu anh tip thêm');expect(text(m.root)).not.toContain('Điều kiện đã thống nhất');
})

it('allows editing and continuing a draft while the target is busy but explains why sending is blocked',async()=>{
 vi.useFakeTimers();const m=mount();await flush();mock.services.mockResolvedValue({services:[{id:'ship',name:'Shipper',ownerId:'provider',enabledModules:['delivery'],busy:true}]});await vi.advanceTimersByTimeAsync(5000);await flush();
 m.instance.start('ship');await flush();
 const points=()=>all(m.root).filter(n=>n.type==='button'&&text(n).includes('Chọn trên map'));
 points()[0]!.props.onClick();m.instance.pickPoint({lat:10,lng:105});await flush();points()[1]!.props.onClick();m.instance.pickPoint({lat:11,lng:106});await flush();
 const next=()=>all(m.root).find(n=>n.type==='button'&&text(n)==='Tiếp tục')!;
 expect(next().props.disabled).toBe(false);expect(text(m.root)).toContain('cần chờ kết nối đó kết thúc để gửi');
 await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();expect(text(m.root)).toContain('Hàng cần giao');
 all(m.root).find(n=>n.type==='input')!.props['onUpdate:modelValue']('Trái cây');all(m.root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Chờ tại cổng');await flush();
 await all(m.root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();expect(all(m.root).find(n=>n.type==='button'&&text(n)==='Gửi yêu cầu giao hàng')!.props.disabled).toBe(true);
});

it('renders only fresh provider locations from the authorized connection and clears them on close',async()=>{
 const m=mount();await flush();const session={id:'live',kind:'COLLECTION',status:'ACCEPTED',version:2,createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',serviceId:'ship',details:{workflow:'CONNECTION_ONLY'},offers:[]};
 mock.detail.mockResolvedValue({session,events:[]});mock.positions.mockResolvedValue({positions:[{actorId:'provider',lat:10.024970,lng:105.775196,updatedAt:new Date().toISOString()},{actorId:'outsider',lat:11,lng:106,updatedAt:new Date().toISOString()}]});await m.instance.openHubRequest('live');await flush();
 const markers=mock.points.mock.calls.at(-1)![0];expect(markers.find((p:any)=>p.id==='delivery-live-provider')).toMatchObject({latitude:10.024970,longitude:105.775196});expect(markers.some((p:any)=>p.id==='delivery-live-outsider')).toBe(false);
 m.instance.close();await flush();expect(mock.points.mock.calls.at(-1)![0]).toEqual([]);
});
it('discards a late private location response after closing the connection panel',async()=>{
 const m=mount();await flush();const session={id:'late-position',kind:'COLLECTION',status:'ACCEPTED',version:2,createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY'},offers:[]};let finish:any;
 mock.positions.mockReturnValue(new Promise(resolve=>finish=resolve));mock.detail.mockResolvedValue({session,events:[]});await m.instance.openHubRequest(session.id);await flush();m.instance.close();await flush();finish({positions:[{actorId:'provider',lat:10,lng:105,updatedAt:new Date().toISOString()}]});await flush();expect(mock.points.mock.calls.at(-1)![0]).toEqual([]);
});

for(const actor of ['customer','provider'])it(`uses the shared chat room for an in-progress legacy delivery for ${actor}`,async()=>{
 mock.actor=actor;
 const m=mount();await flush();
 const session={id:'legacy-chat',kind:'COLLECTION',status:'PICKED_UP',version:2,createdAt:new Date().toISOString(),customerId:'customer',providerId:'provider',serviceId:'ship',details:{summary:'Tài liệu'},offers:[]};
 mock.detail.mockResolvedValue({session,events:[{type:'message',actorId:'customer',data:{text:'Đã hẹn tại cổng'}}]});
 await m.instance.openHubRequest(session.id);await flush();
 all(m.root).find(n=>n.type==='button'&&text(n).includes('Mở kênh chat'))!.props.onClick();await flush();
 expect(all(m.root).some(n=>n.props['aria-label']==='Cửa sổ nhắn tin')).toBe(true);
 expect(text(m.root)).toContain('Đã hẹn tại cổng');
 expect(text(m.root)).not.toContain('Đã giao đến điểm nhận');
})

it.each([
 ['provider','PICKED_UP','Đã giao hàng','delivered','DELIVERED'],
 ['customer','DELIVERED','Xác nhận đã nhận hàng','confirmReceived','COMPLETED'],
])('submits the correct footer action for %s at %s',async(actor,status,label,commandType,nextStatus)=>{
 mock.actor=actor;
 const watchPosition = vi.fn();
 vi.stubGlobal('navigator',{geolocation:{watchPosition}});
 const m=mount();await flush();
 const session={id:'delivery-progress',kind:'COLLECTION',status,createdAt:new Date().toISOString(),version:3,customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY'},offers:[]};
 mock.detail.mockResolvedValue({session,events:[]});
 await m.instance.openHubRequest(session.id);await flush();
 const footer=all(m.root).find(n=>n.props['aria-label']===(actor==='customer'?'Xác nhận giao hàng':'Thao tác giao hàng'))!;
 const button=all(footer).find(n=>n.type==='button'&&text(n)===label)!;
 const next={...session,status:nextStatus,version:4};
 mock.command.mockResolvedValueOnce(next);
 mock.detail.mockResolvedValue({session:next,events:[]});
 await button.props.onClick();await flush();
 expect(mock.command).toHaveBeenCalledWith({type:commandType,sessionId:session.id,expectedVersion:3},expect.any(String));
 expect(watchPosition).not.toHaveBeenCalled();
 if(nextStatus==='COMPLETED')expect(all(m.root).some(n=>n.props['aria-label']==='Thao tác giao hàng')).toBe(false);
})

it('waits for an accurate browser position when the shared sample cannot verify pickup', async () => {
  mock.actor = 'provider';
  const timestamp = Date.now();
  const watchPosition = vi.fn((success: PositionCallback) => {
    for (const accuracy of [600, 20]) {
      success({coords: {latitude: 10, longitude: 105, accuracy}, timestamp} as GeolocationPosition);
    }
    return 4;
  });
  const clearWatch = vi.fn();
  vi.stubGlobal('navigator', {geolocation: {watchPosition, clearWatch}});
  const m = mount();
  const session = {id:'pickup',kind:'COLLECTION',status:'ACCEPTED',createdAt:new Date().toISOString(),version:3,customerId:'customer',providerId:'provider',details:{workflow:'CONNECTION_ONLY'},offers:[]};
  mock.detail.mockResolvedValue({session,events:[]});
  await m.instance.openHubRequest(session.id);
  await flush();
  const next = {...session,status:'PICKED_UP',version:4};
  mock.command.mockRejectedValueOnce(new ApiError(400, 'Cần vị trí GPS mới', {reason:'HANDOFF_POSITION'})).mockResolvedValueOnce(next);
  await all(m.root).find(n => n.type === 'button' && text(n) === 'Đã lấy hàng')!.props.onClick();
  await flush();
  expect(mock.command).toHaveBeenNthCalledWith(1, {type:'pickedUp',sessionId:'pickup',expectedVersion:3}, expect.any(String));
  expect(mock.command).toHaveBeenNthCalledWith(2, {type:'pickedUp',sessionId:'pickup',expectedVersion:3,location:{lat:10,lng:105,accuracy:20,capturedAt:timestamp}}, expect.any(String));
  expect(mock.saveLocation).toHaveBeenCalledWith({lat:10,lng:105,accuracy:20,capturedAt:timestamp});
  expect(clearWatch).toHaveBeenCalledWith(4);
});


it('shows offer locations only for couriers currently sharing them',async()=>{
 const m=mount(undefined,ref([{id:'ship',latitude:11,longitude:106},{id:'ship2',latitude:12,longitude:107}]));await flush();
 mock.services.mockResolvedValue({services:[
  {id:'ship',name:'Giao hộ A',ownerId:'provider',enabledModules:['delivery'],latitude:10.02,longitude:105.78},
  {id:'ship2',name:'Giao hộ B',ownerId:'provider2',enabledModules:['delivery']},
 ]});
 const session={id:'offer-locations',kind:'COLLECTION',status:'PENDING',createdAt:new Date().toISOString(),version:2,customerId:'customer',details:{workflow:'CONNECTION_ONLY',summary:'Tài liệu'},offers:[
  {id:'a',providerId:'provider',serviceId:'ship',status:'PENDING',terms:'Đón trong 5 phút'},
  {id:'b',providerId:'provider2',serviceId:'ship2',status:'PENDING',terms:'Có thể nhận'},
 ]};
 mock.detail.mockResolvedValue({session,events:[]});
 await m.instance.openHubRequest(session.id);await flush();
 expect(text(m.root)).toContain('Giao hộ A');
 expect(text(m.root)).toContain('Giao hộ B');
 expect(text(m.root)).toContain('Chưa có vị trí đang chia sẻ');
 expect(mock.points.mock.lastCall?.[0]).not.toContainEqual(expect.objectContaining({id:'delivery-service'}));
 const location=all(m.root).filter(n=>n.type==='button'&&text(n)==='Xem vị trí trên bản đồ');
 expect(location).toHaveLength(1);
 location[0]!.props.onClick();await flush();
 expect(mock.points.mock.calls.at(-1)![0]).toContainEqual(expect.objectContaining({id:'delivery-service',latitude:10.02,longitude:105.78}));
});

it('dims pickup and routes from the provider to dropoff after collection', async () => {
  vi.useFakeTimers()
  mock.actor = 'provider'
  const courier = {lat:10.005,lng:105.01}
  const m = mount()
  let onFix!: PositionCallback
  const clearWatch = vi.fn()
  vi.stubGlobal('navigator', {geolocation:{
    watchPosition: vi.fn((onPosition: PositionCallback) => { onFix = onPosition; return 12 }),
    clearWatch,
  }})
  await flush()
  const pickup = {lat:10,lng:105}
  const dropoff = {lat:10.03,lng:105.04}
  const service = {id:'ship',name:'Shipper',ownerId:'provider',enabledModules:['delivery'],latitude:9.99,longitude:105}
  const accepted = {id:'pickup-completion',kind:'COLLECTION',status:'ACCEPTED',createdAt:new Date().toISOString(),version:1,customerId:'customer',providerId:'provider',serviceId:'ship',details:{workflow:'CONNECTION_ONLY',pickup,dropoff},offers:[]}
  mock.services.mockResolvedValue({services:[service]})
  mock.detail.mockResolvedValue({session:accepted,events:[]})
  mock.directions.mockImplementation(async (from,to) => ({distanceMeters:1000,durationSeconds:300,coordinates:[from,to]}))
  await m.instance.openHubRequest(accepted.id)
  await flush()
  await vi.advanceTimersByTimeAsync(650)
  expect(mock.routes.mock.lastCall?.[0].map((route:{role:string}) => route.role)).toEqual(['approach','cargo'])
  expect(mock.points.mock.lastCall?.[0].find((point:{id:string}) => point.id === 'delivery-pickup')?.completedPickup).toBeUndefined()
  mock.directions.mockClear()

  const pickedUpAt = '2026-11-16T13:57:00.000Z'
  const picked = {...accepted,status:'PICKED_UP',version:2,details:{...accepted.details,pickedUpAt}}
  const roadStart = [courier.lng + .0001, courier.lat]
  const roadEnd = [dropoff.lng - .0001, dropoff.lat]
  mock.positions.mockResolvedValue({positions:[{actorId:'provider',...pickup,updatedAt:new Date().toISOString()}]})
  mock.command.mockResolvedValueOnce(picked)
  mock.detail.mockResolvedValue({session:picked,events:[]})
  await all(m.root).find(n => n.type === 'button' && text(n) === 'Đã lấy hàng')!.props.onClick()
  await flush()

  expect(mock.routes.mock.lastCall?.[0]).toEqual([])
  expect(mock.courierGps.mock.lastCall?.[0]).toEqual({fix:null,status:'last-known'})
  await vi.advanceTimersByTimeAsync(650)
  expect(mock.directions).not.toHaveBeenCalled()
  all(m.root).find(n => n.type === 'button' && text(n) === 'Bật GPS')!.props.onClick()
  await flush()
  const publish = (point:{lat:number;lng:number}, timestamp=Date.now(), accuracy=12) => {
    onFix({coords:{latitude:point.lat,longitude:point.lng,accuracy},timestamp} as GeolocationPosition)
  }
  publish(pickup, Date.now() - 45_000)
  const approximate = {lat:10.002,lng:105.004}
  publish(approximate, Date.now(), 200)
  await vi.advanceTimersByTimeAsync(650)
  expect(mock.directions).not.toHaveBeenCalled()
  expect(mock.courierGps.mock.lastCall?.[0]).toEqual({fix:null,status:'last-known'})
  expect(mock.saveLocation).not.toHaveBeenCalled()
  expect(text(m.root)).toContain('GPS chưa đủ chính xác')

  mock.directions.mockResolvedValueOnce({distanceMeters:600,durationSeconds:180,coordinates:[roadStart,roadEnd]})
  publish(courier)
  await vi.advanceTimersByTimeAsync(650)
  expect(mock.routes.mock.lastCall?.[0]).toEqual([{role:'remaining',coordinates:[[courier.lng,courier.lat],roadStart,roadEnd,[dropoff.lng,dropoff.lat]]}])
  expect(mock.courierGps.mock.lastCall?.[0]).toEqual({fix:expect.objectContaining(courier),status:'live'})
  expect(mock.points.mock.lastCall?.[0]).not.toContainEqual(expect.objectContaining({id:'delivery-courier'}))
  expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-pickup',completedPickup:true,activityLabel:'Đã lấy hàng'}))
  expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-dropoff',markerKind:'destination'}))
  expect(mock.directions.mock.calls).toEqual([[[courier.lng,courier.lat],[dropoff.lng,dropoff.lat],'bike']])
  expect(all(m.root).find(n => n.type === 'time' && n.props.datetime === pickedUpAt)?.text).toContain('Đã lấy lúc 20:57')

  const moved = {lat:10.008,lng:105.014}
  publish(moved)
  await vi.advanceTimersByTimeAsync(4000)
  expect(mock.courierGps.mock.lastCall?.[0]).toEqual({fix:expect.objectContaining(moved),status:'live'})
  expect(mock.routes.mock.lastCall?.[0]).toEqual([{role:'remaining',coordinates:[[moved.lng,moved.lat],[dropoff.lng,dropoff.lat]]}])
  await vi.advanceTimersByTimeAsync(30_000)
  expect(mock.courierGps.mock.lastCall?.[0]).toEqual({fix:null,status:'last-known'})
  expect(mock.routes.mock.lastCall?.[0]).toEqual([])

  const deliveredAt = '2026-11-16T14:13:00.000Z'
  const delivered = {...picked,status:'DELIVERED',version:3,details:{...picked.details,deliveredAt}}
  mock.command.mockResolvedValueOnce(delivered)
  mock.detail.mockResolvedValue({session:delivered,events:[]})
  await all(m.root).find(n => n.type === 'button' && text(n) === 'Đã giao hàng')!.props.onClick()
  await flush()
  expect(mock.routes.mock.lastCall?.[0]).toEqual([])
  expect(mock.courierGps.mock.lastCall?.[0]).toBeNull()
  expect(clearWatch).toHaveBeenCalledWith(12)
  expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'delivery-dropoff',name:'Đã giao hàng'}))
  expect(all(m.root).find(n => n.type === 'time' && n.props.datetime === deliveredAt)?.text).toContain('Đã giao lúc 21:13')
})

it('shows existing handoff events on the corresponding address cards in history', async () => {
  const m = mount()
  const pickedUpAt = '2026-11-16T13:57:00.000Z'
  const deliveredAt = '2026-11-16T14:13:00.000Z'
  const session = {id:'history',kind:'COLLECTION',status:'COMPLETED',createdAt:pickedUpAt,version:5,
    customerId:'customer',providerId:'provider',serviceId:'ship',offers:[],
    details:{pickupAddress:'Tiệm hàng',dropoffAddress:'Nhà khách'}}
  mock.detail.mockResolvedValue({session,events:[
    {type:'pickedUp',actorId:'provider',createdAt:pickedUpAt},
    {type:'delivered',actorId:'provider',createdAt:deliveredAt},
  ]})
  await m.instance.openHubRequest(session.id)
  await flush()
  const cards = all(m.root).filter(n => n.type === 'div' && String(n.props.class).includes('point-summary'))
  expect(text(cards[0]!)).toContain('Tiệm hàngĐã lấy lúc 20:57 · 16/11/2026')
  expect(text(cards[1]!)).toContain('Nhà kháchĐã giao lúc 21:13 · 16/11/2026')
  expect(mock.routes.mock.lastCall?.[0]).toEqual([])
})

it('does not use the customer or the old pickup as the courier when live position is missing', async () => {
  vi.useFakeTimers()
  const m = mount({lat:10.05,lng:105.05})
  const pickup = {lat:10,lng:105}
  const dropoff = {lat:10.03,lng:105.04}
  const session = {id:'position-missing',kind:'COLLECTION',status:'PICKED_UP',createdAt:new Date().toISOString(),
    customerId:'customer',providerId:'provider',serviceId:'ship',offers:[],version:2,details:{pickup,dropoff}}
  mock.services.mockResolvedValue({services:[{id:'ship',name:'Shipper',ownerId:'provider',enabledModules:['delivery'],
    latitude:pickup.lat,longitude:pickup.lng}]})
  mock.detail.mockResolvedValue({session,events:[]})
  mock.directions.mockImplementation(async (from,to) => ({distanceMeters:1000,durationSeconds:300,coordinates:[from,to]}))
  await m.instance.openHubRequest(session.id)
  await vi.advanceTimersByTimeAsync(650)
  expect(mock.routes.mock.lastCall?.[0]).toEqual([])
  expect(text(m.root)).toContain('Đang chờ vị trí của người giao')

  const live = {actorId:'provider',lat:10.01,lng:105.01,updatedAt:new Date().toISOString()}
  mock.positions.mockResolvedValue({positions:[live]})
  await vi.advanceTimersByTimeAsync(5000)
  expect(mock.routes.mock.lastCall?.[0]).toEqual([{role:'remaining',coordinates:[[live.lng,live.lat],[dropoff.lng,dropoff.lat]]}])
  expect(mock.points.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({
    id:'delivery-courier',latitude:live.lat,longitude:live.lng,activityLabel:'Chỉ trong kết nối',
  }))
  const moved = {...live,lat:10.02,lng:105.03,updatedAt:new Date().toISOString()}
  mock.positions.mockResolvedValue({positions:[moved]})
  await vi.advanceTimersByTimeAsync(5000)
  expect(mock.routes.mock.lastCall?.[0]).toEqual([{role:'remaining',coordinates:[[moved.lng,moved.lat],[dropoff.lng,dropoff.lat]]}])
})


describe('direct delivery draft when its service goes offline',()=>{
 const status=(event:Record<string,unknown>)=>mock.statusChanged.mock.lastCall![0](event);
 for(const event of [{isActive:false},{status:'OFFLINE'},{online:false}])it(`closes the draft and clears map picking for ${JSON.stringify(event)}`,async()=>{
  const m=mount();await flush();m.instance.start('ship');await flush();
  all(m.root).find(n=>n.type==='button'&&text(n).includes('Chọn trên map'))!.props.onClick();await flush();
  status({serviceId:'ship',...event});await flush();
  expect(all(m.root).some(n=>n.type==='form')).toBe(false);
  expect(mock.pickPoint.mock.lastCall?.[0]).toBeNull();expect(mock.points.mock.lastCall?.[0]).toEqual([]);
  expect(mock.routes.mock.lastCall?.[0]).toEqual([]);expect(mock.routeSummary.mock.lastCall?.[0]).toBeNull();
  expect(mock.unavailable).toHaveBeenCalledTimes(1);expect(mock.unavailable).toHaveBeenCalledWith({id:'ship',name:'Shipper'});
  status({serviceId:'ship',...event});await flush();expect(mock.unavailable).toHaveBeenCalledTimes(1);
  m.instance.pickPoint({lat:11,lng:106});await flush();expect(mock.points.mock.lastCall?.[0]).toEqual([]);
  expect(mock.command).not.toHaveBeenCalled();
 })
 it('detects offline on refresh without relying on discovery radius or coordinates',async()=>{
  vi.useFakeTimers();const locations=ref([{id:'ship',latitude:10,longitude:105}]);
  const m=mount(undefined,locations);await flush();m.instance.start('ship');await flush();
  locations.value=[];await flush();expect(mock.unavailable).not.toHaveBeenCalled();
  mock.getService.mockRejectedValueOnce(Error('Network unavailable'));
  await vi.advanceTimersByTimeAsync(5000);await flush();expect(mock.unavailable).not.toHaveBeenCalled();
  mock.getService.mockResolvedValue({id:'ship',online:false});
  await vi.advanceTimersByTimeAsync(5000);await flush();
  expect(mock.unavailable).toHaveBeenCalledTimes(1);expect(all(m.root).some(n=>n.type==='form')).toBe(false);
 })
 it('keeps a busy draft, a public draft and an already submitted request',async()=>{
  const m=mount();await flush();m.instance.start('ship');await flush();
  status({serviceId:'ship',status:'BUSY',isActive:true});status({serviceId:'other',isActive:false});await flush();
  expect(all(m.root).some(n=>n.type==='form')).toBe(true);expect(mock.unavailable).not.toHaveBeenCalled();
  m.instance.start();await flush();status({serviceId:'ship',isActive:false});await flush();
  expect(all(m.root).some(n=>n.type==='form')).toBe(true);
  const session={id:'pending-offline',kind:'COLLECTION',status:'PENDING',version:1,createdAt:new Date().toISOString(),customerId:'customer',serviceId:'ship',details:{},offers:[]};
  mock.detail.mockResolvedValue({session});await m.instance.openHubRequest(session.id);await flush();
  status({serviceId:'ship',isActive:false});await flush();
  expect(text(m.root)).toContain('Chờ phản hồi');expect(mock.unavailable).not.toHaveBeenCalled();expect(mock.command).not.toHaveBeenCalled();
 })
 it('ignores an old offline check after the user restarts a draft for the same service',async()=>{
  let finish!:(value:unknown)=>void;
  const m=mount();await flush();mock.getService.mockReturnValueOnce(new Promise(resolve=>{finish=resolve}));
  m.instance.start('ship');await flush();m.instance.start('ship');await flush();
  finish({id:'ship',online:false});await flush();
  expect(all(m.root).some(n=>n.type==='form')).toBe(true);expect(mock.unavailable).not.toHaveBeenCalled();
 })
 it('discards an in-flight route when the service goes offline',async()=>{
  vi.useFakeTimers();let finish!:(value:unknown)=>void;
  const m=mount();await flush();m.instance.start('ship');await flush();
  mock.directions.mockReturnValue(new Promise(resolve=>{finish=resolve}));
  m.instance.movePoint({field:'pickup',point:{lat:10,lng:105}});m.instance.movePoint({field:'dropoff',point:{lat:11,lng:106}});await flush();
  await vi.advanceTimersByTimeAsync(650);status({serviceId:'ship',isActive:false});await flush();
  finish({coordinates:[[105,10],[106,11]],distanceMeters:1800,durationSeconds:480});await flush();
  expect(mock.routes.mock.lastCall?.[0]).toEqual([]);expect(mock.routeSummary.mock.lastCall?.[0]).toBeNull();
  expect(mock.points.mock.lastCall?.[0]).toEqual([]);expect(mock.command).not.toHaveBeenCalled();
 })
})

it('clears a direct draft on an inactive movement event and ignores a late GPS result',async()=>{
 let finish!:(value:unknown)=>void;
 vi.stubGlobal('navigator',{geolocation:{getCurrentPosition:(done:(value:unknown)=>void)=>{finish=done}}});
 const m=mount();await flush();m.instance.start('ship');await flush();
 all(m.root).find(n=>n.type==='button'&&text(n).includes('Vị trí của tôi'))!.props.onClick();await flush();
 mock.serviceMoved.mock.lastCall![0]({serviceId:'ship',isActive:false});await flush();
 finish({coords:{latitude:11,longitude:106}});await flush();
 expect(mock.points.mock.lastCall?.[0]).toEqual([]);expect(mock.unavailable).toHaveBeenCalledTimes(1);
 m.instance.start('ship');await flush();
 expect(text(m.root)).not.toContain('11.000000');expect(mock.command).not.toHaveBeenCalled();
})


describe('own public delivery requests before connection',()=>{
 const publicSession=()=>({id:'public-edit',kind:'COLLECTION',status:'PENDING',version:3,customerId:'customer',createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+300000).toISOString(),details:{workflow:'CONNECTION_ONLY',pickup:{lat:10,lng:105},dropoff:{lat:11,lng:106},pickupAddress:'Tiệm trái cây',dropoffAddress:'Chỗ của tôi',summary:'Phần trái cây cắt sẵn',terms:'Ghi chú riêng'},offers:[]});
 const button=(root:Node,label:string)=>all(root).find(n=>n.type==='button'&&text(n)===label)!;
 const submit=async(root:Node)=>{await all(root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush()};
 async function open(){const m=mount();await flush();const session=publicSession();mock.mine.mockResolvedValue({sessions:[session]});mock.detail.mockResolvedValue({session});await m.instance.openHubRequest(session.id);await flush();return{...m,session}}
 it('keeps the public bubble after closing the panel and removes it on cancellation',async()=>{
  const m=await open();expect(mock.publicRequests.mock.lastCall?.[0]).toContainEqual(expect.objectContaining({id:'public-delivery-public-edit',activityLabel:m.session.details.summary,requestOwner:true}));
  m.instance.close();await flush();expect(mock.points.mock.lastCall?.[0]).toEqual([]);expect(mock.publicRequests.mock.lastCall?.[0]).toHaveLength(1);
  await m.instance.openHubRequest(m.session.id);await flush();button(m.root,'Hủy yêu cầu').props.onClick();await flush();
  expect(all(m.root).some(n=>n.type==='textarea')).toBe(false);expect(button(m.root,'Xác nhận hủy').props.disabled).toBe(false);
  const cancelled={...m.session,status:'CANCELLED',version:4};mock.command.mockResolvedValue(cancelled);mock.mine.mockResolvedValue({sessions:[cancelled]});mock.detail.mockResolvedValue({session:cancelled});
  await submit(m.root);expect(mock.command.mock.lastCall?.[0]).toEqual({type:'cancel',sessionId:m.session.id,expectedVersion:3});expect(mock.publicRequests.mock.lastCall?.[0]).toEqual([]);
 });
 it('prefills both points and saves one edit on the original request without changing duration',async()=>{
  const m=await open();button(m.root,'Sửa yêu cầu').props.onClick();await flush();expect(all(m.root).filter(n=>n.type==='input').map(n=>n.value)).toEqual(['Tiệm trái cây','Chỗ của tôi']);expect(mock.command).not.toHaveBeenCalled();
  await submit(m.root);all(m.root).find(n=>n.type==='input')!.props['onUpdate:modelValue']('Hai phần trái cây');all(m.root).find(n=>n.type==='textarea')!.props['onUpdate:modelValue']('Gọi khi đến');await submit(m.root);
  expect(text(m.root)).toContain('Chỉ vô hiệu đề nghị cũ nếu bạn thay đổi nội dung hoặc thời hạn.');expect(button(m.root,'10 phút')).toBeDefined();
  const edited={...m.session,version:4,details:{...m.session.details,summary:'Hai phần trái cây',terms:'Gọi khi đến'}};mock.command.mockResolvedValue(edited);mock.mine.mockResolvedValue({sessions:[edited]});mock.detail.mockResolvedValue({session:edited});await submit(m.root);
  expect(mock.command).toHaveBeenCalledTimes(1);expect(mock.command.mock.lastCall?.[0]).toMatchObject({type:'editCollection',sessionId:m.session.id,expectedVersion:3,pickup:m.session.details.pickup,dropoff:m.session.details.dropoff,summary:'Hai phần trái cây',terms:'Gọi khi đến',durationSeconds:300});
  for(const key of ['serviceId','expiresAt'])expect(mock.command.mock.lastCall?.[0]).not.toHaveProperty(key);
  expect(mock.publicRequests.mock.lastCall?.[0][0].activityLabel).toBe('Hai phần trái cây');expect(button(m.root,'Sửa yêu cầu')).toBeDefined();
 });
 it('returns to the original request without sending an edit',async()=>{
  const m=await open();button(m.root,'Sửa yêu cầu').props.onClick();await flush();await submit(m.root);all(m.root).find(n=>n.type==='input')!.props['onUpdate:modelValue']('Nội dung chưa lưu');button(m.root,'Quay lại yêu cầu').props.onClick();await flush();expect(mock.command).not.toHaveBeenCalled();expect(text(m.root)).toContain(m.session.details.summary);expect(text(m.root)).not.toContain('Nội dung chưa lưu');
 });
 it('blocks an outdated draft if an offer arrives while editing',async()=>{
  vi.useFakeTimers();const m=await open();button(m.root,'Sửa yêu cầu').props.onClick();await flush();const newer={...m.session,version:4};mock.mine.mockResolvedValue({sessions:[newer]});mock.detail.mockResolvedValue({session:newer});await vi.advanceTimersByTimeAsync(5000);await flush();expect(text(m.root)).toContain('Yêu cầu đã thay đổi');expect(button(m.root,'Tiếp tục').props.disabled).toBe(true);await submit(m.root);expect(mock.command).not.toHaveBeenCalled();
 });
 it('removes expired bubbles and hides editing after the deadline',async()=>{
  vi.useFakeTimers();const m=await open();await vi.advanceTimersByTimeAsync(300001);await flush();expect(mock.publicRequests.mock.lastCall?.[0]).toEqual([]);expect(button(m.root,'Sửa yêu cầu')).toBeUndefined();
 });
 for(const scenario of ['other customer','direct','connected'])it('does not offer editing for '+scenario,async()=>{
  const m=mount();await flush();const session={...publicSession(),...(scenario==='other customer'?{customerId:'someone-else'}:{serviceId:'ship',providerId:'provider'}),...(scenario==='connected'?{status:'ACCEPTED'}:{})};mock.detail.mockResolvedValue({session});await m.instance.openHubRequest(session.id);await flush();expect(button(m.root,'Sửa yêu cầu')).toBeUndefined();
 });
 it('emits map-focus with the connected courier serviceId when viewing a delivery detail and emits null when closed',async()=>{
  const m=mount(undefined,ref([{id:'ship',latitude:10.01,longitude:105.01}]));await flush();
  expect(mock.mapFocus.mock.lastCall?.[0]).toBeNull();
  const session={...publicSession(),serviceId:'ship',providerId:'provider',status:'ACCEPTED'};
  mock.mine.mockResolvedValue({sessions:[session]});
  mock.detail.mockResolvedValue({session,events:[]});
  await m.instance.openHubRequest(session.id);await flush();
  expect(mock.mapFocus.mock.lastCall?.[0]).toMatchObject({active:true,serviceIds:['ship']});
  m.instance.close();await flush();
  expect(mock.mapFocus.mock.lastCall?.[0]).toBeNull();
 });
 it('shows a close button when embedded with showClose and emits close on expired/cancelled sessions',async()=>{
  mock.mine.mockResolvedValue({sessions:[]});mock.services.mockResolvedValue({services:[{id:'ship',name:'Shipper',ownerId:'provider',enabledModules:['delivery']}]});mock.discovery.mockResolvedValue({sessions:[]});
  const onClose=vi.fn(),onPanelState=vi.fn();
  const root=node('root');let instance:any;
  app=renderer.createApp({render:()=>h(Panel,{embedded:true,showClose:true,directService:'ship',onClose,onPanelState,ref:(v:any)=>{instance=v}})});
  app.mount(root);await flush();
  const expired={...publicSession(),serviceId:'ship',providerId:'provider',status:'CANCELLED',details:{...publicSession().details,expiredAt:new Date().toISOString()}};
  mock.detail.mockResolvedValue({session:expired,events:[]});
  await instance.openHubRequest(expired.id);await flush();
  const closeBtn=all(root).find(n=>n.type==='button'&&n.props['aria-label']==='Đóng giao hàng');
  expect(closeBtn).toBeDefined();
  closeBtn!.props.onClick();await flush();
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onPanelState).toHaveBeenLastCalledWith(false);
 });
});
