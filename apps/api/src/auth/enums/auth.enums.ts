// role: ADMIN | USER
export enum UserRole {
  USER = 'USER',
  ADMIN = 'ADMIN',
}

// status: ACTIVE | LOCKED | PENDING_VERIFICATION | DEACTIVATED
export enum UserStatus {
  ACTIVE = 'ACTIVE',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  LOCKED = 'LOCKED',
  DEACTIVATED = 'DEACTIVATED',
}

// gender: MALE | FEMALE (theo sơ đồ lớp USER_PROFILE)
export enum UserGender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
}

export enum VerificationType {
  EMAIL_VERIFY = 'EMAIL_VERIFY',
  PHONE_OTP = 'PHONE_OTP',
  PASSWORD_RESET = 'PASSWORD_RESET',
}
