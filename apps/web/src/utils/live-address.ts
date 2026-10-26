import { onUnmounted, ref, watch } from 'vue'
import { api } from '../services/api'
import { distanceM, type MarkerPoint } from './map-markers'
let retryAfter=0
const limitedMessage="Bản đồ đang giới hạn lượt tra địa chỉ. Đang chờ thử lại."
const cache = new Map<string,Promise<string>>()
export function reverseMapAddress(point:MarkerPoint):Promise<string> {
 const key=point.map(n=>n.toFixed(4)).join(',')
 if(!cache.has(key)) {
  if(Date.now()<retryAfter)return Promise.reject(new Error(limitedMessage))
  const request=api.get<{address:string}>(`/geocode/reverse?lat=${point[1]}&lng=${point[0]}`).then(r=>{if(!r.address)throw Error('Không tìm được địa chỉ');return r.address}).catch(e=>{cache.delete(key);if(e.statusCode===429||String(e.message).includes("429")){retryAfter=Date.now()+60000;throw new Error(limitedMessage)}throw e})
  cache.set(key,request);if(cache.size>100)cache.delete(cache.keys().next().value!)
 }
 return cache.get(key)!
}
export function useLiveAddress(source:()=>{id:string;point:MarkerPoint|null;enabled:boolean}) {
 const address=ref(''),loading=ref(false),updatedAt=ref<number|null>(null),unavailable=ref(false),message=ref('')
 let timer:ReturnType<typeof setTimeout>|undefined,generation=0,closed=false,actor='',lastPoint:MarkerPoint|null=null,lastAt=0
 const run=async(g:number)=>{
  timer=undefined;const current=source();if(!current.enabled||!current.point||closed)return
  const point=current.point;loading.value=true;lastAt=Date.now()
  try {const value=await reverseMapAddress(point);if(!closed&&g===generation){address.value=value;lastPoint=point;updatedAt.value=Date.now();unavailable.value=false;message.value=''}}
  catch(e:any) {if(!closed&&g===generation){address.value='';unavailable.value=true;message.value=e.message===limitedMessage?limitedMessage:'Chưa xác định vị trí hiện tại'}}
  finally{if(g===generation)loading.value=false}
 }
 watch(()=>{const s=source();return [s.id,s.point?.[0],s.point?.[1],s.enabled]},()=>{
  const s=source();const g=++generation;clearTimeout(timer);loading.value=false
  if(s.id!==actor){actor=s.id;address.value='';lastPoint=null;lastAt=0;updatedAt.value=null;unavailable.value=false;message.value=''}
  if(!s.enabled)return
  if(!s.point||!s.point.every(Number.isFinite)){address.value='';unavailable.value=true;return}
  if(lastPoint&&distanceM(lastPoint,s.point)<25&&address.value)return
  if(lastPoint&&distanceM(lastPoint,s.point)>300)address.value=''
  loading.value=true;const delay=Math.max(0,8000-(Date.now()-lastAt));if(delay)timer=setTimeout(()=>void run(g),delay);else void run(g)
 },{immediate:true})
 onUnmounted(()=>{closed=true;generation++;clearTimeout(timer)})
 return {address,loading,updatedAt,unavailable,message}
}
