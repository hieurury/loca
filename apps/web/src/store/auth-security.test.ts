import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
const mocks=vi.hoisted(()=>({changePassword:vi.fn(),register:vi.fn(),login:vi.fn()}))
vi.mock('../services/auth.service',()=>({authApiService:mocks}))
import { useAuthStore } from './auth'
beforeEach(()=>{
 setActivePinia(createPinia());mocks.changePassword.mockReset()
 const data=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)})
})
it('clears revoked local credentials after a successful password change',async()=>{
 const store=useAuthStore();store.accessToken='old';store.refreshToken='old-refresh';store.user={id:'user'} as any
 mocks.changePassword.mockResolvedValue({success:true})
 await store.changePassword({currentPassword:'old',newPassword:'new-password'})
 expect(store.accessToken).toBeNull();expect(store.refreshToken).toBeNull();expect(store.user).toBeNull()
})
it('preserves the session when the old password is rejected',async()=>{
 const store=useAuthStore();store.accessToken='valid';mocks.changePassword.mockRejectedValue(new Error('rejected'))
 await expect(store.changePassword({currentPassword:'wrong',newPassword:'new-password'})).rejects.toThrow('rejected')
 expect(store.accessToken).toBe('valid')
})

it('does not attempt login before email verification',async()=>{
 const store=useAuthStore();mocks.register.mockResolvedValue({user:{id:'pending',status:'PENDING_VERIFICATION'}});mocks.login.mockClear()
 const result=await store.register({email:'pending@example.invalid',password:'isolated-password',fullName:'Pending'})
 expect(result.user.status).toBe('PENDING_VERIFICATION');expect(mocks.login).not.toHaveBeenCalled();expect(store.accessToken).toBeNull()
})
