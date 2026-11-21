import {it,expect} from 'vitest'
import {createSSRApp,h} from 'vue'
import {renderToString} from '@vue/server-renderer'
import MenuDishList from './MenuDishList.vue'
const render=(props:any)=>renderToString(createSSRApp({render:()=>h(MenuDishList,props)}))
it('renders requested quantities without portraying reference prices as a payable total',async()=>{
 const html=await render({dishes:[{name:'Bún cá',quantity:3,price:40000,description:'Ít cay'}]})
 expect(html).toContain('× 3');expect(html).toContain('Ít cay');expect(html).not.toContain('40.000');expect(html).not.toContain('Tổng tiền')
})
it('uses safe photos and escapes provider content while showing direct quantity controls',async()=>{
 const html=await render({dishes:[{name:'<script>x</script>',imageUrl:'javascript:alert(1)'},{name:'Bánh',imageUrl:'/uploads/menu.png'}],selectable:true,quantities:{0:2}})
 expect(html).not.toContain('javascript:');expect(html).not.toContain('<script>');expect(html).toContain('&lt;script&gt;');expect(html).toContain('/uploads/menu.png');expect(html).toContain('Giảm');expect(html).toContain('Thêm');expect(html).not.toContain('Thêm nội dung')
})
