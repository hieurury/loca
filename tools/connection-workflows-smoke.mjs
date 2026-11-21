#!/usr/bin/env node
/** Explicit local API acceptance only. No dotenv, SQL, credentials storage or automatic fixture grants. */
import { parseArgs } from 'node:util';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const { values } = parseArgs({ options: {
  help: { type: 'boolean' }, 'run-isolated': { type: 'boolean' },
  'base-url': { type: 'string' }, 'preorder-service': { type: 'string' },
  'courier-service': { type: 'string' }, 'second-courier-service': { type: 'string' },
} });
if (values.help) {
  console.log(`Usage (after explicit rollout/test permission):
  node tools/connection-workflows-smoke.mjs --run-isolated \\
    --base-url http://127.0.0.1:3100/api \\
    --preorder-service <test-service-uuid> \\
    --courier-service <test-courier-service-uuid> \\
    --second-courier-service <another-owner-test-service-uuid>

Required process variables (do not put credentials in arguments or the repo):
  LOCA_SMOKE_CUSTOMER_TOKEN       ACTIVE customer test bearer token
  LOCA_SMOKE_MERCHANT_TOKEN       owner of preorder service
  LOCA_SMOKE_COURIER_TOKEN        owner of first delivery service
  LOCA_SMOKE_SECOND_COURIER_TOKEN owner of second delivery service
Optional: LOCA_SMOKE_ADMIN_TOKEN for decision/appeal tests.
URL may alternatively be supplied by LOCA_CONNECTION_SMOKE_URL.
All four actor accounts must be distinct. Services must already be approved,
active, granted order_food/delivery and explicitly opted in by their owners.
Use an isolated local test database/API. The script creates synthetic session
and report history; it never deletes it, creates users, edits grants, applies
migrations or reads .env. Only PASS labels/counts are printed, no tokens/body.
--base-url must include the application's API prefix if configured.`);
  process.exit(0);
}
const required = (name) => {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing process variable: ${name}`);
  return value.trim();
};
let passed = 0;
const check = (label, action) => { action(); passed++; console.log(`PASS ${label}`); };
try {
  if (!values['run-isolated']) throw new Error('Refusing to run without --run-isolated and an explicitly prepared test environment');
  const urlInput = values['base-url'] ?? process.env.LOCA_CONNECTION_SMOKE_URL;
  if (!urlInput) throw new Error('Explicit --base-url or LOCA_CONNECTION_SMOKE_URL is required');
  const base = new URL(urlInput);
  if (!['http:', 'https:'].includes(base.protocol) || !['localhost','127.0.0.1','[::1]'].includes(base.hostname)
      || base.username || base.password || base.search || base.hash) throw new Error('Only an explicit loopback URL without credentials/query/hash is accepted');
  const serviceIds = ['preorder-service','courier-service','second-courier-service'].map(name => {
    const value = values[name];
    if (!value || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new Error(`Valid --${name} is required`);
    return value;
  });
  const [merchantService, courierService, secondService] = serviceIds;
  const customer = required('LOCA_SMOKE_CUSTOMER_TOKEN'), merchant = required('LOCA_SMOKE_MERCHANT_TOKEN');
  const courier = required('LOCA_SMOKE_COURIER_TOKEN'), second = required('LOCA_SMOKE_SECOND_COURIER_TOKEN');
  if (new Set([customer,merchant,courier,second]).size !== 4) throw new Error('Four distinct actor tokens are required');
  const prefix = base.href.replace(/\/$/,'') + '/service-connections';
  async function api(token, path, body, key = randomUUID()) {
    const response = await fetch(prefix + path, {
      method: body === undefined ? 'GET' : 'POST', redirect: 'manual',
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : {'content-type':'application/json','idempotency-key':key}) },
      ...(body === undefined ? {} : {body:JSON.stringify(body)}), signal:AbortSignal.timeout(10000),
    });
    let data; try { data = await response.json(); } catch { throw new Error(`Non-JSON API response (${response.status})`); }
    return { status:response.status, data };
  }
  const success = (r,label) => { if (![200,201].includes(r.status)) throw new Error(`${label}: unexpected status ${r.status}`); return r.data; };
  const command = (token,body,key) => api(token,'/commands',body,key);
  const action = (s,type,more={}) => ({type,sessionId:s.id,expectedVersion:s.version,...more});
  const capabilities = success(await api(customer,'/capabilities'),'Capabilities');
  check('schema already prepared',()=>assert.equal(capabilities.schemaReady,true));
  const pBody={type:'createPreorder',serviceId:merchantService,items:[{name:'[QA157] Bánh Flan',quantity:2}],readyAt:new Date(Date.now()+1800000).toISOString(),note:'Synthetic isolated acceptance fixture'};
  const pKey=randomUUID(), pre=success(await command(customer,pBody,pKey),'Create preorder');
  check('preorder has no GPS/payment/receipt',()=>{assert.equal(pre.status,'PENDING');assert.equal(pre.kind,'PREORDER');assert.equal(pre.details.items[0].quantity,2);assert.equal(pre.details.pickup,undefined);assert.equal(pre.details.paid,undefined);});
  const repeated=success(await command(customer,pBody,pKey),'Replay create');
  check('create retry returns same durable session',()=>assert.deepEqual(repeated,pre));
  const altered=await command(customer,{...pBody,note:'Changed command'},pKey);
  check('idempotency key cannot change payload',()=>assert.equal(altered.status,409));
  const outsider=await api(courier,`/${pre.id}`);
  check('unrelated courier cannot read preorder',()=>assert.equal(outsider.status,403));
  const forged=await command(customer,action(pre,'accept'));
  check('customer cannot accept for merchant',()=>assert.equal(forged.status,403));
  const accepted=success(await command(merchant,action(pre,'accept')),'Merchant accept');
  const ready=success(await command(merchant,action(accepted,'ready')),'Merchant ready');
  check('READY ends wait without receipt',()=>assert.equal(ready.status,'READY'));
  const messageBody=action(ready,'message',{text:'[QA157] Tôi sẽ đến lấy sau ít phút'}),messageKey=randomUUID();
  const afterMessage=success(await command(customer,messageBody,messageKey),'Participant exchange');
  const messageReplay=success(await command(customer,messageBody,messageKey),'Message replay');
  check('message after READY stays terminal and retries once',()=>{assert.equal(afterMessage.status,'READY');assert.equal(afterMessage.version,ready.version+1);assert.deepEqual(messageReplay,afterMessage);});
  const messageHistory=success(await api(merchant,`/${ready.id}`),'Message history');
  check('counterparty can read one message event',()=>assert.equal(messageHistory.events.filter(e=>e.type==='message').length,1));
  const cBody={type:'createCollection',summary:'[QA157] Lấy 2 bánh, thử nghiệm cách ly',pickup:{lat:10.03123,lng:105.77123},dropoff:{lat:10.05234,lng:105.79234},terms:'Synthetic private agreement: ứng30k, phí20k; not a payment',linkedPreorderId:pre.id};
  let collection=success(await command(customer,cBody),'Create public collection');
  const preview=success(await api(courier,`/${collection.id}`),'Public preview');
  check('discovery detail redacts identity/endpoints/private terms',()=>{assert.equal(preview.session.customerId,undefined);assert.equal(preview.session.details.pickup,undefined);assert.equal(preview.session.details.terms,undefined);assert.equal(preview.session.details.summary,cBody.summary);});
  const offer1=success(await command(courier,action(collection,'offer',{serviceId:courierService,terms:'[QA157] First offer'})),'Offer one');
  check('offer response remains private projection',()=>{assert.equal(offer1.customerId,undefined);assert.equal(offer1.details.pickup,undefined);});
  collection=success(await api(customer,`/${collection.id}`),'Refresh after offer one').session;
  const withdrawn=success(await command(courier,action(collection,'withdrawOffer',{offerId:offer1.offers[0].id})),'Withdraw own offer');
  check('withdraw leaves public request pending',()=>{assert.equal(withdrawn.status,'PENDING');assert.equal(withdrawn.offers[0].status,'WITHDRAWN');});
  collection=success(await api(customer,`/${collection.id}`),'Refresh after withdrawal').session;
  success(await command(courier,action(collection,'offer',{serviceId:courierService,terms:'[QA157] Revised own offer'})),'Offer again');
  collection=success(await api(customer,`/${collection.id}`),'Refresh after revised offer').session;
  success(await command(second,action(collection,'offer',{serviceId:secondService,terms:'[QA157] Second offer'})),'Offer two');
  collection=success(await api(customer,`/${collection.id}`),'Refresh after offers').session;
  const ownOffers=collection.offers.filter(o=>o.status==='PENDING');
  check('two provider offers exist',()=>assert.equal(ownOffers.length,2));
  const raced=await Promise.all(ownOffers.map(o=>command(customer,action(collection,'selectOffer',{offerId:o.id}))));
  check('concurrent selections establish one assignment',()=>{assert.equal(raced.filter(r=>[200,201].includes(r.status)).length,1);assert.equal(raced.filter(r=>r.status===409).length,1);});
  const chosen=success(raced.find(r=>[200,201].includes(r.status)),'Race winner');
  const selected=chosen.offers.find(o=>o.status==='SELECTED');
  const selectedToken=selected.serviceId===courierService?courier:second, losingToken=selectedToken===courier?second:courier;
  const losingView=success(await api(losingToken,`/${chosen.id}`),'Losing provider view');
  check('losing provider never receives exact locations',()=>{assert.equal(losingView.session.details.pickup,undefined);assert.equal(losingView.events.length,0);});
  const selectedDetail=success(await api(selectedToken,`/${chosen.id}`),'Selected provider detail');
  check('event history hides competing offer terms',()=>assert.equal(selectedDetail.events.filter(e=>e.type==='offer').length,selectedToken===courier?2:1));
  let delivery=success(await command(selectedToken,action(chosen,'pickedUp')),'Picked up');
  const published=await api(selectedToken,`/${chosen.id}/position`,{lat:10.04,lng:105.78});success(published,'Share position');
  const positions=success(await api(customer,`/${chosen.id}/positions`),'Read position');
  check('optional provider location reaches customer',()=>assert.equal(positions.positions.length,1));
  delivery=success(await command(selectedToken,action(delivery,'delivered')),'Delivered');
  delivery=success(await command(customer,action(delivery,'confirmReceived')),'Confirm received');
  const closedPositions=success(await api(customer,`/${chosen.id}/positions`),'Terminal position read');
  check('completion revokes current location',()=>{assert.equal(delivery.status,'COMPLETED');assert.equal(closedPositions.positions.length,0);});
  const report=success(await api(customer,'/reports',{sessionId:pre.id,subjectId:pre.providerId,statement:'[QA157] Synthetic complaint, no automatic violation',evidence:['Synthetic evidence description']}),'Create report');
  const response=success(await api(merchant,`/reports/${report.id}/actions`,{type:'respond',expectedVersion:report.version,statement:'[QA157] Synthetic response'}),'Respond');
  check('response does not automatically decide violation',()=>assert.equal(response.status,'OPEN'));
  const forbiddenAdmin=await api(customer,'/admin/reports');
  check('ordinary actor cannot list admin reports',()=>assert.equal(forbiddenAdmin.status,403));
  if(process.env.LOCA_SMOKE_ADMIN_TOKEN?.trim()){
    const admin=process.env.LOCA_SMOKE_ADMIN_TOKEN.trim();
    const decided=success(await api(admin,`/reports/${report.id}/actions`,{type:'decide',expectedVersion:response.version,statement:'[QA157] Insufficient evidence, no sanctions',outcome:'INSUFFICIENT_EVIDENCE'}),'Admin decide');
    const appealed=success(await api(customer,`/reports/${report.id}/actions`,{type:'appeal',expectedVersion:decided.version,statement:'[QA157] Synthetic appeal'}),'Appeal');
    const reviewed=success(await api(admin,`/reports/${report.id}/actions`,{type:'reviewAppeal',expectedVersion:appealed.version,statement:'[QA157] Synthetic appeal review',outcome:'INSUFFICIENT_EVIDENCE'}),'Review appeal');
    check('appeal preserves reasoned decision history',()=>{assert.equal(reviewed.status,'CLOSED');assert.equal(reviewed.history.length,4);});
  }
  console.log(JSON.stringify({passed,scope:'isolated API acceptance',historyRetained:true,directSqlOrGrantChanges:false}));
}catch(error){
  // Do not print request/response bodies, headers, tokens or fetch stack details.
  console.error(`FAIL ${error instanceof assert.AssertionError?'Acceptance assertion failed':error instanceof Error?error.message:'Unknown failure'}`);
  process.exitCode=1;
}
