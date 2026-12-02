import { Injectable, InternalServerErrorException, HttpException, Logger } from '@nestjs/common';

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

export interface MultiStopPoint {
  lat: number;
  lng: number;
}

export interface MultiStopRouteLeg {
  index: number;
  fromIndex: number;
  toIndex: number;
  coordinates: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
  distanceText: string;
  durationText: string;
  isFallback: boolean;
}

export interface MultiStopDirectionsResult {
  vehicle: 'bike' | 'car' | 'taxi' | 'hd';
  legs: MultiStopRouteLeg[];
  totalDistanceMeters: number;
  totalDurationSeconds: number;
  totalDistanceText: string;
  totalDurationText: string;
  degraded: boolean;
}

function decodeEncodedPolyline(encoded: string): [number, number][] {
  if (!encoded || typeof encoded !== 'string') return [];
  const points: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let b = 0;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index <= encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index <= encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push([Number((lng / 1e5).toFixed(6)), Number((lat / 1e5).toFixed(6))]);
  }
  return points;
}

function haversineMeters(a: MultiStopPoint, b: MultiStopPoint): number {
  const R = 6371e3;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function formatDistanceVi(meters: number): string {
  const safe = Math.max(0, Math.round(meters));
  if (safe < 1000) return `${safe} m`;
  const km = safe / 1000;
  return `${km.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`;
}

function formatDurationVi(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return '0 phút';
  const totalMinutes = Math.max(1, Math.round(safe / 60));
  if (totalMinutes < 60) return `${totalMinutes} phút`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
}

function dedupeBoundaryCoordinates(coords: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const pt of coords) {
    const prev = out[out.length - 1];
    if (
      prev &&
      Math.abs(prev[0] - pt[0]) < 1e-6 &&
      Math.abs(prev[1] - pt[1]) < 1e-6
    ) {
      continue;
    }
    out.push(pt);
  }
  return out;
}

function extractGoongLegCoordinates(rawLeg: any): [number, number][] {
  const steps = Array.isArray(rawLeg?.steps) ? rawLeg.steps : [];
  const merged: [number, number][] = [];
  for (const step of steps) {
    const poly =
      typeof step?.polyline?.points === 'string'
        ? step.polyline.points
        : typeof step?.polyline === 'string'
          ? step.polyline
          : '';
    if (!poly) continue;
    const decoded = decodeEncodedPolyline(poly);
    for (const pt of decoded) {
      merged.push(pt);
    }
  }
  const deduped = dedupeBoundaryCoordinates(merged);
  if (deduped.length >= 2) {
    return deduped;
  }
  return [];
}

function findClosestVertexIndex(
  overview: [number, number][],
  target: MultiStopPoint,
  minIdx: number,
): number {
  let bestIdx = Math.min(overview.length - 1, Math.max(0, minIdx));
  let bestDist = Infinity;
  for (let i = Math.max(0, minIdx); i < overview.length; i += 1) {
    const pt = overview[i]!;
    const d = haversineMeters({ lng: pt[0], lat: pt[1] }, target);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function buildFallbackLeg(
  index: number,
  fromIndex: number,
  toIndex: number,
  from: MultiStopPoint,
  to: MultiStopPoint,
  vehicle: 'bike' | 'car' | 'taxi' | 'hd',
): MultiStopRouteLeg {
  const straightMeters = haversineMeters(from, to);
  if (straightMeters < 15) {
    return {
      index,
      fromIndex,
      toIndex,
      coordinates: [
        [from.lng, from.lat],
        [to.lng, to.lat],
      ],
      distanceMeters: 0,
      durationSeconds: 0,
      distanceText: '0 m',
      durationText: '0 phút',
      isFallback: false,
    };
  }
  const roadMeters = Math.round(straightMeters * 1.25);
  const speedKmH = vehicle === 'bike' ? 28 : 35;
  const durationSeconds = Math.max(60, Math.round((roadMeters / 1000 / speedKmH) * 3600));
  return {
    index,
    fromIndex,
    toIndex,
    coordinates: [
      [from.lng, from.lat],
      [to.lng, to.lat],
    ],
    distanceMeters: roadMeters,
    durationSeconds,
    distanceText: formatDistanceVi(roadMeters),
    durationText: formatDurationVi(durationSeconds),
    isFallback: true,
  };
}

@Injectable()
export class MapService {
  private directionCache = new Map<string, {at:number;data:any}>();
  private directionPending = new Map<string, Promise<any>>();
  private readonly logger = new Logger(MapService.name);
  private goongRetryAt = 0;
  private limitedResponses = 0;
  private reverseCache = new Map<string, {at:number;data:any}>();
  private reversePending = new Map<string, Promise<any>>();

  // All REST endpoints use the same key: a quota response pauses every uncached call.
  private async requestGoong(url:URL):Promise<Response> {
    if(Date.now()<this.goongRetryAt)throw new HttpException('Goong đang giới hạn lượt API. Vui lòng thử lại sau.',429);
    const res=await fetch(url.toString(),{signal:AbortSignal.timeout(15000)});
    if(res.status===429){
      const header=res.headers.get('retry-after');
      const seconds=header ? Number(header) : NaN;
      const specified=Number.isFinite(seconds)?seconds*1000:header?Date.parse(header)-Date.now():0;
      const delay=Math.max(60000,Number.isFinite(specified)?specified:0,Math.min(1800000,60000*2**Math.min(this.limitedResponses++,5)));
      this.goongRetryAt=Date.now()+delay;
      this.logger.warn(`Goong REST upstream returned 429; retry in ${Math.ceil(delay/1000)}s`);
      throw new HttpException('Goong đang giới hạn lượt API. Vui lòng thử lại sau.',429);
    }
    if(res.ok && Date.now()>=this.goongRetryAt)this.limitedResponses=0;
    return res;
  }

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
    const key=JSON.stringify([origin,destination,vehicle]);
    const cached=this.directionCache.get(key);
    if(cached && Date.now()-cached.at<300000)return cached.data;
    const pending=this.directionPending.get(key);
    if(pending)return pending;
    const work=(async()=>{
      const url=new URL(`${optionalEnv('GOONG_API_BASE_URL',GOONG_API_BASE)}/Direction`);
      url.searchParams.set('origin',origin);url.searchParams.set('destination',destination);
      url.searchParams.set('vehicle',vehicle);url.searchParams.set('api_key',requireEnv('GOONG_API_KEY'));
      const res=await this.requestGoong(url);
      if(!res.ok)throw new InternalServerErrorException(`Goong Directions API loi: ${res.status}`);
      const data=await res.json();
      if(data.routes?.length){
        if(this.directionCache.size>=200)this.directionCache.delete(this.directionCache.keys().next().value!);
        this.directionCache.set(key,{at:Date.now(),data});
      }
      return data;
    })();
    this.directionPending.set(key,work);
    try{return await work;}finally{this.directionPending.delete(key);}
  }

  private finalizeMultiStopResult(
    legs: MultiStopRouteLeg[],
    vehicle: 'bike' | 'car' | 'taxi' | 'hd',
    degraded: boolean,
  ): MultiStopDirectionsResult {
    const totalDistanceMeters = legs.reduce((s, l) => s + l.distanceMeters, 0);
    const totalDurationSeconds = legs.reduce((s, l) => s + l.durationSeconds, 0);
    return {
      vehicle,
      legs,
      totalDistanceMeters,
      totalDurationSeconds,
      totalDistanceText: formatDistanceVi(totalDistanceMeters),
      totalDurationText: formatDurationVi(totalDurationSeconds),
      degraded,
    };
  }

  /**
   * Dinh tuyen nhieu diem dung theo thu tu (uu tien 1 luot goi Goong `;` de tiet kiem quota).
   */
  async getMultiStopDirections(
    points: MultiStopPoint[],
    vehicle: 'bike' | 'car' | 'taxi' | 'hd' = 'bike',
  ): Promise<MultiStopDirectionsResult> {
    if (!Array.isArray(points) || points.length < 2) {
      return this.finalizeMultiStopResult([], vehicle, false);
    }

    const normalizedKeyPoints = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`);
    const cacheKey = JSON.stringify(['multi', vehicle, ...normalizedKeyPoints]);
    const cached = this.directionCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 300000) {
      return cached.data as MultiStopDirectionsResult;
    }
    const pending = this.directionPending.get(cacheKey);
    if (pending) return pending as Promise<MultiStopDirectionsResult>;

    const work = (async (): Promise<MultiStopDirectionsResult> => {
      const legs: (MultiStopRouteLeg | null)[] = Array.from(
        { length: points.length - 1 },
        () => null,
      );
      const chainPoints: MultiStopPoint[] = [points[0]!];
      const nonZeroSegIndices: number[] = [];

      for (let i = 0; i < points.length - 1; i += 1) {
        const from = points[i]!;
        const to = points[i + 1]!;
        if (haversineMeters(from, to) < 15) {
          legs[i] = buildFallbackLeg(i, i, i + 1, from, to, vehicle);
        } else {
          nonZeroSegIndices.push(i);
          chainPoints.push(to);
        }
      }

      if (nonZeroSegIndices.length === 0) {
        return this.finalizeMultiStopResult(legs as MultiStopRouteLeg[], vehicle, false);
      }

      let degraded = false;

      const parseGoongSingleRoute = (
        route: any,
        fromIdx: number,
        toIdx: number,
        legOrder: number,
      ): MultiStopRouteLeg => {
        const from = points[fromIdx]!;
        const to = points[toIdx]!;
        const rawLeg = route?.legs?.[0];
        let coords = extractGoongLegCoordinates(rawLeg);
        if (coords.length < 2 && typeof route?.overview_polyline?.points === 'string') {
          coords = decodeEncodedPolyline(route.overview_polyline.points);
        }
        if (coords.length < 2) {
          coords = [
            [from.lng, from.lat],
            [to.lng, to.lat],
          ];
          degraded = true;
        }
        const distVal = Number(rawLeg?.distance?.value);
        const durVal = Number(rawLeg?.duration?.value);
        const fb = buildFallbackLeg(legOrder, fromIdx, toIdx, from, to, vehicle);
        const distanceMeters =
          Number.isFinite(distVal) && distVal >= 0 ? Math.round(distVal) : fb.distanceMeters;
        const durationSeconds =
          Number.isFinite(durVal) && durVal >= 0 ? Math.round(durVal) : fb.durationSeconds;
        return {
          index: legOrder,
          fromIndex: fromIdx,
          toIndex: toIdx,
          coordinates: coords,
          distanceMeters,
          durationSeconds,
          distanceText:
            typeof rawLeg?.distance?.text === 'string' && rawLeg.distance.text.trim()
              ? rawLeg.distance.text.trim()
              : formatDistanceVi(distanceMeters),
          durationText:
            typeof rawLeg?.duration?.text === 'string' && rawLeg.duration.text.trim()
              ? rawLeg.duration.text.trim()
              : formatDurationVi(durationSeconds),
          isFallback: false,
        };
      };

      if (nonZeroSegIndices.length === 1) {
        const segIdx = nonZeroSegIndices[0]!;
        const from = points[segIdx]!;
        const to = points[segIdx + 1]!;
        const data = await this.getDirections(
          `${from.lat},${from.lng}`,
          `${to.lat},${to.lng}`,
          vehicle,
        );
        const route = data?.routes?.[0];
        if (route) {
          legs[segIdx] = parseGoongSingleRoute(route, segIdx, segIdx + 1, segIdx);
        } else {
          legs[segIdx] = buildFallbackLeg(segIdx, segIdx, segIdx + 1, from, to, vehicle);
          degraded = true;
        }
      } else {
        const originParam = `${chainPoints[0]!.lat},${chainPoints[0]!.lng}`;
        const destParam = chainPoints
          .slice(1)
          .map((p) => `${p.lat},${p.lng}`)
          .join(';');

        let multiSucceeded = false;
        try {
          const url = new URL(`${optionalEnv('GOONG_API_BASE_URL', GOONG_API_BASE)}/Direction`);
          url.searchParams.set('origin', originParam);
          url.searchParams.set('destination', destParam);
          url.searchParams.set('vehicle', vehicle);
          url.searchParams.set('api_key', requireEnv('GOONG_API_KEY'));
          const res = await this.requestGoong(url);
          if (res.ok) {
            const data = await res.json();
            const route = data?.routes?.[0];
            const rawLegs = Array.isArray(route?.legs) ? route.legs : [];
            if (rawLegs.length === nonZeroSegIndices.length) {
              const overviewPoints =
                typeof route?.overview_polyline?.points === 'string'
                  ? decodeEncodedPolyline(route.overview_polyline.points)
                  : [];
              let overviewCursor = 0;

              for (let k = 0; k < nonZeroSegIndices.length; k += 1) {
                const segIdx = nonZeroSegIndices[k]!;
                const rawLeg = rawLegs[k];
                const from = points[segIdx]!;
                const to = points[segIdx + 1]!;
                let coords = extractGoongLegCoordinates(rawLeg);

                if (coords.length < 2 && overviewPoints.length >= 2) {
                  const startIdx = findClosestVertexIndex(overviewPoints, from, overviewCursor);
                  const endIdx = findClosestVertexIndex(overviewPoints, to, startIdx);
                  overviewCursor = endIdx;
                  if (endIdx > startIdx) {
                    coords = overviewPoints.slice(startIdx, endIdx + 1);
                  }
                }

                const fb = buildFallbackLeg(segIdx, segIdx, segIdx + 1, from, to, vehicle);
                let isFallback = false;
                if (coords.length < 2) {
                  coords = fb.coordinates;
                  isFallback = true;
                  degraded = true;
                }

                const distVal = Number(rawLeg?.distance?.value);
                const durVal = Number(rawLeg?.duration?.value);
                const distanceMeters =
                  Number.isFinite(distVal) && distVal >= 0 ? Math.round(distVal) : fb.distanceMeters;
                const durationSeconds =
                  Number.isFinite(durVal) && durVal >= 0 ? Math.round(durVal) : fb.durationSeconds;

                legs[segIdx] = {
                  index: segIdx,
                  fromIndex: segIdx,
                  toIndex: segIdx + 1,
                  coordinates: coords,
                  distanceMeters,
                  durationSeconds,
                  distanceText:
                    typeof rawLeg?.distance?.text === 'string' && rawLeg.distance.text.trim()
                      ? rawLeg.distance.text.trim()
                      : formatDistanceVi(distanceMeters),
                  durationText:
                    typeof rawLeg?.duration?.text === 'string' && rawLeg.duration.text.trim()
                      ? rawLeg.duration.text.trim()
                      : formatDurationVi(durationSeconds),
                  isFallback,
                };
              }
              multiSucceeded = true;
            }
          }
        } catch (err: any) {
          const status = typeof err?.getStatus === 'function' ? err.getStatus() : err?.status;
          if (status === 429) {
            throw err;
          }
          this.logger.warn(
            `Multi-destination Goong call fell back to pairwise legs: ${err?.message || 'unknown error'}`,
          );
        }

        if (!multiSucceeded) {
          let quotaHit = false;
          let cursor = 0;
          const workerCount = Math.min(2, nonZeroSegIndices.length);
          const workers = Array.from({ length: workerCount }, async () => {
            while (true) {
              const pos = cursor;
              cursor += 1;
              if (pos >= nonZeroSegIndices.length) return;
              const segIdx = nonZeroSegIndices[pos]!;
              const from = points[segIdx]!;
              const to = points[segIdx + 1]!;
              if (quotaHit) {
                legs[segIdx] = buildFallbackLeg(segIdx, segIdx, segIdx + 1, from, to, vehicle);
                degraded = true;
                continue;
              }
              try {
                const data = await this.getDirections(
                  `${from.lat},${from.lng}`,
                  `${to.lat},${to.lng}`,
                  vehicle,
                );
                const route = data?.routes?.[0];
                if (route) {
                  legs[segIdx] = parseGoongSingleRoute(route, segIdx, segIdx + 1, segIdx);
                } else {
                  legs[segIdx] = buildFallbackLeg(segIdx, segIdx, segIdx + 1, from, to, vehicle);
                  degraded = true;
                }
              } catch (err: any) {
                const status =
                  typeof err?.getStatus === 'function' ? err.getStatus() : err?.status;
                if (status === 429) {
                  quotaHit = true;
                }
                legs[segIdx] = buildFallbackLeg(segIdx, segIdx, segIdx + 1, from, to, vehicle);
                degraded = true;
              }
            }
          });
          await Promise.all(workers);
        }
      }

      const finalLegs = legs.map(
        (l, idx) =>
          l ?? buildFallbackLeg(idx, idx, idx + 1, points[idx]!, points[idx + 1]!, vehicle),
      );
      const output = this.finalizeMultiStopResult(finalLegs, vehicle, degraded);
      if (!output.degraded) {
        if (this.directionCache.size >= 200) {
          this.directionCache.delete(this.directionCache.keys().next().value!);
        }
        this.directionCache.set(cacheKey, { at: Date.now(), data: output });
      }
      return output;
    })();

    this.directionPending.set(cacheKey, work);
    try {
      return await work;
    } finally {
      this.directionPending.delete(cacheKey);
    }
  }

  /**
   * Reverse Geocode: Toa do lat,lng -> Dia chi van ban.
   * A6: Su dung URLSearchParams de tranh injection.
   */
  async reverseGeocode(lat: number, lng: number): Promise<{ address: string; compound?: any; name?: string }> {
    const key=`${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached=this.reverseCache.get(key);
    if(cached && Date.now()-cached.at<60000)return cached.data;
    const pending=this.reversePending.get(key);
    if(pending)return pending;
    const work=(async()=>{
      const url=new URL(`${optionalEnv('GOONG_API_BASE_URL',GOONG_API_BASE)}/Geocode`);
      url.searchParams.set('latlng',`${lat},${lng}`);url.searchParams.set('api_key',requireEnv('GOONG_API_KEY'));
      const res=await this.requestGoong(url);
      if(!res.ok)throw new InternalServerErrorException(`Goong Reverse Geocode API loi: ${res.status}`);
      const data=await res.json();const firstResult=data.results?.[0];
      const result={address:firstResult?.formatted_address || firstResult?.address || '',compound:firstResult?.compound || null,name:firstResult?.name || ''};
      if(result.address){
        if(this.reverseCache.size>=500)this.reverseCache.delete(this.reverseCache.keys().next().value!);
        this.reverseCache.set(key,{at:Date.now(),data:result});
      }
      return result;
    })();
    this.reversePending.set(key,work);
    try{return await work;}finally{this.reversePending.delete(key);}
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

    const res = await this.requestGoong(url);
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

    const res = await this.requestGoong(url);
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

    const res = await this.requestGoong(url);
    if (!res.ok) {
      throw new InternalServerErrorException(`Goong Place Detail API loi: ${res.status}`);
    }
    const data = await res.json();
    return data.result || null;
  }
}
