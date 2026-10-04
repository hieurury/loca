// status: AVAILABLE | BUSY | PAUSED | OFFLINE
export enum ServicePresenceStatus {
  AVAILABLE = 'AVAILABLE',
  BUSY = 'BUSY',
  PAUSED = 'PAUSED',
  OFFLINE = 'OFFLINE',
}

// Giữ alias cũ để tránh phá vỡ code hiện tại
export { ServicePresenceStatus as OperatingStatus };

// approval_status: PENDING | APPROVED | REJECTED | SUSPENDED
export enum ApprovalStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED',
}

export enum LocationType {
  FIXED = 'FIXED',
  MOBILE = 'MOBILE',
}

// status: PENDING | APPROVED | REJECTED | CANCELLED
export enum RevisionStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

// action: APPROVED | REJECTED | SUSPENDED | UNSUSPENDED (theo sơ đồ SERVICE_MODERATION_EVENT)
export enum ModerationAction {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  SUSPENDED = 'SUSPENDED',
  UNSUSPENDED = 'UNSUSPENDED',
}
