import { describe, it, expect } from 'vitest';
import { validateConnectionDetails as validate } from './connection-details.js';
import { nearbyGeoJSON } from './nearby-geojson.js';
const food = {schemaVersion:1,group:'food',highlights:' Bánh xèo ',languages:['Tiếng Việt','English'],diningOptions:['eat_in'],priceFrom:25000,priceTo:50000,priceUnit:'phần'};
describe('Reviewed local connection facts', () => {
  it('normalizes food facts without granting a transactional capability', () => {
    const result=validate(food,'an-uong');
    expect(result.highlights).toBe('Bánh xèo');
    expect(result).not.toHaveProperty('bookingEnabled');
  });
  it('validates transport independently of food', () => {
    expect(validate({schemaVersion:1,group:'transport',vehicle:'Xe máy',seats:1},'di-chuyen').seats).toBe(1);
    expect(()=>validate(food,'di-chuyen')).toThrow();
  });
  it('validates the capacity filed with the service profile', () => {
    const profile = { schemaVersion: 2, group: 'transport', rideCapacity: 3 };
    expect(validate(profile, 'di-chuyen').rideCapacity).toBe(3);
    for (const rideCapacity of [0, 101, 1.5, '2']) {
      expect(() => validate({ ...profile, rideCapacity }, 'di-chuyen')).toThrow();
    }
  });
  it('keeps legacy clients/profile data compatible', () => {
    expect(validate(undefined,'an-uong')).toEqual({});
    expect(validate({},'an-uong')).toEqual({});
  });
  for (const value of [null, [], 'food', {...food,admin:true}, {...food,seats:2}, {...food,schemaVersion:2}, {...food,priceFrom:-1}, {...food,priceTo:1}, {...food,priceUnit:''}, {...food,diningOptions:['delivery']}, {...food,languages:['x'.repeat(61)]}]) {
    it('rejects malformed input '+JSON.stringify(value),()=>expect(()=>validate(value,'an-uong')).toThrow());
  }
  it('rejects unsupported category rather than trusting the client group',()=>expect(()=>validate(food,'y-te-suc-khoe')).toThrow());
  it('passes only public facts through GeoJSON projection',()=>{
    const result=nearbyGeoJSON({items:[{id:'s',latitude:10,longitude:105,connectionDetails:food,pendingProfile:{connectionDetails:{notes:'private pending'}}}],center:{lat:10,lng:105},radiusKm:3});
    expect(result.features[0]!.properties.connectionDetails).toEqual(food);
    expect(result.features[0]!.properties).not.toHaveProperty('pendingProfile');
  });
});

import { vi } from 'vitest';
import { ServicesService } from './services.service.js';
describe('Connection profile version lifecycle', () => {
  const published = {schemaVersion:1,group:'food',highlights:'Món đã duyệt'};
  const pending = {schemaVersion:1,group:'food',highlights:'Món mới chờ duyệt'};
  function subject() {
    const s:any = Object.create(ServicesService.prototype);
    s.dataSource = {query:vi.fn().mockResolvedValue([{id:'t',slug:'quan-com',categorySlug:'an-uong'}])};
    s.serviceRepo = {findOne:vi.fn().mockResolvedValue({id:'s',ownerId:'owner',serviceTypeId:'t',approvalStatus:'APPROVED',publishedProfileId:'published'})};
    s.profileRepo = {findOne:vi.fn(),create:vi.fn((x)=>x),save:vi.fn(async x=>x)};
    s.revisionRepo = {findOne:vi.fn().mockResolvedValue(null),create:vi.fn((x)=>x),save:vi.fn(async x=>x)};
    return s;
  }
  it('edits pending facts without changing published facts',async()=>{
    const s=subject();
    const p={id:'pending',serviceId:'s',status:'PENDING',connectionDetails:pending};
    s.profileRepo.findOne.mockResolvedValue(p);
    await s.updateService('s','owner',{connectionDetails:{...pending,highlights:'Món mới khác'}});
    expect(s.profileRepo.save.mock.calls[0][0].connectionDetails.highlights).toBe('Món mới khác');
    expect(s.serviceRepo).not.toHaveProperty('save');
    expect(published.highlights).toBe('Món đã duyệt');
  });
  it('inherits reviewed facts for an ordinary edit that omitted them',async()=>{
    const s=subject();
    s.profileRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({connectionDetails:published}).mockResolvedValueOnce({versionNo:1});
    await s.updateService('s','owner',{name:'Tên mới'});
    expect(s.profileRepo.save.mock.calls[0][0].connectionDetails).toEqual(published);
  });
  it('public detail never attaches a pending profile, owner may inspect it',async()=>{
    const s=subject();
    s.dataSource.query.mockImplementation(async(sql:string)=>{
      expect(sql).toContain('pub.connection_details');
      expect(sql).not.toContain('pnd.connection_details');
      return [{id:'s',ownerId:'owner',approvalStatus:'APPROVED',connectionDetails:published}];
    });
    s.profileRepo.findOne.mockResolvedValue({connectionDetails:pending});
    const publicView=await s.getServiceById('s','customer','USER');
    expect(publicView.connectionDetails).toEqual(published);
    expect(publicView.pendingProfile).toBeUndefined();
    const ownerView=await s.getServiceById('s','owner','USER');
    expect(ownerView.pendingProfile.connectionDetails).toEqual(pending);
  });
  it('rejects another owner before looking up/configuring the type',async()=>{
    const s=subject();
    await expect(s.updateService('s','stranger',{connectionDetails:pending})).rejects.toThrow('không có quyền');
    expect(s.dataSource.query).not.toHaveBeenCalled();
  });
  it('rejects changing the type instead of applying an unreviewed new type',async()=>{
    const s=subject();
    await expect(s.updateService('s','owner',{serviceTypeSlug:'xe-om'})).rejects.toThrow('Không đổi loại');
    expect(s.profileRepo.save).not.toHaveBeenCalled();
  });
});


describe('Moderation publishes the reviewed connection profile', () => {
  function setup() {
    const s:any=Object.create(ServicesService.prototype);
    const service={id:'s',publishedProfileId:'old',approvalStatus:'APPROVED'};
    const profile={id:'new',serviceId:'s',status:'PENDING',connectionDetails:{schemaVersion:1,group:'food',highlights:'Món mới'}};
    const runner={connect:vi.fn(),startTransaction:vi.fn(),commitTransaction:vi.fn(),rollbackTransaction:vi.fn(),release:vi.fn(),manager:{save:vi.fn(async(_type,value)=>value)}};
    s.serviceRepo={findOne:vi.fn().mockResolvedValue(service)};
    s.profileRepo={findOne:vi.fn().mockResolvedValue(profile)};
    s.revisionRepo={findOne:vi.fn().mockResolvedValue(null)};
    s.auditRepo={create:vi.fn(x=>x)};
    s.dataSource={createQueryRunner:()=>runner};
    return {s,service,profile,runner};
  }
  it('approves the version with its facts and records the reviewer atomically',async()=>{
    const {s,service,profile,runner}=setup();
    await s.approveRevision('s','new','admin');
    expect(service.publishedProfileId).toBe('new');
    expect(profile.status).toBe('APPROVED');
    expect(s.revisionRepo.findOne).toHaveBeenCalledWith({where:{serviceId:'s',status:'PENDING'}});
    expect(profile.connectionDetails.highlights).toBe('Món mới');
    expect((profile as any).reviewedBy).toBe('admin');
    expect(runner.commitTransaction).toHaveBeenCalledOnce();
  });
  it('rejects a version while preserving the published version and reason',async()=>{
    const {s,service,profile,runner}=setup();
    await s.rejectRevision('s','new','admin',{rejectionReason:'Cần xác nhận giờ phục vụ'});
    expect(service.publishedProfileId).toBe('old');
    expect(profile.status).toBe('REJECTED');
    expect(s.revisionRepo.findOne).toHaveBeenCalledWith({where:{serviceId:'s',status:'PENDING'}});
    expect((profile as any).rejectionReason).toBe('Cần xác nhận giờ phục vụ');
    expect(runner.commitTransaction).toHaveBeenCalledOnce();
  });
});


describe('Independent category configuration v2',()=>{
 const foodV2={schemaVersion:2,group:'food',menu:[{name:' Cơm tấm ',price:35000},{name:'Trà đá',price:0}],schedule:{days:[7,1],opensAt:'18:00',closesAt:'01:00'},languages:['vi','en'],diningOptions:['eat_in']};
 it('accepts food menu and common schedule with overnight hours',()=>{
  const v:any=validate(foodV2,'an-uong');expect(v.menu[0].name).toBe('Cơm tấm');expect(v.menu[1].price).toBe(0);expect(v.schedule.days).toEqual([1,7]);
 });
 it('allows menu without price or image',()=>expect(validate({schemaVersion:2,group:'food',menu:[{name:'Món theo ngày'}]},'an-uong')).toMatchObject({menu:[{name:'Món theo ngày'}]}));
 it('accepts independent transport pricing and selected vehicle',()=>expect(validate({schemaVersion:2,group:'transport',vehicleType:'motorbike',seats:1,priceFrom:10000,priceUnit:'km'},'di-chuyen')).toMatchObject({vehicleType:'motorbike',priceUnit:'km'}));
 for(const changes of [{menu:[{name:''}]},{menu:[{name:'Món',price:-1}]},{menu:[{name:'Món',imageUrl:'javascript:alert(1)'}]},{menu:[{name:'Món',admin:true}]},{menu:Array.from({length:51},()=>({name:'Món'}))},{schedule:{days:[],opensAt:'08:00',closesAt:'09:00'}},{schedule:{days:[1,1],opensAt:'08:00',closesAt:'09:00'}},{schedule:{days:[1],opensAt:'25:00',closesAt:'09:00'}},{schedule:{days:[1],opensAt:'08:00',closesAt:'08:00'}},{languages:['not-a-language']},{priceFrom:10000},{vehicleType:'car'}]){
  it('rejects malformed or cross-category fields '+JSON.stringify(changes).slice(0,70),()=>expect(()=>validate({...foodV2,...changes},'an-uong')).toThrow());
 }
 it('rejects menu in transport config',()=>expect(()=>validate({...foodV2,group:'transport'},'di-chuyen')).toThrow());
});

it('validates free-text food business type in the reviewed snapshot',()=>{
 expect(validate({schemaVersion:2,group:'food',businessType:' Hủ tiếu Nam Vang '},'an-uong')).toMatchObject({businessType:'Hủ tiếu Nam Vang'})
 expect(()=>validate({schemaVersion:2,group:'food',businessType:'x'.repeat(201)},'an-uong')).toThrow()
 expect(validate({schemaVersion:2,group:'transport',businessType:' Đưa đón sân bay '},'di-chuyen')).toMatchObject({businessType:'Đưa đón sân bay'})
 expect(()=>validate({schemaVersion:2,group:'transport',businessType:'x'.repeat(201)},'di-chuyen')).toThrow()
})

for(const category of ['di-chuyen','van-tai']){
 it('accepts independently classified transport snapshot '+category,()=>expect(validate({schemaVersion:2,group:'transport',businessType:'Dịch vụ địa phương',vehicleType:category==='di-chuyen'?'bus':'truck'},category)).toMatchObject({group:'transport',businessType:'Dịch vụ địa phương'}));
 it('rejects food config in '+category,()=>expect(()=>validate({schemaVersion:2,group:'food',menu:[]},category)).toThrow());
}
it('supports water transport without fabricating road routing',()=>{
 expect(validate({schemaVersion:2,group:'transport',vehicleType:'boat',serviceAreaMode:'manual',serviceArea:'Bến Ninh Kiều – Cồn Sơn'},'di-chuyen')).toMatchObject({vehicleType:'boat'});
 expect(()=>validate({schemaVersion:2,group:'transport',vehicleType:'boat',serviceAreaMode:'route'},'di-chuyen')).toThrow();
});

describe('delivery base tariff',()=>{
 const tariff={schemaVersion:2,group:'transport',deliveryBasePrice:10000,deliveryBaseDistanceKm:3,deliveryExtraPricePerKm:5000};
 it('keeps all three related values in reviewed transport data',()=>expect(validate(tariff,'van-tai')).toMatchObject(tariff));
 it('rejects incomplete, zero-distance and negative tariffs',()=>{for(const bad of [{...tariff,deliveryExtraPricePerKm:undefined},{...tariff,deliveryBaseDistanceKm:0},{...tariff,deliveryBasePrice:-1}])expect(()=>validate(bad,'van-tai')).toThrow()});
});

describe('all-day schedule normalization', () => {
  it('normalizes empty schedule hours on selected days to all-day 24h while rejecting partial times', () => {
    expect(validate({ schemaVersion: 2, group: 'generic', businessType: 'Sửa xe máy', schedule: { days: [1, 2], opensAt: '', closesAt: '' } }, 'sua-chua-cuu-ho')).toMatchObject({
      group: 'generic',
      businessType: 'Sửa xe máy',
      schedule: { days: [1, 2], opensAt: '00:00', closesAt: '23:59' },
    });
    expect(validate({ schemaVersion: 2, group: 'food', schedule: { days: [3, 5] } }, 'an-uong')).toMatchObject({
      schedule: { days: [3, 5], opensAt: '00:00', closesAt: '23:59' },
    });
    expect(validate({ schemaVersion: 2, group: 'generic', schedule: { days: [], opensAt: '', closesAt: '' } }, 'sua-chua-cuu-ho')).toEqual({
      schemaVersion: 2, profileKind: 'generic', group: 'generic',
    });
    expect(() => validate({ schemaVersion: 2, group: 'food', schedule: { days: [1], opensAt: '08:00', closesAt: '' } }, 'an-uong')).toThrow();
  });
});
