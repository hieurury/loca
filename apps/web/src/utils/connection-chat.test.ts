import {describe,it,expect,vi,afterEach} from 'vitest';
import {canUseDeliveryChat,unreadChat,markChatRead,workflowNoticeCategory,noticeKinds} from './connection-chat';
import type {LocalConnection} from '../../../../packages/connections/src/model';
const session:LocalConnection={id:'chat193',kind:'COLLECTION',status:'ACCEPTED',version:3,customerId:'customer',providerId:'provider',createdAt:'',updatedAt:'',details:{workflow:'CONNECTION_ONLY'},offers:[],chat:{incomingCount:2}};
afterEach(()=>vi.unstubAllGlobals());
describe('chat cursors contain metadata only',()=>{
 it('tracks incoming messages separately for each actor and clears badges on read',()=>{const values=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key),setItem:(key:string,value:string)=>values.set(key,value)});expect(unreadChat(session,'customer')).toBe(2);markChatRead(session,'customer');expect(unreadChat(session,'customer')).toBe(0);expect(unreadChat(session,'provider')).toBe(2);expect([...values.values()]).toEqual(['2']);expect(unreadChat({...session,chat:{incomingCount:3}},'customer')).toBe(1);});
 it('keeps legacy delivery chat available to both participants while the order is in transit',()=>{
  const delivery={...session,details:{},status:'PICKED_UP' as const};
  expect(canUseDeliveryChat(delivery,'customer')).toBe(true);
  expect(canUseDeliveryChat(delivery,'provider')).toBe(true);
  expect(canUseDeliveryChat(delivery,'other')).toBe(false);
  expect(canUseDeliveryChat({...delivery,status:'DELIVERED'},'provider')).toBe(false);
 });
 it('never displays unread chat after a connection closes',()=>{expect(unreadChat({...session,status:'COMPLETED'},'provider')).toBe(0)});
 it('still marks read when persistent storage is unavailable',()=>{vi.stubGlobal('localStorage',{getItem(){throw Error()},setItem(){throw Error()}});const s={...session,id:'blocked-storage'};markChatRead(s,'customer');expect(unreadChat(s,'customer')).toBe(0)});
 it('distinguishes semantic notification types with text and tone',()=>{expect(workflowNoticeCategory({...session,status:'COMPLETED'})).toBe('closed');expect(workflowNoticeCategory({...session,status:'REJECTED'})).toBe('rejected');expect(workflowNoticeCategory({...session,status:'NEEDS_RESOLUTION'})).toBe('issue');expect(noticeKinds.message.label).toBe('Tin nhắn mới');expect(noticeKinds.rejected.tone).toBe('danger');expect(noticeKinds.connected.tone).toBe('success');});
});
