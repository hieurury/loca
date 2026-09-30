/**
 * utils/html.test.ts - Test cho các hàm tiện ích chống XSS
 * Chạy: npx vitest run src/utils/html.test.ts
 */

import { describe, it, expect } from 'vitest'
import { escapeHtml, safeImageUrl } from './html'

describe('escapeHtml', () => {
  it('escape ky tu & < > " \'', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;')
    expect(escapeHtml('"><script>alert(1)</script>')).toBe('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(escapeHtml("'test'")).toBe('&#x27;test&#x27;')
    expect(escapeHtml('a & b')).toBe('a &amp; b')
  })

  it('khong lam hong ky tu Unicode tieng Viet', () => {
    expect(escapeHtml('Phở bò Sài Gòn')).toBe('Phở bò Sài Gòn')
    expect(escapeHtml('Đại học Cần Thơ')).toBe('Đại học Cần Thơ')
    expect(escapeHtml('Xích lô & Ba bánh')).toBe('Xích lô &amp; Ba bánh')
  })

  it('xu ly null, undefined, so', () => {
    expect(escapeHtml(null)).toBe('')
    expect(escapeHtml(undefined)).toBe('')
    expect(escapeHtml(123)).toBe('123')
    expect(escapeHtml(0)).toBe('0')
    expect(escapeHtml(false)).toBe('false')
  })

  it('xu ly chuoi rong', () => {
    expect(escapeHtml('')).toBe('')
  })

  it('escape payload XSS pho bien', () => {
    expect(escapeHtml('<script>alert("xss")</script>')).not.toContain('<script>')
    expect(escapeHtml('javascript:alert(1)')).toBe('javascript:alert(1)')
    expect(escapeHtml('onmouseover=alert(1)')).toBe('onmouseover=alert(1)')
  })
})

describe('safeImageUrl', () => {
  it('cho phep https URL', () => {
    expect(safeImageUrl('https://cdn.example.com/img.jpg')).toBe('https://cdn.example.com/img.jpg')
    expect(safeImageUrl('https://img.unsplash.com/photo?w=300')).toBe('https://img.unsplash.com/photo?w=300')
  })

  it('cho phep http URL (dev)', () => {
    expect(safeImageUrl('http://localhost:3000/uploads/abc.jpg')).toBe('http://localhost:3000/uploads/abc.jpg')
  })

  it('cho phep duong dan tuong doi', () => {
    expect(safeImageUrl('/uploads/abc.jpg')).toBe('/uploads/abc.jpg')
    expect(safeImageUrl('./assets/img.png')).toBe('./assets/img.png')
  })

  it('tu choi javascript: URI', () => {
    expect(safeImageUrl('javascript:alert(1)')).toBe('')
    expect(safeImageUrl('JAVASCRIPT:alert(1)')).toBe('')
    expect(safeImageUrl('javascript:void(0)')).toBe('')
  })

  it('tu choi data: URI', () => {
    expect(safeImageUrl('data:text/html,<script>alert(1)</script>')).toBe('')
    expect(safeImageUrl('data:image/png;base64,abc')).toBe('')
    expect(safeImageUrl('DATA:image/png;base64,abc')).toBe('')
  })

  it('tu choi vbscript: URI', () => {
    expect(safeImageUrl('vbscript:msgbox(1)')).toBe('')
  })

  it('tra fallback khi URL rong hoac null', () => {
    expect(safeImageUrl(null)).toBe('')
    expect(safeImageUrl(undefined)).toBe('')
    expect(safeImageUrl('')).toBe('')
    expect(safeImageUrl('   ')).toBe('')
  })

  it('tu choi URL khong hop le', () => {
    expect(safeImageUrl('not-a-url')).toBe('')
  })

  it('su dung fallback tuy chinh', () => {
    expect(safeImageUrl('javascript:alert(1)', '/defaults/placeholder.jpg')).toBe('/defaults/placeholder.jpg')
    expect(safeImageUrl(null, '/defaults/placeholder.jpg')).toBe('/defaults/placeholder.jpg')
  })
})
