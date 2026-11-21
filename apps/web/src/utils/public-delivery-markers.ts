import type {LocalConnection} from '../../../../packages/connections/src/model'

/** Input contains only the current actor's authorized mine/discovery projections. */
export function publicDeliveryMarkers(sessions:LocalConnection[],actorId:string|undefined,now:number){
 if(!actorId)return []
 const latest=new Map<string,LocalConnection>()
 for(const session of sessions)if(!latest.has(session.id)||latest.get(session.id)!.version<session.version)latest.set(session.id,session)
 return [...latest.values()].filter(session=>{
  const point=session.details.pickup
  return session.kind==='COLLECTION'&&session.status==='PENDING'&&!session.serviceId&&!session.providerId&&
   Date.parse(session.expiresAt||'')>now&&!!point&&Number.isFinite(point.lat)&&Number.isFinite(point.lng)&&Math.abs(point.lat)<=90&&Math.abs(point.lng)<=180
 }).map(session=>({
  id:'public-delivery-'+session.id,name:session.customerId===actorId?'Yêu cầu vận chuyển của bạn':'Yêu cầu vận chuyển',
  requestType:'Vận chuyển',activityLabel:String(session.details.summary||'Đang tìm dịch vụ vận chuyển'),
  latitude:session.details.pickup!.lat,longitude:session.details.pickup!.lng,
  markerKind:'request' as const,requestOwner:session.customerId===actorId,role:'customer',
 }))
}
