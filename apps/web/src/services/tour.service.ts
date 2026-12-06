import { api } from './api.js'

export type TourStopPeriod = 'morning' | 'noon' | 'afternoon' | 'evening' | 'any'
export type TourStopEntityType = 'tourism' | 'service'
export type TourPlanSource = 'AI' | 'MANUAL'
export type TourPlanStatus = 'ACTIVE' | 'ARCHIVED'

export interface TourStopItem {
  order: number
  period: TourStopPeriod
  entityType: TourStopEntityType
  entityId: string
  name: string
  address: string | null
  categoryName: string | null
  coordinates: [number, number] | null
  thumbnailUrl: string | null
  currentlyOnline?: boolean
  available?: boolean
  note: string
}

export interface TourDayItem {
  day: number
  title: string
  stops: TourStopItem[]
}

export interface TourPlanSummary {
  id: string
  title: string
  description: string | null
  areaName: string | null
  source: TourPlanSource
  status: TourPlanStatus
  daysCount: number
  stopsCount: number
  previewThumbnailUrl: string | null
  previewStopNames: string[]
  createdAt: string
  updatedAt: string
}

export interface TourPlanDetail extends TourPlanSummary {
  days: TourDayItem[]
}

export interface TourStopInputPayload {
  period: TourStopPeriod
  entityType: TourStopEntityType
  entityId: string
  note?: string
  order?: number
}

export interface TourDayInputPayload {
  day: number
  title: string
  stops: TourStopInputPayload[]
}

export interface CreateTourPlanPayload {
  title: string
  description?: string
  areaName?: string
  source?: TourPlanSource
  days: TourDayInputPayload[]
}

export interface UpdateTourPlanPayload {
  title?: string
  description?: string
  areaName?: string
  status?: TourPlanStatus
  days?: TourDayInputPayload[]
}

export interface TourCatalogItem {
  entityType: TourStopEntityType
  id: string
  name: string
  address: string | null
  categorySlug?: string | null
  categoryName: string | null
  serviceTypeName?: string | null
  coordinates: [number, number] | null
  thumbnailUrl: string | null
  currentlyOnline?: boolean
  distanceKm: number | null
}

export const tourService = {
  list(params?: {
    status?: 'ACTIVE' | 'ARCHIVED' | 'ALL'
    source?: TourPlanSource
    limit?: number
  }): Promise<{ items: TourPlanSummary[]; total: number }> {
    return api.get<{ items: TourPlanSummary[]; total: number }>('/tours', {
      params,
    })
  },

  getById(id: string): Promise<TourPlanDetail> {
    return api.get<TourPlanDetail>(`/tours/${encodeURIComponent(id)}`)
  },

  create(payload: CreateTourPlanPayload): Promise<TourPlanDetail> {
    return api.post<TourPlanDetail>('/tours', payload)
  },

  update(id: string, payload: UpdateTourPlanPayload): Promise<TourPlanDetail> {
    return api.patch<TourPlanDetail>(
      `/tours/${encodeURIComponent(id)}`,
      payload,
    )
  },

  remove(id: string): Promise<{ deleted: true; id: string }> {
    return api.delete_<{ deleted: true; id: string }>(
      `/tours/${encodeURIComponent(id)}`,
    )
  },

  searchCatalog(params?: {
    q?: string
    kind?: 'all' | 'tourism' | 'service'
    categorySlug?: string
    includeUtility?: boolean
    lat?: number
    lng?: number
    radiusKm?: number
    limit?: number
  }): Promise<{ items: TourCatalogItem[] }> {
    return api.get<{ items: TourCatalogItem[] }>('/tours/catalog-search', {
      params,
    })
  },
}
