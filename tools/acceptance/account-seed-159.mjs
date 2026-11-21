#!/usr/bin/env node
/** Task159: dry-run by default; credentials read privately from the user attachment. */
import {readFileSync,writeFileSync,existsSync,mkdirSync,chmodSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {homedir} from 'node:os';
import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'../..');
const defaultSource='/home/hieurury/.codex/attachments/5fac0693-b565-4f47-a0a0-03448b671d34/Pasted text.txt';
const fixes=new Map([['xichlo2gmail.com','xichlo2@gmail.com'],['xichlo1@gmailcom','xichlo1@gmail.com']]);
export function seedPrivatePaths(instance,home=homedir()){
 if(instance===159){
  const directory=resolve(home,'.local/share/loca-test-workspaces/task159');
  return{directory,runtime:resolve(directory,'runtime.json'),accounts:resolve(directory,'accounts.json'),simulator:resolve(directory,'simulator.json')};
 }
 if(instance!==157)throw Error('Unsupported isolated instance');
 return{directory:null,runtime:'/tmp/loca-task157-isolated.json',accounts:'/tmp/loca-task159-seed.json',simulator:'/tmp/loca-task159-simulator.json'};
}

export function parseAccounts(source,{normalizeEmails=false,expectedCount=10}={}){
 const rows=[];
 for(const line of source.split(/\r?\n/)){
  const cells=line.split('|').map(v=>v.trim());
  if(cells.length<6||!cells[1]||cells[1]==='Vai trò'||cells[1].startsWith('-'))continue;
  const[label,inputEmail,password,location]=cells.slice(1,5);
  const email=normalizeEmails?(fixes.get(inputEmail)||inputEmail):inputEmail;
  const points=[...location.matchAll(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g)].map(m=>({lat:Number(m[1]),lng:Number(m[2])}));
  if(points.some(p=>!Number.isFinite(p.lat)||Math.abs(p.lat)>90||!Number.isFinite(p.lng)||Math.abs(p.lng)>180))throw Error('Invalid supplied coordinate');
  const waterway=/^Đường thủy:/iu.test(location);
  const mode=/^Tuyến/.test(location)?'route':waterway||/^Di động/.test(location)?'motion':'stationary';
  const kind=label==='Admin'?'admin':label==='Khách hàng'?'customer':'provider';
  const boat=waterway||/^Du thuyền\b/iu.test(label);
  rows.push({id:'actor-'+String(rows.length+1).padStart(2,'0'),label,email,inputEmail,password,emailNormalized:inputEmail!==email,emailValid:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),kind,mode,waypoints:points,position:points[0],stops:[],vehicle:boat?'boat':/Xích lô/.test(label)?'bike':'car',vehicleType:boat?'boat':/Xích lô/.test(label)?'cyclo':/Xe buýt/.test(label)?'bus':'car',food:/Tiệm|Xe cà phê/.test(label)});
 }
 if(expectedCount!==null&&rows.length!==expectedCount)throw Error(expectedCount===10?'Expected exactly ten supplied accounts':'Unexpected supplied account count');
 if(rows.some(a=>a.password.length<6))throw Error('A supplied password fails the API minimum length');
 return rows;
}
export function publicPlan(accounts){return{task:159,scope:'preparation; current database unchanged',accountCount:accounts.length,serviceCount:accounts.filter(a=>a.kind==='provider').length,sourceCoordinatesPreserved:true,sourceWaypointOrderPreserved:true,stopPolicy:'No waypoint is assumed to be a verified stop; stops initially empty',accounts:accounts.map(({id,label,kind,mode,waypoints,stops,emailValid,emailNormalized})=>({id,label,kind,mode,waypoints,stops,emailValid,emailNormalized})),blockers:accounts.filter(a=>!a.emailValid).map(a=>({actorId:a.id,reason:'Supplied email malformed; needs user confirmation before normalization'}))};}
async function main(){
 const args=new Set(process.argv.slice(2)),sourceArg=process.argv.find(a=>a.startsWith('--source='));
 const accounts=parseAccounts(readFileSync(sourceArg?sourceArg.slice(9):defaultSource,'utf8'),{normalizeEmails:args.has('--normalize-known-email-typos')});
 const out=resolve(root,'docs/reviews/test-workspace-159');mkdirSync(out,{recursive:true});
 writeFileSync(resolve(out,'account-plan.json'),JSON.stringify(publicPlan(accounts),null,2)+'\n');
 if(!args.has('--run-isolated')){console.log(JSON.stringify({mode:'dry-run',accounts:accounts.length,services:8,emailIssues:accounts.filter(a=>!a.emailValid).length,plan:'docs/reviews/test-workspace-159/account-plan.json'}));return;}
 if(accounts.some(a=>!a.emailValid))throw Error('Email confirmation required; no account changes performed');
 const instance=args.has('--instance=159')?159:157;
 const paths=seedPrivatePaths(instance);
 if(paths.directory){mkdirSync(paths.directory,{recursive:true,mode:0o700});chmodSync(paths.directory,0o700);}
 const c=JSON.parse(readFileSync(paths.runtime,'utf8'));
 if(c.scope!==`loca-task${instance}-isolated`||c.container!==`loca-task${instance}-postgres`||c.database!==`loca_task${instance}`)throw Error('Unexpected isolated environment');
 if(execFileSync('docker',['inspect','--format','{{index .Config.Labels "loca.acceptance"}}',c.container],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()!==`task${instance}`)throw Error('Unexpected isolated container label');
 const base='http://127.0.0.1:3157',privatePath=paths.accounts;
 const previous=existsSync(privatePath)?JSON.parse(readFileSync(privatePath,'utf8')):null;
 if(previous&&(previous.scope!==c.scope||previous.apiBaseUrl!==base))throw Error('Unexpected previous seed environment');
 const progress=previous||{scope:c.scope,apiBaseUrl:base,actors:[]};
 const save=()=>{writeFileSync(privatePath,JSON.stringify(progress,null,2)+'\n',{mode:0o600});chmodSync(privatePath,0o600);};
 async function call(path,method='GET',body,token){const r=await fetch(base+path,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(90000)});let data;try{data=await r.json()}catch{};return{status:r.status,data};}
 async function ok(path,method='GET',body,token){const r=await call(path,method,body,token);if(r.status<200||r.status>=300)throw Error(`${method} ${path.split('?')[0]} failed HTTP ${r.status}; response withheld`);return r.data;}
 const boot=c.accounts.admin;const adminToken=(await ok('/auth/login','POST',{email:boot.email,password:boot.password})).accessToken;
 const getCategory=async slug=>{const r=await ok('/services/categories');return(Array.isArray(r)?r:r.categories).find(x=>x.slug===slug);};
 const categories={};for(const slug of ['an-uong','di-chuyen']){categories[slug]=await getCategory(slug);if(!categories[slug])categories[slug]=await ok('/admin/categories','POST',{slug,name:slug==='an-uong'?'Ăn uống':'Di chuyển',isActive:true},adminToken);}
 const typeCache=new Map();
 async function typeFor(actor){const category=categories[actor.food?'an-uong':'di-chuyen'];const slug=actor.food?(/bánh mì/.test(actor.label)?'qa159-banh-mi':/trái cây/.test(actor.label)?'qa159-trai-cay':'qa159-ca-phe'):'qa159-'+actor.vehicleType;let type=typeCache.get(slug);if(!type){const r=await ok('/admin/service-types?categoryId='+category.id,'GET',undefined,adminToken);type=r.find(x=>x.slug===slug);if(!type)type=await ok('/admin/service-types','POST',{categoryId:category.id,slug,name:actor.food?'Cửa hàng ăn uống kiểm thử':actor.vehicleType==='bus'?'Xe buýt':actor.vehicleType==='cyclo'?'Xích lô':'Xe du lịch',isActive:true},adminToken);typeCache.set(slug,type);}return type.id;}
 const checks=[];
 if(args.has('--accounts-only')){
  for(const actor of accounts){
   let saved=progress.actors.find(a=>a.id===actor.id);
   if(saved&&saved.email!==actor.email)throw Error('Private seed email differs; refusing overwrite');
   if(!saved){const r=await ok('/auth/register','POST',{email:actor.email,password:actor.password,fullName:actor.label});saved={...actor,userId:r.user.id};progress.actors.push(saved);save();}
   const auth=await ok('/auth/login','POST',{email:actor.email,password:actor.password});
   if(!auth.accessToken)throw Error('Account authentication failed');
   if(actor.kind==='admin')await ok('/admin/users/'+saved.userId+'/role','PATCH',{role:'ADMIN'},adminToken);
   checks.push(actor.id+': account and role prepared');
  }
  const receipt={at:new Date().toISOString(),scope:c.scope,phase:'accounts only; services pending',accountCount:progress.actors.length,checks,accounts:progress.actors.map(a=>({id:a.id,label:a.label,userId:a.userId,kind:a.kind})),limitations:['Isolated only; current database unchanged','No services created in this phase; Goong not required']};
  writeFileSync(resolve(out,'isolated-accounts.json'),JSON.stringify(receipt,null,2)+'\n');
  console.log(JSON.stringify({mode:'isolated accounts-only',accounts:receipt.accountCount,servicesPending:true}));return;
 }
 for(const actor of accounts){
  let saved=progress.actors.find(a=>a.id===actor.id);
  if(saved&&saved.email!==actor.email)throw Error('Private seed email differs; refusing overwrite');
  if(!saved){const r=await ok('/auth/register','POST',{email:actor.email,password:actor.password,fullName:actor.label});saved={...actor,userId:r.user.id};progress.actors.push(saved);save();checks.push(actor.id+': account registered');}
  const token=(await ok('/auth/login','POST',{email:actor.email,password:actor.password})).accessToken;
  if(actor.kind==='admin'){await ok('/admin/users/'+saved.userId+'/role','PATCH',{role:'ADMIN'},adminToken);checks.push(actor.id+': admin role confirmed');continue;}
  if(actor.kind==='customer'){checks.push(actor.id+': customer authentication confirmed');continue;}
  if(!saved.serviceId){
   // Warm real Directions one leg at a time below the published 5 requests/s tier.
   // The normal profile resolver then reuses its short-lived backend cache.
   if(actor.mode==='route')for(let i=1;i<actor.waypoints.length;i++){
    if(i>1)await new Promise(r=>setTimeout(r,350));
    const a=actor.waypoints[i-1],b=actor.waypoints[i];
    const params=new URLSearchParams({origin:`${a.lat},${a.lng}`,destination:`${b.lat},${b.lng}`,vehicle:actor.vehicle});
    const route=await ok('/directions?'+params,'GET',undefined,token);
    if(!route?.routes?.[0]?.overview_polyline?.points)throw Error(actor.id+': real Directions route unavailable; no fallback geometry was generated');
   }
   const details=actor.food?{schemaVersion:2,group:'food',businessType:actor.label,menu:[{name:/bánh mì/.test(actor.label)?'Bánh mì tham khảo':/trái cây/.test(actor.label)?'Trái cây theo yêu cầu':'Cà phê',price:/bánh mì/.test(actor.label)?20000:/trái cây/.test(actor.label)?30000:15000}],notes:'Dữ liệu kiểm thử; giá tham khảo, các bên tự thỏa thuận.'}:{schemaVersion:2,group:'transport',businessType:actor.label,vehicleType:actor.vehicleType,seats:actor.vehicleType==='bus'?30:actor.vehicleType==='cyclo'?2:16,serviceAreaMode:actor.mode==='route'?'route':'manual',...(actor.mode==='route'?{serviceRoute:{waypoints:actor.waypoints.map(p=>[p.lng,p.lat]),vehicle:actor.vehicle,stops:[]}}:{serviceArea:'Di chuyển theo thỏa thuận; đường mô phỏng không phải tuyến phục vụ.'}),notes:'Dữ liệu kiểm thử; chưa xác minh trạm dừng thực địa.'};
   const service=await ok('/services','POST',{name:actor.label,description:'Dữ liệu kiểm thử theo danh sách người dùng cung cấp.',address:'Vị trí kiểm thử theo tọa độ cung cấp',latitude:actor.position.lat,longitude:actor.position.lng,serviceTypeId:await typeFor(actor),locationType:actor.food?'fixed':'mobile',phone:'090159'+String(Number(actor.id.slice(-2))).padStart(4,'0'),connectionDetails:details},token);
   saved.serviceId=service.service.id;save();checks.push(actor.id+': service created');
  }
  const service=await ok('/services/'+saved.serviceId,'GET',undefined,token);
  if(service.approvalStatus!=='APPROVED'&&service.approval_status!=='APPROVED')await ok('/services/'+saved.serviceId+'/approve','POST',{},adminToken);
  checks.push(actor.id+': service approved');
  const published=await ok('/services/'+saved.serviceId,'GET',undefined,token);
  if(actor.mode==='route'){
   const route=published.connectionDetails?.serviceRoute;
   if(JSON.stringify(route?.waypoints)!==JSON.stringify(actor.waypoints.map(p=>[p.lng,p.lat]))||route.stops?.length)throw Error(actor.id+': published route differs from supplied shaping points or invents stops');
   checks.push(actor.id+': full ordered route verified with no assumed stops');
  }else if(actor.food){
   if(Math.abs(published.latitude-actor.position.lat)>1e-10||Math.abs(published.longitude-actor.position.lng)>1e-10)throw Error(actor.id+': published fixed coordinates differ from source');
   checks.push(actor.id+': fixed coordinates verified');
  }
 }
 const simulator={apiBaseUrl:base,actors:progress.actors.filter(a=>a.kind!=='admin').map(a=>({id:a.id,label:a.label,email:a.email,password:a.password,kind:a.kind,serviceId:a.serviceId,vehicle:a.vehicle,waypoints:a.waypoints,position:a.position,stops:[],speedKmh:25,mode:a.mode}))};
 const simulatorPath=paths.simulator;writeFileSync(simulatorPath,JSON.stringify(simulator,null,2)+'\n',{mode:0o600});chmodSync(simulatorPath,0o600);
 const receipt={at:new Date().toISOString(),scope:c.scope,accountCount:progress.actors.length,serviceCount:progress.actors.filter(a=>a.serviceId).length,sourceCoordinatesPreserved:true,sourceWaypointOrderPreserved:true,checks,accounts:progress.actors.map(a=>({id:a.id,label:a.label,userId:a.userId,serviceId:a.serviceId,waypointCount:a.waypoints.length,mode:a.mode})),limitations:['Isolated seed only; no current database reset or rollout','No verified bus stops invented','No module grants, automatic bookings, activity changes or simulator start','Private credentials and simulator configuration remain outside repository']};writeFileSync(resolve(out,'isolated-seed.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({mode:'isolated',accounts:receipt.accountCount,services:receipt.serviceCount,receipt:'docs/reviews/test-workspace-159/isolated-seed.json',privateSimulatorConfig:simulatorPath}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
