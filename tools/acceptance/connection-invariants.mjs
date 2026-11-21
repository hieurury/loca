#!/usr/bin/env node
/** Task157 explicit isolated PostgreSQL invariants; never reads env or the current app database. */
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';

const {values}=parseArgs({options:{'run-isolated':{type:'boolean'},help:{type:'boolean'}}});
if(values.help){console.log('Run node tools/acceptance/connection-invariants.mjs --run-isolated after approved Task157 fixture setup. Tests run in a rolled-back transaction on loca-task157-postgres only. No credentials or row contents are printed.');process.exit(0);}
if(!values['run-isolated'])throw Error('Explicit --run-isolated required');
const config=JSON.parse(readFileSync('/tmp/loca-task157-isolated.json','utf8'));
if(config.container!=='loca-task157-postgres'||config.database!=='loca_task157'||config.user!=='loca_task157')throw Error('Refusing an unexpected database target');
const changes=[
 ['null snapshot ID',"jsonb_set(data,'{id}','null'::jsonb)"],
 ['null snapshot kind',"jsonb_set(data,'{kind}','null'::jsonb)"],
 ['null snapshot customer',"jsonb_set(data,'{customerId}','null'::jsonb)"],
 ['null snapshot status',"jsonb_set(data,'{status}','null'::jsonb)"],
 ['null snapshot version',"jsonb_set(data,'{version}','null'::jsonb)"],
 ['null details',"jsonb_set(data,'{details}','null'::jsonb)"],
 ['null offers',"jsonb_set(data,'{offers}','null'::jsonb)"],
 ['object offers',"jsonb_set(data,'{offers}','{}'::jsonb)"],
 ['array details',"jsonb_set(data,'{details}','[]'::jsonb)"],
 ['missing offers key',"data-'offers'"],
 ['version mismatch',"jsonb_set(data,'{version}','2'::jsonb)"],
 ['provider mirror mismatch',"jsonb_set(data,'{providerId}',to_jsonb(customer_id::text))"],
];
const attempts=changes.map(([label,value])=>`accepted:=false; BEGIN UPDATE connection_workflows.sessions SET data=${value} WHERE id=sid; accepted:=true; EXCEPTION WHEN check_violation THEN NULL; END; IF accepted THEN RAISE EXCEPTION 'Invariant accepted: ${label}'; END IF; RAISE NOTICE 'PASS session: ${label}';`).join('\n');
const reportChanges=[['null report id',"jsonb_set(data,'{id}','null'::jsonb)"],['null report status',"jsonb_set(data,'{status}','null'::jsonb)"],['null report version',"jsonb_set(data,'{version}','null'::jsonb)"],['null history',"jsonb_set(data,'{history}','null'::jsonb)"],['null evidence',"jsonb_set(data,'{evidence}','null'::jsonb)"],['object history',"jsonb_set(data,'{history}','{}'::jsonb)"],['null statement',"jsonb_set(data,'{statement}','null'::jsonb)"],['report version mismatch',"jsonb_set(data,'{version}','2'::jsonb)"]];
const reportAttempts=reportChanges.map(([label,value])=>`accepted:=false; BEGIN UPDATE connection_workflows.reports SET data=${value} WHERE id=rid; accepted:=true; EXCEPTION WHEN check_violation THEN NULL; END; IF accepted THEN RAISE EXCEPTION 'Invariant accepted: ${label}'; END IF; RAISE NOTICE 'PASS report: ${label}';`).join('\n');
const sql=`BEGIN;
DO $test$
DECLARE sid uuid:=gen_random_uuid();rid uuid:=gen_random_uuid();cid uuid;pid uuid;svc uuid;accepted boolean;unchanged boolean;now_at timestamptz:=clock_timestamp();
BEGIN
 SELECT id,owner_id INTO svc,pid FROM public.services WHERE deleted_at IS NULL LIMIT 1;
 SELECT id INTO cid FROM public.users WHERE id<>pid AND deleted_at IS NULL LIMIT 1;
 IF svc IS NULL OR cid IS NULL THEN RAISE EXCEPTION 'Isolated fixtures not ready'; END IF;
 INSERT INTO connection_workflows.sessions(id,kind,customer_id,service_id,provider_id,status,version,data,created_at,updated_at)
 VALUES(sid,'PREORDER',cid,svc,pid,'PENDING',1,jsonb_build_object('id',sid,'kind','PREORDER','customerId',cid,'serviceId',svc,'providerId',pid,'status','PENDING','version',1,'details','{}'::jsonb,'offers','[]'::jsonb),now_at,now_at);
 ${attempts}
 accepted:=false;BEGIN UPDATE connection_workflows.sessions SET status='PICKED_UP',data=jsonb_set(data,'{status}','"PICKED_UP"'::jsonb) WHERE id=sid;accepted:=true;EXCEPTION WHEN check_violation THEN NULL;END;IF accepted THEN RAISE EXCEPTION 'Preorder accepted collection-only status';END IF;RAISE NOTICE 'PASS preorder cannot use collection status';
 INSERT INTO connection_workflows.reports(id,session_id,reporter_id,subject_id,status,version,data,created_at) VALUES(rid,sid,cid,pid,'OPEN',1,jsonb_build_object('id',rid,'sessionId',sid,'reporterId',cid,'subjectId',pid,'status','OPEN','version',1,'history','[]'::jsonb,'evidence','[]'::jsonb,'statement','Isolated invariant check'),now_at);
 ${reportAttempts}
 SELECT version=1 AND status='PENDING' AND data->>'status'='PENDING' INTO unchanged FROM connection_workflows.sessions WHERE id=sid;
 IF NOT unchanged THEN RAISE EXCEPTION 'Rejected update altered session';END IF;RAISE NOTICE 'PASS failed updates preserve snapshot';
 accepted:=false;BEGIN INSERT INTO connection_workflows.positions(session_id,actor_id,latitude,longitude,updated_at) VALUES(sid,pid,91,105,now_at);accepted:=true;EXCEPTION WHEN check_violation THEN NULL;END;IF accepted THEN RAISE EXCEPTION 'Invalid latitude accepted';END IF;RAISE NOTICE 'PASS invalid latitude rejected';
 accepted:=false;BEGIN INSERT INTO connection_workflows.events(session_id,version,actor_id,type,data,created_at) VALUES(sid,1,cid,'message','{}'::jsonb,now_at),(sid,1,cid,'message','{}'::jsonb,now_at);accepted:=true;EXCEPTION WHEN unique_violation THEN NULL;END;IF accepted THEN RAISE EXCEPTION 'Duplicate event version accepted';END IF;RAISE NOTICE 'PASS duplicate event version rejected atomically';
 IF EXISTS(SELECT 1 FROM connection_workflows.events WHERE session_id=sid) THEN RAISE EXCEPTION 'Failed multiinsert left partial event';END IF;RAISE NOTICE 'PASS failed multiinsert rolls back all events';
END $test$;
ROLLBACK;`;
try{
 const output=execFileSync('docker',['exec','-i',config.container,'psql','-X','-v','ON_ERROR_STOP=1','-U',config.user,'-d',config.database],{input:sql,encoding:'utf8',stdio:['pipe','pipe','pipe']});
 // psql emits NOTICE on stderr, execFileSync returns only stdout. Successful ON_ERROR_STOP exit proves each explicit assertion reached.
 const checks=changes.length+reportChanges.length+5;
 const receipt={scope:'Task157 isolated SQL invariants',container:config.container,database:config.database,checks,passed:true,transaction:'ROLLBACK',at:new Date().toISOString()};
 writeFileSync('/tmp/loca-task157-invariant-receipt.json',JSON.stringify(receipt,null,2));
 console.log(`PASS ${checks} isolated PostgreSQL invariants; transaction rolled back. Receipt /tmp/loca-task157-invariant-receipt.json`);
}catch(error){
 // SQL is synthetic and contains no credentials; extract only assertion/check labels, never rows or connection options.
 const lines=String(error.stderr||'').split('\n').filter(x=>x.startsWith('ERROR:')||x.startsWith('NOTICE:  PASS')).map(x=>x.slice(0,200));
 console.error(lines.join('\n')||'Isolated SQL validation failed; details withheld');process.exitCode=1;
}
