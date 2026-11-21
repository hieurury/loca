// Optional read-only map access to an existing local API. No dotenv or copied REST key.
export function mapRuntimeOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      || url.username || url.password || url.pathname !== '/' || url.search || url.hash
      || url.port === '3157') throw new Error('Map runtime must be a different unauthenticated loopback HTTP origin');
  return url;
}
export function connectMapRuntime(map, origin, unavailable, fetcher = fetch) {
  const base = mapRuntimeOrigin(origin);
  const proxy = async (path, params = {}) => {
    const url = new URL(path, base);
    for (const [name, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(name, String(value));
    try {
      const response = await fetcher(url, { signal: AbortSignal.timeout(15000), redirect: 'error' });
      if (!response.ok) throw new Error();
      return await response.json();
    } catch { throw unavailable(); }
  };
  map.getMap = () => proxy('/map');
  map.getDirections = (origin, destination, vehicle = 'bike') => proxy('/directions', { origin, destination, vehicle });
  map.reverseGeocode = (lat, lng) => proxy('/geocode/reverse', { lat, lng });
  map.forwardGeocode = address => proxy('/geocode/forward', { address });
  map.placeAutocomplete = (input, location) => proxy('/places/autocomplete', { input, location });
  map.placeDetail = place_id => proxy('/places/detail', { place_id });
}
