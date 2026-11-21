/** Browser-only draft preview. No account login, writes, uploads or location publishing. */
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
const root=resolve('apps/web'),require=createRequire(resolve(root,'package.json'));
const {createServer}=await import(require.resolve('vite'));
const {default:vue}=await import(require.resolve('@vitejs/plugin-vue'));
const {default:tailwind}=await import(require.resolve('@tailwindcss/vite'));
const envDir='/tmp/loca220-empty-env';mkdirSync(envDir,{recursive:true});
const entry=`
import {createApp,h,ref} from 'vue';
import {createPinia} from 'pinia';
import Form from '/src/ui/components/ConnectionProfileForm.vue';
import Facts from '/src/ui/components/ConnectionFacts.vue';
import '/src/style.css';
const query=new URLSearchParams(location.search),pattern=query.get('pattern')||'itinerary',boat=query.get('water')!=='false';
document.documentElement.setAttribute('data-theme',query.get('theme')==='dark'?'dark':'light');
document.documentElement.classList.toggle('dark',query.get('theme')==='dark');
const points=[[105.7878,10.0320],[105.7900,10.0300],[105.7930,10.0260]];
const details=ref({schemaVersion:2,group:'transport',profileKind:'transport',movementPattern:pattern,movementSchemaVersion:1,vehicleType:boat?'boat':'bus',serviceAreaMode:'route',serviceRoute:{waypoints:points,waypointIds:['a','b','c'],vehicle:boat?'boat':'car',geometry:{type:'LineString',coordinates:points},distanceMeters:830,stops:pattern==='line'?[{id:'s1',waypointId:'a',waypointIndex:0,label:'Bến xuất phát · Kiểm thử giao diện',description:'Đón tại cổng chính, phía bên phải theo chiều đi.',activities:['pickup'],dwellSeconds:30,imageUrls:[]},{id:'s2',waypointId:'c',waypointIndex:2,label:'Bến kết thúc · Kiểm thử giao diện',activities:['dropoff'],dwellSeconds:null,imageUrls:[]}]:[]}});
const original=window.fetch.bind(window);window.fetch=(input,init)=>{if((init?.method||'GET')!=='GET')return Promise.resolve(new Response(JSON.stringify({message:'Bản xem thử không lưu dữ liệu'}),{status:405,headers:{'content-type':'application/json'}}));return original(input,init)};
createApp({render:()=>h('main',{style:'max-width:1100px;margin:auto;padding:24px;'},[
h('h1',{style:'font-size:24px;font-weight:600'},'LOCA · Cấu hình đường đi'),h('p',{style:'margin:12px 0 24px;color:var(--text-muted)'},'Bản xem thử cách ly · Không lưu dữ liệu'),
h('div',{class:'preview-grid'},[h('section',[h(Form,{group:'transport',locationType:'mobile',modelValue:details.value,'onUpdate:modelValue':v=>details.value=v})]),h('section',[h('h2',{style:'font-size:18px;font-weight:600;margin-bottom:16px'},'Khách xem'),h(Facts,{details:details.value})])])
])}).use(createPinia()).mount('#app');
`;
const virtual='\0service-movement-220';
const server=await createServer({configFile:false,root,envDir,resolve:{alias:{'@':resolve(root,'src')}},define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('http://127.0.0.1:5198/api')},plugins:[vue(),tailwind(),{
name:'service-movement-preview',resolveId(id){if(id==='virtual:service-movement-220')return virtual;},load(id){if(id===virtual)return entry;},
configureServer(server){server.middlewares.use(async(req,res,next)=>{
  if(req.url?.startsWith('/api/')){
    if(req.method!=='GET'){res.statusCode=405;res.end('Read only');return;}
    const path=req.url.slice(4);
    if(!['/map','/directions','/places/autocomplete','/places/detail','/geocode/reverse'].some(p=>path.split('?')[0]===p)){res.statusCode=404;res.end();return;}
    try{const response=await fetch('http://127.0.0.1:3000'+path);res.statusCode=response.status;res.setHeader('content-type','application/json');res.end(await response.text());}catch{res.statusCode=503;res.end('{}');}return;
  }
  if(req.url?.split('?')[0]!=='/')return next();
  res.setHeader('content-type','text/html;charset=utf-8');res.end('<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LOCA · Đường đi</title><style>.preview-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:32px}@media(max-width:700px){.preview-grid{grid-template-columns:1fr}}</style></head><body><div id="app"></div><script type="module" src="/@id/virtual:service-movement-220"></script></body></html>');
});}
}],server:{host:'127.0.0.1',port:5198,strictPort:true,fs:{allow:[resolve('.')]}}});
await server.listen();console.log('Read-only movement preview: http://127.0.0.1:5198/');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0)});
