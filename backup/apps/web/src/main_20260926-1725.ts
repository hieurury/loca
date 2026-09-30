import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useThemeStore } from './store/theme'
import './style.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// Khởi tạo theme ngay trước khi render component để áp dụng class dark/light tức thì
const themeStore = useThemeStore(pinia)
themeStore.initTheme()

app.mount('#app')
