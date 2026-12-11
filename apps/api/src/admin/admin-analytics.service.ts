import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
export const ANALYTICS_SCOPES = [
  'overview',
  'services',
  'users',
  'tourism',
  'catalog',
  'requests',
  'feedback',
  'audit',
] as const;
export type AnalyticsScope = (typeof ANALYTICS_SCOPES)[number];
interface Dimension {
  key: string;
  label: string;
  expression: string;
  name?: string;
  optionsQuery?: string;
  predicate?: string;
}
export interface AnalyticsFilters {
  source?: string;
  state?: string;
  dimension?: string;
  value?: string;
  from?: string;
  to?: string;
  period?: string;
  criteria?: string;
}
interface Source {
  dimensions?: Dimension[];
  key: string;
  label: string;
  table: string;
  relations?: string[];
  group: string;
  filter?: string;
  date?: string | false;
  labels?: Record<string, string>;
  path: string;
}
const sources: Source[] = [
  {
    key: 'services',
    dimensions: [
      {
        key: 'category',
        label: 'Danh mục',
        expression:
          '(SELECT category_id::text FROM public.service_types st WHERE st.id=service_type_id)',
        name: '(SELECT c.name FROM public.service_categories c JOIN public.service_types st ON st.category_id=c.id WHERE st.id=service_type_id)',
      },
      {
        key: 'type',
        label: 'Loại hình',
        expression: 'service_type_id::text',
        name: '(SELECT name FROM public.service_types st WHERE st.id=service_type_id)',
      },
    ],
    label: 'Dịch vụ',
    table: 'public.services',
    group: 'approval_status',
    filter: 'deleted_at IS NULL',
    path: '/services',
    labels: {
      PENDING: 'Chờ duyệt',
      APPROVED: 'Đã duyệt',
      REJECTED: 'Từ chối',
      SUSPENDED: 'Đình chỉ',
    },
  },
  {
    key: 'profiles',
    label: 'Hồ sơ chỉnh sửa chờ duyệt',
    table: 'public.service_profiles',
    group: 'status',
    filter:
      "status='PENDING' AND EXISTS (SELECT 1 FROM public.services s WHERE s.id=service_id AND s.deleted_at IS NULL AND s.approval_status<>'PENDING')",
    path: '/services?review=pending',
  },
  {
    key: 'users',
    dimensions: [
      {
        key: 'role',
        label: 'Vai trò',
        expression: 'role::text',
        name: "CASE role::text WHEN 'ADMIN' THEN 'Quản trị viên' ELSE 'Người dùng' END",
      },
    ],
    label: 'Tài khoản',
    table: 'public.users',
    group: 'status',
    filter: 'deleted_at IS NULL',
    path: '/users',
    labels: {
      ACTIVE: 'Hoạt động',
      LOCKED: 'Bị khóa',
      PENDING_VERIFICATION: 'Chờ xác thực',
      DEACTIVATED: 'Vô hiệu hóa',
    },
  },
  {
    key: 'tourism',
    dimensions: [
      {
        key: 'operation',
        label: 'Hoạt động',
        expression:
          '(SELECT operation_status FROM public.tourism_place_profiles p WHERE p.place_id=public.tourism_places.id)',
        name: "CASE (SELECT operation_status FROM public.tourism_place_profiles p WHERE p.place_id=public.tourism_places.id) WHEN 'OPEN' THEN 'Đang mở cửa' WHEN 'TEMPORARILY_CLOSED' THEN 'Tạm đóng cửa' WHEN 'CLOSED' THEN 'Đã đóng cửa' ELSE 'Chưa rõ' END",
      },
      {
        key: 'category',
        label: 'Phân loại',
        expression: 'id::text',
        optionsQuery:
          'SELECT DISTINCT c.id::text AS key,c.name AS label FROM public.tourism_categories c JOIN public.tourism_place_categories pc ON pc.category_id=c.id ORDER BY 2',
        predicate:
          'EXISTS (SELECT 1 FROM public.tourism_place_categories pc WHERE pc.place_id=public.tourism_places.id AND pc.category_id::text=?)',
      },
    ],
    label: 'Địa điểm du lịch',
    table: 'public.tourism_places',
    group: 'publication_status',
    path: '/tourism',
    labels: { DRAFT: 'Bản nháp', PUBLISHED: 'Công khai', HIDDEN: 'Đã ẩn' },
  },
  {
    key: 'categories',
    label: 'Danh mục dịch vụ',
    table: 'public.service_categories',
    group: "CASE WHEN is_active THEN 'ACTIVE' ELSE 'INACTIVE' END",
    path: '/catalog',
    labels: { ACTIVE: 'Đang dùng', INACTIVE: 'Ngừng dùng' },
  },
  {
    key: 'types',
    dimensions: [
      {
        key: 'category',
        label: 'Danh mục',
        expression: 'category_id::text',
        name: '(SELECT name FROM public.service_categories c WHERE c.id=category_id)',
      },
    ],
    date: false,
    label: 'Loại hình dịch vụ',
    table: 'public.service_types',
    group: "CASE WHEN is_active THEN 'ACTIVE' ELSE 'INACTIVE' END",
    path: '/catalog',
    labels: { ACTIVE: 'Đang dùng', INACTIVE: 'Ngừng dùng' },
  },
  {
    key: 'modules',
    date: false,
    label: 'Chức năng dịch vụ',
    table: 'public.config_modules',
    group: "CASE WHEN is_active THEN 'ACTIVE' ELSE 'INACTIVE' END",
    path: '/catalog',
    labels: { ACTIVE: 'Đang dùng', INACTIVE: 'Ngừng dùng' },
  },
  {
    key: 'requests',
    label: 'Yêu cầu kết nối',
    table: 'booking.requests',
    group: "data->>'status'",
    date: "to_timestamp((data->>'createdAt')::double precision/1000)",
    path: '/booking',
  },
  {
    key: 'connections',
    dimensions: [
      {
        key: 'kind',
        label: 'Hình thức',
        expression: 'kind',
        name: "CASE kind WHEN 'PREORDER' THEN 'Đặt trước' ELSE 'Lấy–giao hộ' END",
      },
    ],
    label: 'Đặt trước và lấy–giao hộ',
    table: 'connection_workflows.sessions',
    group: 'status',
    path: '/booking',
  },
  {
    key: 'reports',
    label: 'Báo cáo yêu cầu kết nối',
    table: 'feedback.reports',
    group: 'status',
    path: '/feedback',
  },
  {
    key: 'localReports',
    label: 'Báo cáo đặt trước/lấy hộ',
    table: 'connection_workflows.reports',
    group: 'status',
    path: '/connection-reports',
  },
  {
    key: 'serviceRequests',
    label: 'Yêu cầu dịch vụ',
    relations: ['booking.requests', 'connection_workflows.sessions'],
    // Offers and accepted bookings belong to their original request. Each
    // workflow creates its own root record and does not mirror it in the other.
    table: `(
      SELECT data->>'status' AS status,
        to_timestamp((data->>'createdAt')::double precision/1000) AS created_at,
        CASE WHEN data ? 'categoryId' THEN 'PUBLIC_CATEGORY' ELSE 'RIDE' END AS kind
      FROM booking.requests
      UNION ALL
      SELECT CASE
        WHEN kind='PREORDER' AND data->'details'->>'receivedAt' IS NOT NULL THEN 'COMPLETED'
        WHEN status='CANCELLED' AND data->>'expiredAt' IS NOT NULL THEN 'EXPIRED'
        WHEN status='PENDING' AND provider_id IS NULL THEN 'PENDING_OFFERS'
        WHEN status='PENDING' THEN 'PENDING_ACCEPTANCE'
        ELSE status END, created_at, kind
      FROM connection_workflows.sessions
    ) AS service_requests`,
    group: 'status',
    dimensions: [{
      key: 'kind',
      label: 'Loại yêu cầu',
      expression: 'kind',
      name: "CASE kind WHEN 'PUBLIC_CATEGORY' THEN 'Công khai theo danh mục' WHEN 'RIDE' THEN 'Đặt xe' WHEN 'PREORDER' THEN 'Đặt món' ELSE 'Lấy–giao hộ' END",
    }],
    path: '',
  },
  {
    key: 'serviceReports',
    label: 'Báo cáo dịch vụ',
    relations: ['feedback.reports', 'connection_workflows.reports'],
    table: `(
      SELECT status, created_at, 'REQUEST'::text AS kind FROM feedback.reports
      UNION ALL
      SELECT r.status, r.created_at, s.kind FROM connection_workflows.reports r
      JOIN connection_workflows.sessions s ON s.id=r.session_id
    ) AS service_reports`,
    group: 'status',
    dimensions: [{
      key: 'kind',
      label: 'Loại phiên',
      expression: 'kind',
      name: "CASE kind WHEN 'REQUEST' THEN 'Kết nối dịch vụ' WHEN 'PREORDER' THEN 'Đặt món' ELSE 'Lấy–giao hộ' END",
    }],
    path: '/feedback',
  },
  {
    key: 'tourismReports',
    label: 'Báo cáo địa điểm',
    table: 'public.tourism_place_reports',
    group: 'status',
    path: '/tourism',
  },
  {
    key: 'reviews',
    dimensions: [
      { key: 'rating', label: 'Số sao', expression: 'rating::text' },
      {
        key: 'source',
        label: 'Nguồn',
        expression: 'source_kind',
        name: "CASE source_kind WHEN 'REQUEST' THEN 'Yêu cầu dịch vụ' WHEN 'CONNECTION' THEN 'Đặt trước / Giao hàng' WHEN 'SERVICE' THEN 'Đánh giá trực tiếp' ELSE source_kind END",
      },
    ],
    label: 'Đánh giá',
    table: 'feedback.reviews',
    group: "CASE WHEN hidden THEN 'HIDDEN' ELSE 'VISIBLE' END",
    path: '/feedback',
    labels: { HIDDEN: 'Đã ẩn', VISIBLE: 'Hiển thị' },
  },
  {
    key: 'audit',
    dimensions: [
      {
        key: 'target',
        label: 'Đối tượng',
        expression: 'target_type',
        name: "CASE target_type WHEN 'services' THEN 'Dịch vụ' WHEN 'service_profiles' THEN 'Hồ sơ dịch vụ' WHEN 'users' THEN 'Tài khoản' WHEN 'service_categories' THEN 'Danh mục' WHEN 'service_types' THEN 'Loại hình' WHEN 'config_modules' THEN 'Module hệ thống' WHEN 'simulation' THEN 'Giả lập' WHEN 'feedback_reports' THEN 'Báo cáo yêu cầu' WHEN 'connection_reports' THEN 'Báo cáo kết nối' WHEN 'reviews' THEN 'Đánh giá' ELSE target_type END",
      },
    ],
    label: 'Thao tác quản trị',
    table: 'public.admin_audit_logs',
    group: 'action',
    path: '/audit',
    labels: {
      approve_service: 'Duyệt dịch vụ',
      reject_service: 'Từ chối dịch vụ',
      approve_service_revision: 'Duyệt bản sửa dịch vụ',
      reject_service_revision: 'Từ chối bản sửa dịch vụ',
      suspend_service: 'Đình chỉ dịch vụ',
      unsuspend_service: 'Gỡ đình chỉ dịch vụ',
      delete_service: 'Xóa dịch vụ',
      lock_user: 'Khóa tài khoản',
      unlock_user: 'Mở khóa tài khoản',
      delete_user: 'Xóa tài khoản',
      update_user_role: 'Đổi vai trò tài khoản',
      decide_feedback_report: 'Xử lý báo cáo yêu cầu',
      review_feedback_appeal: 'Xét kháng cáo yêu cầu',
      decide_connection_report: 'Xử lý báo cáo kết nối',
      review_connection_appeal: 'Xét kháng cáo kết nối',
      hide_review: 'Ẩn đánh giá',
      unhide_review: 'Hiện đánh giá',
      simulation_start: 'Bắt đầu giả lập',
      simulation_stop: 'Dừng giả lập',
      simulation_position: 'Cập nhật vị trí giả lập',
      simulation_service_status: 'Đổi trạng thái giả lập',
    },
  },
];
const selected: Record<AnalyticsScope, string[]> = {
  overview: [
    'services',
    'users',
    'tourism',
    'serviceRequests',
    'serviceReports',
    'tourismReports',
  ],
  services: ['services', 'profiles'],
  users: ['users'],
  tourism: ['tourism', 'tourismReports'],
  catalog: ['categories', 'types', 'modules'],
  requests: ['requests', 'connections'],
  feedback: ['reports', 'localReports', 'reviews', 'tourismReports'],
  audit: ['audit'],
};
const stateLabels: Record<string, string> = {
  OPEN: 'Chờ xử lý',
  APPEALED: 'Kháng cáo',
  DECIDED: 'Đã quyết định',
  CLOSED: 'Đã đóng',
  PENDING: 'Chờ xử lý',
  IN_REVIEW: 'Đang xác minh',
  RESOLVED: 'Đã xử lý',
  DISMISSED: 'Không tiếp tục xử lý',
  PENDING_ACCEPTANCE: 'Chờ phản hồi',
  PENDING_OFFERS: 'Tìm đề nghị',
  ACCEPTED: 'Đã tiếp nhận',
  READY: 'Sẵn sàng',
  NEEDS_RESOLUTION: 'Cần xử lý',
  PICKED_UP: 'Đã lấy',
  DELIVERED: 'Đã báo giao',
  COMPLETED: 'Hoàn tất kết nối',
  CANCELLED: 'Đã hủy',
  REJECTED: 'Từ chối',
  EXPIRED: 'Hết hạn',
};
@Injectable()
export class AdminAnalyticsService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  async get(
    scopeInput: unknown = 'overview',
    daysInput: unknown = 30,
    filters: AnalyticsFilters = {},
  ) {
    if (
      typeof scopeInput !== 'string' ||
      !ANALYTICS_SCOPES.includes(scopeInput as AnalyticsScope)
    )
      throw new BadRequestException('Phạm vi thống kê không hợp lệ');
    if (!['7', '30', '90'].includes(String(daysInput)))
      throw new BadRequestException('Chọn 7, 30 hoặc 90 ngày');
    const scope = scopeInput as AnalyticsScope;
    if (
      Object.entries(filters).some(
        ([k, v]) =>
          typeof v !== 'string' || v.length > (k === 'criteria' ? 2000 : 150),
      )
    )
      throw new BadRequestException('Bộ lọc không hợp lệ');
    if (filters.source && !selected[scope].includes(filters.source))
      throw new BadRequestException('Nguồn không thuộc phạm vi');
    if (filters.period && !['all', 'created'].includes(filters.period))
      throw new BadRequestException('Phạm vi thời gian không hợp lệ');
    if ((filters.from && !filters.to) || (!filters.from && filters.to))
      throw new BadRequestException('Cần chọn cả ngày đầu và cuối');
    for (const date of [filters.from, filters.to].filter(Boolean) as string[]) {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        throw new BadRequestException('Ngày không hợp lệ');
    }
    const range =
      filters.from && filters.to
        ? Math.round(
            (Date.parse(filters.to) - Date.parse(filters.from)) / 86400000,
          ) + 1
        : Number(daysInput);
    if (range < 1 || range > 366)
      throw new BadRequestException('Khoảng ngày phải từ 1 đến 366 ngày');
    const days = range;
    const focus = sources.find((s) => s.key === filters.source);
    let criteria: Record<string, string> = {};
    if (filters.criteria) {
      try {
        criteria = JSON.parse(filters.criteria);
      } catch {
        throw new BadRequestException('Tiêu chí không hợp lệ');
      }
      if (
        !criteria ||
        Array.isArray(criteria) ||
        typeof criteria !== 'object' ||
        Object.entries(criteria).some(
          ([k, v]) =>
            !focus?.dimensions?.some((d) => d.key === k) ||
            typeof v !== 'string' ||
            v.length > 150,
        )
      )
        throw new BadRequestException('Tiêu chí không hợp lệ');
    }
    if (filters.period === 'created' && focus?.date === false)
      throw new BadRequestException('Nguồn này chưa lưu thời điểm tạo');
    if (
      filters.dimension &&
      !focus?.dimensions?.some((d) => d.key === filters.dimension)
    )
      throw new BadRequestException('Tiêu chí không hợp lệ');
    if (
      (filters.state || filters.value || filters.period === 'created') &&
      !focus
    )
      throw new BadRequestException('Cần chọn nguồn thống kê');
    return this.db.transaction('REPEATABLE READ', async (m) => {
      await m.query('SET TRANSACTION READ ONLY');
      await m.query("SET LOCAL statement_timeout='10s'");
      const [clock] = await m.query(
        "SELECT clock_timestamp() AS now, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS today",
      );
      const cards = [];
      for (const source of sources.filter((s) =>
        selected[scope].includes(s.key),
      ))
        cards.push(
          await this.read(
            m,
            source,
            days,
            filters.to ?? clock.today,
            source.key === filters.source ? filters : {},
          ),
        );
      return {
        scope,
        days,
        timeZone: 'Asia/Ho_Chi_Minh',
        generatedAt: new Date(clock.now).toISOString(),
        through: filters.to ?? clock.today,
        cards,
      };
    });
  }
  private async read(
    m: EntityManager,
    s: Source,
    days: number,
    today: string,
    filters: AnalyticsFilters,
  ) {
    const [schema] = await m.query(
      'SELECT bool_and(to_regclass(relation) IS NOT NULL) AS ready FROM unnest($1::text[]) AS sources(relation)',
      [s.relations ?? [s.table]],
    );
    const base = { key: s.key, label: s.label, path: s.path };
    if (!schema?.ready)
      return {
        ...base,
        available: false,
        total: null,
        distribution: [],
        daily: [],
      };
    const baseWhere = s.filter ? `WHERE ${s.filter}` : '';
    const states = await m.query(
      `SELECT ${s.group} AS key,count(*)::int AS count FROM ${s.table} ${baseWhere} GROUP BY 1 ORDER BY count DESC,key`,
    );
    const dimensions = [];
    for (const d of s.dimensions ?? []) {
      const options = await m.query(
        d.optionsQuery ??
          `SELECT ${d.expression} AS key,${d.name ?? d.expression} AS label FROM ${s.table} ${baseWhere} GROUP BY 1,2 ORDER BY 2`,
      );
      dimensions.push({
        key: d.key,
        label: d.label,
        options: options.filter((r: any) => r.key !== null),
      });
    }
    const parameters: unknown[] = [],
      conditions = s.filter ? [s.filter] : [];
    const bind = (v: unknown) => {
      parameters.push(v);
      return '$' + parameters.length;
    };
    if (filters.state)
      conditions.push(
        `COALESCE((${s.group})::text,'UNKNOWN')=${bind(filters.state)}`,
      );
    const dimension = s.dimensions?.find((d) => d.key === filters.dimension);
    if (dimension && filters.value)
      conditions.push(
        dimension.predicate?.replace('?', bind(filters.value)) ??
          `(${dimension.expression})=${bind(filters.value)}`,
      );
    const criteria: Record<string, string> = filters.criteria
      ? JSON.parse(filters.criteria)
      : {};
    for (const [key, value] of Object.entries(criteria)) {
      const d = s.dimensions?.find((d) => d.key === key);
      if (d && value) {
        const parameter = bind(value);
        conditions.push(
          d.predicate?.replace('?', parameter) ??
            `(${d.expression})=${parameter}`,
        );
      }
    }
    const date = s.date ?? 'created_at';
    if (filters.period === 'created' && s.date !== false) {
      conditions.push(
        `${date} >= ((${bind(today)}::date-(${bind(days)}::int-1))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
      );
      conditions.push(
        `${date} < ((${bind(today)}::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
      );
    }
    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
    // Identifiers are fixed registry expressions; all filter values are bound parameters.
    const distribution = await m.query(
      `SELECT ${s.group} AS key,count(*)::int AS count FROM ${s.table} ${where} GROUP BY 1 ORDER BY count DESC,key`,
      parameters,
    );
    const timelineParams = [...parameters, today, days],
      end = '$' + (parameters.length + 1),
      length = '$' + (parameters.length + 2);
    const daily =
      s.date === false
        ? []
        : await m.query(
            `WITH days AS (SELECT generate_series(${end}::date-(${length}::int-1),${end}::date,interval '1 day')::date AS day), counts AS (
    SELECT (${date} AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,count(*)::int AS count FROM ${s.table}
    ${where ? where + ' AND' : 'WHERE'} ${date} >= ((${end}::date-(${length}::int-1))::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
      AND ${date} < ((${end}::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') GROUP BY 1)
    SELECT days.day::text AS date,COALESCE(counts.count,0)::int AS count FROM days LEFT JOIN counts USING(day) ORDER BY day`,
            timelineParams,
          );
    return {
      ...base,
      available: true,
      states: states.map((r: any) => ({
        key: r.key ?? 'UNKNOWN',
        label:
          s.labels?.[r.key] ?? stateLabels[r.key] ?? r.key ?? 'Chưa xác định',
      })),
      dimensions,
      hasTimeline: s.date !== false,
      total: distribution.reduce((n: number, r: any) => n + Number(r.count), 0),
      distribution: distribution.map((r: any) => ({
        key: r.key ?? 'UNKNOWN',
        label:
          s.labels?.[r.key] ?? stateLabels[r.key] ?? r.key ?? 'Chưa xác định',
        count: Number(r.count),
      })),
      daily,
    };
  }
}
