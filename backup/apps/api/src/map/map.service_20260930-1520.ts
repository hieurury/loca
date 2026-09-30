import { Injectable } from '@nestjs/common';

const DEFAULT_MAPTILES_KEY = 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51';
const DEFAULT_API_KEY = 'koWLsUj8bzVctiHU9fJVVHcHsbnJlz6iaFj1W5Yx';
const GOONG_API_BASE = 'https://rsapi.goong.io';

@Injectable()
export class MapService {
    // Lấy dữ liệu bản đồ
    getMap(): any {
        const mapTilesKey = process.env.GOONG_MAPTILES_KEY || DEFAULT_MAPTILES_KEY;
        return {
            mapTilesKey,
            defaultCenter: [105.83991, 21.02800], // [lng, lat] Hà Nội
            defaultZoom: 12,
            styleUrl: `https://tiles.goong.io/assets/goong_map_web.json?api_key=${mapTilesKey}`,
        };
    }

    /**
     * Proxy Goong Directions API — trả về GeoJSON LineString route
     * origin, destination: định dạng "lat,lng"
     * vehicle: động cơ vận chuyển (bike | car | taxi | hd)
     */
    async getDirections(origin: string, destination: string, vehicle = 'bike'): Promise<any> {
        const apiKey = process.env.GOONG_API_KEY || DEFAULT_API_KEY;
        const baseUrl = process.env.GOONG_API_BASE_URL || GOONG_API_BASE;
        const url = `${baseUrl}/Direction?origin=${origin}&destination=${destination}&vehicle=${vehicle}&api_key=${apiKey}`;

        const res = await fetch(url);
        if (!res.ok) {
            throw new Error(`Goong Directions API error: ${res.status}`);
        }
        return res.json();
    }

    /**
     * Reverse Geocode: Toạ độ lat,lng -> Địa chỉ văn bản
     */
    async reverseGeocode(lat: number, lng: number): Promise<{ address: string; compound?: any; name?: string }> {
        const apiKey = process.env.GOONG_API_KEY || DEFAULT_API_KEY;
        const baseUrl = process.env.GOONG_API_BASE_URL || GOONG_API_BASE;
        const url = `${baseUrl}/Geocode?latlng=${lat},${lng}&api_key=${apiKey}`;

        const res = await fetch(url);
        if (!res.ok) {
            throw new Error(`Goong Reverse Geocode API error: ${res.status}`);
        }
        const data = await res.json();
        const firstResult = data.results?.[0];
        return {
            address: firstResult?.formatted_address || firstResult?.address || '',
            compound: firstResult?.compound || null,
            name: firstResult?.name || '',
        };
    }

    /**
     * Forward Geocode: Địa chỉ văn bản -> Toạ độ lat,lng
     */
    async forwardGeocode(address: string): Promise<{ latitude: number; longitude: number; formattedAddress: string } | null> {
        const apiKey = process.env.GOONG_API_KEY || DEFAULT_API_KEY;
        const baseUrl = process.env.GOONG_API_BASE_URL || GOONG_API_BASE;
        const url = `${baseUrl}/Geocode?address=${encodeURIComponent(address)}&api_key=${apiKey}`;

        const res = await fetch(url);
        if (!res.ok) {
            throw new Error(`Goong Forward Geocode API error: ${res.status}`);
        }
        const data = await res.json();
        const firstResult = data.results?.[0];
        if (!firstResult || !firstResult.geometry?.location) {
            return null;
        }
        return {
            latitude: firstResult.geometry.location.lat,
            longitude: firstResult.geometry.location.lng,
            formattedAddress: firstResult.formatted_address || address,
        };
    }

    /**
     * Autocomplete địa chỉ: input chuỗi -> Danh sách gợi ý địa chỉ
     */
    async placeAutocomplete(input: string, location?: string): Promise<any[]> {
        const apiKey = process.env.GOONG_API_KEY || DEFAULT_API_KEY;
        const baseUrl = process.env.GOONG_API_BASE_URL || GOONG_API_BASE;
        let url = `${baseUrl}/Place/AutoComplete?input=${encodeURIComponent(input)}&api_key=${apiKey}`;
        if (location) {
            url += `&location=${location}`;
        }

        const res = await fetch(url);
        if (!res.ok) {
            throw new Error(`Goong Place Autocomplete API error: ${res.status}`);
        }
        const data = await res.json();
        return data.predictions || [];
    }

    /**
     * Place Detail: place_id -> Toạ độ lat,lng & chi tiết
     */
    async placeDetail(placeId: string): Promise<any> {
        const apiKey = process.env.GOONG_API_KEY || DEFAULT_API_KEY;
        const baseUrl = process.env.GOONG_API_BASE_URL || GOONG_API_BASE;
        const url = `${baseUrl}/Place/Detail?place_id=${placeId}&api_key=${apiKey}`;

        const res = await fetch(url);
        if (!res.ok) {
            throw new Error(`Goong Place Detail API error: ${res.status}`);
        }
        const data = await res.json();
        return data.result || null;
    }
}
