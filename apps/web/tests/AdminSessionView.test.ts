import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import {h,reactive,onUnmounted} from 'vue'
import {renderer,node,text,flush} from './helpers/renderer'
const mocks=vi.hoisted(()=>({replace:vi.fn(),unmounted:vi.fn()}))
vi.mock('../../admin/src/store/auth',()=>({useAdminAuthStore:()=>auth}))
vi.mock('../../admin/node_modules/vue-router/vue-router.node.mjs',()=>({useRoute:()=>route,useRouter:()=>({replace:mocks.replace})}))
import App from '../../admin/src/App.vue'
const auth=reactive({isAuthenticated:true,isAdmin:true,errorMessage:null as string|null})
const route=reactive({meta:{requiresAuth:true},fullPath:'/dashboard',matched:[{}]})
let app:ReturnType<typeof renderer.createApp>|undefined
beforeEach(()=>{mocks.replace.mockReset();mocks.unmounted.mockReset();auth.isAuthenticated=true;auth.isAdmin=true;auth.errorMessage=null;route.meta.requiresAuth=true;route.fullPath='/dashboard'})
afterEach(()=>app?.unmount())
function mount(){const root=node('root');app=renderer.createApp(App);app.component('RouterView',{setup(){onUnmounted(mocks.unmounted);return()=>h('main','Protected admin page')}});app.mount(root);return root}
it('removes the active admin page and redirects immediately after session expiry',async()=>{
 const root=mount();await flush();expect(text(root)).toContain('Protected admin page')
 auth.isAuthenticated=false;auth.errorMessage='Phiên đăng nhập đã hết hạn.';await flush()
 expect(text(root)).not.toContain('Protected admin page');expect(mocks.unmounted).toHaveBeenCalledOnce()
 expect(mocks.replace).toHaveBeenCalledWith({name:'AdminLogin',query:{redirect:'/dashboard',reason:'expired'}})
})
it('does not render a protected route for a signed-in non-admin and keeps login accessible',async()=>{
 auth.isAdmin=false;const root=mount();await flush()
 expect(text(root)).not.toContain('Protected admin page');expect(mocks.replace).toHaveBeenCalledOnce()
 route.meta.requiresAuth=false;route.fullPath='/login';await flush()
 expect(text(root)).toContain('Protected admin page');expect(mocks.replace).toHaveBeenCalledOnce()
})
