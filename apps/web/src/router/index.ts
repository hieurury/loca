import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import HomePage from '@/pages/HomePage.vue'
import { api, ACCESS_TOKEN_KEY } from '@/services/api'
import { connectionLock, setConnectionLock } from '@/services/connection-lock'
import NotFoundPage from '@/pages/NotFoundPage.vue'

const routes: RouteRecordRaw[] = [
  { path: '/connections', name: 'Connections', redirect: to => ({path:'/',query:{...to.query,connections:'1'}}) },
  {
    path: '/',
    name: 'Home',
    component: HomePage,
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/pages/AuthPage.vue'),
  },
  {
    path: '/register',
    name: 'Register',
    component: () => import('@/pages/AuthPage.vue'),
  },
  {
    path: '/auth',
    name: 'Auth',
    component: () => import('@/pages/AuthPage.vue'),
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('@/pages/ProfilePage.vue'),
  },
  {
    path: '/services/register',
    name: 'RegisterService',
    component: () => import('@/pages/RegisterServicePage.vue'),
  },
  {
    path: '/services/edit/:id',
    name: 'EditService',
    component: () => import('@/pages/RegisterServicePage.vue'),
  },
  {
    path: '/register-service',
    redirect: '/services/register',
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: NotFoundPage,
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async to => {
  if(to.path === '/')return true;
  if(typeof localStorage==='undefined' || !localStorage.getItem(ACCESS_TOKEN_KEY)){setConnectionLock('');return true;}
  try {
    const snapshot=await api.get<any>('/connections');
    setConnectionLock(snapshot.requests.find((r:any)=>r.status==='ACCEPTED')?.id || '');
  } catch { /* Keep the established lock during a temporary sync failure. */ }
  return connectionLock.value ? {path:'/'} : true;
});
export default router
