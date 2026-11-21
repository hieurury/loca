/**
 * Shared presentation presets for LOCA Web/Admin.
 * API owns active taxonomy and module grants. These labels/icons and legacy
 * presets must never authorize registration or activate service capabilities.
 */

// ─── Module cấu hình dịch vụ ────────────────────────────────────────────────

export interface ConfigModule {
  id: string
  label: string
  description: string
  iconName: 'Utensils' | 'Calendar' | 'Car' | 'Truck' | 'Wrench'
  defaultEnabled: boolean
}

// ─── Định nghĩa 4 module cấu hình cốt lõi ───────────────────────────────────

export const MODULE_ORDER_FOOD: ConfigModule = {
  id: 'order_food',
  label: 'Cho phép đặt món',
  description: 'Khách hàng có thể chọn món ăn, thức uống hoặc thực phẩm trực tiếp trên ứng dụng.',
  iconName: 'Utensils',
  defaultEnabled: true,
}

export const MODULE_BOOKING_SERVICE: ConfigModule = {
  id: 'booking_service',
  label: 'Cho phép đặt dịch vụ',
  description: 'Khách hàng có thể đặt lịch hẹn hoặc đặt chỗ trước để được tiếp đón chu đáo.',
  iconName: 'Calendar',
  defaultEnabled: true,
}

export const MODULE_RIDE_HAILING: ConfigModule = {
  id: 'ride_hailing',
  label: 'Cho phép gọi xe',
  description: 'Khách hàng có thể tạo yêu cầu đón và di chuyển trực tiếp với tài xế.',
  iconName: 'Car',
  defaultEnabled: true,
}

export const MODULE_DELIVERY: ConfigModule = {
  id: 'delivery',
  label: 'Cho phép giao tận nơi',
  description: 'Dịch vụ hỗ trợ giao hàng tận nơi hoặc nhân viên đến tận địa chỉ phục vụ.',
  iconName: 'Truck',
  defaultEnabled: false,
}

export const MODULE_TECHNICAL_ASSISTANCE: ConfigModule = {
  id: 'technical_assistance', label: 'Nhận yêu cầu hỗ trợ',
  description: 'Nhận yêu cầu sửa chữa, bảo trì hoặc cứu hộ tại chỗ khách.',
  iconName: 'Wrench', defaultEnabled: false,
}

export const CONFIG_MODULE_MAP: Record<string, ConfigModule> = {
  technical_assistance: MODULE_TECHNICAL_ASSISTANCE,
  order_food: MODULE_ORDER_FOOD,
  booking_service: MODULE_BOOKING_SERVICE,
  ride_hailing: MODULE_RIDE_HAILING,
  delivery: MODULE_DELIVERY,
}

// ─── Schema Danh mục & Loại hình con ───────────────────────────────────────

export type ProfileKind = 'food' | 'transport' | 'generic'

export interface ProfileMetadata {
  allowedLocationTypes?: ('fixed' | 'mobile')[]
  profileKind?: ProfileKind
  profileSchemaVersion?: number
}

export interface ServiceType extends ProfileMetadata {
  id?: string
  slug: string
  label: string
  description: string
  configModuleIds: string[]
}

export interface ServiceCategory extends ProfileMetadata {
  id?: string
  slug: string
  name: string
  description: string
  color: string
  iconName: string
  hashtags: string[]
  avatarDefault: string
  coverDefault: string
  types: ServiceType[]
}

// Current presentation only. Active taxonomy and grants come from the API.
export const SERVICE_CATALOG: ServiceCategory[] = [
  {
    slug: 'an-uong',
    name: 'Ăn uống',
    description: 'Quán ăn, nhà hàng, quán cà phê, trà sữa, đồ ăn vặt và ẩm thực đa dạng.',
    color: '#D85A30',
    iconName: 'Utensils',
    hashtags: ['#comtam', '#bunpho', '#caphe', '#trasua', '#lau', '#nuong'],
    avatarDefault: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'quan-com',
        label: 'Quán cơm',
        description: 'Cơm tấm, cơm trưa bình dân, cơm gà, cơm niêu...',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'tiem-bun-pho',
        label: 'Tiệm bún / Phở / Hủ tiếu',
        description: 'Món nước ăn sáng, trưa, tối (phở bò, bún bò, hủ tiếu nam vang...).',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'quan-nhau-bbq',
        label: 'Quán nhậu / BBQ / Lẩu',
        description: 'Bia, lẩu, món nướng, hải sản tươi sống và không gian họp mặt.',
        configModuleIds: ['booking_service', 'order_food'],
      },
      {
        slug: 'quan-cafe-tra-sua',
        label: 'Quán Cà phê / Trà sữa',
        description: 'Cà phê rang xay, trà sữa trân châu, trà trái cây giải khát.',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'tiem-banh-an-vat',
        label: 'Tiệm bánh / Đồ ăn vặt',
        description: 'Bánh ngọt, bánh mì, đồ ăn nhanh, trà chiều.',
        configModuleIds: ['order_food', 'delivery'],
      },
    ],
  },
  {
    slug: 'di-chuyen', name: 'Di chuyển',
    description: 'Dịch vụ đưa đón và di chuyển dành cho hành khách.',
    color: '#1D70B8', iconName: 'Car', hashtags: ['#xeom','#taxi','#xebuyt','#tauthuyen'],
    avatarDefault: '', coverDefault: '',
    types: [
      {slug:'di-chuyen-xe-om',label:'Xe ôm',description:'Đưa đón hành khách bằng xe máy.',configModuleIds:[]},
      {slug:'di-chuyen-taxi',label:'Taxi',description:'Taxi và dịch vụ đưa đón bằng ô tô.',configModuleIds:[]},
      {slug:'di-chuyen-xe-buyt',label:'Xe buýt',description:'Xe buýt phục vụ hành khách theo tuyến.',configModuleIds:[]},
      {slug:'di-chuyen-xe-dich-vu',label:'Xe dịch vụ',description:'Xe điện du lịch, xích lô, xe đạp, xe khách, xe hợp đồng…',configModuleIds:[]},
      {slug:'di-chuyen-tau-thuyen',label:'Tàu thuyền',description:'Đò, tàu, ca nô và thuyền du lịch.',configModuleIds:[]},
    ],
  },
  {
    slug: 'van-tai', name: 'Vận chuyển',
    description: 'Giao nhận bưu kiện, vận chuyển hàng hóa và chuyển nhà.',
    color: '#87613B', iconName: 'Truck', hashtags: ['#giaohang','#shipping','#chuyenhang'],
    avatarDefault: '', coverDefault: '',
    types: [
      {slug:'van-tai-giao-nhan',label:'Giao hàng / Chuyển phát',description:'Giao nhận tài liệu, bưu kiện và hàng hóa nhỏ.',configModuleIds:[]},
      {slug:'van-tai-cho-hang',label:'Chở hàng',description:'Vận chuyển hàng hóa nội thành hoặc liên tỉnh.',configModuleIds:[]},
      {slug:'van-tai-chuyen-nha',label:'Chuyển nhà / Chuyển trọ',description:'Vận chuyển đồ đạc, chuyển nhà, chuyển trọ hoặc văn phòng.',configModuleIds:[]},
    ],
  },
  {
    slug: 'sua-chua-cuu-ho', name: 'Sửa chữa & Cứu hộ',
    description: 'Sửa chữa gia dụng, bảo trì điều hòa, điện nước và hỗ trợ phương tiện tại chỗ khách.',
    color: '#B65A22', iconName: 'Wrench', hashtags: ['#suachua', '#baotri', '#cuuho'],
    avatarDefault: '', coverDefault: '', profileKind: 'generic', profileSchemaVersion: 2,
    types: [
      {slug:'sua-chua-gia-dung',label:'Sửa chữa đồ gia dụng',description:'Sửa quạt, nồi cơm, bếp điện và thiết bị gia dụng nhỏ.',configModuleIds:[]},
      {slug:'dien-lanh-dieu-hoa',label:'Điện lạnh & Điều hòa',description:'Vệ sinh, bảo trì và sửa máy lạnh, tủ lạnh, máy giặt.',configModuleIds:[]},
      {slug:'dien-nuoc-dan-dung',label:'Điện nước dân dụng',description:'Sửa điện, nước, thiết bị và đường ống trong nhà.',configModuleIds:[]},
      {slug:'sua-chua-bao-duong-xe',label:'Sửa chữa & Bảo dưỡng xe',description:'Sửa và bảo dưỡng xe máy, ô tô.',configModuleIds:[]},
      {slug:'va-lop-luu-dong',label:'Vá lốp lưu động',description:'Vá hoặc thay lốp tại vị trí khách yêu cầu.',configModuleIds:[]},
      {slug:'cuu-ho-phuong-tien',label:'Cứu hộ phương tiện',description:'Hỗ trợ xe chết máy, kích bình, kéo hoặc chở xe theo năng lực công bố.',configModuleIds:[]},
    ],
  },
]

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function getCategoryBySlug(slug: string): ServiceCategory | undefined {
  return SERVICE_CATALOG.find((c) => c.slug === slug)
}

export function getServiceTypeBySlugs(
  categorySlug: string,
  typeSlug: string,
): ServiceType | undefined {
  return getCategoryBySlug(categorySlug)?.types.find((t) => t.slug === typeSlug)
}

/** @deprecated Display-only legacy presets; never use for grants or opt-in. */
export function getModulesForType(categorySlug: string, typeSlug: string): ConfigModule[] {
  const type = getServiceTypeBySlugs(categorySlug, typeSlug)
  if (!type) return []
  return type.configModuleIds.map((id) => CONFIG_MODULE_MAP[id]).filter(Boolean)
}

export function findServiceTypeBySlug(typeSlug?: string): ServiceType | undefined {
  if (!typeSlug) return undefined
  for (const cat of SERVICE_CATALOG) {
    const found = cat.types.find((t) => t.slug === typeSlug)
    if (found) return found
  }
  return undefined
}
