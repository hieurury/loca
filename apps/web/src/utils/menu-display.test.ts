import {describe,it,expect} from 'vitest'
import {menuDishes,requestDishes,dishImage,isOngoingPreorder} from './menu-display'
describe('Menu and preorder presentation',()=>{
 it('keeps zero reference prices and descriptions without inventing absent prices',()=>{expect(menuDishes([{name:'Bánh',price:0,description:'Ít ngọt'},{name:'Trà'},{name:' '},null])).toEqual([{name:'Bánh',price:0,description:'Ít ngọt'},{name:'Trà'}])})
 it('preserves the requested name and quantity when the current menu changes or no longer contains a dish',()=>{expect(requestDishes([{name:'Bánh',quantity:100},{name:'Món cũ',quantity:2}],[{name:'Bánh',description:'Ảnh hiện hành',imageUrl:'/uploads/a.png'}])).toEqual([{name:'Bánh',description:'Ảnh hiện hành',imageUrl:'/uploads/a.png',quantity:100},{name:'Món cũ',quantity:2}])})
 it('allows upload and http images while rejecting executable, inline and arbitrary relative addresses',()=>{expect(dishImage('/uploads/a.png')).toContain('/uploads/a.png');expect(dishImage('https://example.com/a.png')).toBe('https://example.com/a.png');for(const s of ['javascript:alert(1)','data:image/svg+xml,x','/admin','//evil.example/x'])expect(dishImage(s)).toBeUndefined()})
 it('keeps finished, rejected and cancelled requests in history instead of the active queue',()=>{expect(['PENDING','ACCEPTED'].every(isOngoingPreorder)).toBe(true);for(const s of ['READY','REJECTED','CANCELLED'])expect(isOngoingPreorder(s)).toBe(false)})
})
