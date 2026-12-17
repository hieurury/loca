import {afterEach,expect,it,vi} from 'vitest'
import {h,ref} from 'vue'
import {renderer,node,flush} from './helpers/renderer'
const get=vi.hoisted(()=>vi.fn())
vi.mock('../src/services/api',()=>({api:{get},API_BASE_URL:'http://test'}))
vi.mock('../src/store/auth',()=>({useAuthStore:()=>({isAuthenticated:false})}))
vi.mock('vue-router',()=>({useRouter:()=>({push:vi.fn()})}))
vi.mock('../src/ui/components/TourismPlaceDetail.vue',()=>({default:{render:()=>null}}))
import TourismExplorer from '../src/ui/components/TourismExplorer.vue'
let app:ReturnType<typeof renderer.createApp>
afterEach(()=>{app?.unmount();vi.unstubAllGlobals()})
it('hides and restores an existing tourism layer while map tiles are loading, and focuses only the selected place',async()=>{
 vi.stubGlobal('Document',class{});vi.stubGlobal('ShadowRoot',class{});vi.stubGlobal('document',{activeElement:null});vi.stubGlobal('window',{innerWidth:1440,innerHeight:900})
 const feature={id:'place-a',type:'Feature',geometry:{type:'Point',coordinates:[105,10]},properties:{name:'Bến Ninh Kiều',media:[]}}
 get.mockImplementation(async(path:string)=>path==='/tourism/places/place-a'?feature:path==='/tourism/places'?{features:[feature]}:[])
 const selected={setData:vi.fn()}
 const map={getSource:(id:string)=>id==='tourism-selected'?selected:undefined,isStyleLoaded:()=>false,getLayer:()=>({id:'tourism-landmarks'}),setLayoutProperty:vi.fn(),setFilter:vi.fn(),on:vi.fn(),off:vi.fn(),flyTo:vi.fn(),getBounds:()=>({getWest:()=>104,getEast:()=>106,getSouth:()=>9,getNorth:()=>11})}
 const active=ref(true),explorer=ref<any>();app=renderer.createApp({render:()=>h(TourismExplorer,{ref:explorer,map,mapApi:{},active:active.value,showFilters:false,compactFilters:false,filterHost:null,searchKeyword:''})});app.mount(node('root'));await flush()
 const visibility=(id:string)=>map.setLayoutProperty.mock.calls.filter(([layer])=>layer===id).at(-1)?.[2]
 active.value=false;await flush()
 expect(visibility('tourism-landmarks')).toBe('none')
 expect(visibility('tourism-selected-marker')).toBe('none')
 active.value=true;await flush()
 expect(visibility('tourism-landmarks')).toBe('visible')
 await explorer.value.openPlace('place-a');await flush()
 expect(visibility('tourism-landmarks')).toBe('none')
 expect(visibility('tourism-selected-marker')).toBe('visible')
 expect(selected.setData.mock.calls.at(-1)?.[0].features.map((f:any)=>f.properties.place_id)).toEqual(['place-a'])
 explorer.value.clearSelection();await flush()
 expect(visibility('tourism-selected-marker')).toBe('none')
 expect(visibility('tourism-landmarks')).toBe('visible')
 expect(selected.setData).toHaveBeenLastCalledWith({type:'FeatureCollection',features:[]})
 expect(map.setFilter).toHaveBeenLastCalledWith('tourism-landmarks',['!',['has','point_count']])
})
