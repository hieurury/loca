/**
 * service-catalog.ts — Catalog dịch vụ LOCA (Admin)
 *
 * Nguồn sự thật (Single Source of Truth) cho:
 * - 9 Danh mục dịch vụ chuẩn hóa LOCA
 * - Danh sách Loại hình dịch vụ con (Service Types)
 * - 4 Cấu hình tính năng độc lập:
 *     1. order_food: Cho phép đặt món
 *     2. booking_service: Cho phép đặt dịch vụ
 *     3. ride_hailing: Cho phép gọi xe
 *     4. delivery: Cho phép giao tận nơi
 */

// ─── Module cấu hình dịch vụ ────────────────────────────────────────────────

export interface ConfigModule {
  id: string
  label: string
  description: string
  iconName: 'Utensils' | 'Calendar' | 'Car' | 'Truck'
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

export const CONFIG_MODULE_MAP: Record<string, ConfigModule> = {
  order_food: MODULE_ORDER_FOOD,
  booking_service: MODULE_BOOKING_SERVICE,
  ride_hailing: MODULE_RIDE_HAILING,
  delivery: MODULE_DELIVERY,
  // Tương thích ngược dữ liệu cũ nếu có
  order: MODULE_ORDER_FOOD,
  booking: MODULE_BOOKING_SERVICE,
}

// ─── Schema Danh mục & Loại hình con ───────────────────────────────────────

export interface ServiceType {
  slug: string
  label: string
  description: string
  configModuleIds: string[]
}

export interface ServiceCategory {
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

// ─── Dữ liệu 9 Danh mục & Loại hình con ─────────────────────────────────────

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
    slug: 'di-chuyen-van-tai',
    name: 'Di chuyển & Vận tải',
    description: 'Dịch vụ vận chuyển hành khách, giao nhận hàng hóa và cho thuê phương tiện.',
    color: '#1D70B8',
    iconName: 'Car',
    hashtags: ['#xeom', '#taxi', '#xichlo', '#giaohang', '#thuexe'],
    avatarDefault: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'xe-om',
        label: 'Xe ôm',
        description: 'Chở khách bằng xe máy, chạy theo tuyến hoặc theo yêu cầu.',
        configModuleIds: ['ride_hailing'],
      },
      {
        slug: 'taxi-xe-hop',
        label: 'Taxi / Xe hợp đồng',
        description: 'Xe 4-7 chỗ đưa đón sân bay, liên tỉnh, du lịch gia đình.',
        configModuleIds: ['ride_hailing'],
      },
      {
        slug: 'shipper-giao-hang',
        label: 'Giao hàng / Shipper',
        description: 'Nhận chuyển tài liệu, bưu kiện, hàng hóa nội thành nhanh chóng.',
        configModuleIds: ['delivery', 'booking_service'],
      },
      {
        slug: 'xe-tai-chuyen-nha',
        label: 'Xe tải / Chuyển nhà',
        description: 'Vận chuyển hàng hóa cồng kềnh, chuyển trọ, dọn văn phòng trọn gói.',
        configModuleIds: ['delivery', 'booking_service'],
      },
      {
        slug: 'thue-xe-may-oto',
        label: 'Thuê xe máy / Ô tô tự lái',
        description: 'Cho thuê phương tiện di chuyển theo ngày hoặc theo tháng.',
        configModuleIds: ['booking_service'],
      },
    ],
  },
  {
    slug: 'thuc-pham-nong-san',
    name: 'Thực phẩm & Nông sản',
    description: 'Nông sản sạch, rau củ quả tươi sống, hải sản và đặc sản vùng miền.',
    color: '#2E7D32',
    iconName: 'Apple',
    hashtags: ['#haisan', '#thittuoi', '#raucu', '#traicay', '#nongsan'],
    avatarDefault: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1488459716781-31db52582fe9?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'hai-san-tuoi-song',
        label: 'Hải sản tươi sống',
        description: 'Cá, tôm, mực, cua ghẹ tươi sống hoặc cấp đông tiêu chuẩn.',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'thit-trung-tuoi',
        label: 'Thịt & Trứng gia cầm',
        description: 'Thịt bò, thịt heo, thịt gà tươi mới mỗi ngày.',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'trai-cay-rau-cu-sach',
        label: 'Trái cây & Rau củ sạch',
        description: 'Rau VietGAP, trái cây miền Tây và củ quả tươi ngon.',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'dac-san-vung-mien',
        label: 'Đặc sản vùng miền',
        description: 'Đặc sản làm quà, nem chả, bánh kẹo truyền thống.',
        configModuleIds: ['order_food', 'delivery'],
      },
    ],
  },
  {
    slug: 'tap-hoa-tien-loi',
    name: 'Tạp hóa & Tiện lợi',
    description: 'Cửa hàng tiện lợi, bách hóa gia đình và cung cấp nhu yếu phẩm hàng ngày.',
    color: '#00838F',
    iconName: 'ShoppingBag',
    hashtags: ['#taphoa', '#sieuthimini', '#bachhoa', '#nhuyeupham'],
    avatarDefault: 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'tiem-tap-hoa',
        label: 'Tiệm tạp hóa gia đình',
        description: 'Cung cấp gia vị, đồ hộp, bánh kẹo, đồ dùng thiết yếu.',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'sieu-thi-mini',
        label: 'Siêu thị mini / Cửa hàng tiện lợi',
        description: 'Hàng tiêu dùng đa dạng, đồ ăn sẵn mở cửa tiện lợi.',
        configModuleIds: ['order_food', 'delivery'],
      },
      {
        slug: 'cua-hang-tien-ich',
        label: 'Cửa hàng văn phòng phẩm & Điện nước',
        description: 'Giấy vở, bút viết, đồ gia dụng nhỏ, thiết bị vệ sinh.',
        configModuleIds: ['delivery'],
      },
    ],
  },
  {
    slug: 'sua-chua-ky-thuat',
    name: 'Sửa chữa & Kỹ thuật',
    description: 'Cứu hộ xe máy, sửa chữa điện lạnh, thiết bị gia dụng và bảo trì kỹ thuật.',
    color: '#E65100',
    iconName: 'Wrench',
    hashtags: ['#suaxe', '#suadienlanh', '#cuuho247', '#diennuoc'],
    avatarDefault: 'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'tiem-sua-xe-may',
        label: 'Tiệm sửa xe máy / Vá lốp',
        description: 'Bảo dưỡng xe, thay nhớt, vá vỏ ruột tại tiệm.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'va-xe-luu-dong',
        label: 'Vá xe lưu động / Cứu hộ 24/7',
        description: 'Cứu hộ tận nơi khi xe chết máy, thủng xăm dọc đường.',
        configModuleIds: ['delivery', 'booking_service'],
      },
      {
        slug: 'sua-dien-nuoc-tai-nha',
        label: 'Sửa điện nước tại nhà',
        description: 'Khắc phục sự cố chập điện, rò rỉ đường ống nước gia đình.',
        configModuleIds: ['delivery', 'booking_service'],
      },
      {
        slug: 'sua-dien-lanh-may-giat',
        label: 'Sửa điện lạnh / Máy giặt',
        description: 'Vệ sinh máy lạnh, sửa tủ lạnh, máy giặt tận nhà.',
        configModuleIds: ['delivery', 'booking_service'],
      },
    ],
  },
  {
    slug: 'lam-dep-cham-soc',
    name: 'Làm đẹp & Chăm sóc',
    description: 'Salon tóc, spa thư giãn, chăm sóc da, nail và làm đẹp cá nhân.',
    color: '#AD1457',
    iconName: 'Sparkles',
    hashtags: ['#cattoc', '#spa', '#nail', '#massage', '#lamdep'],
    avatarDefault: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'salon-toc-barber',
        label: 'Salon tóc / Barbershop',
        description: 'Cắt tóc nam nữ, gội đầu dưỡng sinh, uốn nhuộm thời trang.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'spa-massage',
        label: 'Spa / Massage trị liệu',
        description: 'Massage body, xông hơi, chăm sóc phục hồi sức khỏe.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'tiem-nail-mi',
        label: 'Tiệm Nail / Nối mi',
        description: 'Chăm sóc móng nghệ thuật, nối mi, uốn mi thẩm mỹ.',
        configModuleIds: ['booking_service', 'delivery'],
      },
    ],
  },
  {
    slug: 'du-lich-luu-tru',
    name: 'Du lịch & Lưu trú',
    description: 'Khách sạn, homestay, tour du lịch khám phá và trải nghiệm văn hóa địa phương.',
    color: '#00695C',
    iconName: 'Hotel',
    hashtags: ['#khachsan', '#homestay', '#tour', '#dulich'],
    avatarDefault: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'khach-san-nha-nghi',
        label: 'Khách sạn / Nhà nghỉ',
        description: 'Phòng lưu trú đầy đủ tiện nghi, sạch sẽ, an ninh.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'homestay-nghi-duong',
        label: 'Homestay / Villa',
        description: 'Không gian ấm cúng, trải nghiệm sinh hoạt cùng người bản địa.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'tour-huong-dan-vien',
        label: 'Tour du lịch / Hướng dẫn viên',
        description: 'Dẫn tour chợ nổi, miệt vườn, ẩm thực sông nước.',
        configModuleIds: ['booking_service'],
      },
    ],
  },
  {
    slug: 'y-te-suc-khoe',
    name: 'Y tế & Sức khỏe',
    description: 'Nhà thuốc tây, phòng khám chuyên khoa, dịch vụ y tế và chăm sóc sức khỏe.',
    color: '#C62828',
    iconName: 'HeartPulse',
    hashtags: ['#nhathuoc', '#phongkham', '#yte', '#suckhoe'],
    avatarDefault: 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'nha-thuoc-tay',
        label: 'Nhà thuốc tây',
        description: 'Bán thuốc theo đơn, thuốc thông thường, thực phẩm chức năng.',
        configModuleIds: ['delivery', 'booking_service'],
      },
      {
        slug: 'phong-kham-chuyen-khoa',
        label: 'Phòng khám chuyên khoa / Nha khoa',
        description: 'Khám chữa bệnh, tư vấn sức khỏe, khám nha khoa.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'y-te-tai-nha',
        label: 'Dịch vụ y tế tại nhà',
        description: 'Tiêm truyền, thay băng rửa vết thương, chăm sóc người cao tuổi tận nhà.',
        configModuleIds: ['delivery', 'booking_service'],
      },
    ],
  },
  {
    slug: 'giai-tri-the-thao',
    name: 'Giải trí & Thể thao',
    description: 'Sân bóng đá, rạp chiếu phim, bi-a, phòng gym và câu lạc bộ thể thao.',
    color: '#6A1B9A',
    iconName: 'Gamepad2',
    hashtags: ['#sanbong', '#bia', '#karaoke', '#gym', '#giaitri'],
    avatarDefault: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=256&q=80',
    coverDefault: 'https://images.unsplash.com/photo-1517649763962-0c623266ddc0?auto=format&fit=crop&w=1200&q=80',
    types: [
      {
        slug: 'san-bong-cau-long',
        label: 'Sân bóng đá / Cầu lông / Pickleball',
        description: 'Cho thuê sân bãi tập luyện và thi đấu thể thao theo giờ.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'cau-lac-bo-billiards',
        label: 'Câu lạc bộ Billiards (Bi-a)',
        description: 'Bàn bi-a lỗ, carom máy lạnh, phục vụ đồ uống.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'rap-phim-karaoke',
        label: 'Rạp phim / Phòng Karaoke',
        description: 'Phòng hát gia đình, giải trí âm thanh ánh sáng chất lượng cao.',
        configModuleIds: ['booking_service'],
      },
      {
        slug: 'phong-gym-yoga',
        label: 'Phòng Gym / Yoga / Bơi lội',
        description: 'Trung tâm thể hình, lớp yoga, hồ bơi rèn luyện sức khỏe.',
        configModuleIds: ['booking_service'],
      },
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
