export interface MapConfigResponse {
    mapTilesKey: string;
    defaultCenter: [number, number];
    defaultZoom: number;
    styleUrl: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

export const mapService = {
    async getMap(): Promise<MapConfigResponse> {
        const response = await fetch(`${API_BASE_URL}/map`)
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`)
        }
        return response.json()
    }
}

