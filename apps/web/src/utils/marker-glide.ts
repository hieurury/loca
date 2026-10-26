export type GlideEntry = { marker: {getLngLat:()=>{lng:number;lat:number};setLngLat:(p:[number,number])=>unknown}; animFrameId?:number|null; targetCoords?:[number,number] }
export function glideMarker(entry:GlideEntry, target:[number,number], duration=2300) {
  if(entry.targetCoords?.[0]===target[0]&&entry.targetCoords?.[1]===target[1])return
  entry.targetCoords=[...target]
  if(entry.animFrameId)cancelAnimationFrame(entry.animFrameId)
  entry.animFrameId=null
  const start=entry.marker.getLngLat()
  const distance=Math.hypot((target[0]-start.lng)*111320*Math.cos(start.lat*Math.PI/180),(target[1]-start.lat)*110574)
  if(distance<0.1||distance>300||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){entry.marker.setLngLat(target);return}
  const marker=entry.marker // Capture identity; a retired RAF cannot move a replacement actor.
  const began=performance.now()
  const step=(at:number)=>{
    if(entry.marker!==marker)return
    const t=Math.min(1,Math.max(0,(at-began)/duration))
    marker.setLngLat([start.lng+(target[0]-start.lng)*t,start.lat+(target[1]-start.lat)*t])
    if(t<1)entry.animFrameId=requestAnimationFrame(step)
    else entry.animFrameId=null
  }
  entry.animFrameId=requestAnimationFrame(step)
}
