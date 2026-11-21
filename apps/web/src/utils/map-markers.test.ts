import {describe,it,expect} from 'vitest'
import {sampleMotion,motionLabel,representedOwnServices,visibleLabels} from './map-markers'
describe('marker identity and motion',()=>{
 it('gộp dịch vụ đang hoạt động của mình kể cả cơ sở cố định hoặc ở xa; giữ dịch vụ người khác',()=>{
  const a={id:'mine',latitude:10,longitude:105,isLiveLocation:true}
  expect(representedOwnServices([a,{...a,id:'other'},{...a,id:'shop',isLiveLocation:false}],['mine','shop'],[105,10]).map(s=>s.id)).toEqual(['mine','shop'])
  expect(representedOwnServices([a],['mine'],[105.1,10])).toEqual([a])
  expect(representedOwnServices([a],['mine'],null)).toEqual([])
 })
 it('bỏ hướng sau hai mẫu đứng yên dù tốc độ báo25; chạy lại khi dịch chuyển đủ',()=>{
  let m=sampleMotion(undefined,[105,10],0,350,25)
  m=sampleMotion(m,[105,10],2500,350,25);expect(m.moving).toBe(true)
  m=sampleMotion(m,[105,10],5000,350,25);expect(m.moving).toBe(false)
  m=sampleMotion(m,[105.0001,10],7500,10,25);expect(m.moving).toBe(true)
  expect(motionLabel(m,19000)).toBe('Chưa rõ chuyển động')
 })
 it('cùng mục tiêu từ hai nguồn không tính hai mẫu đứng yên',()=>{
  const m=sampleMotion(undefined,[105,10],1000,90,25)
  expect(sampleMotion(m,[105,10],1001,90,25)).toBe(m)
 })
 it('teleport không bị hiểu là xe đang chạy xuyên bản đồ',()=>{
  const m=sampleMotion(undefined,[105,10],0,90,25)
  expect(sampleMotion(m,[106,11],2500).moving).toBe(false)
 })
 it('ưu tiên nhãn Bạn và nhãn đang chọn, bỏ nhãn xung đột còn lại',()=>{
  const ids=visibleLabels([{id:'self',x:0,y:0,width:100,priority:100},{id:'other',x:30,y:0,width:70,priority:0},{id:'far',x:200,y:0,width:70,priority:0}])
  expect([...ids]).toEqual(['self','far'])
 })
})
it('suy hướng Đông từ vị trí và bỏ mẫu trễ',()=>{
 const initial=sampleMotion(undefined,[105,10],1000)
 const east=sampleMotion(initial,[105.0001,10],3500)
 expect(east.bearing).toBeCloseTo(90)
 expect(sampleMotion(east,[104.9,10],2000)).toBe(east)
})
it('danh sách cùng điểm dựa trên vị trí đang hiển thị và giữ mọi dịch vụ có thể chọn',async()=>{
 const {nearbyVisualEntries}=await import('./map-markers')
 const entries=[{id:'car',x:0,y:0},{id:'bike',x:10,y:4},{id:'far',x:70,y:0}]
 expect(nearbyVisualEntries(entries,{x:0,y:0},x=>x).map(x=>x.id)).toEqual(['car','bike'])
})

it('only offers active, approved owned services in map shortcuts',async()=>{
 const {activeOwnedMapServices}=await import('./map-markers')
 const approved={id:'active',isActive:true,online:true,approvalStatus:'APPROVED',status:'AVAILABLE'}
 expect(activeOwnedMapServices([
  approved,{...approved,id:'pending',approvalStatus:'PENDING'},
  {...approved,id:'rejected',approvalStatus:'REJECTED'},{...approved,id:'suspended',approvalStatus:'SUSPENDED'},
  {...approved,id:'disabled',isActive:false},{...approved,id:'offline',online:false},
  {...approved,id:'offline-status',status:'OFFLINE'},
  {...approved,id:'busy',status:'BUSY'},{...approved,id:'paused',status:'PAUSED'},
  {id:'unknown',name:'Unverified'},
 ]).map(service=>service.id)).toEqual(['active','busy','paused'])
})

it('keeps approved owner management when offline without adding an active map marker',async()=>{
 const {approvedOwnedMapServices,activeOwnedMapServices}=await import('./map-markers')
 const fruitShop={id:'fruit-shop',name:'Tiệm trái cây',approvalStatus:'APPROVED',isActive:false,online:false,status:'OFFLINE'}
 const pending={...fruitShop,id:'pending',approvalStatus:'PENDING'}
 const rejected={...fruitShop,id:'rejected',approvalStatus:'REJECTED'}
 const suspended={...fruitShop,id:'suspended',approvalStatus:'SUSPENDED'}
 const services=[fruitShop,pending,rejected,suspended]
 expect(approvedOwnedMapServices(services).map(service=>service.id)).toEqual(['fruit-shop'])
 expect(activeOwnedMapServices(services)).toEqual([])
 fruitShop.isActive=true;fruitShop.online=true;fruitShop.status='AVAILABLE'
 expect(approvedOwnedMapServices(services).map(service=>service.id)).toEqual(['fruit-shop'])
 expect(activeOwnedMapServices(services).map(service=>service.id)).toEqual(['fruit-shop'])
 fruitShop.online=false;fruitShop.status='OFFLINE'
 expect(approvedOwnedMapServices(services).map(service=>service.id)).toEqual(['fruit-shop'])
 expect(activeOwnedMapServices(services)).toEqual([])
})
