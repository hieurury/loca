/**
 * constants/categories.ts — Chuẩn hóa danh mục dịch vụ hệ thống LOCA
 * Quy định mã màu nhận diện, icon Lucide và metadata đồng nhất cho toàn hệ thống:
 * - Marker bản đồ & Popup chi tiết
 * - Bộ lọc danh mục & Sidebar kết quả
 * - Thẻ dịch vụ & Form đăng ký
 * Tuân thủ skill thiet-ke-ui-dong-nhat và DESIGN_SYSTEM.md
 */

import type { FunctionalComponent } from 'vue'
import {
  Car,
  Utensils,
  ShoppingBag,
  Wrench,
  Bed,
  Sparkles,
  Layers,
  GraduationCap,
  Trophy,
} from 'lucide-vue-next'

export interface CategoryDefinition {
  slug: string
  name: string
  shortName: string
  color: string
  bgSubtleLight: string
  bgSubtleDark: string
  iconComponent: FunctionalComponent
  iconName: string
  svgInnerPath: string
  description: string
  hashtags: string[]
  avatarDefault: string
  coverDefault: string
}

export const CATEGORIES_CONFIG: Record<string, CategoryDefinition> = {
  'di-chuyen': {
    slug: 'di-chuyen',
    name: 'Di chuyển & Vận tải',
    shortName: 'Di chuyển',
    color: '#2563EB', // Blue 600
    bgSubtleLight: '#EFF6FF',
    bgSubtleDark: '#1E293B',
    iconComponent: Car,
    iconName: 'Car',
    svgInnerPath: `
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="7" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M9 17h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <circle cx="17" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="2"/>
    `,
    description: 'Danh mục phương tiện di chuyển đi lại. Dành cho các dịch vụ chuyên chở khách hoặc hàng hóa như shipper, xe ôm, xe tải, xích lô,...',
    hashtags: ['#shipper', '#xeom', '#giaohang', '#chohang', '#xetai', '#xichlo'],
    avatarDefault: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1519003722824-194d4455a60c?w=800&q=80',
  },
  'an-uong': {
    slug: 'an-uong',
    name: 'Ẩm thực & Đồ uống',
    shortName: 'Ăn uống',
    color: '#EA580C', // Orange 600
    bgSubtleLight: '#FFF7ED',
    bgSubtleDark: '#2A1B14',
    iconComponent: Utensils,
    iconName: 'Utensils',
    svgInnerPath: `
      <path d="M18 2v6a3 3 0 0 1-3 3 3 3 0 0 1-3-3V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M15 2v19a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M7 2v20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    `,
    description: 'Danh mục dành cho các dịch vụ về ẩm thực và ăn uống. Dịch vụ bao gồm buôn bán đồ ăn, thức uống, đặc sản, đồ ăn vặt,...',
    hashtags: ['#caphe', '#quanan', '#trasua', '#dacsan', '#anvat', '#monngon'],
    avatarDefault: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&q=80',
  },
  'thuc-pham': {
    slug: 'thuc-pham',
    name: 'Thực phẩm & Nông sản',
    shortName: 'Thực phẩm',
    color: '#16A34A', // Green 600
    bgSubtleLight: '#F0FDF4',
    bgSubtleDark: '#14291D',
    iconComponent: ShoppingBag,
    iconName: 'ShoppingBag',
    svgInnerPath: `
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M3 6h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M16 10a4 4 0 0 1-8 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    `,
    description: 'Danh mục dành cho các dịch vụ buôn bán sản phẩm chưa qua chế biến như tươi sống hoặc đóng hộp: hải sản, nông sản, gia cầm, tạp hóa,...',
    hashtags: ['#haisan', '#nongsan', '#tuoisong', '#taphoa', '#thitca', '#donghop'],
    avatarDefault: 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&q=80',
  },
  'sua-chua': {
    slug: 'sua-chua',
    name: 'Sửa chữa & Kỹ thuật',
    shortName: 'Sửa chữa',
    color: '#D85A30', // Coral 400 (Accent)
    bgSubtleLight: '#FBECE8',
    bgSubtleDark: '#381E15',
    iconComponent: Wrench,
    iconName: 'Wrench',
    svgInnerPath: `
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    description: 'Danh mục dành cho các dịch vụ sửa chữa và bảo dưỡng thiết bị gia dụng, điện thoại, máy tính, điện nước, xe cộ và kỹ thuật tận nơi.',
    hashtags: ['#suaxe', '#dienlanh', '#suadienthoai', '#diennuoc', '#khoacua', '#baotri'],
    avatarDefault: 'https://images.unsplash.com/photo-1581244277943-fe4a9c777189?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&q=80',
  },
  'luu-tru': {
    slug: 'luu-tru',
    name: 'Lưu trú & Nghỉ dưỡng',
    shortName: 'Lưu trú',
    color: '#6366F1', // Indigo 500
    bgSubtleLight: '#EEF2FF',
    bgSubtleDark: '#1E2038',
    iconComponent: Bed,
    iconName: 'Bed',
    svgInnerPath: `
      <path d="M2 4v16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M2 8h18a2 2 0 0 1 2 2v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M2 17h20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M6 8v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    `,
    description: 'Danh mục phòng nghỉ, khách sạn, homestay, nhà nghỉ và căn hộ lưu trú ngắn hoặc dài ngày cho du khách và người công tác.',
    hashtags: ['#homestay', '#khachsan', '#nhanghi', '#canhodulich', '#nghiduong'],
    avatarDefault: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&q=80',
  },
  'lam-dep-suc-khoe': {
    slug: 'lam-dep-suc-khoe',
    name: 'Làm đẹp & Sức khỏe',
    shortName: 'Làm đẹp',
    color: '#E11D48', // Rose 600
    bgSubtleLight: '#FFF1F2',
    bgSubtleDark: '#33161D',
    iconComponent: Sparkles,
    iconName: 'Sparkles',
    svgInnerPath: `
      <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M5 3v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M19 17v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M3 5h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M17 19h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    `,
    description: 'Danh mục chăm sóc ngoại hình và rèn luyện thể chất như tiệm cắt tóc, làm móng nail, spa trị liệu, chăm sóc da và gym yoga.',
    hashtags: ['#cattoc', '#tiemnail', '#spatrilieu', '#chamsocda', '#gymyoga'],
    avatarDefault: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1560066984-138daaa4e33c?w=800&q=80',
  },
  'dich-vu-khac': {
    slug: 'dich-vu-khac',
    name: 'Dich vu & Tien ich khac',
    shortName: 'Dich vu khac',
    color: '#0F6E56', // Teal 600 (Primary)
    bgSubtleLight: '#E6F4F1',
    bgSubtleDark: '#132E27',
    iconComponent: Layers,
    iconName: 'Layers',
    svgInnerPath: `
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    description: 'Danh muc cac tien ich doi song cong dong nhu giat ui, don dep ve sinh nha cua, in an photocopy, gia su day kem va su kien.',
    hashtags: ['#giatui', '#donvesinh', '#inan', '#giasu', '#tienich'],
    avatarDefault: 'https://images.unsplash.com/photo-1507537297725-24a1c029d3ca?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=800&q=80',
  },
  'giao-duc-day-nghe': {
    slug: 'giao-duc-day-nghe',
    name: 'Giao duc & Day nghe',
    shortName: 'Giao duc',
    color: '#7C3AED', // Violet 600
    bgSubtleLight: '#F5F3FF',
    bgSubtleDark: '#1E1A35',
    iconComponent: GraduationCap,
    iconName: 'GraduationCap',
    svgInnerPath: `
      <path d="M22 10v6M2 10l10-5 10 5-10 5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M6 12v5c3 3 9 3 12 0v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    description: 'Danh muc day hoc, luyen thi, dao tao ky nang nghe nghiep va tu van giao duc cho moi lua tuoi: gia su, trung tam ngoai ngu, day nghe, tu van huong nghiep.',
    hashtags: ['#giasu', '#ngoaingu', '#luventhi', '#dayke', '#daynghe', '#huongnghiep'],
    avatarDefault: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=800&q=80',
  },
  'the-thao-giai-tri': {
    slug: 'the-thao-giai-tri',
    name: 'The thao & Giai tri',
    shortName: 'The thao',
    color: '#D97706', // Amber 600
    bgSubtleLight: '#FFFBEB',
    bgSubtleDark: '#2D1F08',
    iconComponent: Trophy,
    iconName: 'Trophy',
    svgInnerPath: `
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M4 22h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    `,
    description: 'Danh muc hoat dong the chat va giai tri: phong tap gym, san bong, boi loi, yoga, game online, billiards, bowling va cac hinh thuc giai tri cong cong.',
    hashtags: ['#gym', '#yoga', '#thethao', '#sanbong', '#giairi', '#vanthong'],
    avatarDefault: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=300&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=800&q=80',
  },
}

/** Danh sach day du 9 danh muc theo dung thu tu uu tien (dong bo voi sort_order trong CSDL) */
export const ORDERED_CATEGORIES: CategoryDefinition[] = [
  CATEGORIES_CONFIG['di-chuyen'],
  CATEGORIES_CONFIG['an-uong'],
  CATEGORIES_CONFIG['thuc-pham'],
  CATEGORIES_CONFIG['sua-chua'],
  CATEGORIES_CONFIG['luu-tru'],
  CATEGORIES_CONFIG['lam-dep-suc-khoe'],
  CATEGORIES_CONFIG['giao-duc-day-nghe'],
  CATEGORIES_CONFIG['the-thao-giai-tri'],
  CATEGORIES_CONFIG['dich-vu-khac'],
]

/**
 * Lấy cấu hình metadata và màu sắc nhận diện của một danh mục theo slug
 */
export function getCategoryConfig(slug?: string | null): CategoryDefinition {
  if (!slug) return CATEGORIES_CONFIG['dich-vu-khac']
  return CATEGORIES_CONFIG[slug] || CATEGORIES_CONFIG['dich-vu-khac']
}
