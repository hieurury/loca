// Read-only readiness check. Supply connection variables securely; never reads .env.
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../apps/api/package.json',import.meta.url));
const {Client}=require('pg');
const required=['DATABASE_HOST','DATABASE_PORT','DATABASE_NAME','DATABASE_USER','DATABASE_PASSWORD'];
const missing=required.filter(k=>!process.env[k]);
if(missing.length){console.error('Missing explicit environment variables: '+missing.join(', '));process.exit(2)}
const client=new Client({host:process.env.DATABASE_HOST,port:Number(process.env.DATABASE_PORT),database:process.env.DATABASE_NAME,user:process.env.DATABASE_USER,password:process.env.DATABASE_PASSWORD,connectionTimeoutMillis:5000});
try{
 await client.connect();await client.query('BEGIN READ ONLY');
 const requiredTables=['public.users','public.services','public.service_types','public.service_presence','public.service_module_configs','public.service_type_modules','public.config_modules',...['requests','offers','bookings','cancellations','capacity','capacity_grants','commands','positions','policy','violations','restrictions','audit'].map(t=>'booking.'+t)];
 const absent=[];
 for(const table of requiredTables){const {rows}=await client.query('SELECT to_regclass($1) IS NOT NULL AS present',[table]);if(!rows[0].present)absent.push(table)}
 console.log('Required schema tables: '+(absent.length?'MISSING '+absent.join(', '):'present'));
 if(!absent.length){
  const {rows}=await client.query("SELECT count(*)::int AS count FROM booking.policy WHERE module_code='ride_hailing'");
  console.log('Booking policy: '+(rows[0].count===1?'present':'missing'));if(rows[0].count!==1)process.exitCode=1;
 }
 if(absent.length)process.exitCode=1;
 console.log('Read-only check; no schema, configuration or data changed.');await client.query('ROLLBACK');
}catch{console.error('Readiness check failed; connection details withheld.');process.exitCode=1}finally{await client.end().catch(()=>{})}
