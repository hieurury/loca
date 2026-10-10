import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import HomePage from '@/pages/HomePage.vue'
import NotFoundPage from '@/pages/NotFoundPage.vue'

const routes: RouteRecordRaw[] = [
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

export default router
