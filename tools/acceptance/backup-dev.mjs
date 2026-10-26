// Explicitly authorized development backup. Never loads .env or prints database rows.
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv,createHash} from 'node:crypto';
function docker(args,input){try{return execFileSync('docker',args,{input,stdio:['pipe','pipe','pipe'],maxBuffer:256*1024*1024})}catch{throw new Error('Backup/restore Docker operation failed; output withheld to protect data.')}}
const container='loca-postgres';
const sql=(query,db)=>docker(['exec','-i',container,'sh','-c',db?'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -At':'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At',...(db?['psql',db]:[])],query).toString().trim();
const database=sql('SELECT current_database();');
if(database!=='loca_db')throw new Error('Unexpected development database; backup stopped');
if(sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid();")!=='0')throw new Error('Development clients are active; take a consistent maintenance window first');
const stamp=new Date().toISOString().replace(/[-:.]/g,'');
const base=join(homedir(),'.local/share/loca-db-backups',stamp);
const keyDir=join(homedir(),'.local/share/loca-backup-keys');
mkdirSync(base,{recursive:true,mode:0o700});mkdirSync(keyDir,{recursive:true,mode:0o700});
const key=randomBytes(32),iv=randomBytes(12),keyPath=join(keyDir,stamp+'.key');
writeFileSync(keyPath,key,{flag:'wx',mode:0o600});
const dump=docker(['exec',container,'sh','-c','exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner --no-acl']);
const cipher=createCipheriv('aes-256-gcm',key,iv),encrypted=Buffer.concat([cipher.update(dump),cipher.final()]);
const path=join(base,'loca_db.dump.aes256gcm');writeFileSync(path,encrypted,{flag:'wx',mode:0o600});
const tag=cipher.getAuthTag();
const manifest={database,container,createdAt:new Date().toISOString(),cipher:'AES-256-GCM',iv:iv.toString('hex'),tag:tag.toString('hex'),keyPath,sha256:createHash('sha256').update(encrypted).digest('hex'),restoreDatabase:'loca_restore_task121_'+Date.now(),restoreVerified:false};
writeFileSync(join(base,'manifest.json'),JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});
// Decrypt the saved file rather than reusing the original dump; verify recovery path.
const decrypt=createDecipheriv('aes-256-gcm',readFileSync(keyPath),Buffer.from(manifest.iv,'hex'));decrypt.setAuthTag(Buffer.from(manifest.tag,'hex'));
const recovered=Buffer.concat([decrypt.update(readFileSync(path)),decrypt.final()]);
if(!recovered.equals(dump))throw new Error('Backup integrity check failed');
docker(['exec',container,'sh','-c','exec createdb -U "$POSTGRES_USER" -T template0 "$1"','createdb',manifest.restoreDatabase]);
docker(['exec','-i',container,'sh','-c','exec pg_restore -U "$POSTGRES_USER" -d "$1" --no-owner --no-acl --exit-on-error','restore',manifest.restoreDatabase],recovered);
const tables=sql("SELECT quote_ident(tablename) FROM pg_tables WHERE schemaname='public' ORDER BY tablename;").split('\n').filter(Boolean);
const fingerprints={};
for(const table of tables){
 const query=`SELECT count(*)||'|'||coalesce(md5(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text))),'empty') FROM public.${table} t;`;
 const original=sql(query),restored=sql(query,manifest.restoreDatabase);
 if(original!==restored)throw new Error('Restore data verification failed; no schema applied');
 fingerprints[table]=original;
}
manifest.restoreVerified=true;manifest.publicTables=tables.length;manifest.fingerprints=fingerprints;
writeFileSync(join(base,'manifest.json'),JSON.stringify(manifest,null,2),{mode:0o600});
writeFileSync('/tmp/loca-task121-dev-backup.json',JSON.stringify({base}),{mode:0o600});
console.log('Encrypted backup and separate restore verified for '+tables.length+' public tables.');
console.log('Backup directory: '+base);console.log('Restore database: '+manifest.restoreDatabase);console.log('Original database unchanged; encryption key stored separately outside repository.');
