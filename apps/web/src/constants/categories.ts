/**
 * categories.ts — Metadata UI cho từng danh mục dịch vụ LOCA
 *
 * Đồng bộ với service-catalog.ts và database categories.
 */

import type { FunctionalComponent } from 'vue'
import {
  Car,
  Utensils,
  Wrench,
  Store,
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
  'di-chuyen': {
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
  },  'van-tai': {
    shortName: 'Vận chuyển',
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

  'sua-chua-cuu-ho': {
    shortName: 'Sửa chữa & Cứu hộ',
    iconComponent: Wrench,
    svgInnerPath: `
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    bgSubtleLight: '#FFF3E0',
    bgSubtleDark: '#2C1605',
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

/** Unknown taxonomy gets neutral presentation, never a different category. */
export function getCategoryConfig(slug?: string | null): CategoryDefinition {
  const known = slug ? CATEGORIES_MAP[slug] : undefined
  if (known) return known
  return {
    slug: slug || 'generic', name: 'Dịch vụ', shortName: 'Dịch vụ', description: '',
    color: '#52756D', iconName: 'Store', iconComponent: Store,
    hashtags: [], avatarDefault: '', coverDefault: '', types: [],
    svgInnerPath: '<path d="M3 10h18M5 10v11h14V10M3 10l2-7h14l2 7M9 21v-7h6v7" fill="none" stroke="currentColor" stroke-width="2"/>',
    bgSubtleLight: '#F1F5F4', bgSubtleDark: '#172521',
  }
}
