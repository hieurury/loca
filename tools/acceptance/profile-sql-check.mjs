// PostgreSQL regression: prepare the actual profile INSERT from source in READ ONLY mode.
// No fixture rows are inserted and no runtime credentials are read.
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const source=readFileSync('apps/api/src/services/services.service.ts','utf8');
const method=source.slice(source.indexOf('async createService('));
const sql=method.match(/`(INSERT INTO service_profiles[\s\S]*?)`/)?.[1];
if(!sql)throw new Error('Profile INSERT not found; review this regression check');
try{
 execFileSync('docker',['exec','-i','loca-e2e-postgres-task121','psql','-X','-v','ON_ERROR_STOP=1','-U','loca_e2e','-d','loca_e2e_test','-At'],{input:`BEGIN READ ONLY;\nPREPARE task121_profile_insert AS ${sql};\nDEALLOCATE task121_profile_insert;\nROLLBACK;`,stdio:['pipe','pipe','pipe']});
 console.log('PASS Actual service-profile INSERT prepares on PostgreSQL; read-only transaction, zero rows written.');
}catch{console.error('Profile SQL preparation failed; details withheld. No rows inserted.');process.exitCode=1}
