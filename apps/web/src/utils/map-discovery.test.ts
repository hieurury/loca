import { describe, expect, it } from 'vitest'
import {
  createLatestRequestGuard,
  geolocationErrorFeedback,
  resolveServiceSearchCenter,
} from './map-discovery'

describe('map discovery helpers', () => {
  it('ignores older response tokens once a newer request begins', () => {
    const guard = createLatestRequestGuard()
    const filterA = guard.next()
    const filterB = guard.next()

    expect(guard.isLatest(filterA)).toBe(false)
    expect(guard.isLatest(filterB)).toBe(true)
  })

  it('anchors discovery radar strictly to the user marker or default center without drifting to panned viewport', () => {
    const defaultCenter: [number, number] = [105.768795, 10.030595]
    const userCoords: [number, number] = [105.77, 10.03]

    expect(
      resolveServiceSearchCenter({
        userCoords,
        defaultCenter,
      }),
    ).toEqual(userCoords)

    expect(
      resolveServiceSearchCenter({
        userCoords: null,
        defaultCenter,
      }),
    ).toEqual(defaultCenter)
  })

  it('explains denied permission vs unavailable GPS while preserving fallback marker notice', () => {
    const locateDeniedWithMarker = geolocationErrorFeedback(1, 'locate', true)
    expect(locateDeniedWithMarker.qualityLabel).toContain('chặn')
    expect(locateDeniedWithMarker.notice).toContain('vị trí đang dùng')

    const locateDeniedNoMarker = geolocationErrorFeedback(1, 'locate', false)
    expect(locateDeniedNoMarker.qualityLabel).toContain('chặn')
    expect(locateDeniedNoMarker.notice).not.toContain('Tìm ở khu vực này')

    const navDenied = geolocationErrorFeedback(1, 'navigate')
    expect(navDenied.notice).toContain('chặn')

    const timeoutWithMarker = geolocationErrorFeedback(3, 'locate', true)
    expect(timeoutWithMarker.notice).toContain('giữ nguyên vị trí hiện tại')
  })
})
