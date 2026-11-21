import { readMain, roster } from '../report/snapshot.mjs';

const sqlLiteral = value => "'" + value.replaceAll("'", "''") + "'";

export function developmentRoster() {
  const providers = roster().filter(account => account.kind === 'provider');
  const emails = providers.flatMap(account => [account.email, account.inputEmail])
    .map(email => sqlLiteral(email.toLowerCase())).join(',');
  const services = JSON.parse(readMain(`
    SELECT COALESCE(json_agg(json_build_object(
      'id', s.id, 'name', s.name, 'email', lower(u.email), 'categorySlug', c.slug,
      'route', p.connection_details->'serviceRoute',
      'lat', ST_Y(s.base_location::geometry), 'lng', ST_X(s.base_location::geometry)
    ) ORDER BY s.name, s.id), '[]')
    FROM public.services s
    JOIN public.users u ON u.id = s.owner_id
    JOIN public.service_types t ON t.id = s.service_type_id
    JOIN public.service_categories c ON c.id = t.category_id
    JOIN public.service_profiles p ON p.id = s.published_profile_id
    WHERE lower(u.email) IN (${emails})
      AND u.deleted_at IS NULL AND u.status = 'ACTIVE'
      AND s.deleted_at IS NULL AND s.approval_status = 'APPROVED'
      AND s.published_profile_id IS NOT NULL;
  `));
  const unavailable = [];
  const intervals = [3, 6, 10, 4, 8, 5, 9, 7];
  let moving = 0;
  const actors = providers.flatMap(account => {
    const aliases = [account.email, account.inputEmail].map(email => email.toLowerCase());
    const owned = services.filter(service => aliases.includes(service.email));
    if (!owned.length) unavailable.push(account.label);
    return owned.flatMap((service, index) => {
      const waypoints = account.waypoints.length ? account.waypoints :
        Number.isFinite(service.lat) && Number.isFinite(service.lng) ? [{ lat: service.lat, lng: service.lng }] : [];
      if (!waypoints.length) {
        unavailable.push(service.name);
        return [];
      }
      const routeMatches = JSON.stringify(service.route?.waypoints) ===
        JSON.stringify(waypoints.map(point => [point.lng, point.lat]));
      const stops = account.mode === 'route' && routeMatches
        ? (service.route.stops ?? []).map(stop => ({
            waypointIndex: stop.waypointIndex,
            label: stop.label || `Trạm ${stop.waypointIndex + 1}`,
            dwellSeconds: stop.dwellSeconds ?? 0,
          }))
        : [];
      return [{
        id: index === 0 ? account.id : `${account.id}-${index + 1}`,
        kind: 'provider',
        label: service.name,
        email: account.email,
        password: account.password,
        serviceId: service.id,
        categorySlug: service.categorySlug,
        vehicle: account.vehicle,
        ...(waypoints.length > 1 && { publishIntervalMs: 1000 * intervals[moving++ % intervals.length] }),
        mode: waypoints.length === 1 ? 'stationary' : account.mode,
        waypoints,
        stops,
      }];
    });
  });
  return { apiBaseUrl: 'http://127.0.0.1:3000', actors, unavailable };
}
