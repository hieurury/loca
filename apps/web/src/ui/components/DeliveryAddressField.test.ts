import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import {h,ref} from 'vue'
import {renderer,node,all,text,flush} from '../../../tests/helpers/renderer'
const mock=vi.hoisted(()=>({reverse:vi.fn(),autocomplete:vi.fn()}))
vi.mock('../../utils/live-address',()=>({reverseMapAddress:mock.reverse}))
vi.mock('../../services/service.service',()=>({serviceApiService:{placeAutocomplete:mock.autocomplete,placeDetail:vi.fn(),forwardGeocode:vi.fn()}}))
import Field from './DeliveryAddressField.vue'
let app:ReturnType<typeof renderer.createApp>|undefined
beforeEach(()=>{mock.reverse.mockReset();mock.autocomplete.mockReset();vi.stubGlobal('Document',class {});vi.stubGlobal('ShadowRoot',class {});vi.stubGlobal('document',{hidden:false})})
afterEach(()=>{app?.unmount();vi.unstubAllGlobals();vi.useRealTimers()})
function mount(initial:{lat:number;lng:number}){
 const point=ref<{lat:number;lng:number}|null>(initial),address=ref(''),root=node('root')
 app=renderer.createApp({render:()=>h(Field,{label:'Điểm lấy hàng',point:point.value,address:address.value,onPoint:(value:any)=>point.value=value,onAddress:(value:string)=>address.value=value})});app.mount(root)
 return {root,point,address}
}
const input=(root:ReturnType<typeof node>)=>all(root).find(n=>n.type==='input')!
it('fills an initial selected point before geocoding resolves and then displays its address',async()=>{
 let done!:(value:string)=>void;mock.reverse.mockReturnValue(new Promise<string>(resolve=>{done=resolve}))
 const m=mount({lat:10.03,lng:105.77});await flush()
 expect(input(m.root).value).toBe('10.030000, 105.770000')
 done('Tiệm trái cây, đường Trần Văn Hoài');await flush()
 expect(input(m.root).value).toBe('Tiệm trái cây, đường Trần Văn Hoài');expect(m.address.value).toBe('Tiệm trái cây, đường Trần Văn Hoài')
})
it('keeps a readable coordinate fallback when reverse geocoding fails',async()=>{
 mock.reverse.mockRejectedValue(Error('rate limited'));const m=mount({lat:10.03,lng:105.77});await flush()
 expect(input(m.root).value).toBe('10.030000, 105.770000');expect(text(m.root)).toContain('Chưa tra được địa chỉ')
})
it('ignores a late address for the previous route point',async()=>{
 const pending=new Map<number,(value:string)=>void>();mock.reverse.mockImplementation(([lng]:number[])=>new Promise<string>(resolve=>pending.set(lng!,resolve)))
 const m=mount({lat:10,lng:105});await flush();m.point.value={lat:11,lng:106};await flush()
 pending.get(106)!('Điểm mới');await flush();pending.get(105)!('Điểm cũ');await flush()
 expect(input(m.root).value).toBe('Điểm mới')
})
it('searches typed addresses after clearing a prefilled point',async()=>{
 vi.useFakeTimers();mock.reverse.mockResolvedValue('Địa chỉ ban đầu');mock.autocomplete.mockResolvedValue([{place_id:'fruit',description:'Tiệm trái cây'}])
 const m=mount({lat:10,lng:105});await flush();const field=input(m.root)
 field.props['onUpdate:modelValue']('Tiệm trái cây');await field.props.onInput();await flush();await vi.advanceTimersByTimeAsync(450);await flush()
 expect(m.point.value).toBeNull();expect(mock.autocomplete).toHaveBeenCalledWith('Tiệm trái cây');expect(text(m.root)).toContain('Tiệm trái cây')
})
it('supports arrow/Enter selection and Escape without losing the typed address',async()=>{
 vi.useFakeTimers();mock.reverse.mockResolvedValue('Địa chỉ ban đầu');mock.autocomplete.mockResolvedValue([{place_id:'one',description:'Địa chỉ một'},{place_id:'two',description:'Địa chỉ hai'}]);
 const m=mount({lat:10,lng:105});await flush();const field=input(m.root);field.props['onUpdate:modelValue']('Địa chỉ');await field.props.onInput();await vi.advanceTimersByTimeAsync(450);await flush();
 expect(field.props.role).toBe('combobox');expect(field.props['aria-expanded']).toBe(true);
 const event=(key:string)=>({key,preventDefault:vi.fn(),isComposing:false});
 field.props.onKeydown(event('ArrowDown'));await flush();
 expect(field.props['aria-activedescendant']).toBeTruthy();expect(all(m.root).filter(n=>n.props.role==='option'&&n.props['aria-selected']).length).toBe(1);
 field.props.onKeydown(event('Escape'));await flush();expect(field.props['aria-expanded']).toBe(false);expect(field.value).toBe('Địa chỉ');
});
it('reports autocomplete errors without an unhandled promise and allows map selection',async()=>{
 vi.useFakeTimers();mock.reverse.mockResolvedValue('Địa chỉ');mock.autocomplete.mockRejectedValue(Error('network'));
 const m=mount({lat:10,lng:105});await flush();const field=input(m.root);field.props['onUpdate:modelValue']('Tìm vị trí');await field.props.onInput();await vi.advanceTimersByTimeAsync(450);await flush();
 expect(text(m.root)).toContain('Chưa tải được gợi ý');expect(all(m.root).some(n=>n.type==='button'&&text(n).includes('Chọn trên map'))).toBe(true);
});
