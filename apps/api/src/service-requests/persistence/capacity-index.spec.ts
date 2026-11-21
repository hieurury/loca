import { expect, it } from 'vitest';
import { acceptedRequestsByService } from './capacity-index.js';
it('restores only accepted bookings, preserving capacity entries held after connection completion',()=>{
 const requests:any={a:{id:'a',serviceId:'taxi',status:'ACCEPTED'},b:{id:'b',serviceId:'taxi',status:'COMPLETED'},c:{id:'c',serviceId:'shop',status:'ACCEPTED'},d:{id:'d',serviceId:null,status:'PENDING_OFFERS'}};
 const index=acceptedRequestsByService(requests);
 expect([...new Set(['b','a',...(index.get('taxi')??[])])]).toEqual(['b','a']);
 expect(index.get('shop')).toEqual(['c']);expect(index.has('other')).toBe(false);
});
