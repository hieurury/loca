import {it,expect,vi,afterEach} from 'vitest'
import {glideMarker,type GlideEntry} from './marker-glide'
afterEach(()=>vi.unstubAllGlobals())
function setup(reduced=false){
 let id=0;const frames=new Map<number,FrameRequestCallback>();const cancel=vi.fn((key:number)=>frames.delete(key))
 vi.stubGlobal('window',{matchMedia:()=>({matches:reduced})});vi.stubGlobal('requestAnimationFrame',(f:FrameRequestCallback)=>{frames.set(++id,f);return id});vi.stubGlobal('cancelAnimationFrame',cancel)
 const marker={getLngLat:()=>({lng:105,lat:10}),setLngLat:vi.fn()};const entry:GlideEntry={marker}
 return {entry,marker,cancel,frames}
}
it('WS và props gửi cùng target giữ một RAF, không khởi động lại',()=>{
 const {entry,cancel,frames}=setup();glideMarker(entry,[105.0001,10]);const frame=entry.animFrameId
 glideMarker(entry,[105.0001,10]);expect(entry.animFrameId).toBe(frame);expect(frames.size).toBe(1);expect(cancel).not.toHaveBeenCalled()
 glideMarker(entry,[105.0002,10]);expect(cancel).toHaveBeenCalledWith(frame);expect(frames.size).toBe(1)
})
it('RAF của actor cũ không dịch marker mới khi instance bị thay',()=>{
 const {entry,marker,frames}=setup();glideMarker(entry,[105.0001,10]);const callback=[...frames.values()][0]!
 const replacement={...marker,setLngLat:vi.fn()};entry.marker=replacement;callback(performance.now()+1000)
 expect(replacement.setLngLat).not.toHaveBeenCalled();expect(marker.setLngLat).not.toHaveBeenCalled()
})
it('reduced motion và teleport cập nhật trực tiếp, không thêm RAF',()=>{
 const {entry,marker,frames}=setup(true);glideMarker(entry,[105.0001,10]);expect(marker.setLngLat).toHaveBeenLastCalledWith([105.0001,10]);expect(frames.size).toBe(0)
})
