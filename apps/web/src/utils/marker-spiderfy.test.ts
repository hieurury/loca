import { describe, expect, it } from 'vitest'
import { clusterByPixelRadius, computeSpiderOffsets } from './marker-spiderfy'

describe('marker-spiderfy', () => {
  it('places 3 overlapping markers on a balanced circle with non-overlapping gaps', () => {
    const offsets = computeSpiderOffsets(3, 50)
    expect(offsets).toHaveLength(3)
    for (let i = 0; i < offsets.length; i++) {
      for (let j = i + 1; j < offsets.length; j++) {
        const dx = offsets[i]!.dx - offsets[j]!.dx
        const dy = offsets[i]!.dy - offsets[j]!.dy
        expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(45)
      }
    }
  })

  it('uses an expanding spiral for more than 8 markers', () => {
    const offsets = computeSpiderOffsets(12, 48)
    expect(offsets).toHaveLength(12)
    const firstR = Math.hypot(offsets[0]!.dx, offsets[0]!.dy)
    const lastR = Math.hypot(offsets[11]!.dx, offsets[11]!.dy)
    expect(lastR).toBeGreaterThan(firstR)
  })

  it('clusters items within pixel radius and leaves distant items separate', () => {
    const items = [
      { id: 'a', x: 100, y: 100 },
      { id: 'b', x: 112, y: 108 },
      { id: 'c', x: 120, y: 104 },
      { id: 'd', x: 300, y: 300 },
    ]
    const groups = clusterByPixelRadius(items, (i) => ({ x: i.x, y: i.y }), 36)
    expect(groups).toHaveLength(2)
    expect(groups[0]!.items.map((i) => i.id)).toEqual(['a', 'b', 'c'])
    expect(groups[1]!.items.map((i) => i.id)).toEqual(['d'])
  })
})
