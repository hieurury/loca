import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  countUnreadNotifications,
  decisionNotificationId,
  formatNotificationTime,
  loadSeenNotificationIds,
  loadToastedNotificationIds,
  markNotificationsSeen,
  saveSeenNotificationIds,
  saveToastedNotificationIds,
  type UserNotificationItem,
} from './user-notifications'

function stubStorage() {
  const store = new Map<string, string>()
  const localStorageMock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size
    },
  }
  vi.stubGlobal('window', { localStorage: localStorageMock })
  return localStorageMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('user-notifications', () => {
  const sampleItems: UserNotificationItem[] = [
    {
      id: 'n1',
      kind: 'REPORT_FILED',
      tone: 'warning',
      title: 'Dịch vụ của bạn bị báo cáo',
      message: 'Đang chờ xem xét',
      at: '2026-12-09T00:00:00.000Z',
    },
    {
      id: 'n2',
      kind: 'REPORT_DECIDED',
      tone: 'info',
      title: 'Có kết quả xử lý báo cáo',
      message: 'Kết quả: Chưa đủ căn cứ',
      at: '2026-12-09T00:05:00.000Z',
    },
  ]

  it('counts unread items and updates seen sets without mutating prior sets', () => {
    const initial = new Set(['n1'])
    expect(countUnreadNotifications(sampleItems, initial)).toBe(1)

    const updated = markNotificationsSeen(initial, ['n2'])
    expect(initial.has('n2')).toBe(false)
    expect(countUnreadNotifications(sampleItems, updated)).toBe(0)
  })

  it('persists seen IDs per user in localStorage and caps at 200 entries', () => {
    stubStorage()
    const manyIds = Array.from({ length: 225 }, (_, i) => `item-${i}`)
    saveSeenNotificationIds('user-a', manyIds)
    saveSeenNotificationIds('user-b', ['only-b'])

    const loadedA = loadSeenNotificationIds('user-a')
    const loadedB = loadSeenNotificationIds('user-b')
    expect(loadedA.size).toBe(200)
    expect(loadedA.has('item-0')).toBe(false)
    expect(loadedA.has('item-224')).toBe(true)
    expect(Array.from(loadedB)).toEqual(['only-b'])
  })

  it('formats Vietnamese relative notification timestamps clearly', () => {
    const now = Date.parse('2026-12-09T12:00:00.000Z')
    expect(formatNotificationTime('2026-12-09T11:59:45.000Z', now)).toBe('Vừa xong')
    expect(formatNotificationTime('2026-12-09T11:45:00.000Z', now)).toBe('15 phút trước')
    expect(formatNotificationTime('2026-12-09T09:00:00.000Z', now)).toBe('3 giờ trước')
    expect(formatNotificationTime('2026-12-07T12:00:00.000Z', now)).toBe('2 ngày trước')
    expect(formatNotificationTime('invalid', now)).toBe('')
  })

  it('matches NotificationBell IDs for feedback decisions and persists toasted IDs per user', () => {
    stubStorage()
    const filedId = decisionNotificationId({
      id: 'rep-1',
      type: 'filed',
      at: '2026-12-09T04:00:00.000Z',
    })
    const decidedId = decisionNotificationId({
      id: 'rep-1',
      type: 'decide',
      at: '2026-12-09T04:10:00.000Z',
    })
    expect(filedId).toBe('report-filed:rep-1')
    expect(decidedId).toBe('report-decision:rep-1:decide:2026-12-09T04:10:00.000Z')

    saveToastedNotificationIds('user-a', [filedId, decidedId])
    expect(loadToastedNotificationIds('user-a').has(filedId)).toBe(true)
    expect(loadToastedNotificationIds('user-a').has(decidedId)).toBe(true)
    expect(loadToastedNotificationIds('user-b').size).toBe(0)
  })
})
