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
    expect(food).toContain('Thực đơn tham khảo');expect(food).not.toContain('Số khách có thể phục vụ')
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
  expect(food).toContain('Thêm món');expect(food).toContain('Giá (đ)');expect(food).toContain('type="file"');expect(food).toContain('type="time"');expect(food).toContain('aria-pressed="true"');expect(food).not.toContain('Giá di chuyển tham khảo')
  expect(transport).toContain('Giá di chuyển tham khảo');expect(transport).not.toContain('Thêm món');expect(transport).not.toContain('Dùng tại chỗ')
 })
})


it('preserves legacy notes, long food text and upper-only reference price when editing',()=>{
 const old={schemaVersion:1,group:'food',highlights:'a'.repeat(1000),notes:'Gọi trước',hours:'08:00–20:00',priceTo:50000,priceUnit:'phần',languages:['Tiếng Việt','Khác']}
 const next=upgradeDetails(old,'food');expect(next.menu.map((m:any)=>m.description).join('')).toBe(old.highlights);expect(next.notes).toContain('Gọi trước');expect(next.notes).toContain('50000');expect(next.notes).toContain('08:00');expect(next.notes).toContain('Khác');expect(next.languages).toEqual(['vi']);expect(old.schemaVersion).toBe(1)
})
