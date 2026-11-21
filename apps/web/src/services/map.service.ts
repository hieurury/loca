import { plainInstruction } from '../utils/connection-navigation';
export interface MapConfigResponse {
  mapTilesKey: string;
  defaultCenter: [number, number];
  defaultZoom: number;
  styleUrl: string;
}

export interface NavigationStep { instruction: string; maneuver: string; distanceMeters: number; end: [number, number] | null }

export interface DirectionsResult {
  steps?: NavigationStep[];
  coordinates: [number, number][]; // [lng, lat] cho GeoJSON
  distanceMeters: number;
  durationSeconds: number;
  distanceText: string;
  durationText: string;
  vehicle: 'bike' | 'car';
}

let directionsRetryAt = 0;
// Share configuration across map consumers; feature/layer changes never refetch it.
let mapConfigRequest: Promise<MapConfigResponse> | null = null;
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

/**
 * Giải mã chuỗi Google/Goong Encoded Polyline thành mảng tọa độ [lng, lat] GeoJSON
 */
export function decodePolyline(encoded: string): [number, number][] {
  if (!encoded || typeof encoded !== 'string') return [];
  const points: [number, number][] = [];
  let index = 0;
  const len = encoded.length;
  let lat = 0;
  let lng = 0;

  while (index < len) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    // GeoJSON quy ước [kinh độ, vĩ độ]
    points.push([
      Number((lng / 1e5).toFixed(6)),
      Number((lat / 1e5).toFixed(6)),
    ]);
  }
  return points;
}

export const mapService = {
  async getMap(): Promise<MapConfigResponse> {
    if (!mapConfigRequest) {
      mapConfigRequest = (async () => {
        const response = await fetch(`${API_BASE_URL}/map`);
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json() as Promise<MapConfigResponse>;
      })().catch((error) => {
        // Failed configuration must remain retryable, including JSON/network errors.
        mapConfigRequest = null;
        throw error;
      });
    }
    const config = await mapConfigRequest;
    // Consumers may customize center/style without changing the shared cached value.
    return { ...config, defaultCenter: [...config.defaultCenter] };
  },

  /**
   * Gọi API Directions tìm tuyến đường ngắn nhất giữa 2 điểm
   * @param origin Tọa độ xuất phát [lng, lat] hoặc chuỗi "lat,lng"
   * @param destination Tọa độ đích [lng, lat] hoặc chuỗi "lat,lng"
   * @param vehicle Phương tiện di chuyển: 'bike' (mặc định) hoặc 'car'
   */
  async getDirections(
    origin: [number, number] | string,
    destination: [number, number] | string,
    vehicle: 'bike' | 'car' = 'bike',
  ): Promise<DirectionsResult | null> {
    if(Date.now()<directionsRetryAt)throw new Error('Goong đang giới hạn lượt tìm đường. Vui lòng thử lại sau.');
    const originStr =
      Array.isArray(origin) ? `${origin[1]},${origin[0]}` : origin;
    const destStr =
      Array.isArray(destination) ? `${destination[1]},${destination[0]}` : destination;

    const url = new URL(`${API_BASE_URL}/directions`);
    url.searchParams.set('origin', originStr);
    url.searchParams.set('destination', destStr);
    url.searchParams.set('vehicle', vehicle);

    const response = await fetch(url.toString());
    if (!response.ok) {
      if(response.status===429){directionsRetryAt=Date.now()+60000;throw new Error('Goong đang giới hạn lượt tìm đường. Vui lòng thử lại sau.');}
      throw new Error('Chưa tải được tuyến đường. Vui lòng thử lại.');
    }

    const data = await response.json();
    const route = data.routes?.[0];
    if (!route) return null;

    const leg = route.legs?.[0];
    const encoded = route.overview_polyline?.points || '';
    const coordinates = decodePolyline(encoded);

    return {
      coordinates,
      steps: (leg?.steps || []).map((step: any) => ({
        instruction: plainInstruction(step.html_instructions || step.instructions),
        maneuver: typeof step.maneuver === 'string' ? step.maneuver : '',
        distanceMeters: Number(step.distance?.value) || 0,
        end: Number.isFinite(step.end_location?.lng) && Number.isFinite(step.end_location?.lat) ? [step.end_location.lng, step.end_location.lat] : null,
      })),
      distanceMeters: leg?.distance?.value || 0,
      durationSeconds: leg?.duration?.value || 0,
      distanceText: leg?.distance?.text || '',
      durationText: leg?.duration?.text || '',
      vehicle,
    };
  },
};
