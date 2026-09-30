# Kiến trúc Admin Dashboard (apps/admin)

## 1. Tổng quan

Admin Dashboard là một Vite project **độc lập** (`apps/admin/`) phục vụ quản trị viên LOCA. Tách biệt hoàn toàn về mặt build, deploy và authentication so với `apps/web` (Customer/Provider), nhưng kế thừa cùng tech stack và design system.

---

## 2. Tech Stack

| Thành phần | Thư viện / Version | Ghi chú |
| --- | --- | --- |
| Framework | Vue 3.5 (`<script setup>`) | Giống apps/web |
| Build tool | Vite 8.3 | Port riêng: 5174 |
| Styling | Tailwind CSS 4.3 (`@tailwindcss/vite` plugin) | Kế thừa token từ apps/web, bổ sung tông Indigo/Violet |
| TypeScript | 6.0 | Cùng version apps/web |
| Router | Vue Router 4.6 | Auth guard kiểm tra role=admin |
| State | Pinia 4.0 | Store auth riêng, key localStorage riêng |
| HTTP | Native fetch (không axios) | Wrapper riêng: `services/api.ts` |
| Maps | `@goongmaps/goong-js` | Cùng SDK với apps/web |
| Icons | `lucide-vue-next` | Cùng bộ icon với apps/web |

---

## 3. Cấu trúc thư mục

```text
apps/admin/
├── index.html
├── .env                  # Riêng — không share với apps/web
├── .env.example
├── env.d.ts
├── package.json
├── vite.config.ts        # Port 5174, alias @, plugin tailwindcss + vue
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── public/
│   └── favicon.svg       # Logo LOCA Admin (Indigo)
└── src/
    ├── main.ts           # createApp + Pinia + Router
    ├── App.vue           # Root — chỉ có <router-view />
    ├── style.css         # Design tokens Admin (Indigo primary, kế thừa Teal/Coral)
    ├── vite-env.d.ts
    ├── layouts/
    │   └── AdminLayout.vue   # Sidebar Indigo + Topbar + Badge "ADMIN DASHBOARD"
    ├── pages/
    │   ├── LoginPage.vue     # Trang đăng nhập Admin riêng (Indigo theme)
    │   ├── DashboardPage.vue # Thống kê tổng quan (mock data, swap API sau)
    │   ├── MapPage.vue       # Bản đồ hệ thống + view mode toggle
    │   ├── NotFoundPage.vue
    │   ├── services/
    │   │   ├── ServicesPage.vue      # Danh sách + filter
    │   │   ├── ServiceDetailPage.vue # Chi tiết + approve/reject confirm
    │   │   ├── ServiceApprovePage.vue
    │   │   └── ServiceRejectPage.vue
    │   └── users/
    │       ├── UsersPage.vue         # Danh sách + filter role/status
    │       └── UserDetailPage.vue    # Chi tiết + lock/unlock confirm
    ├── router/
    │   └── index.ts          # Routes + beforeEach guard (role=admin)
    ├── store/
    │   └── auth.ts           # Admin Pinia store — key riêng (loca_admin_*)
    ├── services/
    │   ├── api.ts            # Fetch wrapper (Bearer token, /api/v1/admin prefix)
    │   ├── auth.service.ts   # Login (kiểm tra role=admin), getMe, refresh, logout
    │   └── admin.service.ts  # getDashboardStats, getServices, getService, approveService, rejectService, getUsers, getUser, lockUser, unlockUser
    ├── ui/components/
    │   ├── ConfirmDialog.vue # Bắt buộc dùng cho approve/reject/lock/unlock
    │   ├── StatusBadge.vue   # Badge trạng thái nhất quán
    │   └── DataTable.vue     # Bảng dữ liệu dùng chung
    └── utils/
        └── index.ts          # formatDate, formatDateTime, debounce, truncate
```

---

## 4. Design Tokens Admin

Kế thừa toàn bộ token của `apps/web` (Teal/Coral, radius, shadow, typography). Bổ sung tông màu riêng **Indigo/Violet** để phân biệt môi trường Admin:

| Token | Giá trị Light | Dùng cho |
| --- | --- | --- |
| `--color-primary` | `#4F46E5` (Indigo 600) | Hành động chính Admin |
| `--color-primary-hover` | `#4338CA` | Hover |
| `--color-primary-subtle` | `#EEF2FF` | Nền nhẹ |
| `--bg-sidebar` | `#1E1B4B` | Sidebar Admin |
| `--bg-sidebar-active` | `#4F46E5` | Nav item active |
| `--text-sidebar` | `#C7D2FE` | Text trên sidebar |

apps/web giữ nguyên `--color-primary: #0F6E56` (Teal 600). Hai môi trường phân biệt rõ ràng bằng màu sắc sidebar.

---

## 5. Routing & Auth Guard

```text
/login                  — LoginPage (public, AdminLogin)
/                       → redirect /dashboard
/dashboard              — DashboardPage (protected)
/map                    — MapPage (protected)
/services               — ServicesPage (protected)
/services/pending       — ServicesPage (filterPreset=pending)
/services/reported      — ServicesPage (filterPreset=reported)
/services/:id           — ServiceDetailPage (protected)
/services/:id/approve   — ServiceApprovePage → redirect :id
/services/:id/reject    — ServiceRejectPage  → redirect :id
/users                  — UsersPage (protected)
/users/:id              — UserDetailPage (protected)
```

**Navigation guard** (`router.beforeEach`):
- Route protected (mặc định): kiểm tra `isAuthenticated` && `isAdmin` → redirect `/login` nếu fail.
- Route login: nếu đã auth + isAdmin → redirect `/dashboard`.

---

## 6. HTTP Client — `services/api.ts`

```typescript
// Tách hoàn toàn khỏi apps/web
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL
const ADMIN_PREFIX = import.meta.env.VITE_API_ADMIN_PREFIX  // /api/v1/admin
const ADMIN_ACCESS_TOKEN_KEY = 'loca_admin_access_token'     // khác với apps/web
```

Token Bearer được inject tự động vào mọi request. `adminApi.get/post/patch/delete_` là interface chính.

---

## 7. SRS Compliance — Confirm Dialog

Theo SRS: mọi hành động ảnh hưởng dữ liệu phải có confirm. `ConfirmDialog.vue` là component bắt buộc cho:
- Duyệt dịch vụ (`approveService`)
- Từ chối dịch vụ (`rejectService`, kèm textarea nhập lý do bắt buộc)
- Khóa tài khoản (`lockUser`)
- Mở khóa tài khoản (`unlockUser`)
- Đăng xuất Admin

---

## 8. Bản đồ — MapPage View Modes

`MapPage.vue` triển khai **Strategy pattern** cho view modes:

```typescript
type ViewMode = 'status' | 'category' | 'density' | 'region'
```

Mỗi mode là một config object trong `viewModes[]`. Thêm mode mới chỉ cần push vào array + implement `applyViewMode()` cho mode đó. SDK: `@goongmaps/goong-js` (cùng với apps/web).

---

## 9. Env riêng — `.env`

```bash
VITE_API_BASE_URL=http://localhost:3000
VITE_API_ADMIN_PREFIX=/api/v1/admin
VITE_GOONG_API_KEY=
VITE_GOONG_MAPTILES_KEY=
```

**Không share** `.env` với `apps/web` dù cùng monorepo.

---

## 10. Lịch sử thay đổi

| Ngày | Thay đổi | Lý do |
| --- | --- | --- |
| 2026-09-25 | Khởi tạo toàn bộ scaffold apps/admin | Tạo Admin Dashboard theo yêu cầu SRS, tách biệt môi trường admin |
