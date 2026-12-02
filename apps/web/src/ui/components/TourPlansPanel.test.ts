import { renderToString } from '@vue/server-renderer'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { describe, expect, it } from 'vitest'
import { useAuthStore } from '../../store/auth.js'
import TourPlansPanel from './TourPlansPanel.vue'

function renderTourPanel(authenticated: boolean) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuthStore(pinia)
  if (authenticated) {
    auth.$patch({
      accessToken: 'test-token',
      user: {
        id: 'user-1',
        fullName: 'Người dùng thử nghiệm',
        role: 'USER',
        status: 'ACTIVE',
      } as any,
    })
  }
  const app = createSSRApp({
    render: () => h(TourPlansPanel as any, { isOpen: true }),
  })
  app.use(pinia)
  return renderToString(app)
}

describe('TourPlansPanel UI', () => {
  it('prompts Guest users to sign in or ask Trợ lý LOCA cleanly', async () => {
    const html = await renderTourPanel(false)
    expect(html).toContain('Chuyến tham quan')
    expect(html).toContain('Đăng nhập ngay')
    expect(html).toContain('Hỏi Trợ lý LOCA')
  })

  it('renders authenticated toolbar with Tạo mới & source filter chips', async () => {
    const html = await renderTourPanel(true)
    expect(html).toContain('Tạo mới')
    expect(html).toContain('Từ Trợ lý AI')
    expect(html).toContain('Tự tạo')
  })
})
