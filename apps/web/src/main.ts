import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useThemeStore } from './store/theme'
import { useAuthStore } from './store/auth'
import './style.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// Khởi tạo theme ngay trước khi render component để áp dụng class dark/light tức thì
const themeStore = useThemeStore(pinia)
themeStore.initTheme()

// Khôi phục trạng thái đăng nhập từ localStorage (access token + user profile)
// Phải gọi trước khi mount để router guard có thể kiểm tra isAuthenticated đúng ngay từ đầu
const authStore = useAuthStore(pinia)
authStore.initAuth().finally(() => {
  app.mount('#app')
})
