export interface GeneralInfoInput {
  name: string
  phone: string
  website: string
  requireContact: boolean
}

export interface GeneralInfoValidationResult {
  nameError: string | null
  phoneError: string | null
  websiteError: string | null
  contactError: string | null
  summary: string | null
  valid: boolean
}

function isValidWebsite(raw: string): boolean {
  try {
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
    const parsed = new URL(withProtocol)
    return ['http:', 'https:'].includes(parsed.protocol) && parsed.hostname.includes('.')
  } catch {
    return false
  }
}

/** Validate general service registration info so Step 2 surfaces explicit field errors. */
export function validateGeneralInfo(input: GeneralInfoInput): GeneralInfoValidationResult {
  const trimmedName = input.name.trim()
  const trimmedPhone = input.phone.trim()
  const trimmedWebsite = input.website.trim()

  const nameError = !trimmedName
    ? 'Vui lòng nhập tên dịch vụ.'
    : trimmedName.length < 2
      ? 'Tên dịch vụ cần ít nhất 2 ký tự.'
      : trimmedName.length > 255
        ? 'Tên dịch vụ tối đa 255 ký tự.'
        : null

  const phoneDigits = trimmedPhone.replace(/\D/g, '')
  const phoneError =
    trimmedPhone &&
    (trimmedPhone.length > 20 ||
      !/^[0-9+\s().-]+$/.test(trimmedPhone) ||
      phoneDigits.length < 8 ||
      phoneDigits.length > 15)
      ? 'Số điện thoại không hợp lệ (cần 8–15 chữ số, tối đa 20 ký tự).'
      : null

  const websiteError =
    trimmedWebsite && (trimmedWebsite.length > 255 || !isValidWebsite(trimmedWebsite))
      ? 'Địa chỉ website không hợp lệ (ví dụ: https://example.com).'
      : null

  const contactError =
    input.requireContact && !trimmedPhone && !trimmedWebsite
      ? 'Vui lòng nhập số điện thoại hoặc website liên hệ.'
      : null

  const messages = [nameError, phoneError, websiteError, contactError].filter(
    (msg): msg is string => msg !== null,
  )
  return {
    nameError,
    phoneError,
    websiteError,
    contactError,
    summary: messages.length > 0 ? messages.join(' ') : null,
    valid: messages.length === 0,
  }
}
