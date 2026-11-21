import { fail } from '../connections/connection.domain.js';

const reasons = {
  PRICE_MISMATCH: 'Giá khác niêm yết hoặc thỏa thuận',
  FOOD_NOT_PREPARED: 'Không làm món đã đặt',
  FOOD_NOT_COLLECTED: 'Đặt món nhưng không đến lấy',
  DELIVERY_NOT_PERFORMED: 'Không giao hàng theo thỏa thuận',
  DELIVERY_REFUSED: 'Không nhận hàng theo thỏa thuận',
  TRAFFIC_VIOLATION: 'Vi phạm quy định an toàn giao thông',
  LATE: 'Thực hiện trễ thời gian đã hẹn',
  SERVICE_QUALITY: 'Chất lượng dịch vụ',
  NO_SHOW: 'Không có mặt theo hẹn',
  MISLEADING_INFORMATION: 'Thông tin sai lệch',
  INAPPROPRIATE_BEHAVIOR: 'Hành xử không phù hợp',
  SAFETY: 'Vấn đề an toàn',
  OTHER: 'Khác',
} as const;

export function reportOptions(category: string | null, customer: boolean, target: string) {
  const codes: (keyof typeof reasons)[] = [];
  if (customer && target === 'SERVICE') {
    codes.push('PRICE_MISMATCH', 'LATE', 'SERVICE_QUALITY');
    if (category === 'an-uong') codes.push('FOOD_NOT_PREPARED');
    if (category === 'van-tai') codes.push('DELIVERY_NOT_PERFORMED');
  }
  if (!customer && category === 'an-uong') codes.push('FOOD_NOT_COLLECTED');
  if (!customer && (category === 'van-tai')) codes.push('DELIVERY_REFUSED');
  if (category === 'di-chuyen' || category === 'di-chuyen-van-tai') codes.push('TRAFFIC_VIOLATION');
  codes.push('NO_SHOW', 'MISLEADING_INFORMATION', 'INAPPROPRIATE_BEHAVIOR', 'SAFETY', 'OTHER');
  return codes.map(code => ({ code, label: reasons[code] }));
}

export function reportSelection(category: string | null, customer: boolean, target: unknown, reason: unknown) {
  const expectedTarget = customer ? 'SERVICE' : 'ACCOUNT';
  if (target !== expectedTarget)
    return fail('INVALID', 'Đối tượng báo cáo không hợp lệ');
  const option = reportOptions(category, customer, expectedTarget).find(item => item.code === reason);
  if (!option) return fail('INVALID', 'Lý do báo cáo không phù hợp với đối tượng');
  return { target: expectedTarget, reason: option.code, reasonLabel: option.label };
}

export function completedConnection(session: { status: string; kind: string; details: Record<string, unknown> }) {
  return session.status === 'COMPLETED' ||
    (session.kind === 'PREORDER' && session.status === 'READY' && typeof session.details?.receivedAt === 'string' && !!session.details.receivedAt);
}
