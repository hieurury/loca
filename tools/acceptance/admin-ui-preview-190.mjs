/** UI-only Admin preview: fake identity, read-only fixtures, zero backend calls/.env. */
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
const root=resolve(import.meta.dirname,'../..'),project=resolve(root,'apps/admin'),require=createRequire(resolve(project,'package.json'));
const {createServer}=await import(require.resolve('vite'));
const {default:vue}=await import(require.resolve('@vitejs/plugin-vue'));
const {default:tailwind}=await import(require.resolve('@tailwindcss/vite'));
const envDir='/tmp/loca-admin190-empty-env';mkdirSync(envDir,{recursive:true});
function setup(){
 const user={id:'isolated-admin',fullName:'Admin · Preview cách ly',email:'preview@example.invalid',role:'ADMIN'};
 localStorage.setItem('loca_admin_access_token','fixture-not-real');localStorage.setItem('loca_admin_user_profile',JSON.stringify(user));localStorage.setItem('loca_admin_theme','light');
 const definitions={services:['Dịch vụ',8,'/services'],profiles:['Hồ sơ chỉnh sửa chờ duyệt',2,'/services?review=pending'],users:['Tài khoản',12,'/users'],tourism:['Địa điểm du lịch',3,'/tourism'],requests:['Yêu cầu kết nối',18,'/booking'],connections:['Đặt trước và lấy–giao hộ',9,'/booking'],reports:['Báo cáo yêu cầu kết nối',2,'/feedback'],localReports:['Báo cáo đặt trước/lấy hộ',1,'/connection-reports'],tourismReports:['Báo cáo địa điểm',0,'/tourism'],reviews:['Đánh giá',3,'/feedback'],categories:['Danh mục dịch vụ',3,'/catalog'],types:['Loại hình dịch vụ',13,'/catalog'],modules:['Chức năng dịch vụ',4,'/catalog'],audit:['Thao tác quản trị',14,'/audit']};
 const scopes={overview:['services','users','tourism','requests','connections','reports','localReports','tourismReports'],services:['services','profiles'],users:['users'],tourism:['tourism','tourismReports'],catalog:['categories','types','modules'],requests:['requests','connections'],feedback:['reports','localReports','reviews','tourismReports'],audit:['audit']};
 window.fetch=async(input,init={})=>{
  const url=new URL(typeof input==='string'?input:input.url,location.origin),p=url.pathname;
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
  if((init.method||'GET')!=='GET')return json({message:'Preview chỉ đọc'},405);
  if(p==='/auth/me')return json(user);
  if(p==='/admin/analytics'){
   const scope=url.searchParams.get('scope')||'overview',days=Number(url.searchParams.get('days')||30);
   return json({scope,days,generatedAt:'2026-11-05T14:00:00Z',through:'2026-11-05',timeZone:'Asia/Ho_Chi_Minh',cards:(scopes[scope]||[]).map(key=>{
    const [label,total,path]=definitions[key];const hasTimeline=!['types','modules'].includes(key);
    return {key,label,total,path,available:true,hasTimeline,distribution:[{key:'ACTIVE',label:'Hoạt động',count:Math.floor(total*.75)},{key:'PENDING',label:'Chờ xử lý',count:total-Math.floor(total*.75)}],daily:hasTimeline?Array.from({length:days},(_,i)=>({date:new Date(Date.UTC(2026,10,5-(days-1-i))).toISOString().slice(0,10),count:i>=days-Math.min(total,days)?1:0})):[]};
   })});
  }
  if(p==='/admin/stats')return json({services:{total:8,pending:1,approved:6,rejected:0,suspended:1},users:{total:12,users:11,admins:1},pendingRequests:3,unresolvedReports:3});
  if(p==='/admin/services')return json({data:[{id:'qa-service',name:'Hồ sơ minh họa · Cần xét duyệt',providerName:'Chủ dịch vụ minh họa',categoryName:'Ăn uống',approvalStatus:'PENDING',isActive:false,createdAt:'2026-11-05T10:00:00Z'}],total:1,page:1,limit:10});
  if(p==='/admin/users'||p==='/admin/audit-logs')return json({data:[],total:0,page:1,limit:10});
  return json([]);
 };
 document.addEventListener('DOMContentLoaded',()=>{const marker=document.createElement('div');marker.textContent='PREVIEW CÁCH LY · DỮ LIỆU MINH HỌA';marker.style='position:fixed;bottom:0;right:0;padding:4px 10px;background:#20352e;color:white;font:11px system-ui;z-index:9999;pointer-events:none';document.body.append(marker)});
}
const bootstrap=`(${setup.toString()})();`;
const server=await createServer({configFile:false,root:project,envDir,plugins:[vue(),tailwind(),{name:'admin-preview-only',transformIndexHtml:{order:'pre',handler:html=>html.replace('<head>','<head><script>'+bootstrap+'</script>')}}],resolve:{alias:{'@':resolve(project,'src')}},define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('http://127.0.0.1:5196')},server:{host:'127.0.0.1',port:5196,strictPort:true,fs:{allow:[root]}}});
await server.listen();console.log('Admin preview only http://127.0.0.1:5196/dashboard');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0)});
