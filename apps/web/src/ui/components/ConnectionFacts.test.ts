import { describe,it,expect } from 'vitest'
import { createSSRApp,h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import ConnectionFacts from './ConnectionFacts.vue'
import ConnectionProfileForm from './ConnectionProfileForm.vue'
import { upgradeDetails } from './connection/options'
const render=(component:any,props:any)=>renderToString(createSSRApp({render:()=>h(component,props)}))
describe('Local connection UI',()=>{
  it('shows food facts with honest units and no transport metadata',async()=>{
    const html=await render(ConnectionFacts,{details:{schemaVersion:1,group:'food',highlights:'Bánh xèo',priceFrom:0,priceUnit:'phần',diningOptions:['takeaway'],vehicle:'hidden'}})
    expect(html).toContain('Bánh xèo');expect(html).toContain('Mang đi');expect(html).toContain('0 đ / phần');expect(html).not.toContain('hidden')
  })
  it('shows no invented content for a legacy empty profile',async()=>{
    expect(await render(ConnectionFacts,{details:{}})).not.toContain('Thông tin phục vụ')
  })
  it('escapes provider text instead of rendering executable HTML',async()=>{
    const html=await render(ConnectionFacts,{details:{schemaVersion:1,group:'transport',vehicle:'<script>alert(1)</script>'}})
    expect(html).toContain('&lt;script&gt;');expect(html).not.toContain('<script>')
  })
  it('renders specialized form fields without order/delivery modules',async()=>{
    const food=await render(ConnectionProfileForm,{group:'food',modelValue:{}})
    const transport=await render(ConnectionProfileForm,{group:'transport',modelValue:{}})
    expect(food).toContain('Thực đơn');expect(food).not.toContain('Số khách có thể phục vụ')
    expect(transport).toContain('Số khách có thể phục vụ');expect(transport).not.toContain('Dùng tại chỗ')
    expect(food).not.toContain('role="switch"');expect(transport).not.toContain('order_food')
  })
})


describe('Category configuration v2',()=>{
 it('shows per-dish prices including zero, fallback icon, schedule and selected languages',async()=>{
  const html=await render(ConnectionFacts,{details:{schemaVersion:2,group:'food',menu:[{name:'Cơm tấm',price:35000},{name:'Trà đá',price:0},{name:'Món theo ngày'}],schedule:{days:[1,7],opensAt:'18:00',closesAt:'01:00'},languages:['vi','en']}})
  expect(html).toContain('35.000 đ');expect(html).toContain('0 đ');expect(html).toContain('Liên hệ giá');expect(html).toContain('Biểu tượng món ăn mặc định');expect(html).toContain('Chủ nhật');expect(html).toContain('qua ngày hôm sau');expect(html).toContain('English')
 })
 it('keeps food and transport forms independent with selection controls',async()=>{
  const food=await render(ConnectionProfileForm,{group:'food',modelValue:{schemaVersion:2,group:'food',menu:[{name:'Bún cá'}],diningOptions:['eat_in']}})
  const transport=await render(ConnectionProfileForm,{group:'transport',modelValue:{schemaVersion:2,group:'transport',vehicleType:'motorbike'}})
  expect(food).toContain('Thêm món');expect(food).toContain('Giá (đ)');expect(food).toContain('type="file"');expect(food).toContain('type="time"');expect(food).toContain('aria-pressed="true"');expect(food).not.toContain('Chọn đơn vị')
  expect(transport).toContain('Giá tham khảo');expect(transport).not.toContain('Thêm món');expect(transport).not.toContain('Dùng tại chỗ')
 })
})


it('preserves legacy notes, long food text and upper-only reference price when editing',()=>{
 const old={schemaVersion:1,group:'food',highlights:'a'.repeat(1000),notes:'Gọi trước',hours:'08:00–20:00',priceTo:50000,priceUnit:'phần',languages:['Tiếng Việt','Khác']}
 const next=upgradeDetails(old,'food');expect(next.menu.map((m:any)=>m.description).join('')).toBe(old.highlights);expect(next.notes).toContain('Gọi trước');expect(next.notes).toContain('50000');expect(next.notes).toContain('08:00');expect(next.notes).toContain('Khác');expect(next.languages).toEqual(['vi']);expect(old.schemaVersion).toBe(1)
})

it('renders grouped menu prices and an error on the unnamed dish',async()=>{
 const html=await render(ConnectionProfileForm,{group:'food',showErrors:true,modelValue:{schemaVersion:2,group:'food',menu:[{name:'',price:35000}]}})
 expect(html).toContain('35.000');expect(html).toContain('Món 1: vui lòng nhập tên món');expect(html).toContain('aria-invalid="true"');expect(html).toContain('inputmode="numeric"')
})


it('offers movement patterns and a provider-defined waterway for boats',async()=>{
 const html=await render(ConnectionProfileForm,{group:'transport',modelValue:{schemaVersion:2,group:'transport',vehicleType:'boat',movementPattern:'itinerary',serviceAreaMode:'route'}})
 expect(html).toContain('Lộ trình');expect(html).toContain('Tuyến');expect(html).toContain('Đường thủy');expect(html).not.toContain('Nhập thủ công')
})

it('shows the provider-specific food type safely in reviewed facts',async()=>{
 const html=await render(ConnectionFacts,{details:{schemaVersion:2,group:'food',businessType:'Quán chay <b>gia đình</b>'}})
 expect(html).toContain('Loại hình cụ thể');expect(html).toContain('Quán chay &lt;b&gt;gia đình&lt;/b&gt;')
})


it('can omit the embedded route map while preserving transport facts',async()=>{
 const details={schemaVersion:2,group:'transport',vehicleType:'bus',seats:30,serviceAreaMode:'route',serviceRoute:{waypoints:[[105,10],[106,11]],stops:[{waypointIndex:0,label:'Bến đầu tuyến',description:'Mô tả dài chỉ hiện trên bản đồ',dwellSeconds:60,activities:['pickup']},{waypointIndex:1,label:'Bến cuối tuyến'}],geometry:{type:'LineString',coordinates:[[105,10],[106,11]]}}}
 const html=await render(ConnectionFacts,{details,hideRouteMap:true})
 expect(html).toContain('Xe buýt / Xe khách');expect(html).toContain('30');expect(html).not.toContain('service-route-map');expect(html).toContain('2 điểm định hướng theo thứ tự')
 expect(html).toMatch(/Số trạm dừng<\/dt><dd[^>]*>2<\/dd>/)
 expect(html).toContain('aria-expanded="false"')
 expect(html).toContain('2 trạm')
 expect(html).toContain('Xem danh sách')
 expect(html).toContain('Bến đầu tuyến')
 expect(html).toContain('display:none')
 expect(html).not.toContain('Mô tả dài chỉ hiện trên bản đồ')
 expect(html).not.toContain('Dừng dự kiến 60 giây')
})

it('can separate food facts from menu without duplicating dishes in the service tabs',async()=>{
 const html=await render(ConnectionFacts,{details:{schemaVersion:2,group:'food',notes:'Mang hộp riêng',menu:[{name:'Món chỉ ở tab menu',price:20000}]},hideMenu:true})
 expect(html).toContain('Mang hộp riêng');expect(html).not.toContain('Món chỉ ở tab menu')
})
