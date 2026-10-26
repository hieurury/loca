/**
 * Enums cho phân hệ Yêu cầu dịch vụ & Đặt phương tiện (Service Request - Ride Hailing)
 */

export enum CustomerDemandStatus {
  OPEN = 'OPEN',
  MATCHED = 'MATCHED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum ServiceRequestDirection {
  CUSTOMER_TO_PROVIDER = 'CUSTOMER_TO_PROVIDER',
  PROVIDER_TO_CUSTOMER = 'PROVIDER_TO_CUSTOMER',
}

export enum ServiceRequestStatus {
  PENDING_ACCEPTANCE = 'PENDING_ACCEPTANCE',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
}

export enum TripSessionStatus {
  ON_THE_WAY = 'ON_THE_WAY',
  DRIVER_ARRIVED = 'DRIVER_ARRIVED',
  CUSTOMER_CONFIRMED = 'CUSTOMER_CONFIRMED',
  BOTH_CONFIRMED = 'BOTH_CONFIRMED',
  CANCELLED = 'CANCELLED',
}

export enum UserPenaltyType {
  WARNING = 'WARNING',
  LOCK_REQUEST_15M = 'LOCK_REQUEST_15M',
  LOCK_REQUEST_1H = 'LOCK_REQUEST_1H',
  LOCK_REQUEST_24H = 'LOCK_REQUEST_24H',
}
