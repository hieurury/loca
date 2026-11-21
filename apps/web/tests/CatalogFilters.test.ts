import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {h} from 'vue'
import {renderer,node,all,text,flush} from './helpers/renderer'
const api=vi.hoisted(()=>({get:vi.fn()}))
vi.mock('../../admin/src/services/api',()=>({adminApi:api}))
vi.mock('../../admin/src/ui/components/ConfirmDialog.vue',()=>({default:{render:()=>null}}))
import Catalog from '../../admin/src/pages/CatalogPage.vue'
let app:ReturnType<typeof renderer.createApp>
beforeEach(()=>{vi.stubGlobal('Document',class {});vi.stubGlobal('ShadowRoot',class {});vi.stubGlobal('document',{activeElement:null});api.get.mockImplementation(async(path:string)=>path==='/categories'?[{id:'food',name:'Ăn uống',isActive:true},{id:'travel',name:'Di chuyển',isActive:true}]:path==='/service-types'?[{id:'cafe',name:'Cà phê',categoryId:'food',isActive:true,serviceTypeModules:[{configModuleId:'menu',isEnabled:true}]},{id:'taxi',name:'Taxi',categoryId:'travel',isActive:true,serviceTypeModules:[{configModuleId:'booking',isEnabled:true}]}]:[{id:'menu',name:'Thực đơn',isActive:true},{id:'booking',name:'Đặt xe',isActive:true}])})
afterEach(()=>{app?.unmount();vi.unstubAllGlobals()})
async function mount(){const root=node('root');app=renderer.createApp({render:()=>h(Catalog)});app.component('RouterLink',{setup:(_:unknown,{slots}:any)=>()=>h('a',slots.default?.())});app.mount(root);await flush();return root}
async function click(root:any,label:string){all(root).find(n=>n.type==='button'&&text(n).trim()===label)!.props.onClick();await flush()}
async function select(root:any,label:string,value:string){all(root).find(n=>n.type==='select'&&n.props['aria-label']===label)!.props['onUpdate:modelValue'](value);await flush()}
const table=(root:any)=>all(root).filter(n=>n.type==='tbody').map(text).join(' ')
it('combines category and linked module filters on service types, and resets them',async()=>{
 const root=await mount();await click(root,'Loại hình');expect(table(root)).toContain('Taxi');expect(table(root)).toContain('Cà phê');
 await select(root,'Lọc theo danh mục dịch vụ','travel');expect(table(root)).toContain('Taxi');expect(table(root)).not.toContain('Cà phê');
 await select(root,'Lọc theo chức năng liên kết','menu');expect(text(root)).toContain('0 loại hình phù hợp');
 await click(root,'Đặt lại bộ lọc');expect(table(root)).toContain('Taxi');expect(table(root)).toContain('Cà phê');
})
it('filters modules by related category/type and clears the child selection when category changes',async()=>{
 const root=await mount();await click(root,'Chức năng');await select(root,'Lọc theo danh mục dịch vụ','travel');await select(root,'Lọc theo loại hình liên kết','taxi');expect(table(root)).toContain('Đặt xe');expect(table(root)).not.toContain('Thực đơn');
 await select(root,'Lọc theo danh mục dịch vụ','food');expect(table(root)).toContain('Thực đơn');expect(table(root)).not.toContain('Đặt xe');
})
