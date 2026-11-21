/** Read-only UI fixtures. No .env, credentials, database or real backend writes. */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const root=resolve(import.meta.dirname,'../..'),project=resolve(root,'apps/web');
const require=createRequire(resolve(project,'package.json'));
const {createServer}=await import(require.resolve('vite'));
const {default:vue}=await import(require.resolve('@vitejs/plugin-vue'));
const {default:tailwind}=await import(require.resolve('@tailwindcss/vite'));
const port=5195,envDir='/tmp/loca-189-empty-env';mkdirSync(envDir,{recursive:true});
const categories=[{id:'eco',name:'Khu sinh thái',is_active:true},{id:'history',name:'Di tích lịch sử',is_active:true}];
const features=Array.from({length:13},(_,i)=>({type:'Feature',id:`10000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,geometry:{type:'Point',coordinates:[105.78,10.03]},properties:{name:`Mẫu nghiệm thu ${i+1} · Địa điểm du lịch`,summary:'Dữ liệu mẫu cách ly để kiểm tra bố cục, bộ lọc và phân trang; không phải dữ liệu địa điểm đã xác minh.',address:'Môi trường nghiệm thu cách ly',categories:[categories[i%2]],media:[]}}));
const server=await createServer({configFile:false,root:project,envDir,plugins:[vue(),tailwind(),{name:'read-only-189-fixture',configureServer(s){s.middlewares.use((req,res,next)=>{
 if(!req.url?.startsWith('/fixture/'))return next();
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='GET'){res.statusCode=405;res.end('{}');return;}
 const url=new URL(req.url,'http://localhost');const path=url.pathname.slice('/fixture'.length);
 if(path==='/tourism/categories'){res.end(JSON.stringify(categories));return;}
 if(path==='/tourism/places'){
  const q=url.searchParams.get('q')||'',cat=url.searchParams.get('category_id'),page=Number(url.searchParams.get('page')||1),limit=Number(url.searchParams.get('limit')||12);
  if(q==='loi'){res.statusCode=503;res.end('{"message":"Lỗi fixture có chủ đích"}');return;}
  const list=features.filter(f=>f.properties.name.includes(q)&&(!cat||f.properties.categories[0].id===cat));
  res.end(JSON.stringify({type:'FeatureCollection',features:list.slice((page-1)*limit,page*limit),total:list.length,page,limit}));return;
 }
 if(path.startsWith('/tourism/places/')){res.end(JSON.stringify(features.find(f=>f.id===path.split('/').at(-1))??null));return;}
 res.end('{}');
 });}}],resolve:{alias:{'@':resolve(project,'src')}},define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify(`http://127.0.0.1:${port}/fixture`)},server:{host:'127.0.0.1',port,strictPort:true,fs:{allow:[root]}}});
await server.listen();console.log(`Read-only fixtures: http://127.0.0.1:${port}/catalog`);
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0)});
