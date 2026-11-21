import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const state=vi.hoisted(()=>({refresh:vi.fn(),expire:vi.fn()}))
vi.mock('../../admin/src/store/auth',()=>({useAdminAuthStore:()=>({refreshTokens:state.refresh,expireSession:state.expire})}))
import { adminApi, ADMIN_ACCESS_TOKEN_KEY } from '../../admin/src/services/api'
import { adminAuthService } from '../../admin/src/services/auth.service'
beforeEach(()=>{
 const values=new Map<string,string>([[ADMIN_ACCESS_TOKEN_KEY,'old-token']])
 const storage={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)}
 vi.stubGlobal('window',{localStorage:storage});vi.stubGlobal('localStorage',storage);state.refresh.mockReset();state.expire.mockReset()
})
afterEach(()=>vi.unstubAllGlobals())
it('retries a protected admin action once with the same command/body after refresh',async()=>{
 state.refresh.mockImplementation(async()=>{localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY,'new-token')})
 const fetchMock=vi.fn().mockResolvedValueOnce(new Response('{}',{status:401})).mockResolvedValueOnce(new Response('{"ok":true}',{status:200}))
 vi.stubGlobal('fetch',fetchMock)
 expect(await adminApi.post('/feedback/action',{type:'decide'},{headers:{'Idempotency-Key':'admin-command-189'}})).toEqual({ok:true})
 expect(fetchMock).toHaveBeenCalledTimes(2)
 const first=fetchMock.mock.calls[0] as any[],second=fetchMock.mock.calls[1] as any[]
 expect(first[0]).toContain('/admin/feedback/action');expect(second[1].body).toBe(first[1].body)
 expect(new Headers(second[1].headers).get('Idempotency-Key')).toBe('admin-command-189')
 expect(new Headers(second[1].headers).get('Authorization')).toBe('Bearer new-token')
})
it('does not retry or send a protected write after refresh clears the session',async()=>{
 state.refresh.mockImplementation(async()=>localStorage.removeItem(ADMIN_ACCESS_TOKEN_KEY))
 const fetchMock=vi.fn().mockResolvedValue(new Response('{"message":"session expired"}',{status:401}));vi.stubGlobal('fetch',fetchMock)
 await expect(adminApi.post('/catalog',{})).rejects.toMatchObject({statusCode:401})
 expect(fetchMock).toHaveBeenCalledOnce()
})
it('shares one refresh for simultaneous protected responses',async()=>{
 let resolve!:()=>void;const wait=new Promise<void>(r=>resolve=r)
 state.refresh.mockImplementation(async()=>{await wait;localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY,'fresh')})
 const fetchMock=vi.fn().mockResolvedValueOnce(new Response('{}',{status:401})).mockResolvedValueOnce(new Response('{}',{status:401})).mockImplementation(async()=>new Response('{}',{status:200}));vi.stubGlobal('fetch',fetchMock)
 const a=adminApi.get('/users'),b=adminApi.get('/services');await vi.waitFor(()=>expect(state.refresh).toHaveBeenCalledOnce());resolve();await Promise.all([a,b]);expect(state.refresh).toHaveBeenCalledOnce()
})
it('uses the public recovery routes without retrying an auth failure as an admin command',async()=>{
 const fetchMock=vi.fn().mockResolvedValueOnce(new Response('{"message":"Đã tiếp nhận yêu cầu"}',{status:200})).mockResolvedValueOnce(new Response('{"message":"Mã không hợp lệ"}',{status:400}))
 vi.stubGlobal('fetch',fetchMock)
 await adminAuthService.forgotPassword('person@example.invalid')
 await expect(adminAuthService.resetPassword('person@example.invalid','123456','test-password')).rejects.toMatchObject({statusCode:400})
 expect(new URL(fetchMock.mock.calls[0]![0]).pathname).toBe('/auth/forgot-password')
 expect(new URL(fetchMock.mock.calls[1]![0]).pathname).toBe('/auth/reset-password')
 expect(state.refresh).not.toHaveBeenCalled()
})

it('expires the admin session when the refreshed token is also rejected',async()=>{
 state.refresh.mockImplementation(async()=>localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY,'rejected-refresh'))
 vi.stubGlobal('fetch',vi.fn().mockImplementation(async()=>new Response('{}',{status:401})))
 await expect(adminApi.get('/dashboard')).rejects.toMatchObject({statusCode:401})
 expect(state.expire).toHaveBeenCalledWith('rejected-refresh')
})
it('refreshes a protected profile read while leaving login failures on the login screen',async()=>{
 state.refresh.mockImplementation(async()=>localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY,'fresh'))
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(new Response('{}',{status:401})).mockResolvedValueOnce(new Response('{"role":"ADMIN"}',{status:200})))
 expect(await adminAuthService.getMe()).toEqual({role:'ADMIN'});expect(state.refresh).toHaveBeenCalledTimes(1)
})
