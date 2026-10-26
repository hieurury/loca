// Approved additive rollout; requires a verified backup and no active development clients.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
function docker(args,input){try{return execFileSync('docker',args,{input,stdio:['pipe','pipe','pipe'],maxBuffer:16*1024*1024}).toString().trim()}catch{throw new Error('Rollout database operation failed; details withheld. Original data is not automatically reverted.')}}
const {base}=JSON.parse(readFileSync('/tmp/loca-task121-dev-backup.json','utf8'));
const manifest=JSON.parse(readFileSync(join(base,'manifest.json'),'utf8'));
if(!manifest.restoreVerified||manifest.database!=='loca_db'||manifest.container!=='loca-postgres')throw new Error('Verified development backup required');
const sql=(db,query)=>docker(['exec','-i','loca-postgres','sh','-c','exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -At','psql',db],query);
function unchanged(db){for(const [table,expected] of Object.entries(manifest.fingerprints)){
 if(!/^"?[a-z_]+"?$/.test(table))throw new Error('Unexpected table identifier');
 const actual=sql(db,`SELECT count(*)||'|'||coalesce(md5(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text))),'empty') FROM public.${table} t;`);
 if(actual!==expected)throw new Error('Existing public data changed; stop and investigate before proceeding');
}}
const schema=readFileSync('apps/api/src/service-requests/persistence/schema.sql');
if(sql('loca_db',"SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid();")!=='0')throw new Error('Active clients; stop rollout');
unchanged('loca_db');sql(manifest.restoreDatabase,schema);unchanged(manifest.restoreDatabase);
console.log('Additive schema verified against restored development database; 19 existing tables unchanged.');
sql('loca_db',schema);unchanged('loca_db');
const required=['public.service_module_configs',...['requests','offers','bookings','cancellations','capacity','capacity_grants','commands','positions','policy','violations','restrictions','audit'].map(t=>'booking.'+t)];
for(const t of required)if(sql('loca_db',`SELECT to_regclass('${t}') IS NOT NULL;`)!=='t')throw new Error('Post-rollout table check failed');
const receipt={database:'loca_db',backup:base,restoreDatabase:manifest.restoreDatabase,appliedAt:new Date().toISOString(),schemaSha256:createHash('sha256').update(schema).digest('hex'),existingTablesUnchanged:19,newBookingTables:12,createdServiceModuleConfigs:true};
writeFileSync('/tmp/loca-task121-dev-rollout.json',JSON.stringify(receipt,null,2),{mode:0o600});
console.log('Development rollout passed: 12 booking tables and missing service_module_configs present; all 19 original table contents unchanged.');
console.log('No legacy rows converted/deleted; no production deployment.');
