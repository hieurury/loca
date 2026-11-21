import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {h} from 'vue'
import {renderer,node,all,text,flush} from './helpers/renderer'
const api=vi.hoisted(()=>({get:vi.fn()}))
vi.mock('../src/services/api',()=>({api,API_BASE_URL:'http://localhost:3000'}))
vi.mock('vue-router',()=>({RouterLink:{props:['to'],setup:(_:unknown,{slots}:any)=>()=>h('a',slots.default?.())}}))
import Catalog from '../src/pages/TourismCatalogPage.vue'
let app:ReturnType<typeof renderer.createApp>
const feature=(name:string)=>({type:'Feature',id:name,geometry:{type:'Point',coordinates:[105,10]},properties:{name,media:[]}})
beforeEach(()=>{api.get.mockReset();vi.stubGlobal('Document',class {});vi.stubGlobal('ShadowRoot',class {});vi.stubGlobal('document',{activeElement:null});vi.stubGlobal('window',{scrollTo:vi.fn()})})
afterEach(()=>{app?.unmount();vi.unstubAllGlobals()})
async function mount(){const root=node('root');app=renderer.createApp({render:()=>h(Catalog)});app.mount(root);await flush();return root}
it('does not let an earlier response overwrite a newer search',async()=>{
 let first!:(v:any)=>void,second!:(v:any)=>void;let count=0
 api.get.mockImplementation((path:string)=>path.endsWith('categories')?Promise.resolve([]):new Promise(resolve=>{if(count++===0)first=resolve;else second=resolve}))
 const root=await mount();all(root).find(n=>n.type==='input')!.props['onUpdate:modelValue']('new');all(root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}})
 second({features:[feature('Newest')],total:1});await flush();first({features:[feature('Stale')],total:1});await flush()
 expect(text(root)).toContain('Newest');expect(text(root)).not.toContain('Stale')
})
it('uses server pagination and resets to page one for a new search',async()=>{
 api.get.mockImplementation(async(path:string)=>path.endsWith('categories')?[]:{features:[feature('Visible')],total:13})
 const root=await mount();all(root).find(n=>n.type==='button'&&text(n)==='Trang sau')!.props.onClick();await flush()
 expect(api.get.mock.calls.at(-1)?.[1].params.page).toBe(2)
 all(root).find(n=>n.type==='form')!.props.onSubmit({preventDefault(){}});await flush();expect(api.get.mock.calls.at(-1)?.[1].params.page).toBe(1)
})
it('shows an error with retry instead of a false empty result on server failure',async()=>{
 api.get.mockImplementation((path:string)=>path.endsWith('categories')?Promise.resolve([]):Promise.reject(new Error('unavailable')))
 const root=await mount();expect(text(root)).toContain('Chưa tải được địa điểm');expect(text(root)).toContain('Thử lại');expect(text(root)).not.toContain('Chưa có địa điểm phù hợp')
})
