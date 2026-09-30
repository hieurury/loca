export interface PingResponse {
  status: string
  message: string
  time: string
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

export const apiService = {
  async getPing(): Promise<PingResponse> {
    const response = await fetch(`${API_BASE_URL}/ping`)
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`)
    }
    return response.json()
  },
}
