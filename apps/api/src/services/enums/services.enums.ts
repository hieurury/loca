// status: AVAILABLE | BUSY | PAUSED | OFFLINE
export enum ServicePresenceStatus {
  AVAILABLE = 'AVAILABLE',
  BUSY = 'BUSY',
  PAUSED = 'PAUSED',
  OFFLINE = 'OFFLINE',
}

// Giữ alias cũ để tránh phá vỡ code hiện tại
export { ServicePresenceStatus as OperatingStatus };

/**
 * Trạng thái một phiên bản hồ sơ dịch vụ (SERVICE_PROFILE).
 * PENDING   — Đang chờ xét duyệt bởi ADMIN
 * APPROVED  — Được chấp thuận
 * REJECTED  — Bị từ chối
 * CANCELLED — Hủy bởi người dùng
 *
 * SUSPENDED — [Deprecated - backward compat] Dịch vụ bị đình chỉ.
 *             Theo kiến trúc mới, trạng thái đình chỉ được xác định bằng
 *             services.suspended_until / services.suspended_at, không phải approval_status.
 *             Giữ lại để không phá vỡ services.service.ts trong giai đoạn migration.
 */
export enum ServiceProfileStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
  /** @deprecated Xác định bằng services.suspended_until thay thế trong kiến trúc mới */
  SUSPENDED = 'SUSPENDED',
}


// Giữ alias RevisionStatus để tránh phá vỡ code cũ đang dùng nó
export { ServiceProfileStatus as RevisionStatus };

// Giữ alias ApprovalStatus để tránh phá vỡ code cũ
export { ServiceProfileStatus as ApprovalStatus };

/**
 * Hành động kiểm duyệt dịch vụ (SERVICE_MODERATION_EVENT).
 * Chỉ gồm các sự kiện đình chỉ/gỡ đình chỉ do Admin thực hiện khi dịch vụ
 * có dấu hiệu vi phạm — tách biệt hoàn toàn với luồng xét duyệt hồ sơ.
 * SUSPENDED   — Đình chỉ dịch vụ
 * UNSUSPENDED — Gỡ đình chỉ dịch vụ
 */
export enum ModerationAction {
  SUSPENDED = 'SUSPENDED',
  UNSUSPENDED = 'UNSUSPENDED',
}
