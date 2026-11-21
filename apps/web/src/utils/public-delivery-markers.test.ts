import {it,expect} from 'vitest'
import type {LocalConnection} from '../../../../packages/connections/src/model'
import {publicDeliveryMarkers} from './public-delivery-markers'
const now=Date.parse('2026-11-19T15:00:00Z')
const session={id:'public',kind:'COLLECTION',status:'PENDING',version:1,customerId:'customer',serviceId:null,providerId:null,updatedAt:new Date(now).toISOString(),createdAt:new Date(now).toISOString(),expiresAt:new Date(now+300000).toISOString(),offers:[],details:{summary:'Trái cây cắt sẵn',pickup:{lat:10,lng:105},dropoff:{lat:11,lng:106},terms:'Ghi chú riêng',dropoffAddress:'Địa chỉ riêng'}} as LocalConnection
it('projects a public delivery bubble using only the collection point and public summary',()=>{
 const markers=publicDeliveryMarkers([session],'customer',now)
 expect(markers).toEqual([expect.objectContaining({id:'public-delivery-public',requestOwner:true,markerKind:'request',latitude:10,longitude:105,activityLabel:'Trái cây cắt sẵn'})])
 expect(JSON.stringify(markers)).not.toContain('Ghi chú riêng');expect(JSON.stringify(markers)).not.toContain('Địa chỉ riêng');expect(markers[0]).not.toHaveProperty('dropoff')
})
it('removes direct, connected, expired, cancelled and invalid-point requests',()=>{
 for(const extra of [{serviceId:'direct'},{providerId:'provider'},{status:'ACCEPTED'},{status:'CANCELLED'},{expiresAt:new Date(now).toISOString()},{details:{pickup:{lat:NaN,lng:105}}}])expect(publicDeliveryMarkers([{...session,...extra} as LocalConnection],'customer',now)).toEqual([])
 expect(publicDeliveryMarkers([session],undefined,now)).toEqual([])
})
it('keeps the newest version and updates the content/location on edit',()=>{
 const edited={...session,version:2,details:{...session.details,summary:'Nội dung mới',pickup:{lat:10.1,lng:105.1}}}
 expect(publicDeliveryMarkers([edited,session],'customer',now)).toEqual([expect.objectContaining({activityLabel:'Nội dung mới',latitude:10.1,longitude:105.1})])
 expect(publicDeliveryMarkers([{...edited,status:'CANCELLED',version:3},session] as LocalConnection[],'customer',now)).toEqual([])
})
