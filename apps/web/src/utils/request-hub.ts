import type { LocalConnection } from '../../../../packages/connections/src/model'

export function localRequestStatus(session: LocalConnection) {
  if (session.status === 'CANCELLED' && (session.expiredAt ||
    ['Dịch vụ không phản hồi', 'Hết thời hạn công khai'].includes(session.cancellationReason ?? ''))) return 'EXPIRED'
  if (session.kind === 'PREORDER' && session.status === 'READY' && session.details.receivedAt) return 'COMPLETED'
  if (session.status === 'COMPLETED' && (session.details.endedBy || session.details.endReason)) return 'CANCELLED'
  return session.status
}

export type RequestHubTab = 'current' | 'processing' | 'history'
export function requestStatusTone(status:string) {
 if(['COMPLETED','RESOLVED'].includes(status))return 'success'
 if(['CANCELLED','REJECTED'].includes(status))return 'danger'
 if(status==='EXPIRED')return 'neutral'
 if(status==='NEEDS_RESOLUTION')return 'attention'
 if(['PENDING','PENDING_ACCEPTANCE','PENDING_OFFERS'].includes(status))return 'waiting'
 if(['ACCEPTED','READY','PICKED_UP','DELIVERED'].includes(status))return 'active'
 return 'neutral'
}
export interface HubRequest {
 id:string; kind:'connection'|'food'|'delivery'; customerId?:string; status:string;
 expiresAt?:string; autoCompleted?:boolean; unreadChat?:number; connectionOnly?:boolean; title:string; summary:string; createdAt:number; publicRequest?:boolean; providerOwned?:boolean;
}
const finished=new Set(['COMPLETED','REJECTED','CANCELLED','EXPIRED','RESOLVED'])
export function requestHubTab(request:HubRequest, userId?:string):RequestHubTab|null {
 if(finished.has(request.status))return 'history'
 if(request.kind!=='food' && request.publicRequest && request.status==='PENDING_OFFERS') {
  if (userId && request.customerId !== userId && request.providerOwned) return 'processing'
  return 'current'
 }
 if(['PENDING','PENDING_ACCEPTANCE','ACCEPTED','READY','PICKED_UP','DELIVERED','NEEDS_RESOLUTION'].includes(request.status))return 'processing'
 return null
}
export function ownHubRequests(requests:HubRequest[],userId:string|undefined,tab:RequestHubTab){
 if(!userId)return []
 return requests.filter(r=>(r.customerId===userId || (tab!=='current' && r.providerOwned===true)) && requestHubTab(r,userId)===tab).sort((a,b)=>b.createdAt-a.createdAt)
}
export function hubStatus(request:HubRequest){
 if(request.connectionOnly&&request.status==='ACCEPTED')return 'Đã kết nối'
 if(request.autoCompleted && request.status==='COMPLETED')return 'Tự động hoàn tất'
 if(request.kind==='food' && request.status==='COMPLETED')return 'Đã lấy món'
 if(request.connectionOnly&&request.status==='COMPLETED')return 'Kết nối đã kết thúc'
 if(request.status==='ACCEPTED')return request.kind==='food'?'Quán đã nhận · Đang chuẩn bị':'Đã kết nối · Đang thực hiện'
 return ({PENDING_OFFERS:'Đang công khai trên bản đồ',PENDING_ACCEPTANCE:'Chờ dịch vụ xác nhận',PENDING:request.kind==='delivery'?'Chờ shipper xác nhận':'Chờ quán xác nhận',PICKED_UP:'Shipper đã lấy hàng',DELIVERED:'Đã giao · Chờ xác nhận',NEEDS_RESOLUTION:'Cần trao đổi xử lý',COMPLETED:'Đã hoàn tất',READY:'Món sẵn sàng · Chờ khách lấy',REJECTED:'Đã từ chối',CANCELLED:'Đã hủy',EXPIRED:'Đã hết hạn'} as Record<string,string>)[request.status] || request.status
}
