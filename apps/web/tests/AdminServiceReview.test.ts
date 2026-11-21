import { expect, it } from 'vitest'
import { serviceReviewState } from '../../admin/src/utils/service-review'
import type { ServiceDetail, ServiceProfileItem } from '../../admin/src/services/admin.service'
const profile=(status:string,id='profile')=>({id,status,versionNo:2}) as ServiceProfileItem
const service=(extra:Record<string,unknown>={})=>({approvalStatus:'PENDING',hasPendingRevision:false,...extra}) as ServiceDetail

it('does not offer review for rejected versions even if a stale service still says PENDING',()=>{
 expect(serviceReviewState(service(),[profile('REJECTED'),profile('REJECTED','older')]).canReview).toBe(false)
})
it('keeps a rejected edit as history while the published service remains approved',()=>{
 expect(serviceReviewState(service({approvalStatus:'APPROVED',publishedProfileId:'public',hasPendingRevision:true}),[profile('REJECTED')])).toEqual({pendingProfile:undefined,canReview:false,isRevision:false})
})
it('reviews a real pending profile and identifies a published-service revision',()=>{
 const pending=profile('pending')
 expect(serviceReviewState(service({approvalStatus:'APPROVED',publishedProfileId:'public'}),[pending])).toEqual({pendingProfile:pending,canReview:true,isRevision:true})
})
it('does not resurrect a stale pending-profile response after history already records rejection',()=>{
 expect(serviceReviewState(service({pendingProfile:profile('PENDING')}),[profile('REJECTED')]).canReview).toBe(false)
})
it('does not expose service-only approval while profile history failed to load',()=>{
 expect(serviceReviewState(service(),[],true).canReview).toBe(false)
 expect(serviceReviewState(service({pendingProfile:profile('PENDING')}),[],true).canReview).toBe(true)
})
it('preserves the legacy flow only for an unversioned pending service or an actual pending revision',()=>{
 expect(serviceReviewState(service(),[]).canReview).toBe(true)
 expect(serviceReviewState(service({pendingProfile:profile('REJECTED')}),[]).canReview).toBe(false)
 expect(serviceReviewState(service({approvalStatus:'APPROVED',publishedProfileId:'public',pendingRevision:{revisionStatus:'PENDING'}}),[]).canReview).toBe(true)
})
