export interface LexicalExtensionFlags {
  hasUnaccent: boolean;
  hasPgTrgm: boolean;
}

const VI_ACCENTED =
  'áàảãạăắằẳẵặâấầẩẫậđéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵ';
const VI_PLAIN =
  'aaaaaaaaaaaaaaaaadeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyy';

export function stripVietnameseDiacritics(input: string): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function tokenizeKeyword(input: string, maxTokens = 6): string[] {
  const normalized = String(input ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!normalized) return [];
  const rawTokens = normalized.split(' ').filter((t) => t.length >= 2);
  const tokens = rawTokens.length > 0 ? rawTokens : [normalized];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(token);
    if (unique.length >= maxTokens) break;
  }
  return unique;
}

export async function detectLexicalExtensions(
  queryFn: (sql: string) => Promise<Array<{ extname?: string }>>,
): Promise<LexicalExtensionFlags> {
  try {
    const rows = await queryFn(
      "SELECT extname FROM pg_extension WHERE extname IN ('unaccent', 'pg_trgm')",
    );
    const names = new Set(
      Array.isArray(rows) ? rows.map((r) => String(r?.extname ?? '')) : [],
    );
    return {
      hasUnaccent: names.has('unaccent'),
      hasPgTrgm: names.has('pg_trgm'),
    };
  } catch {
    return { hasUnaccent: false, hasPgTrgm: false };
  }
}

export function buildLexicalMatchSql(options: {
  docExpr: string;
  nameExpr: string;
  keyword: string;
  extensions: LexicalExtensionFlags;
  bind: (value: unknown) => string;
}): { whereSql: string; scoreSql: string } | null {
  const tokens = tokenizeKeyword(options.keyword);
  const fullPlain = stripVietnameseDiacritics(options.keyword).replace(
    /\s+/g,
    ' ',
  );
  if (!tokens.length || !fullPlain) return null;

  const normalizedDoc = options.extensions.hasUnaccent
    ? `unaccent(${options.docExpr})`
    : `translate(${options.docExpr}, '${VI_ACCENTED}', '${VI_PLAIN}')`;

  const normalizedName = options.extensions.hasUnaccent
    ? `unaccent(${options.nameExpr})`
    : `translate(${options.nameExpr}, '${VI_ACCENTED}', '${VI_PLAIN}')`;

  const fullNeedle = options.extensions.hasUnaccent
    ? options.keyword.trim().toLowerCase()
    : fullPlain;
  const fullParam = options.bind(`%${fullNeedle}%`);
  const fullPattern = options.extensions.hasUnaccent
    ? `unaccent(${fullParam})`
    : fullParam;

  const fullMatchExpr = `${normalizedDoc} LIKE ${fullPattern}`;
  const tokenMatchExprs: string[] = [];
  for (const tok of tokens) {
    const needle = options.extensions.hasUnaccent
      ? tok.toLowerCase()
      : stripVietnameseDiacritics(tok);
    const p = options.bind(`%${needle}%`);
    const pat = options.extensions.hasUnaccent ? `unaccent(${p})` : p;
    tokenMatchExprs.push(`${normalizedDoc} LIKE ${pat}`);
  }

  let whereSql = `(${fullMatchExpr} OR ${tokenMatchExprs.join(' OR ')})`;
  const scoreParts = [
    `(CASE WHEN ${fullMatchExpr} THEN 10 ELSE 0 END)`,
    ...tokenMatchExprs.map((expr) => `(CASE WHEN ${expr} THEN 1 ELSE 0 END)`),
  ];

  if (options.extensions.hasPgTrgm) {
    const rawQueryParam = options.bind(
      options.extensions.hasUnaccent
        ? options.keyword.trim().toLowerCase()
        : fullPlain,
    );
    const trgmTarget = options.extensions.hasUnaccent
      ? `unaccent(${rawQueryParam})`
      : rawQueryParam;
    whereSql = `(${whereSql} OR similarity(${normalizedName}, ${trgmTarget}) >= 0.2)`;
    scoreParts.push(`(similarity(${normalizedName}, ${trgmTarget}) * 5.0)`);
  }

  return {
    whereSql,
    scoreSql: `(${scoreParts.join(' + ')})`,
  };
}

const AREA_PREFIX_REGEX =
  /^(?:tinh|thanh pho|tp\.?|huyen|quan|thi xa|tx\.?|thi tran|tt\.?|phuong|xa)\s+/;

export function normalizeAreaNeedle(area: string): string {
  let plain = stripVietnameseDiacritics(area).replace(/\s+/g, ' ').trim();
  if (!plain) return '';
  for (let i = 0; i < 3; i += 1) {
    const stripped = plain.replace(AREA_PREFIX_REGEX, '').trim();
    if (stripped === plain || !stripped) break;
    plain = stripped;
  }
  if (plain === 'hcm' || plain === 'tphcm' || plain === 'sai gon') {
    return 'ho chi minh';
  }
  return plain;
}

export function buildAreaFilterSql(options: {
  expr: string;
  area: string;
  extensions: LexicalExtensionFlags;
  bind: (value: unknown) => string;
}): string | null {
  const needle = normalizeAreaNeedle(options.area);
  if (!needle || needle.length < 2) return null;

  const lowerExpr = `lower(${options.expr})`;
  const normalizedExpr = options.extensions.hasUnaccent
    ? `unaccent(${lowerExpr})`
    : `translate(${lowerExpr}, '${VI_ACCENTED}', '${VI_PLAIN}')`;

  const bound = options.bind(`%${needle}%`);
  const patternExpr = options.extensions.hasUnaccent
    ? `unaccent(${bound})`
    : bound;

  return `${normalizedExpr} LIKE ${patternExpr}`;
}
