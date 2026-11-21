import {describe,it,expect} from 'vitest'
import {publicRequestNotice as notice} from './public-request-notices'
describe('public request progress notifications',()=>{
 it('restores an ongoing request and reports matching and final status',()=>{
  expect(notice({status:'ACCEPTED'},undefined,true)).toContain('đang xử lý')
  expect(notice({status:'ACCEPTED'},{status:'PENDING_OFFERS'},true)).toContain('Đang xử lý')
  expect(notice({status:'COMPLETED'},{status:'ACCEPTED'},true)).toContain('Lịch sử')
  expect(notice({status:'CANCELLED'},{status:'ACCEPTED'},false)).toContain('hủy')
 })
 it('announces food readiness and arrival without requiring a status transition',()=>{
  for(const [progress,text] of [['READY','chuẩn bị xong'],['ARRIVED','điểm đón']]){
   expect(notice({status:'ACCEPTED',progress},{status:'ACCEPTED'},true)).toContain(text)
   expect(notice({status:'ACCEPTED',progress},{status:'ACCEPTED',progress},true)).toBe('')
  }
 })
 it('does not spam polling, GPS updates, or own confirmations',()=>{
  expect(notice({status:'ACCEPTED'},{status:'ACCEPTED'},true)).toBe('')
  expect(notice({status:'ACCEPTED',customerConfirmedAt:1},{status:'ACCEPTED'},true)).toBe('')
  expect(notice({status:'ACCEPTED',providerConfirmedAt:1},{status:'ACCEPTED'},true)).toContain('kiểm tra')
 })
})
it('describes assistance arrival at the customer site',()=>{
 expect(notice({requestKind:'ASSISTANCE',status:'ACCEPTED',progress:'ARRIVED'},{status:'ACCEPTED'},true)).toBe('Người hỗ trợ đã xác nhận đến chỗ khách.')
})

it('announces incoming direct assistance once, including on page restoration, without notifying public discovery',()=>{
 const pending={requestKind:'ASSISTANCE' as const,status:'PENDING_ACCEPTANCE'};
 expect(notice(pending,undefined,false)).toContain('hỗ trợ mới');
 expect(notice(pending,pending,false)).toBe('');
 expect(notice(pending,undefined,true)).toBe('');
 expect(notice({status:'PENDING_OFFERS'},undefined,false)).toBe('');
 expect(notice({status:'PENDING_ACCEPTANCE'},undefined,false)).toContain('đặt xe mới');
});
