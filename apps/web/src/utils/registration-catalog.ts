import {
  CONFIG_MODULE_MAP,
  SERVICE_CATALOG,
  type ConfigModule,
  type ProfileKind,
  type ProfileMetadata,
  type ServiceCategory,
  type ServiceType,
} from '../constants/service-catalog'
import { foodRegistrationTypes } from './food-registration-types'


export interface CatalogModule {
  id?: string
  code: string
  name?: string
  description?: string | null
  isEnabled?: boolean
  isActive?: boolean
}
export interface CatalogType extends ProfileMetadata {
  id?: string
  slug: string
  name: string
  description?: string | null
  isActive?: boolean
  modules?: CatalogModule[]
}
export interface CatalogCategory extends ProfileMetadata {
  id: string
  slug: string
  name: string
  description?: string | null
  isActive?: boolean
  types?: CatalogType[]
}

/** Compatibility only for servers predating profile metadata. */
export function profileKindFor(category: Pick<CatalogCategory, 'slug'> & ProfileMetadata, type?: ProfileMetadata): ProfileKind {
  const kind = type?.profileKind ?? category.profileKind
  if (kind === 'food' || kind === 'transport' || kind === 'generic') return kind
  if (category.slug === 'an-uong') return 'food'
  return ['di-chuyen', 'van-tai'].includes(category.slug) ? 'transport' : 'generic'
}

/** API grants are eligibility only, never a default opt-in. */
export function allowedModuleDefinitions(type?: Pick<CatalogType, 'modules'>): ConfigModule[] {
  return (type?.modules ?? [])
    .filter(module => module.isEnabled !== false && module.isActive !== false)
    .map(module => ({
      id: module.code,
      label: module.name || CONFIG_MODULE_MAP[module.code]?.label || module.code,
      description: module.description || '',
      iconName: CONFIG_MODULE_MAP[module.code]?.iconName || 'Calendar',
      defaultEnabled: false,
    }))
}

const fallbackPresentation = {
  color: '#52756D', iconName: 'Store', hashtags: [], avatarDefault: '', coverDefault: '',
}

/** Active API taxonomy is authoritative; local presets provide presentation only. */
export function buildRegistrationCatalog(categories: CatalogCategory[], edit = false): ServiceCategory[] {
  const active = categories.filter(category => category.isActive !== false)
  const hasSplitTransport = ['di-chuyen', 'van-tai'].every(slug => active.some(category => category.slug === slug))
  return active
    .filter(category => edit || category.slug !== 'di-chuyen-van-tai' || !hasSplitTransport)
    .map(category => {
      const preset = SERVICE_CATALOG.find(item => item.slug === category.slug)
      const actualTypes = (category.types ?? []).filter(type => type.isActive !== false)
      const mapType = (type: CatalogType, copy?: { label: string; description: string }): ServiceType => ({
        id: type.id, slug: type.slug, label: copy?.label ?? type.name,
        description: copy?.description ?? type.description ?? '',
        configModuleIds: allowedModuleDefinitions(type).map(module => module.id),
        profileKind: profileKindFor(category, type),
        allowedLocationTypes:type.allowedLocationTypes ?? category.allowedLocationTypes,
        profileSchemaVersion: type.profileSchemaVersion ?? category.profileSchemaVersion ?? 2,
      })
      let types = actualTypes.map(type => mapType(type))
      // Retain the approved broad registration choices; unknown new types remain visible.
      if (!edit && category.slug === 'an-uong') {
        const groups = foodRegistrationTypes(actualTypes)
        const grouped = groups.map(group => mapType(actualTypes.find(type => type.slug === group.slug)!, group))
        const folded = ['tiem-bun-pho']
        types = [...grouped, ...types.filter(type => !groups.some(group => group.slug === type.slug) && !folded.includes(type.slug))]
      }
      return {
        ...fallbackPresentation, ...preset,
        id: category.id, slug: category.slug, name: category.name,
        description: category.description ?? '',
        profileKind: profileKindFor(category),
        allowedLocationTypes:category.allowedLocationTypes,
        profileSchemaVersion: category.profileSchemaVersion ?? 2,
        types,
      }
    })
}
