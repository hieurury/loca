#!/usr/bin/env node
// Read-only release gate. No startup migration or .env access.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const current=process.argv.includes('--current-read-only'),isolated=process.argv.includes('--isolated');
if(current===isolated)throw Error('Choose --current-read-only or --isolated');
let container='loca-postgres',dbName,user;
if(isolated){const c=JSON.parse(readFileSync('/tmp/loca-task157-isolated.json'));if(c.scope!=='loca-task157-isolated'||c.container!=='loca-task157-postgres'||c.database!=='loca_task157')throw Error('scope');container=c.container;dbName=c.database;user=c.user;}
function query(sql){try{const args=isolated?['exec','-i',container,'psql','-X','-v','ON_ERROR_STOP=1','-U',user,'-d',dbName,'-At']:['exec','-i',container,'sh','-c','exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'];return execFileSync('docker',args,{input:'BEGIN READ ONLY;\n'+sql+'\nROLLBACK;',stdio:['pipe','pipe','pipe']}).toString().split('\n').filter(x=>x!=='BEGIN'&&x!=='ROLLBACK'&&x).join('\n');}catch{throw Error('Read-only release check failed; details withheld');}}
const base=JSON.parse(query(`SELECT json_build_object('database',current_database(),'wrongProfileOwner',(SELECT count(*) FROM services s JOIN service_profiles p ON p.id=s.published_profile_id WHERE p.service_id<>s.id),'missingProfile',(SELECT count(*) FROM services s LEFT JOIN service_profiles p ON p.id=s.published_profile_id WHERE s.published_profile_id IS NOT NULL AND p.id IS NULL),'unknownModule',(SELECT count(*) FROM service_module_configs sm LEFT JOIN config_modules cm ON cm.code=sm.module_code WHERE cm.id IS NULL),'schemaExists',to_regnamespace('connection_workflows') IS NOT NULL);`));
if(base.database!==(isolated?'loca_task157':'loca_db'))throw Error('Unexpected database');
if(base.wrongProfileOwner||base.missingProfile||base.unknownModule)throw Error('Existing data violates migration preconditions');
const signatureSql=`SELECT json_build_object(
'columns',(SELECT json_agg(t ORDER BY t.rel,t.attnum) FROM (SELECT c.relname rel,a.attnum,a.attname,format_type(a.atttypid,a.atttypmod) type,a.attnotnull FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped WHERE n.nspname='connection_workflows' AND c.relkind='r') t),
'constraints',(SELECT json_agg(t ORDER BY t.rel,t.name) FROM (SELECT cl.relname rel,c.conname name,c.convalidated validated,pg_get_constraintdef(c.oid) definition FROM pg_constraint c JOIN pg_class cl ON cl.oid=c.conrelid JOIN pg_namespace n ON n.oid=cl.relnamespace WHERE n.nspname='connection_workflows') t),
'indexes',(SELECT json_agg(t ORDER BY t.tablename,t.indexname) FROM (SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='connection_workflows') t));`;
const referencePath='docs/reviews/connection-followup-158/workflow-schema-signature.json';
let structure='not present; fresh migration required',privileges='verify after migration using API role';
if(base.schemaExists){
 const signature=JSON.parse(query(signatureSql));
 if(isolated&&process.argv.includes('--capture-reference'))writeFileSync(referencePath,JSON.stringify(signature,null,2)+'\n');
 const expected=JSON.parse(readFileSync(referencePath,'utf8'));
 if(JSON.stringify(signature)!==JSON.stringify(expected))throw Error('Workflow schema differs from approved isolated structure');
 structure='columns, validated constraints and indexes match isolated reference';
 const allowed=query("SELECT has_schema_privilege(current_user,'connection_workflows','USAGE') AND bool_and(has_table_privilege(current_user,tablename::text,permission)) FROM (SELECT format('%I.%I',schemaname,tablename) tablename FROM pg_tables WHERE schemaname='connection_workflows') t CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) p(permission);");
 if(allowed!=='t')throw Error('Database execution role lacks required schema/table privileges');privileges='execution role USAGE/DML verified; API must use same role or repeat check as API role';
}
const migrations=['20261029_connection_workflows.sql','20261030_catalog_integrity.sql'].map(file=>({file,sha256:createHash('sha256').update(readFileSync('apps/api/src/database/migrations/'+file)).digest('hex')}));
const receipt={at:new Date().toISOString(),mode:'READ ONLY',scope:isolated?'loca-task157-isolated':'current loca_db',checks:base,structure,privileges,migrations};
const output='docs/reviews/connection-followup-158/'+(isolated?'isolated-release-preflight':'current-release-preflight')+'.json';writeFileSync(output,JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({scope:receipt.scope,pass:true,schemaExists:base.schemaExists,structure,privileges}));
