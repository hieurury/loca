import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';

export class NearbyVaryInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    context.switchToHttp().getResponse().vary('Accept');
    return next.handle();
  }
}

import { BadRequestException, NotAcceptableException } from '@nestjs/common';
import { feature, isPosition, mapCollection, toPoint } from '../common/geo/geojson.js';

/** Specific exclusions override wildcards. JSON wins equal quality. */
export function nearbyRepresentation(accept?: string): 'json' | 'geojson' {
  if (!accept) return 'json';
  const ranges = accept.split(',').map((part) => {
    const [media, ...parameters] = part.trim().toLowerCase().split(';').map(x => x.trim());
    if (!/^(?:\*|[a-z0-9!#$&^_.+-]+)\/(?:\*|[a-z0-9!#$&^_.+-]+)$/.test(media) || (media.startsWith('*/') && media !== '*/*')) {
      throw new BadRequestException('Invalid Accept header');
    }
    let q = 1;
    let qualitySeen = false;
    let unsupported = false;
    for (const parameter of parameters) {
      const match = /^([a-z0-9!#$&^_.+-]+)=("[^"\r\n]*"|[a-z0-9!#$&^_.+*-]+)$/.exec(parameter);
      if (!match) throw new BadRequestException('Invalid Accept parameter');
      if (match[1] === 'q') {
        if (qualitySeen || !/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(match[2])) throw new BadRequestException('Invalid Accept quality');
        qualitySeen = true;
        q = Number(match[2]);
      } else if (!qualitySeen && !(match[1] === 'charset' && ['utf-8', '"utf-8"'].includes(match[2]))) {
        unsupported = true;
      }
    }
    return { media, q, unsupported };
  });
  function quality(type: string) {
    let specificity = -1;
    let q = 0;
    for (const range of ranges) {
      if (range.unsupported) continue;
      const score = range.media === type ? 2 : range.media === 'application/*' ? 1 : range.media === '*/*' ? 0 : -1;
      if (score > specificity) { specificity = score; q = range.q; }
      else if (score >= 0 && score === specificity) q = Math.max(q, range.q);
    }
    return q;
  }
  const json = quality('application/json');
  const geo = quality('application/geo+json');
  if (json <= 0 && geo <= 0) throw new NotAcceptableException('Supported: application/json, application/geo+json');
  return geo > json ? 'geojson' : 'json';
}

const publicFields = [
  'connectionDetails', 'name', 'description', 'avatarUrl', 'backgroundUrl', 'phone', 'website', 'address',
  'locationType', 'isLiveLocation', 'operatingStatus', 'approvalStatus', 'isActive',
  'serviceTypeSlug', 'serviceTypeName', 'categoryId', 'categoryName', 'categorySlug',
] as const;

export function nearbyGeoJSON(result: {
  items: Record<string, unknown>[];
  center: { lat: number; lng: number };
  radiusKm: number;
}) {
  const features = result.items.filter(item =>
    typeof item.id === 'string' && item.id.trim() && isPosition([item.longitude, item.latitude]),
  ).map(item => {
    const properties: Record<string, unknown> = { entityType: 'service' };
    for (const key of publicFields) if (item[key] !== undefined) properties[key] = item[key];
    // PostgreSQL numeric columns are commonly returned as decimal strings.
    if (item.distanceMeters !== null && item.distanceMeters !== undefined && item.distanceMeters !== '') {
      const distance = Number(item.distanceMeters);
      if (Number.isFinite(distance) && distance >= 0) properties.distanceMeters = distance;
    }
    return feature(item.id as string, toPoint({ longitude: item.longitude, latitude: item.latitude }), properties);
  });
  return mapCollection(features, {
    count: features.length,
    center: toPoint(result.center),
    // Match the actual SQL clamp without changing legacy response semantics.
    radiusMeters: Math.max(100, Math.min(50000, result.radiusKm * 1000)),
  });
}
