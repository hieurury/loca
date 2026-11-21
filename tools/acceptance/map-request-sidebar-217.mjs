/** Read-only UI preview. Display actors live only in this browser origin; no accounts or requests are created.
 * node tools/acceptance/map-request-sidebar-217.mjs
 * Open /?role=provider&request=preview-request or /?role=customer&layers=services.
 * Only public map/geocoding/directions GETs reach the development API. All commands are blocked.
 */
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
const project=resolve('apps/web'),require=createRequire(resolve(project,'package.json'));
const {createServer}=await import(require.resolve('vite'));
const {default:vue}=await import(require.resolve('@vitejs/plugin-vue'));
const {default:tailwind}=await import(require.resolve('@tailwindcss/vite'));
const emptyEnv='/tmp/loca217-preview-env';mkdirSync(emptyEnv,{recursive:true});
function setup(){
 const provider=new URLSearchParams(location.search).get('role')!=='customer';
 const category={id:'preview-repair',name:'Sửa chữa & Cứu hộ',slug:'sua-chua-cuu-ho',isActive:true};
 const type={id:'preview-type',name:'Cứu hộ phương tiện',slug:'cuu-ho-phuong-tien',categoryId:category.id,categorySlug:category.slug,categoryName:category.name,category};
 const service={id:'preview-service',name:'Cứu hộ 24h',serviceTypeId:type.id,serviceTypeName:type.name,serviceTypeSlug:type.slug,categoryId:category.id,categoryName:category.name,categorySlug:category.slug,latitude:10.015008684151274,longitude:105.78817980718006,locationType:'fixed',approvalStatus:'APPROVED',operatingStatus:'AVAILABLE',status:'AVAILABLE',isActive:true,online:true,available:true,publicRequestAvailable:true,bookingEnabled:true,capacity:1,occupied:0,freeSlots:1,description:'Hỗ trợ sự cố phương tiện tại vị trí khách yêu cầu.',address:'Khu dân cư Hưng Phú, Cần Thơ',phone:null,category,serviceType:type};
 const user={id:provider?'preview-provider':'preview-customer',fullName:provider?'Chủ dịch vụ · UI cách ly':'Khách hàng · UI cách ly',role:'USER',status:'ACTIVE',services:provider?[service]:[]};
 localStorage.setItem('loca_access_token','ui-preview-only');localStorage.setItem('loca_user_profile',JSON.stringify(user));localStorage.setItem('loca_theme_mode','light');
 const request={id:'preview-request',customerId:'preview-customer',serviceId:null,categoryId:category.id,serviceTypeId:null,requestKind:'ASSISTANCE',status:'PENDING_OFFERS',requirement:'Cần vá lốp gấp, lốp xe không ruột. Xe đang ở trước cổng, có thể tiếp cận từ đường chính.',pickup:{lat:10.030595,lng:105.768795},destination:null,eligibleServiceIds:[service.id],createdAt:Date.now(),expiresAt:Date.now()+600000};
 const nativeFetch=window.fetch.bind(window),json=(data,status=200,contentType='application/json')=>new Response(JSON.stringify(data),{status,headers:{'content-type':contentType}});
 window.fetch=async(input,init={})=>{
  const url=new URL(typeof input==='string'?input:input.url,location.origin),p=url.pathname,method=init.method||'GET';
  if(!['127.0.0.1','localhost'].includes(url.hostname))return nativeFetch(input,init);
  if(method==='GET' && ['/map','/directions','/geocode/reverse','/geocode/forward','/places/autocomplete','/places/detail'].includes(p))return nativeFetch('http://localhost:3000'+p+url.search);
  if(p==='/auth/me')return json(user);
  if(p==='/services/presence/heartbeat')return json({serviceIds:[],services:[]});
  if(method!=='GET')return json({message:'Preview chỉ đọc: thao tác này không gửi đến hệ thống.'},405);
  if(p==='/connections')return json({serverTime:Date.now(),policy:{directSeconds:30,publicMinSeconds:60,publicMaxSeconds:900},requestCategories:[category],serviceTypes:[type],services:[{...service,mine:provider}],requests:provider?[request]:[],offers:[],bookings:[],positions:{}});
  if(p==='/services/categories')return json([{...category,serviceTypes:[type]}]);
  if(p==='/services/nearby')return json({type:'FeatureCollection',features:[{type:'Feature',id:service.id,geometry:{type:'Point',coordinates:[service.longitude,service.latitude]},properties:{...service,distanceMeters:1800}}],metadata:{center:{type:'Point',coordinates:[service.longitude,service.latitude]},radiusMeters:5000}},200,'application/geo+json');
  if(p==='/services/'+service.id)return json(service);
  if(p.includes('capabilities'))return json({schemaReady:true});
  if(p==='/service-connections')return json({connections:[],requests:[],offers:[],serverTime:Date.now()});
  if(p==='/feedback/mine')return json({eligibility:[],reviews:[],reports:[]});
  if(p.includes('/reviews'))return json({items:[],total:0,averageRating:null,reviewCount:0});
  if(p.includes('/tourism')||p.includes('/notifications'))return json({items:[],data:[],unreadCount:0});
  return json([]);
 };
 document.addEventListener('DOMContentLoaded',()=>{const marker=document.createElement('div');marker.textContent='UI CÁCH LY · KHÔNG TẠO DỮ LIỆU';marker.style='position:fixed;bottom:0;right:0;padding:4px 10px;background:#20352e;color:white;font:11px system-ui;z-index:9999;pointer-events:none';document.body.append(marker)});
}
const socketId='\0loca217-no-socket';
const server=await createServer({configFile:false,root:project,envDir:emptyEnv,plugins:[vue(),tailwind(),{
 name:'request-sidebar-read-only-preview',
 resolveId(id){if(id==='socket.io-client')return socketId;},
 load(id){if(id===socketId)return 'export function io(){return {on(){return this},off(){return this},emit(){return this},disconnect(){},connect(){}}}';},
 transformIndexHtml:{order:'pre',handler:html=>html.replace('<head>','<head><script>('+setup.toString()+')();</script>')},
}],resolve:{alias:{'@':resolve(project,'src')}},define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('http://127.0.0.1:5197')},server:{host:'127.0.0.1',port:5197,strictPort:true,fs:{allow:[resolve('.')]}}});
await server.listen();console.log('Read-only UI preview: http://127.0.0.1:5197/?role=provider&request=preview-request');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0)});
