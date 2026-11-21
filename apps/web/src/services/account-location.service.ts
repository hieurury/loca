import { api } from './api'

export interface GpsSample {
  lat: number
  lng: number
  accuracy: number
  capturedAt: number
}

export type AccountLocation = (GpsSample & { source: 'gps' }) |
  { lat: number; lng: number; source: 'simulation' }

export const accountLocation = {
  async read(): Promise<AccountLocation | null> {
    return (await api.get<{ location: AccountLocation | null }>('/auth/me/location')).location
  },

  async save(sample: GpsSample): Promise<AccountLocation | null> {
    return (await api.patch<{ location: AccountLocation | null }>('/auth/me/location', {
      lat: sample.lat, lng: sample.lng, accuracy: sample.accuracy, capturedAt: sample.capturedAt,
    })).location
  },
}
