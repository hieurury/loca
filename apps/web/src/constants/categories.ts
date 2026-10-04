/**
 * categories.ts — Metadata UI cho từng danh mục dịch vụ LOCA
 *
 * Đồng bộ với service-catalog.ts và database categories.
 */

import type { FunctionalComponent } from 'vue'
import {
  Car,
  Utensils,
  ShoppingBag,
  Wrench,
  Sparkles,
  Gamepad2,
  Store,
  Apple,
  Hotel,
  HeartPulse,
} from 'lucide-vue-next'
import type { ServiceCategory as CatalogCategory } from './service-catalog'
import { SERVICE_CATALOG } from './service-catalog'

/** Cấu hình mở rộng phục vụ cho Marker SVG, Filter Bar và Drawer */
export interface CategoryDefinition extends CatalogCategory {
  shortName: string
  iconComponent: FunctionalComponent
  svgInnerPath: string
  bgSubtleLight: string
  bgSubtleDark: string
}

const CATEGORY_META: Record<
  string,
  {
    shortName: string
    iconComponent: FunctionalComponent
    svgInnerPath: string
    bgSubtleLight: string
    bgSubtleDark: string
  }
> = {
  'an-uong': {
    shortName: 'Ăn uống',
    iconComponent: Utensils,
    svgInnerPath: `
      <path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M15 2v18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M6 2v7a3 3 0 0 0 3 3h0a3 3 0 0 0 3-3V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M9 12v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#FFF7ED',
    bgSubtleDark: '#2D1B10',
  },
  'di-chuyen-van-tai': {
    shortName: 'Di chuyển',
    iconComponent: Car,
    svgInnerPath: `
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.5 2.8C2.1 10.9 2 11.2 2 11.5V16c0 .6.4 1 1 1h2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="7" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M9 17h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="17" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#EFF6FF',
    bgSubtleDark: '#111D30',
  },
  'thuc-pham-nong-san': {
    shortName: 'Thực phẩm',
    iconComponent: Apple,
    svgInnerPath: `
      <path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M10 2c1 .5 2 2 2 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#F0FDF4',
    bgSubtleDark: '#0D2312',
  },
  'tap-hoa-tien-loi': {
    shortName: 'Tạp hóa',
    iconComponent: ShoppingBag,
    svgInnerPath: `
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M3 6h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 10a4 4 0 0 1-8 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#E0F7FA',
    bgSubtleDark: '#08272C',
  },
  'sua-chua-ky-thuat': {
    shortName: 'Sửa chữa',
    iconComponent: Wrench,
    svgInnerPath: `
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#FFF3E0',
    bgSubtleDark: '#2C1605',
  },
  'lam-dep-cham-soc': {
    shortName: 'Làm đẹp',
    iconComponent: Sparkles,
    svgInnerPath: `
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#FCE4EC',
    bgSubtleDark: '#2E0B19',
  },
  'du-lich-luu-tru': {
    shortName: 'Lưu trú',
    iconComponent: Hotel,
    svgInnerPath: `
      <path d="M2 4v16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M2 8h18a2 2 0 0 1 2 2v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M2 17h20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M6 8v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    `,
    bgSubtleLight: '#E0F2F1',
    bgSubtleDark: '#082522',
  },
  'y-te-suc-khoe': {
    shortName: 'Y tế',
    iconComponent: HeartPulse,
    svgInnerPath: `
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#FFEBEE',
    bgSubtleDark: '#2C0A0A',
  },
  'giai-tri-the-thao': {
    shortName: 'Giải trí',
    iconComponent: Gamepad2,
    svgInnerPath: `
      <line x1="6" x2="10" y1="12" y2="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="8" x2="8" y1="10" y2="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="15" x2="15.01" y1="13" y2="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <line x1="18" x2="18.01" y1="11" y2="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <rect width="20" height="12" x="2" y="6" rx="6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#F3E5F5',
    bgSubtleDark: '#230A2A',
  },
}

/** Danh sách đầy đủ danh mục có metadata mở rộng */
export const ORDERED_CATEGORIES: CategoryDefinition[] = SERVICE_CATALOG.map((cat) => {
  const meta = CATEGORY_META[cat.slug] || {
    shortName: cat.name,
    iconComponent: Store,
    svgInnerPath: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/>',
    bgSubtleLight: '#F3F4F6',
    bgSubtleDark: '#1F2937',
  }
  return {
    ...cat,
    shortName: meta.shortName,
    iconComponent: meta.iconComponent,
    svgInnerPath: meta.svgInnerPath,
    bgSubtleLight: meta.bgSubtleLight,
    bgSubtleDark: meta.bgSubtleDark,
  }
})

/** Tra cứu nhanh theo slug */
export const CATEGORIES_MAP: Record<string, CategoryDefinition> = Object.fromEntries(
  ORDERED_CATEGORIES.map((c) => [c.slug, c]),
)

/** Lấy danh mục theo slug; fallback về danh mục đầu tiên nếu không tìm thấy */
export function getCategoryConfig(slug?: string | null): CategoryDefinition {
  if (!slug) return ORDERED_CATEGORIES[0]
  return CATEGORIES_MAP[slug] ?? ORDERED_CATEGORIES[0]
}
