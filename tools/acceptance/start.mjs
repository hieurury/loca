// Explicitly isolated local acceptance environment. Never loads .env or production fixtures.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..');
const require = createRequire(resolve(root, 'apps/api/package.json'));
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const configPath = '/tmp/loca-task121-acceptance.json';
let config;
try { config = JSON.parse(readFileSync(configPath,'utf8')); } catch {
 config = { password:randomBytes(24).toString('hex'), jwt:randomBytes(48).toString('hex'), refresh:randomBytes(48).toString('hex'), accountPassword:randomBytes(24).toString('hex') };
 writeFileSync(configPath, JSON.stringify(config), {mode:0o600});
}
const docker = (args, input) => { try { return execFileSync('docker',args,{input,stdio:['pipe','pipe','pipe']}).toString(); } catch { throw new Error('Docker acceptance operation failed; arguments withheld to protect generated credentials.'); } };
for (const [name, image, port, env] of [
 ['loca-e2e-postgres-task121','postgis/postgis:16-3.4-alpine','127.0.0.1:55439:5432',['-e','POSTGRES_USER=loca_e2e','-e','POSTGRES_DB=loca_e2e_test','-e',`POSTGRES_PASSWORD=${config.password}`]],
 ['loca-e2e-redis-task121','redis:7-alpine','127.0.0.1:56389:6379',[]],
]) {
 try { docker(['container','inspect',name]); } catch { docker(['run','-d','--name',name,'-p',port,...env,image]); }
}
for(let i=0;i<50;i++) { try { docker(['exec','loca-e2e-postgres-task121','pg_isready','-U','loca_e2e','-d','loca_e2e_test']); break; } catch { await new Promise(r=>setTimeout(r,300)); } }
const exists = docker(['exec','loca-e2e-postgres-task121','psql','-U','loca_e2e','-d','loca_e2e_test','-Atc',"SELECT to_regclass('public.users') IS NOT NULL"]).trim();
if(exists!=='t') docker(['exec','-i','loca-e2e-postgres-task121','psql','-v','ON_ERROR_STOP=1','-U','loca_e2e','-d','loca_e2e_test'], readFileSync(resolve(root,'apps/api/src/database/schema/init.sql')));
docker(['exec','-i','loca-e2e-postgres-task121','psql','-v','ON_ERROR_STOP=1','-U','loca_e2e','-d','loca_e2e_test'],readFileSync(resolve(root,'apps/api/src/service-requests/persistence/schema.sql')));
Object.assign(process.env,{NODE_ENV:'test',DATABASE_HOST:'127.0.0.1',DATABASE_PORT:'55439',DATABASE_USER:'loca_e2e',DATABASE_NAME:'loca_e2e_test',DATABASE_PASSWORD:config.password,JWT_ACCESS_SECRET:config.jwt,JWT_REFRESH_SECRET:config.refresh,REQUIRE_EMAIL_VERIFICATION:'false',REDIS_HOST:'127.0.0.1',REDIS_PORT:'56389',REDIS_PASSWORD:'',BOOKING_SIMULATION:'true',CORS_ORIGINS:'http://localhost:5180,http://localhost:5181'});
const { AppModule } = await import(resolve(root,'apps/api/dist/app.module.js'));
const app=await NestFactory.create(AppModule,{logger:['error','warn']});
// Optional explicit loopback proxy to the project's running map service. Secrets remain there.
if(process.env.LOCA_RUNTIME_MAP_URL){
 const base=new URL(process.env.LOCA_RUNTIME_MAP_URL);
 if(base.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(base.hostname)||base.username||base.password)throw new Error('Map runtime proxy must be an explicit unauthenticated loopback origin');
 const {MapService}=await import(resolve(root,'apps/api/dist/map/map.service.js'));
 const {ServiceUnavailableException}=require('@nestjs/common');
 const map=app.get(MapService);
 const proxy=async(path,params={})=>{const url=new URL(path,base);for(const [k,v] of Object.entries(params))url.searchParams.set(k,String(v));try{const response=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!response.ok)throw new Error();return await response.json()}catch{throw new ServiceUnavailableException('Nguồn bản đồ runtime chưa khả dụng')}};
 map.getMap=()=>proxy('/map');
 map.getDirections=(origin,destination,vehicle='bike')=>proxy('/directions',{origin,destination,vehicle});
 console.log('Map/directions use approved loopback runtime proxy; keys are not copied.');
}
app.useGlobalPipes(new ValidationPipe({whitelist:true,transform:true,forbidNonWhitelisted:true}));
app.enableCors({origin:['http://localhost:5180','http://localhost:5181'],credentials:true});
await app.listen(3100,'127.0.0.1');
writeFileSync('/tmp/loca-task121-ready','ready');
console.log('LOCA isolated acceptance API: http://127.0.0.1:3100; PostgreSQL 55439; Redis 56389. No existing database touched.');
