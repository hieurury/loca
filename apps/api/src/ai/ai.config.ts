export type AiProviderId =
  | 'gemini'
  | 'fallback'
  | 'groq'
  | 'cerebras'
  | 'openrouter';
export type AiFallbackType = 'openai_compatible' | 'gemini';
export type AiOpenAiWireApi = 'chat_completions' | 'responses';

export interface AiOpenAiPresetConfig {
  configured: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
  extraHeaders: Record<string, string>;
}

export interface AiGeminiConfig {
  configured: boolean;
  apiKey: string;
  model: string;
  embeddingModel: string;
}

export interface AiFallbackConfig {
  configured: boolean;
  type: AiFallbackType;
  wireApi: AiOpenAiWireApi;
  baseUrl: string;
  apiKey: string;
  model: string;
  store: boolean;
  extraHeaders: Record<string, string>;
  embeddingModel: string;
}

export interface AiConfig {
  enabled: boolean;
  providerOrder: AiProviderId[];
  toolExecutorProvider: AiProviderId | null;
  timeoutMs: number;
  maxToolSteps: number;
  maxDirectionsCalls: number;
  circuitCooldownMs: number;
  rateLimitGuestPerMin: number;
  rateLimitUserPerMin: number;
  embeddingDimensions: number;
  gemini: AiGeminiConfig;
  fallback: AiFallbackConfig;
  groq: AiOpenAiPresetConfig;
  cerebras: AiOpenAiPresetConfig;
  openrouter: AiOpenAiPresetConfig;
}

const VALID_PROVIDERS = new Set<AiProviderId>([
  'gemini',
  'fallback',
  'groq',
  'cerebras',
  'openrouter',
]);

export function isPlaceholderSecret(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return (
    /^your_.*_here$/i.test(trimmed) ||
    /^<.*>$/.test(trimmed) ||
    trimmed === 'changeme' ||
    trimmed === 'placeholder'
  );
}

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function parseBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (!raw || raw.trim() === '') return fallback;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return fallback;
}

function parseProviderOrder(raw: string | undefined): AiProviderId[] {
  const items = (raw ?? 'gemini,fallback')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is AiProviderId => VALID_PROVIDERS.has(s as AiProviderId));
  const unique = [...new Set(items)];
  return unique.length > 0 ? unique : ['gemini', 'fallback'];
}

function parseFallbackType(raw: string | undefined): AiFallbackType {
  return raw?.trim().toLowerCase() === 'gemini'
    ? 'gemini'
    : 'openai_compatible';
}

function parseWireApi(raw: string | undefined): AiOpenAiWireApi {
  return raw?.trim().toLowerCase() === 'responses'
    ? 'responses'
    : 'chat_completions';
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseExtraHeaders(raw: string | undefined): Record<string, string> {
  if (!raw || raw.trim() === '') return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const key = k.trim();
      if (!key || /[\r\n]/.test(key)) continue;
      if (
        typeof v !== 'string' &&
        typeof v !== 'number' &&
        typeof v !== 'boolean'
      ) {
        continue;
      }
      const val = String(v).trim();
      if (!val || /[\r\n]/.test(val)) continue;
      headers[key] = val;
    }
    return headers;
  } catch {
    return {};
  }
}

function buildOpenAiPresetConfig(
  apiKeyRaw: string | undefined,
  modelRaw: string | undefined,
  baseUrlRaw: string | undefined,
  defaultModel: string,
  defaultBaseUrl: string,
  extraHeaders: Record<string, string> = {},
): AiOpenAiPresetConfig {
  const apiKey = (apiKeyRaw ?? '').trim();
  const model = (modelRaw ?? '').trim() || defaultModel;
  const baseUrl = (baseUrlRaw ?? '').trim().replace(/\/+$/, '') || defaultBaseUrl;
  const configured =
    !isPlaceholderSecret(apiKey) && model.length > 0 && isValidHttpUrl(baseUrl);
  return {
    configured,
    baseUrl,
    apiKey,
    model,
    extraHeaders,
  };
}

export function loadAiConfig(env: NodeJS.ProcessEnv = process.env): AiConfig {
  const geminiApiKey = (env.AI_GEMINI_API_KEY ?? '').trim();
  const geminiModel = (env.AI_GEMINI_MODEL ?? '').trim() || 'gemini-2.5-flash';
  const geminiEmbeddingModel =
    (env.AI_GEMINI_EMBEDDING_MODEL ?? '').trim() || 'gemini-embedding-001';
  const embeddingDimensions = parseBoundedInt(
    env.AI_EMBEDDING_DIMENSIONS,
    768,
    128,
    2_000,
  );

  const fallbackType = parseFallbackType(env.AI_FALLBACK_TYPE);
  const fallbackWireApi = parseWireApi(env.AI_FALLBACK_WIRE_API);
  const fallbackBaseUrl = (env.AI_FALLBACK_BASE_URL ?? '')
    .trim()
    .replace(/\/+$/, '');
  const fallbackApiKey = (env.AI_FALLBACK_API_KEY ?? '').trim();
  const fallbackModel = (env.AI_FALLBACK_MODEL ?? '').trim();
  const fallbackStore = parseBoolean(env.AI_FALLBACK_STORE, true);
  const fallbackExtraHeaders = parseExtraHeaders(
    env.AI_FALLBACK_EXTRA_HEADERS_JSON,
  );
  const fallbackEmbeddingModel = (
    env.AI_FALLBACK_EMBEDDING_MODEL ?? ''
  ).trim();

  const geminiConfigured =
    !isPlaceholderSecret(geminiApiKey) && geminiModel.length > 0;

  const effectiveFallbackApiKey =
    fallbackType === 'gemini' &&
    isPlaceholderSecret(fallbackApiKey) &&
    !isPlaceholderSecret(geminiApiKey)
      ? geminiApiKey
      : fallbackApiKey;

  const fallbackUrlOk =
    fallbackType === 'gemini' ||
    fallbackBaseUrl === '' ||
    isValidHttpUrl(fallbackBaseUrl);
  const fallbackConfigured =
    !isPlaceholderSecret(effectiveFallbackApiKey) &&
    fallbackModel.length > 0 &&
    fallbackUrlOk;

  const rawExecutorProvider = (env.AI_TOOL_EXECUTOR_PROVIDER ?? '')
    .trim()
    .toLowerCase();
  const toolExecutorProvider: AiProviderId | null =
    rawExecutorProvider === 'none' || rawExecutorProvider === 'off'
      ? null
      : VALID_PROVIDERS.has(rawExecutorProvider as AiProviderId)
        ? (rawExecutorProvider as AiProviderId)
        : fallbackConfigured && fallbackType === 'gemini'
          ? 'fallback'
          : null;

  const groq = buildOpenAiPresetConfig(
    env.AI_GROQ_API_KEY,
    env.AI_GROQ_MODEL,
    env.AI_GROQ_BASE_URL,
    'llama-3.3-70b-versatile',
    'https://api.groq.com/openai/v1',
  );
  const cerebras = buildOpenAiPresetConfig(
    env.AI_CEREBRAS_API_KEY,
    env.AI_CEREBRAS_MODEL,
    env.AI_CEREBRAS_BASE_URL,
    'llama-3.3-70b',
    'https://api.cerebras.ai/v1',
  );
  const openrouter = buildOpenAiPresetConfig(
    env.AI_OPENROUTER_API_KEY,
    env.AI_OPENROUTER_MODEL,
    env.AI_OPENROUTER_BASE_URL,
    'meta-llama/llama-3.3-70b-instruct:free',
    'https://openrouter.ai/api/v1',
    {
      'X-Title': 'LOCA AI Assistant',
    },
  );

  const parsedOrder = parseProviderOrder(env.AI_PROVIDER_ORDER);
  const extraConfigured: AiProviderId[] = [];
  if (groq.configured && !parsedOrder.includes('groq')) extraConfigured.push('groq');
  if (cerebras.configured && !parsedOrder.includes('cerebras'))
    extraConfigured.push('cerebras');
  if (openrouter.configured && !parsedOrder.includes('openrouter'))
    extraConfigured.push('openrouter');
  const providerOrder = [...parsedOrder, ...extraConfigured];

  return {
    enabled: parseBoolean(env.AI_ENABLED, false),
    providerOrder,
    toolExecutorProvider,
    timeoutMs: parseBoundedInt(env.AI_TIMEOUT_MS, 25_000, 1_000, 120_000),
    maxToolSteps: parseBoundedInt(env.AI_MAX_TOOL_STEPS, 6, 1, 15),
    maxDirectionsCalls: parseBoundedInt(env.AI_MAX_DIRECTIONS_CALLS, 3, 0, 10),
    circuitCooldownMs: parseBoundedInt(
      env.AI_CIRCUIT_COOLDOWN_MS,
      60_000,
      1_000,
      600_000,
    ),
    rateLimitGuestPerMin: parseBoundedInt(
      env.AI_RATE_LIMIT_GUEST_PER_MIN,
      10,
      1,
      200,
    ),
    rateLimitUserPerMin: parseBoundedInt(
      env.AI_RATE_LIMIT_USER_PER_MIN,
      30,
      1,
      500,
    ),
    embeddingDimensions,
    gemini: {
      configured: geminiConfigured,
      apiKey: geminiApiKey,
      model: geminiModel,
      embeddingModel: geminiEmbeddingModel,
    },
    fallback: {
      configured: fallbackConfigured,
      type: fallbackType,
      wireApi: fallbackWireApi,
      baseUrl: fallbackBaseUrl,
      apiKey: effectiveFallbackApiKey,
      model: fallbackModel,
      store: fallbackStore,
      extraHeaders: fallbackExtraHeaders,
      embeddingModel: fallbackEmbeddingModel,
    },
    groq,
    cerebras,
    openrouter,
  };
}

export function redactAiSecrets(input: string, config: AiConfig): string {
  const candidates = [
    config.gemini.apiKey,
    config.fallback.apiKey,
    config.groq.apiKey,
    config.cerebras.apiKey,
    config.openrouter.apiKey,
    ...Object.values(config.fallback.extraHeaders),
  ]
    .map((s) => s.trim())
    .filter((s) => s.length >= 4 && !isPlaceholderSecret(s))
    .sort((a, b) => b.length - a.length);

  let output = String(input ?? '');
  for (const secret of candidates) {
    output = output.split(secret).join('[REDACTED]');
  }
  return output;
}
