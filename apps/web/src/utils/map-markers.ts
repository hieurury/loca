export type MarkerPoint = [number, number]
export function approvedOwnedMapServices<T extends {id:string;approvalStatus?:string}>(services:readonly T[]):T[] {
  return services.filter(service=>service.approvalStatus?.toUpperCase()==='APPROVED')
}
export function activeOwnedMapServices<T extends {id:string;isActive?:boolean;online?:boolean;approvalStatus?:string;status?:string;operatingStatus?:string}>(services:readonly T[]):T[] {
  return approvedOwnedMapServices(services).filter(service=>service.isActive===true&&service.online!==false&&(service.status||service.operatingStatus)?.toUpperCase()!=='OFFLINE')
}
export type Motion = { point: MarkerPoint; at: number; moving: boolean; still: number; bearing: number }
export function distanceM(a: MarkerPoint, b: MarkerPoint) {
  return Math.hypot((b[0]-a[0])*111320*Math.cos(a[1]*Math.PI/180),(b[1]-a[1])*110574)
}
export function sampleMotion(previous: Motion | undefined, point: MarkerPoint, at: number, bearing?: number, speed?: number): Motion {
  if (previous && at <= previous.at) return previous
  const inferred = previous && distanceM(previous.point, point)>=3 ? (Math.atan2((point[0]-previous.point[0])*Math.cos(point[1]*Math.PI/180),point[1]-previous.point[1])*180/Math.PI+360)%360 : previous?.bearing ?? 0
  const heading = Number.isFinite(bearing) ? ((bearing!%360)+360)%360 : inferred
  if (!previous) return {point,at,moving:(speed??0)>=3,still:0,bearing:heading}
  const distance = distanceM(previous.point,point)
  if (at-previous.at<400 && distance<0.1) return previous
  const elapsed = Math.max(1,at-previous.at)
  const moving = distance>=3 && distance/elapsed*3600>=3 && distance<300
  const still = distance<2 ? previous.still+1 : 0
  return {point,at,moving:moving || (still<2 && distance<300 && previous.moving),still,bearing:heading}
}
export function motionLabel(motion?: Motion, now=Date.now()) {
  return !motion || now-motion.at>10000 ? 'Chưa rõ chuyển động' : motion.moving ? 'Đang di chuyển' : 'Đang đứng yên'
}
export function representedOwnServices<T extends {id:string}>(services:T[], ownIds:string[], point:MarkerPoint|null) {
  return point ? services.filter(s=>ownIds.includes(s.id)) : []
}
export type LabelBox = {id:string;x:number;y:number;width:number;priority:number}
export function visibleLabels(boxes:LabelBox[]) {
  const kept:LabelBox[]=[]
  for(const box of [...boxes].sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id))) {
    if(box.priority>=100 || !kept.some(a=>Math.abs(a.x-box.x)<(a.width+box.width)/2+8&&Math.abs(a.y-box.y)<28)) kept.push(box)
  }
  return new Set(kept.map(b=>b.id))
}
export function nearbyVisualEntries<T>(entries:T[], origin:{x:number;y:number}, project:(entry:T)=>{x:number;y:number}, radius=36) {
  return entries.filter(entry=>{const point=project(entry);return Math.hypot(point.x-origin.x,point.y-origin.y)<radius})
}
