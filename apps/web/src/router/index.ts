import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import HomePage from '@/pages/HomePage.vue'
import NotFoundPage from '@/pages/NotFoundPage.vue'

const routes: RouteRecordRaw[] = [
  {path:'/catalog',name:'TourismCatalog',component:()=>import('@/pages/TourismCatalogPage.vue')},
  {path:'/',name:'Home',component:HomePage},
  { path: '/local-connections', name: 'LocalConnections', redirect: to => ({path:'/',query:{layers:'services',...(to.query.kind==='PREORDER'?{preorder:to.query.sessionId||'1'}:{delivery:to.query.sessionId||'1',...(to.query.serviceId?{serviceId:to.query.serviceId}:{})})}}) },
  { path: '/connections', name: 'Connections', redirect: to => ({path:'/',query:{...to.query,layers:'services',connections:'1'}}) },
  {
    path: '/services',
    redirect: to=>({path:'/',query:{...to.query,layers:'services'}}),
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
    meta: { requiresAuth: true },
    component: () => import('@/pages/ProfilePage.vue'),
  },
  {
    path: '/services/register',
    name: 'RegisterService',
    meta: { requiresAuth: true },
    component: () => import('@/pages/RegisterServicePage.vue'),
  },
  {
    path: '/services/edit/:id',
    name: 'EditService',
    meta: { requiresAuth: true },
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

export default router
