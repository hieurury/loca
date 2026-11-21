import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {createPinia,disposePinia} from 'pinia'
const service=vi.hoisted(()=>({login:vi.fn(),refreshToken:vi.fn(),getMe:vi.fn(),logout:vi.fn()}))
vi.mock('../../admin/src/services/auth.service',()=>({adminAuthService:service}))
import {useAdminAuthStore} from '../../admin/src/store/auth'
import {ADMIN_ACCESS_TOKEN_KEY} from '../../admin/src/services/api'
const profile={id:'isolated-admin',role:'ADMIN',fullName:'Admin kiểm tra'} as any
let pinia:ReturnType<typeof createPinia>
const response=(accessToken='test-access',refreshToken='test-refresh')=>({accessToken,refreshToken,user:profile})
beforeEach(()=>{
 Object.values(service).forEach(mock=>mock.mockReset());pinia=createPinia()
 const values=new Map<string,string>()
 const storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value),removeItem:(key:string)=>values.delete(key)}
 vi.stubGlobal('localStorage',storage);vi.stubGlobal('window',{localStorage:storage})
 service.login.mockResolvedValue(response());service.logout.mockResolvedValue(undefined)
})
afterEach(()=>{disposePinia(pinia);vi.useRealTimers();vi.unstubAllGlobals()})
it('clears an expired session immediately without waiting for a logout request',async()=>{
 const auth=useAdminAuthStore(pinia);await auth.login({identifier:'admin@example.invalid',password:'isolated-password'})
 service.refreshToken.mockRejectedValue(Error('expired'))
 service.logout.mockReturnValue(new Promise(()=>{}))
 expect(await auth.refreshTokens()).toBe(false)
 expect(auth.isAuthenticated).toBe(false);expect(auth.user).toBeNull()
 expect(localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)).toBeNull()
 expect(localStorage.getItem('loca_admin_refresh_token')).toBeNull()
 expect(localStorage.getItem('loca_admin_user_profile')).toBeNull()
 expect(auth.errorMessage).toContain('hết hạn');expect(service.logout).not.toHaveBeenCalled()
})
it('clears local state before a slow manual logout finishes',async()=>{
 const auth=useAdminAuthStore(pinia);await auth.login({identifier:'admin@example.invalid',password:'isolated-password'})
 let done!:()=>void;service.logout.mockReturnValue(new Promise<void>(resolve=>{done=resolve}))
 const pending=auth.logout();expect(auth.isAuthenticated).toBe(false);expect(auth.accessToken).toBeNull()
 done();await pending
})
it('shares refresh between the API and the token deadline and expires an idle screen',async()=>{
 vi.useFakeTimers();const auth=useAdminAuthStore(pinia)
 const jwt='header.'+btoa(JSON.stringify({exp:Math.floor(Date.now()/1000)+2}))+'.signature'
 service.login.mockResolvedValue(response(jwt));await auth.login({identifier:'admin@example.invalid',password:'isolated-password'})
 let reject!:(error:Error)=>void;service.refreshToken.mockReturnValue(new Promise((_,fail)=>{reject=fail}))
 await vi.advanceTimersByTimeAsync(2100)
 const pending=auth.refreshTokens();expect(service.refreshToken).toHaveBeenCalledTimes(1)
 reject(Error('expired'));await pending
 expect(auth.isAuthenticated).toBe(false)
})
it('renews a valid idle session instead of expelling its admin',async()=>{
 vi.useFakeTimers();const auth=useAdminAuthStore(pinia)
 service.login.mockResolvedValue(response('header.'+btoa(JSON.stringify({exp:Math.floor(Date.now()/1000)+1}))+'.signature'))
 await auth.login({identifier:'admin@example.invalid',password:'isolated-password'})
 service.refreshToken.mockResolvedValue(response('renewed-access','renewed-refresh'))
 await vi.advanceTimersByTimeAsync(1100)
 expect(auth.isAuthenticated).toBe(true);expect(auth.accessToken).toBe('renewed-access')
})
it('does not restore a logged-out session when an earlier refresh arrives late',async()=>{
 const auth=useAdminAuthStore(pinia);await auth.login({identifier:'admin@example.invalid',password:'isolated-password'})
 let done!:(value:any)=>void;service.refreshToken.mockReturnValue(new Promise(resolve=>{done=resolve}))
 const pending=auth.refreshTokens();await auth.logout();done(response('late-access'));await pending
 expect(auth.isAuthenticated).toBe(false);expect(localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)).toBeNull()
})
it('does not clear a newer login when an old refresh is rejected',async()=>{
 const auth=useAdminAuthStore(pinia);await auth.login({identifier:'admin@example.invalid',password:'isolated-password'})
 let fail!:(error:Error)=>void;service.refreshToken.mockReturnValue(new Promise((_,reject)=>{fail=reject}))
 const pending=auth.refreshTokens();await auth.logout()
 service.login.mockResolvedValue(response('new-access','new-refresh'))
 await auth.login({identifier:'admin@example.invalid',password:'isolated-password'})
 fail(Error('old session expired'));await pending
 expect(auth.accessToken).toBe('new-access');auth.expireSession('old-access');expect(auth.isAuthenticated).toBe(true)
})
it('validates cached credentials before granting access and rejects a non-admin refresh',async()=>{
 const auth=useAdminAuthStore(pinia)
 localStorage.setItem(ADMIN_ACCESS_TOKEN_KEY,'cached');localStorage.setItem('loca_admin_refresh_token','cached-refresh')
 localStorage.setItem('loca_admin_user_profile',JSON.stringify(profile))
 let fail!:(error:Error)=>void;service.getMe.mockReturnValue(new Promise((_,reject)=>{fail=reject}))
 const pending=auth.initAuth();expect(auth.isAuthenticated).toBe(false)
 service.refreshToken.mockResolvedValue({...response(),user:{...profile,role:'USER'}})
 fail(Error('expired'));await pending;expect(auth.isAuthenticated).toBe(false);expect(auth.errorMessage).toContain('hết hạn')
})
