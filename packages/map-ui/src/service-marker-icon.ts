/** Fixed outline glyphs. Profile/type values only select a key; server strings never become SVG. */
type IconService = {
  serviceTypeSlug?: string | null
  connectionDetails?: Record<string, unknown> | null
}

// Lucide-derived outline paths follow the installed lucide-vue-next ISC icon set.
// Cyclo and electric-car are local outlines using the same 24px/currentColor convention.
const ICON_PATHS = {
  motorbike: '<path d="m18 14-1-3"/><path d="m3 9 6 2a2 2 0 0 1 2-2h2a2 2 0 0 1 1.99 1.81"/><path d="M8 17h3a1 1 0 0 0 1-1 6 6 0 0 1 6-6 1 1 0 0 0 1-1v-.75A5 5 0 0 0 17 5"/><circle cx="19" cy="17" r="3"/><circle cx="5" cy="17" r="3"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  taxi: '<path d="M10 2h4m7 6-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8M7 14h.01M17 14h.01"/><rect width="18" height="8" x="3" y="10" rx="2"/><path d="M5 18v2M19 18v2"/>',
  van: '<path d="M13 6v5a1 1 0 0 0 1 1h6.102a1 1 0 0 1 .712.298l.898.91a1 1 0 0 1 .288.702V17a1 1 0 0 1-1 1h-3M5 18H3a1 1 0 0 1-1-1V8a2 2 0 0 1 2-2h12c1.1 0 2.1.8 2.4 1.8l1.176 4.2M9 18h5"/><circle cx="16" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  cyclo: '<path d="M2 7h12l-3-4H5ZM4 8v6h8V8M5 11h6M12 14l4 4M15 10h4M17 10l-2 4 5 4M8 18h8"/><circle cx="5" cy="18" r="3"/><circle cx="20" cy="18" r="2.5"/>',
  bicycle: '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
  bus: '<path d="M8 6v6M15 6v6M2 12h19.6M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3M9 18h5"/><circle cx="7" cy="18" r="2"/><circle cx="16" cy="18" r="2"/>',
  electric: '<path d="m4 10 2-5h12l2 5M5 18v2M19 18v2M7 14h.01M17 14h.01"/><rect x="3" y="10" width="18" height="8" rx="2"/><path d="m13 5-3 4h4l-3 5"/>',
  boat: '<path d="M12 10v4M12 2v3M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6M19.38 20A11.6 11.6 0 0 0 21 14l-8.188-3.639a2 2 0 0 0-1.624 0L3 14a11.6 11.6 0 0 0 2.81 7.76M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  coffee: '<path d="M10 2v2M14 2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
  sandwich: '<path d="m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9m-5.33-4 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2"/><rect width="20" height="4" x="2" y="11" rx="1"/>',
  fruit: '<path d="M12 6.528V3a1 1 0 0 1 1-1M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21"/>',
  bowl: '<path d="M3 11h18a9 9 0 0 1-18 0ZM7 21h10M8 3v4M12 2v5M16 3v4"/>',
  cake: '<path d="M3 13h18v8H3ZM3 13l9-8 9 8M12 5V2M7 13v3M17 13v3M3 17h18"/>',
} as const
export type ServiceMarkerIconKey = keyof typeof ICON_PATHS

const TYPE_ICONS: Record<string, ServiceMarkerIconKey> = {
  'xe-om':'motorbike', 'di-chuyen-xe-om':'motorbike', 'shipper-giao-hang':'motorbike',
  'taxi-xe-hop':'taxi', 'di-chuyen-taxi':'taxi', 'taxi':'taxi',
  'xe-buyt':'bus', 'di-chuyen-xe-buyt':'bus', 'xich-lo':'cyclo', 'xe-dap':'bicycle',
  'di-chuyen-xe-dich-vu':'car', 'xe-du-lich':'car',
  'di-chuyen-tau-thuyen':'boat', 'tau-thuyen':'boat',
  'xe-tai-chuyen-nha':'truck', 'van-tai-cho-hang':'truck', 'van-tai-chuyen-nha':'truck',
  'quan-cafe-tra-sua':'coffee', 'ca-phe':'coffee', 'quan-ca-phe':'coffee',
  'banh-mi':'sandwich', 'tiem-banh-mi':'sandwich', 'trai-cay-rau-cu-sach':'fruit', 'trai-cay':'fruit',
  'quan-com':'bowl', 'tiem-bun-pho':'bowl', 'tiem-banh-an-vat':'cake',
}
function knownKey(value: unknown): ServiceMarkerIconKey | null {
  return typeof value === 'string' && Object.hasOwn(ICON_PATHS, value) ? value as ServiceMarkerIconKey : null
}
export function serviceMarkerIconKey(service: IconService): ServiceMarkerIconKey | null {
  // A broad registration type ("Xe dịch vụ") must not hide the approved vehicle subtype.
  const profile = knownKey(service.connectionDetails?.vehicleType)
  if (profile && ['motorbike','car','taxi','van','cyclo','bicycle','bus','electric','boat','truck'].includes(profile)) return profile
  const slug = typeof service.serviceTypeSlug === 'string' ? service.serviceTypeSlug.replace(/^qa\d+-/, '') : ''
  return Object.hasOwn(TYPE_ICONS, slug) ? TYPE_ICONS[slug]! : knownKey(slug)
}
export function serviceMarkerIconPath(service: IconService): string | null {
  const key = serviceMarkerIconKey(service)
  return key ? ICON_PATHS[key] : null
}
