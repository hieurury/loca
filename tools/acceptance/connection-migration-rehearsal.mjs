#!/usr/bin/env node
// Restore the current schema ONLY into a separate isolated database, never its data.
import{readFileSync,writeFileSync}from'node:fs';import{execFileSync}from'node:child_process';import{createHash}from'node:crypto';
if(!process.argv.includes('--run-isolated'))throw Error('Explicit isolated execution required');
const c=JSON.parse(readFileSync('/tmp/loca-task157-isolated.json'));
if(c.scope!=='loca-task157-isolated'||c.container!=='loca-task157-postgres'||c.database!=='loca_task157')throw Error('scope');
function docker(args,input){try{return execFileSync('docker',args,{input,stdio:['pipe','pipe','pipe'],maxBuffer:32*1024*1024}).toString();}catch{throw Error('Schema rehearsal operation failed; details withheld');}}
if(docker(['inspect','--format','{{index .Config.Labels "loca.acceptance"}}',c.container]).trim()!=='task157')throw Error('label');
const database='loca_task158_rehearsal_'+Date.now();
const schema=docker(['exec','loca-postgres','sh','-c','exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --schema-only --no-owner --no-acl']);
// Schema stays in process memory; no .env, rows, credentials or dump persisted.
docker(['exec',c.container,'createdb','-U',c.user,'-T','template0',database]);
const sql=input=>docker(['exec','-i',c.container,'psql','-X','-v','ON_ERROR_STOP=1','-U',c.user,'-d',database,'-At'],input);
sql(schema);
const signature=()=>sql("SELECT md5(string_agg(c.relname||':'||a.attname||':'||format_type(a.atttypid,a.atttypmod)||':'||a.attnotnull,',' ORDER BY c.relname,a.attnum)) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped WHERE n.nspname='public' AND c.relkind='r';").trim();
const before=signature(),migrations=['20261029_connection_workflows.sql','20261030_catalog_integrity.sql'];
for(let pass=0;pass<2;pass++)for(const file of migrations)sql(readFileSync('apps/api/src/database/migrations/'+file,'utf8'));
if(signature()!==before)throw Error('Public columns unexpectedly changed');
const tables=sql("SELECT count(*) FROM pg_tables WHERE schemaname='connection_workflows';").trim();if(tables!=='5')throw Error('workflow tables');
const validated=sql("SELECT count(*) FROM pg_constraint WHERE conname IN ('fk_services_published_profile_owner','fk_service_module_config_code') AND convalidated;").trim();if(validated!=='2')throw Error('FK validation');
const receipt={at:new Date().toISOString(),scope:c.scope,source:'current loca_db schema only; no data copied',isolatedDatabase:database,migrations:migrations.map(file=>({file,sha256:createHash('sha256').update(readFileSync('apps/api/src/database/migrations/'+file)).digest('hex')})),checks:['Current schema restored into isolated database','Both migrations applied','Both migrations safely reapplied','Public table columns unchanged','Five workflow tables created','Both catalog FKs validated'],passed:6,limitations:['Schema-only restore; full data backup/restore remains a rollout action','Current database received only read-only pg_dump']};writeFileSync('docs/reviews/connection-followup-158/migration-rehearsal.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({passed:receipt.passed,isolatedDatabase:database}));
