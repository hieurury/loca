/** UI-only QA server. Never contacts a backend; fixtures cannot authenticate to LOCA.
 * Usage: node tools/acceptance/feedback-ui-fixture-180.mjs admin|web
 * All API calls are intercepted within this dedicated origin. Do not use for API acceptance.
 */
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const mode=process.argv[2];if(!['admin','web'].includes(mode))throw Error('Choose admin or web');
const root=resolve('apps',mode);
const {createServer}=await import(pathToFileURL(resolve(root,'node_modules/vite/dist/node/index.js')).href);
function fixtures(isAdmin){
 const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
 const customer=id(1),owner=id(2),admin=id(3),service=id(4),source=id(5),module=id(6),category=id(7),type=id(8);
 const at='2026-11-02T01:00:00.000Z';
 const user={id:isAdmin?admin:customer,email:isAdmin?'qa-admin@example.test':'qa-customer@example.test',role:isAdmin?'ADMIN':'USER',fullName:isAdmin?'Quản trị thử nghiệm':'Khách thử nghiệm',status:'ACTIVE',services:[]};
 const prefix=isAdmin?'loca_admin_':'loca_';localStorage.setItem(prefix+'access_token','ui-fixture-only-not-a-real-token');localStorage.setItem(prefix+'user_profile',JSON.stringify(user));localStorage.setItem('loca_admin_theme','light');
 const reports=[{id:id(9),sourceKind:'REQUEST',sourceId:source,sessionId:source,serviceId:service,serviceName:'Quán Cơm Bến Sông · QA',sourceStatus:'CANCELLED',reporterId:customer,subjectId:owner,reporterName:'Khách thử nghiệm',subjectName:'Chủ dịch vụ thử nghiệm',reason:'SERVICE_QUALITY',status:'OPEN',version:1,statement:'Quán chưa chuẩn bị đúng nội dung đã xác nhận. Tôi mong được giải thích để tránh chờ đợi.',evidence:['Nội dung thử nghiệm để kiểm chứng UI; không phải khiếu nại thực.'],createdAt:at,history:[{type:'respond',actorId:owner,statement:'Dịch vụ xin giải trình: thời gian chuẩn bị lâu hơn dự kiến, đã liên hệ với khách.',at}]}];
 const reviews=[{id:id(10),sourceKind:'REQUEST',sourceId:id(11),serviceId:service,providerId:owner,reviewerId:customer,serviceName:'Quán Cơm Bến Sông · QA',rating:4,comment:'Món ăn phù hợp, nên thông báo thời gian chuẩn bị rõ hơn.',createdAt:at,hidden:false,verified:true,moderationHistory:[]}];
 const eligibility=[{sourceKind:'REQUEST',sourceId:source,serviceId:service,serviceName:'Quán Cơm Bến Sông · QA',status:'CANCELLED',canReview:false,reviewReason:'Chỉ đánh giá sau khi hai bên đã xác nhận hoàn tất',canReport:true},{sourceKind:'REQUEST',sourceId:id(12),serviceId:service,serviceName:'Xe du lịch Bến Sông · QA',status:'COMPLETED',canReview:true,reviewReason:'',canReport:true}];
 const categories=[{id:category,name:'Ăn uống',slug:'an-uong',isActive:true,sortOrder:1}];
 const modules=[{id:module,name:'Đặt món',code:'order_food',isActive:true,sortOrder:1}];
 const types=[{id:type,name:'Quán ăn',slug:'quan-an',categoryId:category,category:categories[0],isActive:true,sortOrder:1,serviceTypeModules:[{configModuleId:module,isEnabled:true,configModule:modules[0]}]}];
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
 window.fetch=async(input,init={})=>{const url=new URL(typeof input==='string'?input:input.url,location.origin),p=url.pathname,b=init.body?JSON.parse(init.body):{},method=init.method||'GET';
  if(p==='/auth/me')return json(user);
  if(p==='/feedback/capabilities'||p==='/service-connections/capabilities')return json({schemaReady:true});
  if(p==='/feedback/mine')return json({eligibility,reviews,reports,pagination:{page:1,limit:25,eligibilityTotal:eligibility.length,reviewsTotal:reviews.length,reportsTotal:reports.length}});
  if(p==='/feedback/admin'){const rs=reports.filter(r=>!url.searchParams.get('status')||r.status===url.searchParams.get('status'));return json({reports:rs,reviews,pagination:{page:1,limit:20,reportsTotal:rs.length,reviewsTotal:reviews.length}})}
  if(p.match(/^\/feedback\/reports\/[^/]+\/actions$/)){const r=reports.find(r=>p.includes(r.id));r.history.push({...b,actorId:user.id,at});r.version++;r.status=b.type==='decide'?'DECIDED':b.type==='reviewAppeal'?'CLOSED':b.type==='appeal'?'APPEALED':r.status;return json(r)}
  if(p.match(/^\/feedback\/reviews\/[^/]+\/moderation$/)){const r=reviews.find(r=>p.includes(r.id));r.hidden=b.hidden;r.moderationHistory.push({hidden:b.hidden,reason:b.reason,actorId:user.id,at});return json(r)}
  if(p==='/feedback/reviews'&&method==='POST'){const e=eligibility.find(e=>e.sourceId===b.sourceId);e.canReview=false;e.reviewReason='Bạn đã đánh giá phiên này';const r={id:crypto.randomUUID(),...b,serviceName:e.serviceName,serviceId:e.serviceId,createdAt:at,hidden:false};reviews.push(r);return json(r)}
  if(p==='/feedback/reports'&&method==='POST'){const e=eligibility.find(e=>e.sourceId===b.sourceId);const r={...reports[0],...b,id:crypto.randomUUID(),serviceName:e.serviceName,createdAt:at,history:[]};reports.push(r);return json(r)}
  if(p.match(/^\/admin\/users\/[^/]+$/)&&method==='GET')return json({id:customer,email:'qa-customer@example.test',fullName:'Khách thử nghiệm',role:'USER',status:'ACTIVE',createdAt:at,updatedAt:at});
  if(p==='/admin/categories')return json(categories);if(p==='/admin/service-types')return json(types);if(p==='/admin/config-modules')return json(modules);
  if(p.match(/\/admin\/service-types\/[^/]+\/modules\//)){types[0].serviceTypeModules[0].isEnabled=b.isEnabled;return json(types[0].serviceTypeModules[0])}
  if(p==='/admin/audit-logs')return json({data:[{id:id(13),adminId:admin,action:'update_service_type_module',targetType:'service_types',targetId:type,metadata:{reason:'Điều chỉnh khả năng tiếp nhận theo yêu cầu thử nghiệm UI'},createdAt:at}],total:1,page:1,limit:25});
  if(p==='/admin/stats'||p==='/admin/dashboard/stats')return json({services:{total:8,pending:1,approved:6,rejected:0,suspended:1},users:{total:10,users:9,admins:1},pendingRequests:1,unresolvedReports:null});
  if(p==='/admin/services')return json({data:[],total:0,page:1,limit:5});
  if(p==='/service-connections/admin/reports')return json({reports:[],total:0,page:1,limit:20});
  if(p==='/auth/logout')return json({success:true});
  return json({message:'QA fixture: endpoint not configured'},503);
 };
 document.addEventListener('DOMContentLoaded',()=>{const marker=document.createElement('div');marker.textContent='DỮ LIỆU THỬ UI · KHÔNG KẾT NỐI BACKEND';marker.style='position:fixed;bottom:0;right:0;padding:4px 10px;background:#20352e;color:white;font:10px system-ui;z-index:9999;pointer-events:none';document.body.append(marker)});
}
const bootstrap=`(${fixtures.toString()})(${mode==='admin'});`;
const server=await createServer({root,configFile:resolve(root,'vite.config.ts'),plugins:[{name:'feedback-ui-fixture-only',transformIndexHtml:{order:'pre',handler:html=>html.replace('<head>','<head><script>'+bootstrap+'</script>')}}],server:{host:'127.0.0.1',port:Number(process.argv[3] || (mode==='admin'?5194:5193)),strictPort:true}});
await server.listen();server.printUrls();console.log("UI fixture process",process.pid);process.stdin.on("data",async data=>{if(String(data).trim()==="stop"){await server.close();process.exit(0)}});
