import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapRuntimeOrigin, connectMapRuntime } from './loopback-map-proxy.mjs';
test('accepts only explicit separate loopback origins', () => {
  for (const value of ['http://127.0.0.1:3000','http://localhost:3000','http://[::1]:3000']) assert.ok(mapRuntimeOrigin(value));
  for (const value of ['https://localhost:3000','http://example.com','http://user:pass@localhost','http://localhost/a','http://localhost/?key=x','http://localhost/#x','http://127.0.0.1:3157']) assert.throws(() => mapRuntimeOrigin(value));
});
test('proxies only fixed map operations with encoded parameters and no redirects', async () => {
  const calls = [], map = {};
  connectMapRuntime(map, 'http://localhost:3000', () => Error('unavailable'), async (url, options) => {
    calls.push([url, options]); return {ok:true,json:async()=>({ok:true})};
  });
  await map.getMap(); await map.getDirections('10,105','11,106'); await map.reverseGeocode(10,105);
  await map.forwardGeocode('A & B'); await map.placeAutocomplete('Bánh & kem'); await map.placeDetail('id-1');
  assert.deepEqual(calls.map(([url])=>url.pathname), ['/map','/directions','/geocode/reverse','/geocode/forward','/places/autocomplete','/places/detail']);
  assert.equal(calls[4][0].searchParams.get('input'),'Bánh & kem');
  assert.equal(calls[4][0].searchParams.has('location'),false);
  for (const [url, options] of calls) {assert.equal(url.origin,'http://localhost:3000');assert.equal(options.redirect,'error');assert.equal(options.headers,undefined);}
});
test('never exposes upstream error details or response body on failure', async () => {
  for (const fetcher of [async()=>{throw Error('private upstream');},async()=>({ok:false})]) {
    const map={};connectMapRuntime(map,'http://localhost:3000',()=>Error('unavailable'),fetcher);
    await assert.rejects(map.getMap(),{message:'unavailable'});
  }
});
