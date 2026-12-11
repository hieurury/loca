import {describe,it,expect} from 'vitest';
import {createSession,transition,validateCommand,type Context,type Session} from './connection.domain.js';
const customer='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',provider='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',other='cccccccc-cccc-4ccc-8ccc-cccccccccccc',serviceId='11111111-1111-4111-8111-111111111111';
const now='2026-11-19T15:00:00.000Z';
const context=(id=customer):Context=>({actor:{id,admin:false},now});
const fields={summary:'Trái cây cắt sẵn',terms:'Nhận tại cửa',pickup:{lat:10,lng:105},dropoff:{lat:11,lng:106},pickupAddress:'Tiệm trái cây',dropoffAddress:'Điểm nhận',estimate:{distanceMeters:1000,durationSeconds:300}};
const create=()=>createSession({type:'createCollection',...fields,durationSeconds:600},context());
const command=(s:Session,type:string,extra:Record<string,unknown>={})=>validateCommand({type,sessionId:s.id,expectedVersion:s.version,...extra});
const edit=(s:Session,id=customer,extra:Record<string,unknown>={})=>transition(s,command(s,'editCollection',{...fields,summary:'Hai phần trái cây',...extra}),context(id));
const offer=(s:Session)=>transition(s,command(s,'offer',{serviceId,terms:'Nhận sau 5 phút'}),{...context(provider),service:{id:serviceId,ownerId:provider,eligible:true}});
describe('public collection before connection',()=>{
 it('requires both pickup and dropoff when creating or editing a delivery',()=>{
  for(const key of ['pickup','dropoff']){
   expect(()=>createSession({...fields,type:'createCollection',[key]:undefined},context())).toThrow();
   expect(()=>edit(create(),customer,{[key]:undefined})).toThrow();
  }
 });
 it('edits the original pending public request without extending its lifetime',()=>{
  const before=create(),after=edit(before);
  expect(after).toMatchObject({id:before.id,createdAt:before.createdAt,expiresAt:before.expiresAt,status:'PENDING',version:2,serviceId:null,providerId:null,details:{summary:'Hai phần trái cây'}});
  expect(before.details.summary).toBe(fields.summary);
 });
 it('invalidates old pending offers and removes stale address/estimate snapshots',()=>{
  const before=offer(create());
  const after=transition(before,command(before,'editCollection',{summary:'Địa điểm mới',terms:'Đã đổi địa điểm',pickup:{lat:12,lng:107},dropoff:{lat:13,lng:108}}),context());
  expect(after.offers[0]?.status).toBe('INVALIDATED');expect(after.details).not.toHaveProperty('estimate');expect(after.details).not.toHaveProperty('pickupAddress');
  expect(()=>transition(after,command(after,'selectOffer',{offerId:after.offers[0]!.id}),{...context(),service:{id:serviceId,ownerId:provider,eligible:true}})).toThrow('Đề nghị không còn hợp lệ');
 });
 it('allows a new offer on the updated request',()=>{
  const after=offer(edit(offer(create())));
  expect(after.offers.map(o=>o.status)).toEqual(['INVALIDATED','PENDING']);
 });
 it('rejects non-owner edits and direct requests',()=>{
  expect(()=>edit(create(),other)).toThrow('Chỉ khách');
  expect(()=>edit({...create(),serviceId,providerId:provider})).toThrow();
 });
 it('rejects editing after a connection or after the original deadline',()=>{
  expect(()=>edit({...create(),status:'ACCEPTED',serviceId,providerId:provider})).toThrow();
  const session=create();expect(()=>transition(session,command(session,'editCollection',fields),{...context(),now:session.expiresAt!})).toThrow('hết thời hạn');
 });
 it('serializes an edit against selection using the existing version checks',()=>{
  const session=offer(create()),edited=edit(session);
  expect(()=>transition(edited,command(session,'selectOffer',{offerId:session.offers[0]!.id}),context())).toThrow('Phiên đã thay đổi');
  const accepted=transition(session,command(session,'selectOffer',{offerId:session.offers[0]!.id}),{...context(),service:{id:serviceId,ownerId:provider,eligible:true}});
  expect(()=>transition(accepted,command(session,'editCollection',fields),context())).toThrow('Phiên đã thay đổi');
 });
 it('does not accept changing a provider, expiry, category or linked preorder through edit',()=>{
  for(const key of ['serviceId','providerId','expiresAt','linkedPreorderId'])expect(()=>command(create(),'editCollection',{...fields,[key]:serviceId})).toThrow('trường');
  expect(()=>edit(create(),customer,{summary:'',pickup:{lat:91,lng:105}})).toThrow();
 });
 it('preserves pending offers when editCollection makes no changes and allows updating durationSeconds',()=>{
  const session=offer(create());
  const unchanged=transition(session,command(session,'editCollection',{...fields}),context());
  expect(unchanged.offers[0]?.status).toBe('PENDING');
  const extended=transition(unchanged,command(unchanged,'editCollection',{...fields,durationSeconds:900}),context());
  expect(extended.expiresAt).not.toBe(unchanged.expiresAt);
  expect(extended.offers[0]?.status).toBe('INVALIDATED');
 });
 it('cancels an unconnected public request without a reason and invalidates offers',()=>{
  const session=offer(create());const cancelled=transition(session,command(session,'cancel'),context());
  expect(cancelled.status).toBe('CANCELLED');expect(cancelled.offers[0]?.status).toBe('INVALIDATED');
 });
 it('continues requiring a reason to end an accepted connection',()=>{
  const session=offer(create());const accepted=transition(session,command(session,'selectOffer',{offerId:session.offers[0]!.id}),{...context(),service:{id:serviceId,ownerId:provider,eligible:true}});
  expect(()=>transition(accepted,command(accepted,'endConnection'),context())).toThrow('Lý do');
 });
});
