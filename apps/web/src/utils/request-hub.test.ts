import {describe,it,expect} from 'vitest'
import {requestHubTab,ownHubRequests,localRequestStatus,type HubRequest} from './request-hub'
const make=(status:string,kind:HubRequest['kind']='connection',publicRequest=false):HubRequest=>({id:status,kind,status,publicRequest,customerId:'me',title:'',summary:'',createdAt:1})
describe('User request hub lifecycle',()=>{
 it('keeps public user demand separate from direct booking and food orders',()=>{
 expect(requestHubTab(make('PENDING_OFFERS','connection',true))).toBe('current')
 expect(requestHubTab(make('PENDING_ACCEPTANCE'))).toBe('processing')
 expect(requestHubTab(make('PENDING','food'))).toBe('processing')
 })
 it('groups accepted rides and accepted food together in processing',()=>{
 expect(requestHubTab(make('ACCEPTED'))).toBe('processing')
 expect(requestHubTab(make('ACCEPTED','food'))).toBe('processing')
 })
 it('collects all terminal outcomes into history',()=>{
 for(const status of ['COMPLETED','REJECTED','CANCELLED','EXPIRED'])expect(requestHubTab(make(status))).toBe('history')
 })
 it('never includes another customer or anonymous session',()=>{
 const r=make('ACCEPTED');expect(ownHubRequests([r,{...r,id:'other',customerId:'other'}],'me','processing')).toEqual([r])
 expect(ownHubRequests([r],undefined,'processing')).toEqual([])
 })
 it('includes assigned provider work in processing/history, while keeping public demand personal',()=>{
 const assigned={...make('ACCEPTED'),customerId:'customer',providerOwned:true};expect(ownHubRequests([assigned],'provider','processing')).toEqual([assigned]);
 const completed={...assigned,status:'COMPLETED'};expect(ownHubRequests([completed],'provider','history')).toEqual([completed]);
 expect(ownHubRequests([{...assigned,status:'PENDING_OFFERS',publicRequest:true}],'provider','current')).toEqual([]);
 });
 it('does not misclassify unknown statuses',()=>expect(requestHubTab(make('UNKNOWN'))).toBeNull())
})

it('keeps delivery public search, custody, confirmation and unresolved work in the right map tabs', () => {
 const delivery = {id:'d',kind:'delivery' as const,customerId:'u',status:'PENDING_OFFERS',title:'Giao hàng',summary:'',createdAt:1,publicRequest:true}
 expect(requestHubTab(delivery)).toBe('current')
 for (const status of ['ACCEPTED','PICKED_UP','DELIVERED','NEEDS_RESOLUTION']) expect(requestHubTab({...delivery,status})).toBe('processing')
 for (const status of ['COMPLETED','CANCELLED','REJECTED','RESOLVED']) expect(requestHubTab({...delivery,status})).toBe('history')
 expect(ownHubRequests([{...delivery,status:'PENDING',customerId:'other',providerOwned:true}],'u','processing')).toHaveLength(1)
})

it('assigns semantic badge tones consistently across request kinds', async()=>{
 const {requestStatusTone}=await import('./request-hub')
 for(const status of ['CANCELLED','REJECTED'])expect(requestStatusTone(status)).toBe('danger')
 for(const status of ['COMPLETED','RESOLVED'])expect(requestStatusTone(status)).toBe('success')
 for(const status of ['PENDING','PENDING_ACCEPTANCE','PENDING_OFFERS'])expect(requestStatusTone(status)).toBe('waiting')
 for(const status of ['ACCEPTED','READY','PICKED_UP','DELIVERED'])expect(requestStatusTone(status)).toBe('active')
 expect(requestStatusTone('NEEDS_RESOLUTION')).toBe('attention')
 expect(requestStatusTone('EXPIRED')).toBe('neutral')
 expect(requestStatusTone('UNKNOWN')).toBe('neutral')
})


it('labels connection-only records without delivery completion claims',async()=>{
 const {hubStatus}=await import('./request-hub');
 const base={id:'connection',kind:'delivery' as const,title:'Trái cây',summary:'',createdAt:0,connectionOnly:true};
 expect(hubStatus({...base,status:'ACCEPTED'})).toBe('Đã kết nối');
 expect(hubStatus({...base,status:'COMPLETED'})).toBe('Kết nối đã kết thúc');
});

it('keeps ready food in processing until the customer confirms pickup', () => {
 const ready = {kind:'PREORDER' as const,id:'food',status:'READY',version:2,createdAt:'',updatedAt:'',details:{},offers:[]}
 expect(requestHubTab(make(localRequestStatus(ready),'food'))).toBe('processing')
 expect(requestHubTab(make(localRequestStatus({...ready,details:{receivedAt:'2026-11-12T08:00:00Z'}}),'food'))).toBe('history')
 expect(localRequestStatus({...ready,kind:'COLLECTION',status:'CANCELLED',cancellationReason:'Dịch vụ không phản hồi'})).toBe('EXPIRED')
 expect(localRequestStatus({...ready,kind:'COLLECTION',status:'COMPLETED',details:{endedBy:'provider'}})).toBe('CANCELLED')
})
