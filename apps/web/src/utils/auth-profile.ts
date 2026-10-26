// A token response may omit expanded fields. Omission is not an empty service list.
export function mergeAuthProfile<T extends { id: string; services?: unknown[] }>(previous: T | null, incoming: T): T {
  if (previous?.id !== incoming.id || incoming.services !== undefined) return incoming
  return previous.services === undefined ? incoming : { ...incoming, services: previous.services }
}
