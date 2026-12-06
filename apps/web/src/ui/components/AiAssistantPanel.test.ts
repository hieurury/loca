import { renderToString } from '@vue/server-renderer'
import { createPinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { describe, expect, it } from 'vitest'
import { parseAiMarkdown } from '../../utils/ai-markdown.js'
import { bookingMapPadding, detailMapOffset } from '../../utils/map-layout.js'
import AiAssistantPanel, { type AiPanelMessage } from './AiAssistantPanel.vue'

function renderPanel(props: Record<string, any>) {
  const app = createSSRApp({ render: () => h(AiAssistantPanel as any, props) })
  app.use(createPinia())
  return renderToString(app)
}

describe('Trợ lý LOCA UI component, safe markdown & right-sidebar map offset', () => {
  it('parses markdown safely without interpreting HTML tags and keeps ordered list numbering across nested bullets', () => {
    const blocks = parseAiMarkdown(
      '## Gợi ý Tri Tôn\n\n- **Hồ Tà Pạ**: ngắm cảnh buổi sáng\n- Điểm `an-uong` <script>alert(1)</script>\n\n1. Bò nướng Tri Tôn',
    )
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 2 })
    expect(blocks[1]).toMatchObject({ type: 'list', ordered: false })
    expect(blocks[2]).toMatchObject({ type: 'list', ordered: true, start: 1 })

    const numberedWithBullets = parseAiMarkdown(
      '1. **Bến Ninh Kiều**\n- Địa chỉ: Đường Hai Bà Trưng\n2. **Chùa Nam Nhã**\n- Địa chỉ: 612 CMT8\n3. **Đình Bình Thủy**',
    )
    const orderedBlocks = numberedWithBullets.filter(
      (b): b is Extract<typeof b, { type: 'list' }> => b.type === 'list' && b.ordered,
    )
    expect(orderedBlocks.map((b) => b.start)).toEqual([1, 2, 3])
  })

  it('renders minimal Trợ lý LOCA header and quick sample prompts when empty', async () => {
    const html = await renderPanel({ isOpen: true })
    expect(html).toContain('Trợ lý LOCA')
    expect(html).toContain('Gợi ý nhanh')
    expect(html).toContain('Lên lịch trình ăn uống và tham quan Tri Tôn 2 ngày')
    expect(html).toContain('Gợi ý quán ăn đặc sản quanh khu vực này')
  })

  it('renders multi-day itinerary tabs, collapsible references, safe thumbnails, and cooldown errors cleanly', async () => {
    const sampleMessages: AiPanelMessage[] = [
      {
        id: 'u1',
        role: 'user',
        content: 'Gợi ý Tri Tôn 2 ngày <script>alert(1)</script>',
      },
      {
        id: 'a1',
        role: 'assistant',
        content:
          'Gợi ý tại Tri Tôn <img src=x onerror=alert(2)> với **Quán Bò Nướng Tri Tôn** ( OFFLINE ).',
        structured: {
          itinerary: [
            {
              day: 1,
              title: 'Ngày 1 — Ẩm thực Tri Tôn',
              stops: [
                {
                  period: 'evening',
                  entityType: 'service',
                  entityId: '11111111-1111-4111-8111-111111111111',
                  name: 'Quán Bò Nướng Tri Tôn',
                  coordinates: [105.0021, 10.4218],
                  note: 'Cần kiểm tra giờ mở cửa thực tế',
                },
              ],
            },
            {
              day: 2,
              title: 'Ngày 2 — Khám phá Hồ Tà Pạ',
              stops: [
                {
                  period: 'morning',
                  entityType: 'tourism',
                  entityId: '22222222-2222-4222-8222-222222222222',
                  name: 'Hồ Tà Pạ',
                  coordinates: [104.9964, 10.4095],
                  note: 'Ngắm cảnh bình minh',
                },
              ],
            },
          ],
          references: [
            {
              entityType: 'service',
              id: '11111111-1111-4111-8111-111111111111',
              name: 'Quán Bò Nướng Tri Tôn',
              categorySlug: 'an-uong',
              categoryName: 'Ăn uống',
              address: 'Thị trấn Tri Tôn, An Giang',
              coordinates: [105.0021, 10.4218],
              thumbnailUrl: '/uploads/bo-nuong.webp',
              distanceKm: 0.4,
              currentlyOnline: false,
              sourceLabel: 'Dịch vụ LOCA',
            },
            {
              entityType: 'tourism',
              id: '22222222-2222-4222-8222-222222222222',
              name: 'Hồ Tà Pạ',
              categoryCode: 'khu-sinh-thai',
              categoryName: 'Khu sinh thái',
              address: 'Núi Tô, Tri Tôn, An Giang',
              coordinates: [104.9964, 10.4095],
              thumbnailUrl: 'javascript:alert(3)',
              sourceLabel: 'Địa điểm du lịch LOCA',
            },
          ],
          missingData: [
            {
              category: 'luu-tru',
              area: 'Tri Tôn, An Giang',
              reasonCode: 'NO_MATCHING_CATEGORY',
              reason: 'Hệ thống LOCA hiện chưa có danh mục cơ sở lưu trú công khai.',
            },
          ],
          actions: [],
        },
      },
      {
        id: 'a2',
        role: 'assistant',
        content: '',
        error: {
          code: 'RATE_LIMITED',
          message:
            'Trợ lý LOCA đang tạm đạt giới hạn lượt xử lý và đang hồi phục. Vui lòng thử lại sau ít phút.',
          retryable: true,
          retryAfterSeconds: 120,
        },
        failedPrompt: 'Thử lại',
      },
    ]

    const html = await renderPanel({
      isOpen: true,
      activeEntityId: '11111111-1111-4111-8111-111111111111',
      initialMessages: sampleMessages,
    })

    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('javascript:alert(3)')
    expect(html).not.toContain('OFFLINE')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('chưa mở trực tuyến')
    expect(html).toContain('/uploads/bo-nuong.webp')
    expect(html).toContain('Ngày 1')
    expect(html).toContain('Ngày 2')
    expect(html).toContain('Xem toàn bộ điểm gợi ý (2)')
    expect(html).toContain('Lưu chuyến tham quan')
    expect(html).toContain('Chỉnh sửa trước khi lưu')
    expect(html).toContain('Chỉ đường')
    expect(html).toContain('Chi tiết')
    expect(html).toContain('data-tone="cooldown"')
    expect(html).toContain('khoảng 2 phút')
    expect(html).toContain('Hệ thống LOCA hiện chưa có danh mục cơ sở lưu trú công khai.')
    expect(html).toContain('Thử lại')
    expect(html).toContain('is-active')
  })

  it('paginates large reference lists to 4 cards per page with Vietnamese filters and map action', async () => {
    const manyRefs = Array.from({ length: 10 }, (_, idx) => {
      const n = idx + 1
      const isTourism = idx < 4
      return {
        entityType: (isTourism ? 'tourism' : 'service') as 'tourism' | 'service',
        id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        name: `Địa điểm kiểm thử số ${n}`,
        categoryName: isTourism ? 'Khu du lịch' : 'Ăn uống',
        address: `Đường số ${n}, Cần Thơ`,
        coordinates: [105.76 + idx * 0.001, 10.03] as [number, number],
        distanceKm: idx === 0 ? 0.45 : idx + 0.5,
        currentlyOnline: isTourism ? undefined : idx === 4,
        sourceLabel: isTourism ? 'Địa điểm du lịch LOCA' : 'Dịch vụ LOCA',
      }
    })

    const html = await renderPanel({
      isOpen: true,
      initialMessages: [
        {
          id: 'u-many',
          role: 'user',
          content: 'Tìm giúp nhiều địa điểm ở Cần Thơ',
        },
        {
          id: 'a-many',
          role: 'assistant',
          content: 'Mình tìm được 10 gợi ý nổi bật.',
          structured: {
            itinerary: [],
            references: manyRefs,
            missingData: [],
            actions: [],
          },
        },
      ],
    })

    expect(html).toContain('10 kết quả trên LOCA')
    expect(html).toContain('Xem trên bản đồ')
    expect(html).toContain('Lọc nhanh theo tên, địa chỉ...')
    expect(html).toContain('Tất cả (10)')
    expect(html).toContain('Du lịch (4)')
    expect(html).toContain('Dịch vụ (6)')
    expect(html).toContain('1–4 / 10')
    expect(html).toContain('Trang 1/3')
    expect(html).toContain('Địa điểm kiểm thử số 1')
    expect(html).toContain('Địa điểm kiểm thử số 4')
    expect(html).not.toContain('Địa điểm kiểm thử số 5')
    expect(html).not.toContain('Ngoại tuyến')
  })

  it('groups multi-turn history into distinct .ai-turn sections and marks only the newest turn is-latest', async () => {
    const html = await renderPanel({
      isOpen: true,
      initialMessages: [
        { id: 'u1', role: 'user', content: 'Hỏi câu cũ' },
        { id: 'a1', role: 'assistant', content: 'Đáp câu cũ.' },
        { id: 'u2', role: 'user', content: 'xin chào' },
        { id: 'a2', role: 'assistant', content: 'Xin chào bạn!' },
      ],
    })
    const sections = html.match(/<section[^>]*\bai-turn\b/g) ?? []
    expect(sections).toHaveLength(2)
    expect(html.match(/<section[^>]*\bis-latest\b/g) ?? []).toHaveLength(1)
    expect(html).toContain('xin chào')
  })

  it('adjusts map padding and camera offset cleanly when right AI sidebar is open on desktop', () => {
    const padding = bookingMapPadding(1440, 900, null, 136, undefined, 1040)
    expect(padding.right).toBeGreaterThanOrEqual(448)

    const offset = detailMapOffset(1440, 900, null, 136, 1040)
    // Open map region is [48 .. 1008], centerX = 528 -> shifted left by -192px from 720px center
    expect(offset[0]).toBeLessThan(-150)
  })

  it('omits manual constraint drawer controls and renders read-only LLM-applied scope pills', async () => {
    const emptyHtml = await renderPanel({ isOpen: true })
    expect(emptyHtml).toContain('Hỏi địa điểm, món ngon, lịch trình...')
    expect(emptyHtml).not.toContain('Tùy chọn lọc cho Trợ lý LOCA')
    expect(emptyHtml).not.toContain('ai-constraints-drawer')
    expect(emptyHtml).not.toContain('ai-filter-toggle-btn')

    const configuredHtml = await renderPanel({
      isOpen: true,
      initialMessages: [
        {
          id: 'u-mixed',
          role: 'user',
          content:
            'Tôi muốn lên lịch đi chơi quanh Cần Thơ trong ngày, cần 1 quán ăn khoảng gần đây 500m',
        },
        {
          id: 'a-mixed',
          role: 'assistant',
          content: 'Mình đã thiết lập lịch trình theo yêu cầu.',
          structured: {
            itinerary: [],
            references: [],
            missingData: [],
            actions: [],
            appliedConstraints: [
              '1 ngày',
              'Tham quan: Cần Thơ',
              'Ăn uống: ≤ 500 m quanh bạn',
            ],
          },
        },
      ],
    })

    expect(configuredHtml).toContain('ai-applied-constraints')
    expect(configuredHtml).toContain('Tham quan: Cần Thơ')
    expect(configuredHtml).toContain('Ăn uống: ≤ 500 m quanh bạn')
  })

  it('renders saved tour interactive day tabs, exact active stop highlighting, and saved action card without duplicate Save CTA', async () => {
    const SAVED_TOUR_ID = '33333333-3333-4333-8333-333333333333'
    const REPEAT_SVC_ID = '11111111-1111-4111-8111-111111111111'
    const PLACE_ID = '22222222-2222-4222-8222-222222222222'

    const html = await renderPanel({
      isOpen: true,
      isAuthenticated: true,
      activeTourStopKey: `1:0:service:${REPEAT_SVC_ID}`,
      initialMessages: [
        {
          id: 'u-saved',
          role: 'user',
          content: 'show lịch trình của tôi sắp tới',
        },
        {
          id: 'a-saved',
          role: 'assistant',
          content: 'Đây là chuyến tham quan **Chuyến tham quan mới** đã lưu của bạn.',
          structured: {
            itinerary: [
              {
                day: 1,
                title: 'Ngày 1',
                stops: [
                  {
                    period: 'morning',
                    entityType: 'service',
                    entityId: REPEAT_SVC_ID,
                    name: 'Giao hộ 24h',
                    address: 'Ninh Kiều, Cần Thơ',
                    coordinates: [105.772, 10.028],
                    currentlyOnline: true,
                    note: 'Khởi hành buổi sáng',
                  },
                  {
                    period: 'afternoon',
                    entityType: 'tourism',
                    entityId: PLACE_ID,
                    name: 'Bến Ninh Kiều',
                    address: 'Hai Bà Trưng, Cần Thơ',
                    coordinates: [105.787, 10.033],
                    note: 'Dạo bờ sông',
                  },
                ],
              },
              {
                day: 2,
                title: 'Ngày 2',
                stops: [
                  {
                    period: 'morning',
                    entityType: 'service',
                    entityId: REPEAT_SVC_ID,
                    name: 'Giao hộ 24h',
                    address: 'Ninh Kiều, Cần Thơ',
                    coordinates: [105.772, 10.028],
                    currentlyOnline: true,
                    note: 'Di chuyển ngày 2',
                  },
                ],
              },
            ],
            references: [],
            missingData: [],
            actions: [],
            tourDraft: {
              title: 'Chuyến tham quan mới',
              description: null,
              areaName: 'Cần Thơ',
              requiresConfirmation: false,
              savedTourId: SAVED_TOUR_ID,
              days: [
                {
                  day: 1,
                  title: 'Ngày 1',
                  stops: [
                    {
                      period: 'morning',
                      entityType: 'service',
                      entityId: REPEAT_SVC_ID,
                      name: 'Giao hộ 24h',
                      address: 'Ninh Kiều, Cần Thơ',
                      coordinates: [105.772, 10.028],
                      currentlyOnline: true,
                      note: 'Khởi hành buổi sáng',
                    },
                    {
                      period: 'afternoon',
                      entityType: 'tourism',
                      entityId: PLACE_ID,
                      name: 'Bến Ninh Kiều',
                      address: 'Hai Bà Trưng, Cần Thơ',
                      coordinates: [105.787, 10.033],
                      note: 'Dạo bờ sông',
                    },
                  ],
                },
                {
                  day: 2,
                  title: 'Ngày 2',
                  stops: [
                    {
                      period: 'morning',
                      entityType: 'service',
                      entityId: REPEAT_SVC_ID,
                      name: 'Giao hộ 24h',
                      address: 'Ninh Kiều, Cần Thơ',
                      coordinates: [105.772, 10.028],
                      currentlyOnline: true,
                      note: 'Di chuyển ngày 2',
                    },
                  ],
                },
              ],
            },
          },
        },
      ],
    })

    expect(html).toContain('Ngày 1 (2)')
    expect(html).toContain('Ngày 2 (1)')
    expect(html).toContain('Cả tuyến')
    expect(html).toContain('Chuyến tham quan mới (2 ngày · 3 điểm)')
    expect(html).toContain('Ninh Kiều, Cần Thơ')
    expect(html).toContain('Đã lưu trong Chuyến tham quan của tôi')
    expect(html).toContain('Xem chuyến tham quan')
    expect(html).toContain('Xem tuyến trên bản đồ')
    expect(html).not.toContain('Lưu chuyến tham quan')
    expect(html).toContain('is-active ai-entity-card')
  })

  it('renders focused spotlight Menu and transparent Reviews cards when focusedEntity is returned', async () => {
    const html = await renderPanel({
      isOpen: true,
      initialMessages: [
        {
          id: 'u-focus',
          role: 'user',
          content: 'Tiệm bánh Mùa Thu bán gì và đánh giá thế nào?',
        },
        {
          id: 'a-focus',
          role: 'assistant',
          content: '**Tiệm Bánh Mùa Thu** có thực đơn đa dạng và đánh giá đã xác thực rất tốt.',
          structured: {
            itinerary: [],
            references: [
              {
                entityType: 'service',
                id: 'svc-bakery-1',
                name: 'Tiệm Bánh Mùa Thu',
                categoryName: 'Ăn uống',
                address: '12 Đường 3/2, Ninh Kiều, Cần Thơ',
                coordinates: [105.77, 10.03],
                currentlyOnline: true,
                ratingAverage: 4.5,
                reviewCount: 10,
                sourceLabel: 'Dịch vụ LOCA',
              },
            ],
            focusedEntity: {
              entityType: 'service',
              id: 'svc-bakery-1',
              name: 'Tiệm Bánh Mùa Thu',
              categoryName: 'Ăn uống',
              serviceTypeName: 'Tiệm bánh',
              address: '12 Đường 3/2, Ninh Kiều, Cần Thơ',
              coordinates: [105.77, 10.03],
              currentlyOnline: true,
              hours: '07:00 - 21:00',
              priceRange: { from: 25000, to: 80000, unit: 'VND' },
              totalMenuCount: 10,
              menu: Array.from({ length: 10 }, (_, i) => ({
                name: `Bánh số ${i + 1}`,
                price: 25000 + i * 5000,
                unit: 'cái',
                description: i === 0 ? 'Bánh kem bắp ít ngọt' : null,
              })),
              reviews: {
                count: 10,
                average: 4.2,
                verifiedCount: 7,
                verifiedAverage: 4.8,
                unverifiedCount: 3,
                unverifiedAverage: 2.7,
                distribution: { 5: 6, 4: 1, 3: 1, 2: 1, 1: 1 },
                discrepancyWarning:
                  'Đánh giá đã xác thực từ kết nối thực tế (4.8★ / 7 lượt) cao hơn đáng kể so với đánh giá trực tiếp.',
                samples: [
                  {
                    id: 'rev-1',
                    rating: 5,
                    comment: 'Bánh rất ngon, giao nhanh.',
                    verified: true,
                    sentiment: 'positive',
                    createdAt: '2026-12-01T10:00:00.000Z',
                  },
                  {
                    id: 'rev-2',
                    rating: 1,
                    comment: 'Chê chung chung.',
                    verified: false,
                    sentiment: 'critical',
                    createdAt: '2026-12-02T08:00:00.000Z',
                  },
                ],
              },
            },
            missingData: [],
            actions: [],
          },
        },
      ],
    })

    expect(html).toContain('Tiệm Bánh Mùa Thu')
    expect(html).toContain('Thực đơn')
    expect(html).toContain('10 món')
    expect(html).toContain('Bánh số 1')
    expect(html).toContain('Xem tất cả 10 món')
    expect(html).toContain('Đánh giá công khai')
    expect(html).toContain('Đã xác thực qua kết nối: 7 lượt')
    expect(html).toContain('cao hơn đáng kể')
    expect(html).toContain('Bánh rất ngon, giao nhanh.')
    expect(html).toContain('Xem trang chi tiết')
  })

  it('embeds mentioned entity cards inline below each intro and omits the duplicate bottom list', async () => {
    const html = await renderPanel({
      isOpen: true,
      initialMessages: [
        { id: 'u-inline', role: 'user', content: 'Quán ăn quanh đây?' },
        {
          id: 'a-inline',
          role: 'assistant',
          content: [
            'Dưới đây là một số địa điểm gần bạn:',
            '1. **Tiệm trái cây tươi 68** (cách 350 m)',
            '- Chuyên trái cây cắt sẵn.',
            '2. **Xe cà phê Lộc** (cách 570 m)',
            '- Cà phê mang đi.',
          ].join('\n'),
          structured: {
            itinerary: [],
            references: [
              {
                entityType: 'service',
                id: 'svc-fruit',
                name: 'Tiệm trái cây tươi 68',
                categoryName: 'Ăn uống',
                address: 'An Khánh, Cần Thơ',
                coordinates: [105.76, 10.03],
                currentlyOnline: false,
                distanceKm: 0.35,
                sourceLabel: 'Dịch vụ LOCA',
              },
              {
                entityType: 'service',
                id: 'svc-coffee',
                name: 'Xe cà phê Lộc',
                categoryName: 'Ăn uống',
                address: 'Xuân Khánh, Cần Thơ',
                coordinates: [105.77, 10.02],
                currentlyOnline: false,
                distanceKm: 0.57,
                sourceLabel: 'Dịch vụ LOCA',
              },
            ],
            missingData: [],
            actions: [],
          },
        },
      ],
    })

    // Both cards are embedded inline right after their description bullets
    expect(html).toContain('ai-entity-card is-inline')
    expect(html.indexOf('Chuyên trái cây cắt sẵn.')).toBeLessThan(
      html.indexOf('An Khánh, Cần Thơ'),
    )
    expect(html.indexOf('An Khánh, Cần Thơ')).toBeLessThan(
      html.indexOf('Cà phê mang đi.'),
    )
    expect(html.indexOf('Cà phê mang đi.')).toBeLessThan(
      html.indexOf('Xuân Khánh, Cần Thơ'),
    )
    // Duplicate bottom "2 kết quả trên LOCA" list is NOT rendered
    expect(html).not.toContain('2 kết quả trên LOCA')
  })

  it('suppresses cards for entities mentioned only in exclusion phrases like "Ngoài X..."', async () => {
    const html = await renderPanel({
      isOpen: true,
      ownServiceIds: ['svc-fruit'],
      initialMessages: [
        { id: 'u-excl', role: 'user', content: 'quán khác của tôi nhé' },
        {
          id: 'a-excl',
          role: 'assistant',
          content: [
            'Ngoài **Tiệm trái cây tươi 68** của bạn, khu vực này còn có:',
            '1. **Tiệm bánh mì Ngọc Ngạn** (cách 90 m)',
            '- Chuyên bánh mì sáng.',
          ].join('\n'),
          structured: {
            itinerary: [],
            references: [
              {
                entityType: 'service',
                id: 'svc-fruit',
                name: 'Tiệm trái cây tươi 68',
                categoryName: 'Ăn uống',
                address: 'An Khánh, Cần Thơ',
                coordinates: [105.76, 10.03],
                currentlyOnline: true,
                isOwnedByCurrentUser: true,
                sourceLabel: 'Dịch vụ LOCA',
              },
              {
                entityType: 'service',
                id: 'svc-bread',
                name: 'Tiệm bánh mì Ngọc Ngạn',
                categoryName: 'Ăn uống',
                address: 'Hưng Lợi, Cần Thơ',
                coordinates: [105.77, 10.02],
                currentlyOnline: false,
                distanceKm: 0.09,
                sourceLabel: 'Dịch vụ LOCA',
              },
            ],
            missingData: [],
            actions: [],
          },
        },
      ],
    })

    // Tiệm bánh mì Ngọc Ngạn IS embedded inline
    expect(html).toContain('Hưng Lợi, Cần Thơ')
    // Tiệm trái cây tươi 68 (mentioned only after "Ngoài") is NOT rendered as a card anywhere
    expect(html).not.toContain('An Khánh, Cần Thơ')
    expect(html).not.toContain('1 kết quả trên LOCA')
  })
})
