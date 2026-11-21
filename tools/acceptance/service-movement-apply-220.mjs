// Apply only the already prepared profile JSON. No Directions or external requests.
import {readFileSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const {readMain}=await import(pathToFileURL(resolve('tools/simulator/report/snapshot.mjs')).href);
const prepared=JSON.parse(readFileSync('/tmp/loca220-prepared-services.json','utf8'));
if(!process.argv.includes('--apply')){console.log(JSON.stringify({mode:'plan',services:prepared.map(({name,pattern})=>({name,pattern}))}));process.exit(0);}
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
let token,refreshToken,stage='start';
async function api(path,method='GET',body){
 const response=await fetch('http://127.0.0.1:3000'+path,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Local API HTTP '+response.status);
 return response.json();
}
function write(sql){try{return execFileSync('docker',['exec','-i','loca-postgres','sh','-c','exec psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'],{input:sql,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();}catch{throw Error('Profile transaction failed; details withheld');}}
try{
 if(!prepared.length){console.log('No pending normalization');process.exit(0);}
 // Extract credentials for the existing Admin only. Never sign in as a service owner.
 const line=readFileSync(join(homedir(),'.local/share/loca-controlled-accounts/user-table-2026-11-19.txt'),'utf8').split(/\r?\n/).find(line=>line.split('|')[1]?.trim()==='Admin');
 if(!line)throw Error('Missing controlled Admin');
 const cells=line.split('|').map(v=>v.trim());
 stage='Admin login';const auth=await api('/auth/login','POST',{email:cells[2],password:cells[3]});token=auth.accessToken;refreshToken=auth.refreshToken;
 const admin=await api('/auth/me');if(admin.role!=='ADMIN')throw Error('Admin required');
 let sql='BEGIN;\n';
 for(const p of prepared){
  sql+=`DO $$ BEGIN PERFORM 1 FROM services WHERE id=${lit(p.id)}::uuid AND published_profile_id=${lit(p.sourceProfile)}::uuid AND deleted_at IS NULL FOR UPDATE; IF NOT FOUND OR EXISTS(SELECT 1 FROM service_profiles WHERE service_id=${lit(p.id)}::uuid AND status='PENDING') THEN RAISE EXCEPTION 'Concurrent profile change'; END IF; END $$;\n`;
  sql+=`INSERT INTO service_profiles(id,service_id,version_no,name,description,avatar_url,background_url,phone,website,address,base_location,connection_details,status,created_at) SELECT ${lit(p.newProfile)}::uuid,old.service_id,(SELECT max(version_no)+1 FROM service_profiles WHERE service_id=old.service_id),old.name,old.description,old.avatar_url,old.background_url,old.phone,old.website,old.address,NULL,${lit(JSON.stringify(p.details))}::jsonb,'PENDING',clock_timestamp() FROM service_profiles old WHERE old.id=${lit(p.sourceProfile)}::uuid;\n`;
  sql+=`INSERT INTO admin_audit_logs(admin_id,action,target_type,target_id,metadata) VALUES(${lit(admin.id)}::uuid,'prepare_service_movement','service_profiles',${lit(p.newProfile)}::uuid,${lit(JSON.stringify({task:220,serviceId:p.id,sourceProfileId:p.sourceProfile,movementPattern:p.pattern,source:'user_approved_configuration'}))}::jsonb);\n`;
 }
 stage='rollback rehearsal';write(sql+'ROLLBACK;');
 stage='prepare profiles';write(sql+'COMMIT;');
 const receipt={task:220,at:new Date().toISOString(),services:prepared.map(({details,...p})=>({...p,approved:false}))};
 const save=()=>writeFileSync('/tmp/loca220-normalize-receipt.json',JSON.stringify(receipt,null,2),{mode:0o600});save();
 for(const p of receipt.services){stage='approve '+p.name;await api(`/services/${p.id}/profiles/${p.newProfile}/approve`,'POST');p.approved=true;save();}
 stage='verify';
 const rows=JSON.parse(readMain(`SELECT coalesce(json_agg(json_build_object('id',s.id,'name',p.name,'profile',p.id,'pattern',p.connection_details->>'movementPattern','mobile',p.base_location IS NULL,'pending',(SELECT count(*) FROM service_profiles x WHERE x.service_id=s.id AND x.status='PENDING'))),'[]') FROM services s JOIN service_profiles p ON p.id=s.published_profile_id WHERE s.id IN (${prepared.map(p=>lit(p.id)+'::uuid').join(',')});`));
 if(rows.length!==prepared.length||rows.some(v=>!v.mobile||v.pending||!prepared.some(p=>p.newProfile===v.profile&&p.pattern===v.pattern)))throw Error('Verification failed');
 console.log(JSON.stringify({verified:rows.map(({name,pattern})=>({name,pattern})),previousProfilesPreserved:true,receipt:'/tmp/loca220-normalize-receipt.json'}));
}catch(error){console.error(JSON.stringify({stage,error:error.message}));process.exitCode=1;}
finally{if(token&&refreshToken){try{await api('/auth/logout','POST',{refreshToken});}catch{console.error('Task Admin session logout failed');process.exitCode=1;}}}
