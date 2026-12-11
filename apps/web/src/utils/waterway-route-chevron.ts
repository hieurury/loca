export const WATERWAY_CHEVRON_IMAGE_ID = 'loca-waterway-chevron'

export function isWaterwayRoute(
  route?: { vehicle?: string; pathSource?: string } | null,
): boolean {
  return route?.vehicle === 'boat' || route?.pathSource === 'provider_waterway'
}

/**
 * Registers a crisp directional chevron (`>`) sprite on a GoongJS/MapboxGL map
 * for rendering waterway routes as `> > >` direction indicators instead of a
 * solid straight line.
 */
export function ensureWaterwayChevronImage(
  map: any,
  id: string = WATERWAY_CHEVRON_IMAGE_ID,
): boolean {
  if (!map || typeof map.hasImage !== 'function' || typeof map.addImage !== 'function') {
    return false
  }
  if (map.hasImage(id)) return true
  if (typeof document === 'undefined') return false

  const size = 28 // 2x pixelRatio => 14x14 logical px
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return false

  ctx.clearRect(0, 0, size, size)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const drawChevron = () => {
    ctx.beginPath()
    ctx.moveTo(9, 6)
    ctx.lineTo(19, 14)
    ctx.lineTo(9, 22)
  }

  // Outer white halo for contrast over river blue, light, dark, and satellite tiles
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
  ctx.lineWidth = 7.5
  drawChevron()
  ctx.stroke()

  // Inner teal chevron matching LOCA primary brand color
  ctx.strokeStyle = '#0f766e'
  ctx.lineWidth = 3.6
  drawChevron()
  ctx.stroke()

  const imageData = ctx.getImageData(0, 0, size, size)
  map.addImage(id, imageData, { pixelRatio: 2 })
  return true
}
