import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseAccounts,publicPlan,seedPrivatePaths} from './account-seed-159.mjs';
const fixture=()=>Array.from({length:10},(_,i)=>`| ${i===0?'Khách hàng':i===6?'Admin':'Provider '+i} | ${i===1?'xichlo2gmail.com':i===2?'xichlo1@gmailcom':'person'+i+'@example.com'} | synthetic-pass | ${i===9?'Tuyến<br>'+Array.from({length:22},(_,n)=>`${10+n/1000}, ${105+n/1000}`).join(' -> '):i===1?'Di động:10.1, 105.1 đến 10.2, 105.2':'10.3, 105.3'} |`).join('\n');
test('malformed supplied emails stay blocked unless normalization is explicit',()=>{
 const raw=parseAccounts(fixture());assert.equal(raw.filter(a=>!a.emailValid).length,2);
 const normalized=parseAccounts(fixture(),{normalizeEmails:true});assert.equal(normalized[1].email,'xichlo2@gmail.com');assert.equal(normalized[2].email,'xichlo1@gmail.com');assert.equal(normalized.filter(a=>!a.emailValid).length,0);
});
test('keeps all ordered waypoints, distinguishes motion from route, and invents no stops',()=>{
 const rows=parseAccounts(fixture());assert.equal(rows[1].mode,'motion');assert.equal(rows[1].waypoints.length,2);assert.equal(rows[9].mode,'route');assert.equal(rows[9].waypoints.length,22);assert.deepEqual(rows[9].waypoints[21],{lat:10.021,lng:105.021});assert.deepEqual(rows[9].stops,[]);
});
test('public plan contains no passwords, email addresses or private source fields',()=>{
 const plan=JSON.stringify(publicPlan(parseAccounts(fixture())));assert.equal(plan.includes('synthetic-pass'),false);assert.equal(plan.includes('example.com'),false);assert.equal(plan.includes('inputEmail'),false);assert.equal(plan.includes('"password"'),false);
});
test('rejects incomplete account set and invalid coordinates before mutation',()=>{
 assert.throws(()=>parseAccounts(fixture().split('\n').slice(1).join('\n')),/ten/);
 assert.throws(()=>parseAccounts(fixture().replace('10.3, 105.3','91, 105.3')),/coordinate/);
});

test('instance159 uses durable private workspace paths while157 preserves tmp compatibility',()=>{
 const durable=seedPrivatePaths(159,'/home/test-owner');
 assert.deepEqual(durable,{directory:'/home/test-owner/.local/share/loca-test-workspaces/task159',runtime:'/home/test-owner/.local/share/loca-test-workspaces/task159/runtime.json',accounts:'/home/test-owner/.local/share/loca-test-workspaces/task159/accounts.json',simulator:'/home/test-owner/.local/share/loca-test-workspaces/task159/simulator.json'});
 const legacy=seedPrivatePaths(157,'/home/test-owner');
 assert.equal(legacy.directory,null);assert.equal(legacy.runtime,'/tmp/loca-task157-isolated.json');assert.equal(legacy.accounts,'/tmp/loca-task159-seed.json');assert.equal(legacy.simulator,'/tmp/loca-task159-simulator.json');
 assert.throws(()=>seedPrivatePaths(160,'/home/test-owner'),/Unsupported/);
});
