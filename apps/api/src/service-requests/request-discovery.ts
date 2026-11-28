import type {BookingRequest,ServiceCapacity} from './domain/booking.js';

export function withinRequestRadar(request:BookingRequest, service:ServiceCapacity, radiusKm:number):boolean {
 if(!service.eligible || !(request.categoryId ? service.publicEnabled : service.enabled && service.operatingStatus !== 'BUSY') || !service.available || (service.categorySlug!=='an-uong'&&service.occupied.length>=service.limit) || (request.categoryId ? request.categoryId!==service.categoryId : request.serviceTypeId!==service.serviceTypeId) || request.customerId===service.ownerId || !service.point)return false;
 const a=service.point,b=request.pickup;
 if(![a.lat,a.lng,b.lat,b.lng,radiusKm].every(Number.isFinite))return false;
 const radians=Math.PI/180;
 const h=Math.sin((b.lat-a.lat)*radians/2)**2+Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin((b.lng-a.lng)*radians/2)**2;
 return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)))<=radiusKm*1000;
}
