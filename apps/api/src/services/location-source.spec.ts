import { describe, expect, it, vi } from 'vitest';
import { ServicesService } from './services.service.js';

describe('registered service location source', () => {
  it('fixed registrations take precedence over an unrelated live GPS in detail, nearby and search', async () => {
    const query = vi.fn(async (sql: string) => sql.includes('COUNT(*)') ? [{total:0}] : []);
    const service = Object.assign(Object.create(ServicesService.prototype),{dataSource:{query},onlinePresence:{visibleIds:async()=>[]}});
    await service.getNearbyServices({lat:10,lng:105});
    await service.searchServices({q:'shop',lat:10,lng:105});
    await expect(service.getServiceById('service')).rejects.toThrow();
    for(const [sql] of query.mock.calls){
      if(sql.includes('ST_Distance')||sql.includes('AS "latitude"')) {
        expect(sql).toMatch(/COALESCE\(pub\.base_location::(?:geography|geometry), s\.base_location(?:::geometry)?, CASE WHEN sp\.location_sharing_enabled/);
      }
      if(sql.includes('AS "locationType"')) expect(sql).toContain("CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END");
    }
  });
  it('a GPS presence write cannot broadcast or move a fixed registration',async()=>{
    const updateLocation=vi.fn(),broadcastServiceMoved=vi.fn();
    const query=vi.fn().mockResolvedValue([[],0]);
    const service=Object.assign(Object.create(ServicesService.prototype),{
      serviceRepo:{findOne:async()=>({ownerId:'owner',approvalStatus:'APPROVED',isActive:true}),save:async()=>{}},
      presenceRepo:{findOne:async()=>({status:'AVAILABLE'}),save:async(p:any)=>p},
      dataSource:{query},redisGeoService:{updateLocation},trackingGateway:{broadcastServiceMoved},
      onlinePresence:{heartbeat:async()=>{},visibleIds:async()=>['service']},
    });
    await service.updatePresence('service','owner',{latitude:10,longitude:105,locationSharingEnabled:true});
    expect(query.mock.calls[0][0]).toContain('profile.base_location IS NULL AND service.base_location IS NULL');
    expect(updateLocation).not.toHaveBeenCalled();expect(broadcastServiceMoved).not.toHaveBeenCalled();
  });
});
