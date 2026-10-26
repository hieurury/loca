// Read-only post-rollout preservation check; no row contents or credentials are output.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
const receipt=JSON.parse(readFileSync('/tmp/loca-task121-dev-rollout.json','utf8'));
const manifest=JSON.parse(readFileSync(join(receipt.backup,'manifest.json'),'utf8'));
function sql(query){try{return execFileSync('docker',['exec','-i','loca-postgres','sh','-c','exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At'],{input:query,stdio:['pipe','pipe','pipe']}).toString().trim()}catch{throw new Error('Read-only database check failed; details withheld')}}
let checked=0;
for(const [table,expected] of Object.entries(manifest.fingerprints)){
 if(!/^"?[a-z_]+"?$/.test(table))throw new Error('Unexpected table identifier');
 const actual=sql(`SELECT count(*)||'|'||coalesce(md5(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text))),'empty') FROM public.${table} t;`);
 if(actual!==expected)throw new Error('Existing public content differs from pre-rollout backup; investigate concurrent changes');
 checked++;
}
console.log('Original public tables still match pre-rollout backup: '+checked);
console.log('Booking tables: '+sql("SELECT count(*) FROM pg_tables WHERE schemaname='booking';"));
