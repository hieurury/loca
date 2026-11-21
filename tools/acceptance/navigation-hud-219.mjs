/** UI-only component preview; no account, backend commands or location changes.
 * node tools/acceptance/navigation-hud-219.mjs
 * /?theme=dark&state=near|loading|error|mobile|long
 */
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
const root=resolve('apps/web'),require=createRequire(resolve(root,'package.json'));
const {createServer}=await import(require.resolve('vite'));
const {default:vue}=await import(require.resolve('@vitejs/plugin-vue'));
const {default:tailwind}=await import(require.resolve('@tailwindcss/vite'));
const envDir='/tmp/loca219-empty-env';mkdirSync(envDir,{recursive:true});
const entry=`
import {createApp,h,reactive} from 'vue';
import Hud from '/src/ui/components/NavigationHudBar.vue';
import '/src/style.css';
const query=new URLSearchParams(location.search),state=query.get('state') || 'ready';
document.documentElement.setAttribute('data-theme',query.get('theme')==='dark'?'dark':'light');
document.documentElement.classList.toggle('dark',query.get('theme')==='dark');
const service={id:'ui-preview-only',name:state==='long'?'Dịch vụ sửa chữa & cứu hộ lưu động — hỗ trợ phương tiện tại chỗ':'Cứu hộ 24h',categorySlug:'sua-chua-cuu-ho',locationType:state==='mobile'?'mobile':'fixed',address:'Đường A4, KDC Hưng Phú 1, Hưng Phú, Cái Răng, Cần Thơ'};
const session=reactive({isActive:true,isLoading:state==='loading',service,vehicle:'bike',durationText:state==='long'?'1 giờ 12 phút':'13 phút',distanceText:'4.44 km',distanceMeters:state==='near'?84.6:4440,isNearApproach:state==='near',errorMessage:state==='error'?'Chưa tải được đường đi. Vui lòng thử lại sau.':null});
const events=reactive({last:''});
createApp({render:()=>h('main',{class:'map-page','data-map-workspace':'',style:'min-height:100dvh;background:var(--bg-app)'},[
 h('p',{style:'padding:20px;color:var(--text-muted);font-size:13px'},'Kiểm thử giao diện cách ly · '+state+' · '+(query.get('theme') || 'light')),
 h(Hud,{session,onStop:()=>{events.last='Dừng';session.isActive=false},onSwitchVehicle:vehicle=>{session.vehicle=vehicle;events.last=vehicle},onNavigateExternal:()=>{events.last='Bản đồ ngoài'}}),
 h('p',{role:'status',style:'padding:0 20px;color:var(--text-muted);font-size:13px'},events.last)
])}).mount('#app');
`;
const virtual='\0navigation-hud-219';
const server=await createServer({configFile:false,root,envDir,resolve:{alias:{'@':resolve(root,'src')}},plugins:[vue(),tailwind(),{
 name:'isolated-navigation-hud-preview',
 resolveId(id){if(id==='virtual:navigation-hud-219')return virtual;},
 load(id){if(id===virtual)return entry;},
 configureServer(server){server.middlewares.use((req,res,next)=>{if(req.url?.split('?')[0]!=='/')return next();res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LOCA · Kiểm thử điều hướng</title></head><body><div id="app"></div><script type="module" src="/@id/virtual:navigation-hud-219"></script></body></html>');});},
}],server:{host:'127.0.0.1',port:5199,strictPort:true,fs:{allow:[resolve('.')]}}});
await server.listen();console.log('UI-only navigation preview: http://127.0.0.1:5199/');
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0)});
