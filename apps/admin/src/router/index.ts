/**
 * router/index.ts — Vue Router cho Admin Dashboard
 * Auth guard: kiểm tra isAuthenticated + role=admin trước mọi route protected.
 * Redirect về /login (admin-riêng) nếu chưa auth hoặc sai role.
 */
import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAdminAuthStore } from '../store/auth.js'

// Lazy-load tất cả page để tối ưu bundle
const LoginPage = () => import('../pages/LoginPage.vue')
const AdminLayout = () => import('../layouts/AdminLayout.vue')
const DashboardPage = () => import('../pages/DashboardPage.vue')
const MapPage = () => import('../pages/MapPage.vue')
const ServicesPage = () => import('../pages/services/ServicesPage.vue')
const ServiceDetailPage = () => import('../pages/services/ServiceDetailPage.vue')
const ServiceApprovePage = () => import('../pages/services/ServiceApprovePage.vue')
const ServiceRejectPage = () => import('../pages/services/ServiceRejectPage.vue')
const UsersPage = () => import('../pages/users/UsersPage.vue')
const UserDetailPage = () => import('../pages/users/UserDetailPage.vue')
const NotFoundPage = () => import('../pages/NotFoundPage.vue')

const routes: RouteRecordRaw[] = [
  // Route công khai — Login riêng của Admin
  {
    path: '/login',
    name: 'AdminLogin',
    component: LoginPage,
    meta: { requiresAuth: false },
  },

  // Route protected — bọc trong AdminLayout
  {
    path: '/',
    component: AdminLayout,
    meta: { requiresAuth: true },
    redirect: '/dashboard',
    children: [
      {path:'simulation',name:'AdminSimulation',component:()=>import('../pages/SimulationPage.vue'),meta:{title:'Giả lập thực tế'}},
      { path: 'feedback', name: 'AdminFeedback', component: () => import('../pages/FeedbackPage.vue'), meta: { title: 'Báo cáo & đánh giá' } },
      { path: 'catalog', name: 'AdminCatalog', component: () => import('../pages/CatalogPage.vue'), meta: { title: 'Danh mục & chức năng' } },
      { path: 'audit', name: 'AdminAudit', component: () => import('../pages/AuditLogsPage.vue'), meta: { title: 'Nhật ký quản trị' } },
      { path: 'ai', name: 'AdminAi', component: () => import('../pages/AiManagementPage.vue'), meta: { title: 'Quản lý AI' } },
      {path:'tourism',name:'AdminTourism',component:()=>import('../pages/TourismPage.vue'),meta:{title:'Địa điểm du lịch'}},
      // Dashboard
      {
        path: 'dashboard',
        name: 'AdminDashboard',
        component: DashboardPage,
        meta: { title: 'Tổng quan' },
      },

      {
        path: 'map',
        name: 'AdminMap',
        component: MapPage,
        meta: { title: 'Bản đồ hệ thống', fullscreen: true },
      },

      { path: 'connection-reports', name: 'AdminConnectionReports', component: () => import('../pages/ConnectionReportsPage.vue'), meta: { title: 'Báo cáo kết nối' } },
      { path: 'connection-history', name: 'AdminConnectionHistory', component: () => import('../pages/ConnectionHistoryPage.vue'), meta: { title: 'Lịch sử kết nối' } },

      { path: 'booking', name: 'AdminBooking', component: () => import('../pages/booking/BookingControlPage.vue'), meta: { title: 'Chính sách dịch vụ' } },

      { path: 'booking-incidents', name: 'AdminBookingIncidents', component: () => import('../pages/booking/BookingControlPage.vue'), meta: { title: 'Hủy & hạn chế đặt xe' } },

      // Quản lý dịch vụ — có sub-routes
      {
        path: 'services',
        name: 'AdminServices',
        component: ServicesPage,
        meta: { title: 'Quản lý dịch vụ' },
      },
      {
        path: 'services/pending',
        name: 'AdminServicesPending',
        component: ServicesPage,
        meta: { title: 'Dịch vụ chờ duyệt', filterPreset: 'pending' },
      },
      {
        path: 'services/reported',
        name: 'AdminServicesReported',
        redirect: '/feedback',
      },
      {
        path: 'services/:id',
        name: 'AdminServiceDetail',
        component: ServiceDetailPage,
        meta: { title: 'Chi tiết dịch vụ' },
      },
      {
        path: 'services/:id/approve',
        name: 'AdminServiceApprove',
        component: ServiceApprovePage,
        meta: { title: 'Duyệt dịch vụ' },
      },
      {
        path: 'services/:id/reject',
        name: 'AdminServiceReject',
        component: ServiceRejectPage,
        meta: { title: 'Từ chối dịch vụ' },
      },

      // Quản lý người dùng — có sub-routes
      {
        path: 'users',
        name: 'AdminUsers',
        component: UsersPage,
        meta: { title: 'Quản lý người dùng' },
      },
      {
        path: 'users/:id',
        name: 'AdminUserDetail',
        component: UserDetailPage,
        meta: { title: 'Chi tiết người dùng' },
      },
    ],
  },

  // 404
  {
    path: '/:pathMatch(.*)*',
    name: 'AdminNotFound',
    component: NotFoundPage,
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// ============================================================
// Navigation Guard — kiểm tra auth + role=admin
// ============================================================
router.beforeEach(async (to, _from) => {
  const authStore = useAdminAuthStore()

  // Chỉ init một lần (lazy init)
  if (!authStore.isAuthenticated && localStorage.getItem('loca_admin_access_token')) {
    await authStore.initAuth()
  }

  const requiresAuth = to.meta.requiresAuth !== false // mặc định là true

  if (requiresAuth) {
    if (!authStore.isAuthenticated) {
      return { name: 'AdminLogin', query: { redirect: to.fullPath } }
    }
    if (!authStore.isAdmin) {
      // Có token nhưng không phải admin — force logout và redirect
      await authStore.logout()
      return { name: 'AdminLogin' }
    }
  } else {
    // Đã đăng nhập với role admin → redirect khỏi trang login
    if (authStore.isAuthenticated && authStore.isAdmin && to.name === 'AdminLogin') {
      return { name: 'AdminDashboard' }
    }
  }
})

export default router
