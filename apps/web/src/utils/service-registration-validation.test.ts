import { describe, it, expect } from 'vitest'
import { validateGeneralInfo } from './service-registration-validation'

describe('validateGeneralInfo', () => {
  it('flags empty service name while preserving optional contact validity when phone is present', () => {
    const result = validateGeneralInfo({
      name: '   ',
      phone: '0901234567',
      website: '',
      requireContact: true,
    })
    expect(result.valid).toBe(false)
    expect(result.nameError).toBe('Vui lòng nhập tên dịch vụ.')
    expect(result.contactError).toBeNull()
    expect(result.summary).toContain('tên dịch vụ')
  })

  it('flags single-character service name as too short', () => {
    const result = validateGeneralInfo({
      name: 'A',
      phone: '0901234567',
      website: '',
      requireContact: false,
    })
    expect(result.valid).toBe(false)
    expect(result.nameError).toBe('Tên dịch vụ cần ít nhất 2 ký tự.')
    expect(result.contactError).toBeNull()
  })

  it('requires phone or website when requireContact is true', () => {
    const missingBoth = validateGeneralInfo({
      name: 'Quán Ăn Hợp Lệ',
      phone: ' ',
      website: '',
      requireContact: true,
    })
    expect(missingBoth.valid).toBe(false)
    expect(missingBoth.nameError).toBeNull()
    expect(missingBoth.contactError).toBe('Vui lòng nhập số điện thoại hoặc website liên hệ.')

    const withWebsite = validateGeneralInfo({
      name: 'Quán Ăn Hợp Lệ',
      phone: '',
      website: 'https://example.com',
      requireContact: true,
    })
    expect(withWebsite.valid).toBe(true)
    expect(withWebsite.summary).toBeNull()
  })

  it('allows missing phone and website when requireContact is false', () => {
    const result = validateGeneralInfo({
      name: 'Dịch vụ Chung',
      phone: '',
      website: '',
      requireContact: false,
    })
    expect(result.valid).toBe(true)
    expect(result.nameError).toBeNull()
    expect(result.phoneError).toBeNull()
    expect(result.websiteError).toBeNull()
    expect(result.contactError).toBeNull()
    expect(result.summary).toBeNull()
  })

  it('flags invalid phone and website formats explicitly', () => {
    const result = validateGeneralInfo({
      name: 'Dịch vụ Cứu hộ',
      phone: 'abc123',
      website: 'khong phai url',
      requireContact: true,
    })
    expect(result.valid).toBe(false)
    expect(result.phoneError).toContain('Số điện thoại không hợp lệ')
    expect(result.websiteError).toContain('Địa chỉ website không hợp lệ')
    expect(result.contactError).toBeNull()
  })
})
