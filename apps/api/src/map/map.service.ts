import { Injectable, InternalServerErrorException } from '@nestjs/common';

/**
 * Lay bien moi truong bat buoc.
 * Throw InternalServerErrorException khi bien khong duoc thiet lap.
 * Khong in gia tri thuc ra log.
 */
function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    throw new InternalServerErrorException(
      `Cau hinh server bi thieu: bien moi truong '${key}' chua duoc thiet lap. Vui long kiem tra file .env.`,
    );
  }
  return value.trim();
}

/**
 * Lay bien moi truong tuy chon voi gia tri mac dinh.
 * Mac dinh phai an toan cho moi truong dev, KHONG duoc dung lam secret.
 */
function optionalEnv(key: string, defaultValue: string): string {
  const value = process.env[key];
  if (!value || value.trim() === '') return defaultValue;
  return value.trim();
}

const GOONG_API_BASE = 'https://rsapi.goong.io';

@Injectable()
export class MapService {
  /**
   * Lay cau hinh ban do (MapTiles key de render tile).
   * GOONG_MAPTILES_KEY la bat buoc.
   */
  getMap(): any {
    const mapTilesKey = requireEnv('GOONG_MAPTILES_KEY');
    return {
      mapTilesKey,
      defaultCenter: [105.83991, 21.02800], // [lng, lat] Ha Noi
      defaultZoom: 12,
      styleUrl: `https://tiles.goong.io/assets/goong_map_web.json?api_key=${mapTilesKey}`,
    };
  }

  /**
   * Proxy Goong Directions API - tra ve GeoJSON LineString route.
   * A6: Chi xay dung URL tu cac tham so da duoc validate (DTO), khong concatenate thang.
   * origin, destination: dinh dang "lat,lng" (da duoc validate boi DTO).
   * vehicle: bike | car | taxi | hd (da duoc validate boi DTO).
   */
  async getDirections(origin: string, destination: string, vehicle = 'bike'): Promise<any> {
    const apiKey = requireEnv('GOONG_API_KEY');
    const baseUrl = optionalEnv('GOONG_API_BASE_URL', GOONG_API_BASE);
    // Xay dung URL an toan: tham so da duoc escape boi DTO validator
    const url = new URL(`${baseUrl}/Direction`);
    url.searchParams.set('origin', origin);
    url.searchParams.set('destination', destination);
    url.searchParams.set('vehicle', vehicle);
    url.searchParams.set('api_key', apiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new InternalServerErrorException(`Goong Directions API loi: ${res.status}`);
    }
    return res.json();
  }

  /**
   * Reverse Geocode: Toa do lat,lng -> Dia chi van ban.
   * A6: Su dung URLSearchParams de tranh injection.
   */
  async reverseGeocode(lat: number, lng: number): Promise<{ address: string; compound?: any; name?: string }> {
    const apiKey = requireEnv('GOONG_API_KEY');
    const baseUrl = optionalEnv('GOONG_API_BASE_URL', GOONG_API_BASE);
    const url = new URL(`${baseUrl}/Geocode`);
    url.searchParams.set('latlng', `${lat},${lng}`);
    url.searchParams.set('api_key', apiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new InternalServerErrorException(`Goong Reverse Geocode API loi: ${res.status}`);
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
   * Forward Geocode: Dia chi van ban -> Toa do lat,lng.
   * A6: encodeURIComponent thay vi concatenate truc tiep.
   */
  async forwardGeocode(address: string): Promise<{ latitude: number; longitude: number; formattedAddress: string } | null> {
    const apiKey = requireEnv('GOONG_API_KEY');
    const baseUrl = optionalEnv('GOONG_API_BASE_URL', GOONG_API_BASE);
    const url = new URL(`${baseUrl}/Geocode`);
    url.searchParams.set('address', address);
    url.searchParams.set('api_key', apiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new InternalServerErrorException(`Goong Forward Geocode API loi: ${res.status}`);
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
   * Autocomplete dia chi: input chuoi -> Danh sach goi y dia chi.
   * A6: Gioi han do dai input truoc khi chuyen len Goong.
   */
  async placeAutocomplete(input: string, location?: string): Promise<any[]> {
    const apiKey = requireEnv('GOONG_API_KEY');
    const baseUrl = optionalEnv('GOONG_API_BASE_URL', GOONG_API_BASE);

    // Gioi han do dai input de tranh truyen qua nhieu data len Goong
    const safeInput = input.slice(0, 200);

    const url = new URL(`${baseUrl}/Place/AutoComplete`);
    url.searchParams.set('input', safeInput);
    url.searchParams.set('api_key', apiKey);
    if (location) {
      url.searchParams.set('location', location);
    }

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new InternalServerErrorException(`Goong Place Autocomplete API loi: ${res.status}`);
    }
    const data = await res.json();
    return data.predictions || [];
  }

  /**
   * Place Detail: place_id -> Toa do lat,lng & chi tiet.
   * A6: Kiem tra place_id chi gom ky tu an toan.
   */
  async placeDetail(placeId: string): Promise<any> {
    const apiKey = requireEnv('GOONG_API_KEY');
    const baseUrl = optionalEnv('GOONG_API_BASE_URL', GOONG_API_BASE);

    // Kiem tra place_id co ky tu nguy hiem khong
    if (!/^[a-zA-Z0-9_\-]+$/.test(placeId)) {
      throw new InternalServerErrorException('place_id khong hop le');
    }

    const url = new URL(`${baseUrl}/Place/Detail`);
    url.searchParams.set('place_id', placeId);
    url.searchParams.set('api_key', apiKey);

    const res = await fetch(url.toString());
    if (!res.ok) {
      throw new InternalServerErrorException(`Goong Place Detail API loi: ${res.status}`);
    }
    const data = await res.json();
    return data.result || null;
  }
}
