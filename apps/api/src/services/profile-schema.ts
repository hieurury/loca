/** Profile structure is independent of taxonomy labels and transactional capabilities. */
export type ProfileKind = 'food' | 'transport' | 'generic';

export interface ProfileSchema {
  profileKind: ProfileKind;
  profileSchemaVersion: 2;
}

const SCHEMAS: Readonly<Record<ProfileKind, Readonly<ProfileSchema>>> = Object.freeze({
  food: Object.freeze({ profileKind: 'food', profileSchemaVersion: 2 }),
  transport: Object.freeze({ profileKind: 'transport', profileSchemaVersion: 2 }),
  generic: Object.freeze({ profileKind: 'generic', profileSchemaVersion: 2 }),
});

/** Compatibility assignments only; validators consume the descriptor, not taxonomy. */
const LEGACY_CATEGORY_SCHEMAS: ReadonlyMap<string, ProfileKind> = new Map([
  ['an-uong', 'food'],
  ['di-chuyen', 'transport'],
  ['van-tai', 'transport'],
]);

export function profileSchemaForCategory(categorySlug: string): Readonly<ProfileSchema> {
  return SCHEMAS[LEGACY_CATEGORY_SCHEMAS.get(categorySlug) ?? 'generic'];
}

export function profileSchemaForKind(kind: ProfileKind): Readonly<ProfileSchema> {
  return SCHEMAS[kind];
}
