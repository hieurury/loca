export interface PixelPoint {
  x: number
  y: number
}

export interface SpiderOffset {
  dx: number
  dy: number
}

/**
 * Tính tọa độ lệch (dx, dy) theo pixel để bung các marker chồng lấn thành cánh quạt:
 * - <= 8 điểm: xếp đều trên vòng tròn quanh tâm.
 * - > 8 điểm: xếp xoắn ốc Archimedes đảm bảo khoảng cách tối thiểu giữa các marker.
 */
export function computeSpiderOffsets(count: number, minGapPx = 50): SpiderOffset[] {
  if (count <= 0) return []
  if (count === 1) return [{ dx: 0, dy: 0 }]

  if (count <= 8) {
    const radius = Math.max(46, (count * minGapPx) / (2 * Math.PI))
    const step = (2 * Math.PI) / count
    const startAngle = -Math.PI / 2
    return Array.from({ length: count }, (_, i) => {
      const angle = startAngle + i * step
      return {
        dx: Math.round(Math.cos(angle) * radius * 10) / 10,
        dy: Math.round(Math.sin(angle) * radius * 10) / 10,
      }
    })
  }

  const offsets: SpiderOffset[] = []
  const separation = minGapPx
  const b = separation / (2 * Math.PI)
  let angle = -Math.PI / 2
  let radius = 44

  for (let i = 0; i < count; i++) {
    offsets.push({
      dx: Math.round(Math.cos(angle) * radius * 10) / 10,
      dy: Math.round(Math.sin(angle) * radius * 10) / 10,
    })
    const deltaAngle = separation / Math.max(radius, 24)
    angle += deltaAngle
    radius += b * deltaAngle
  }
  return offsets
}

/**
 * Gom các đối tượng nằm trong bán kính pixel trên màn hình thành từng cụm liên thông.
 */
export function clusterByPixelRadius<T>(
  items: T[],
  project: (item: T) => PixelPoint,
  radiusPx = 40,
): { center: PixelPoint; items: T[] }[] {
  const n = items.length
  if (n === 0) return []
  const pts = items.map(project)
  const visited = new Uint8Array(n)
  const r2 = radiusPx * radiusPx
  const groups: { center: PixelPoint; items: T[] }[] = []

  for (let i = 0; i < n; i++) {
    if (visited[i]) continue
    visited[i] = 1
    const queue = [i]
    const indices: number[] = []

    while (queue.length) {
      const curr = queue.shift()!
      indices.push(curr)
      const pCurr = pts[curr]!
      for (let j = 0; j < n; j++) {
        if (visited[j]) continue
        const pNext = pts[j]!
        const dx = pCurr.x - pNext.x
        const dy = pCurr.y - pNext.y
        if (dx * dx + dy * dy <= r2) {
          visited[j] = 1
          queue.push(j)
        }
      }
    }

    let sumX = 0
    let sumY = 0
    for (const idx of indices) {
      sumX += pts[idx]!.x
      sumY += pts[idx]!.y
    }
    groups.push({
      center: { x: sumX / indices.length, y: sumY / indices.length },
      items: indices.map((idx) => items[idx]!),
    })
  }

  return groups
}
