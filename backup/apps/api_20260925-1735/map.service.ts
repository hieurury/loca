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
}
