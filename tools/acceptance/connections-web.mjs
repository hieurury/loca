// Task157 real UI against isolated API. No dotenv, fixture aliases or production proxy.
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'../..');
const target=process.argv[2];
const instance=process.argv.includes('--instance=159')?159:157;
let customerPoint;
if(instance===159){const plan=JSON.parse(readFileSync(resolve(root,'docs/reviews/test-workspace-159/account-plan.json'),'utf8'));customerPoint=plan.accounts.find(a=>a.kind==='customer')?.waypoints?.[0];if(!customerPoint||!Number.isFinite(customerPoint.lat)||!Number.isFinite(customerPoint.lng))throw Error('Task159 customer point is missing');}
if(!['web','admin','provider'].includes(target))throw new Error('Usage: node tools/acceptance/connections-web.mjs web|admin|provider');
const project=resolve(root,`apps/${target==='provider'?'web':target}`),require=createRequire(resolve(project,'package.json'));
const {createServer}=await import(require.resolve('vite'));
const {default:vue}=await import(require.resolve('@vitejs/plugin-vue'));
const {default:tailwind}=await import(require.resolve('@tailwindcss/vite'));
const envDir=`/tmp/loca-task${instance}-empty-env`;mkdirSync(envDir,{recursive:true,mode:0o700});
const port=target==='web'?5182:target==='provider'?5184:5183;
const server=await createServer({configFile:false,root:project,envDir,plugins:[vue(),tailwind()],
 resolve:{alias:{'@':resolve(project,'src')}},
 define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('http://127.0.0.1:3157'),...(customerPoint?{'import.meta.env.VITE_DEV_CUSTOMER_LAT':JSON.stringify(String(customerPoint.lat)),'import.meta.env.VITE_DEV_CUSTOMER_LNG':JSON.stringify(String(customerPoint.lng))}:{})},
 server:{host:'127.0.0.1',port,strictPort:true,fs:{allow:[root]},proxy:{'/uploads':{target:'http://127.0.0.1:3157',changeOrigin:true}}}
});
await server.listen();console.log(`Task${instance} isolated ${target}: http://127.0.0.1:${port}; API3157, no fixture aliases.`);
