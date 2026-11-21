const loopbackOrigin = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;

  const configured = process.env.CORS_ORIGINS?.split(',').map(value => value.trim());
  if (configured?.includes(origin)) return true;

  return process.env.NODE_ENV !== 'production' && loopbackOrigin.test(origin);
}

export function socketCorsOrigin(
  origin: string | undefined,
  callback: (error: Error | null, allowed?: boolean) => void,
): void {
  callback(null, isAllowedOrigin(origin));
}
