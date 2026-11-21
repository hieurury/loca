import type {LocalConnection} from '../../../../packages/connections/src/model';
const prefix='loca-chat-seen:',memorySeen=new Map<string,number>();
export function chatIncoming(s:LocalConnection):number{return Math.max(0,Number(s.chat?.incomingCount)||0)}
function key(s:LocalConnection,actor:string){return `${prefix}${actor}:${s.id}`}
export function canUseDeliveryChat(s:LocalConnection|null,actor?:string):boolean{
 if(!s||s.kind!=='COLLECTION'||!actor||(s.customerId!==actor&&s.providerId!==actor))return false;
 return ['ACCEPTED','PICKED_UP'].includes(s.status);
}
export function unreadChat(s:LocalConnection,actor:string):number{
 if(!canUseDeliveryChat(s,actor))return 0;
 let seen=memorySeen.get(key(s,actor))||0;try{seen=Math.max(seen,Number(localStorage.getItem(key(s,actor))||0))}catch{}return Math.max(0,chatIncoming(s)-seen)
}
export function markChatRead(s:LocalConnection,actor:string){
 memorySeen.set(key(s,actor),chatIncoming(s));
 try{localStorage.setItem(key(s,actor),String(chatIncoming(s)))}catch{/* Memory-only views remain usable when storage is blocked. */}
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('connection-chat-read',{detail:{sessionId:s.id}}));
}
export type NoticeCategory='message'|'request'|'offer'|'connected'|'closed'|'rejected'|'ready'|'issue'|'system';
export const noticeKinds:Record<NoticeCategory,{label:string;tone:string}>={message:{label:'Tin nhắn mới',tone:'info'},request:{label:'Yêu cầu mới',tone:'info'},offer:{label:'Đề nghị',tone:'attention'},connected:{label:'Kết nối',tone:'success'},closed:{label:'Kết thúc phiên',tone:'neutral'},rejected:{label:'Từ chối / Hủy',tone:'danger'},ready:{label:'Đã sẵn sàng',tone:'success'},issue:{label:'Cần xử lý',tone:'attention'},system:{label:'Cập nhật',tone:'neutral'}};
export function workflowNoticeCategory(s:Pick<LocalConnection,'status'|'offers'>):NoticeCategory{
 if(s.status==='COMPLETED')return 'closed';if(['CANCELLED','REJECTED'].includes(s.status))return 'rejected';if(s.status==='NEEDS_RESOLUTION')return 'issue';if(s.status==='READY')return 'ready';if(s.status==='ACCEPTED')return 'connected';if(s.offers.some(o=>o.status==='PENDING'))return 'offer';if(s.status==='PENDING')return 'request';return 'system';
}
