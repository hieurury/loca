export const DEFAULT_ORDER_FOOD_POLICY = { responseSeconds: 300 };
export const DEFAULT_DELIVERY_POLICY = {
  directSeconds: 60,
  publicShortMinutes: 5,
  publicMediumMinutes: 10,
  publicLongMinutes: 15,
  confirmHours: 72,
};

export const DEFAULT_CONNECTION_POLICIES = {
  order_food: DEFAULT_ORDER_FOOD_POLICY,
  delivery: DEFAULT_DELIVERY_POLICY,
};

export type ConnectionPolicies = typeof DEFAULT_CONNECTION_POLICIES;
export type ConnectionPolicyModule = keyof ConnectionPolicies;

export function validConnectionPolicy(module: ConnectionPolicyModule, value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  const fields = Object.keys(DEFAULT_CONNECTION_POLICIES[module]);
  if (Object.keys(input).length !== fields.length || fields.some(key => !Number.isInteger(input[key]))) return false;
  const inRange = (key: string, max: number) => Number(input[key]) >= 1 && Number(input[key]) <= max;
  if (module === 'order_food') return inRange('responseSeconds', 86400);
  return inRange('directSeconds', 3600) && inRange('confirmHours', 720) &&
    ['publicShortMinutes', 'publicMediumMinutes', 'publicLongMinutes'].every(key => inRange(key, 1440)) &&
    Number(input.publicShortMinutes) < Number(input.publicMediumMinutes) &&
    Number(input.publicMediumMinutes) < Number(input.publicLongMinutes);
}
