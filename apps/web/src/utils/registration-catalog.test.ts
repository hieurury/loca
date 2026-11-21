import { describe, expect, it } from 'vitest'
import { allowedModuleDefinitions, buildRegistrationCatalog, profileKindFor, type CatalogCategory } from './registration-catalog'
import { getCategoryConfig } from '../constants/categories'

const category = (slug: string, overrides: Partial<CatalogCategory> = {}): CatalogCategory => ({
  id: `${slug}-id`, slug, name: 'Tên do API cung cấp', isActive: true,
  types: [{ id: 'type-id', slug: 'new-type', name: 'Loại mới' }], ...overrides,
})

describe('API-owned registration taxonomy', () => {
  it('registers unknown categories and types without copying static taxonomy or granting modules', () => {
    const [result] = buildRegistrationCatalog([category('new-category')])
    expect(result).toMatchObject({ id: 'new-category-id', name: 'Tên do API cung cấp', iconName: 'Store', profileKind: 'generic' })
    expect(result?.types).toEqual([expect.objectContaining({ id: 'type-id', slug: 'new-type', label: 'Loại mới', configModuleIds: [] })])
  })

  it('never invents static types or retains inactive API taxonomy', () => {
    expect(buildRegistrationCatalog([category('an-uong', { types: [] })])[0]?.types).toEqual([])
    expect(buildRegistrationCatalog([category('disabled', { isActive: false })])).toEqual([])
    expect(buildRegistrationCatalog([category('new', { types: [{ slug: 'off', name: 'Off', isActive: false }] })])[0]?.types).toEqual([])
  })

  it('retains approved broad choices and adds new backend types; editing preserves legacy types', () => {
    const food = category('an-uong', { types: ['quan-com', 'tiem-bun-pho', 'mon-moi'].map(slug => ({ slug, name: slug })) })
    expect(buildRegistrationCatalog([food])[0]?.types.map(type => type.slug)).toEqual(['quan-com', 'mon-moi'])
    expect(buildRegistrationCatalog([food], true)[0]?.types.map(type => type.slug)).toEqual(['quan-com', 'tiem-bun-pho', 'mon-moi'])
  })

  it('hides legacy transport only for new registration once both replacement categories exist', () => {
    const categories = ['di-chuyen-van-tai', 'di-chuyen', 'van-tai'].map(slug => category(slug))
    expect(buildRegistrationCatalog(categories).map(item => item.slug)).toEqual(['di-chuyen', 'van-tai'])
    expect(buildRegistrationCatalog(categories, true)).toHaveLength(3)
    expect(buildRegistrationCatalog(categories.slice(0, 2))).toHaveLength(2)
  })

  it('uses module eligibility from API and does not default-enable any capability', () => {
    const modules = [
      { code: 'ride_hailing', name: 'Tên module API', isEnabled: true },
      { code: 'disabled', isEnabled: false }, { code: 'inactive', isActive: false },
      { code: 'new-module', name: 'Module mới' },
    ]
    expect(allowedModuleDefinitions({ modules })).toEqual([
      expect.objectContaining({ id: 'ride_hailing', label: 'Tên module API', defaultEnabled: false }),
      expect.objectContaining({ id: 'new-module', defaultEnabled: false }),
    ])
    const [result] = buildRegistrationCatalog([category('an-uong', { types: [{ slug: 'quan-com', name: 'Cơm', modules: [] }] })])
    expect(result?.types[0]?.configModuleIds).toEqual([])
  })

  it('uses explicit profile metadata before legacy category aliases, including per-type overrides', () => {
    expect(profileKindFor({ slug: 'new', profileKind: 'food' })).toBe('food')
    expect(profileKindFor({ slug: 'an-uong', profileKind: 'generic' })).toBe('generic')
    expect(profileKindFor({ slug: 'an-uong' }, { profileKind: 'transport' })).toBe('transport')
    expect(profileKindFor({ slug: 'di-chuyen-van-tai' })).toBe('generic')
    expect(profileKindFor({ slug: 'unseen' })).toBe('generic')
  })

  it('does not style unknown categories as food', () => {
    expect(getCategoryConfig('new-category')).toMatchObject({ slug: 'new-category', name: 'Dịch vụ', iconName: 'Store' })
    expect(getCategoryConfig('an-uong').name).toBe('Ăn uống')
  })
})
