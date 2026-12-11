export interface RequestNoticeState {requestKind?:'ASSISTANCE';status:string;progress?:string;customerConfirmedAt?:number|null;providerConfirmedAt?:number|null;offerCount?:number}
export function publicRequestNotice(current:RequestNoticeState,previous:RequestNoticeState|undefined,isCustomer:boolean):string {
 if(!previous){
  if(!isCustomer && current.status==='PENDING_ACCEPTANCE')return current.requestKind==='ASSISTANCE'?'Có yêu cầu hỗ trợ mới. Hãy phản hồi trước khi hết thời gian chờ.':'Có yêu cầu đặt xe mới. Hãy phản hồi trước khi hết thời gian chờ.'
  return current.status==='ACCEPTED'?'Bạn có yêu cầu đang xử lý. Có thể tiếp tục từ danh sách yêu cầu.':''
 }
 if(current.status!==previous.status){
  if(current.status==='ACCEPTED')return 'Đã nối kết. Yêu cầu được chuyển vào Đang xử lý.'
  if(current.status==='COMPLETED')return 'Yêu cầu đã hoàn tất và được chuyển vào Lịch sử.'
  if(current.status==='CANCELLED')return 'Yêu cầu đã bị hủy. Kết nối đã kết thúc.'
  if(current.status==='REJECTED')return 'Dịch vụ đã từ chối yêu cầu của bạn.'
  if(current.status==='EXPIRED')return 'Yêu cầu đã hết thời gian chờ phản hồi.'
 }
 if(isCustomer && current.status==='PENDING_OFFERS' && (current.offerCount ?? 0) > (previous.offerCount ?? 0)){
  return 'Có đề nghị mới cho yêu cầu công khai của bạn.'
 }
 if(current.progress!==previous.progress){
  if(current.progress==='READY')return 'Quán đã xác nhận chuẩn bị xong món.'
  if(current.progress==='ARRIVED')return current.requestKind==='ASSISTANCE'?'Người hỗ trợ đã xác nhận đến chỗ khách.':'Tài xế đã xác nhận đến điểm đón.'
 }
 if(isCustomer && current.providerConfirmedAt && !previous.providerConfirmedAt)return 'Dịch vụ đã xác nhận hoàn tất. Hãy kiểm tra trước khi xác nhận.'
 if(!isCustomer && current.customerConfirmedAt && !previous.customerConfirmedAt)return 'Khách hàng đã xác nhận hoàn tất.'
 return ''
}
