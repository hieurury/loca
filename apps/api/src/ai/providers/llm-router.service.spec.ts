import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
} from '@langchain/core/messages';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadAiConfig, redactAiSecrets } from '../ai.config.js';
import {
  AiStreamInterruptedError,
  AiUnavailableError,
  createConfiguredProviders,
  extractMessageText,
  LlmRouterService,
  type ChatModelLike,
  type RoutedProviderEntry,
} from './index.js';

function makeConfig(overrides: Partial<NodeJS.ProcessEnv> = {}) {
  return loadAiConfig({
    AI_ENABLED: 'true',
    AI_PROVIDER_ORDER: 'gemini,fallback',
    AI_TIMEOUT_MS: '5000',
    AI_CIRCUIT_COOLDOWN_MS: '60000',
    AI_GEMINI_API_KEY: 'gm-secret-test-key-9999',
    AI_GEMINI_MODEL: 'gemini-3.1-flash-lite',
    AI_FALLBACK_TYPE: 'openai_compatible',
    AI_FALLBACK_WIRE_API: 'chat_completions',
    AI_FALLBACK_BASE_URL: 'https://api.openai.com/v1',
    AI_FALLBACK_API_KEY: 'fb-secret-test-key-8888',
    AI_FALLBACK_MODEL: 'gpt-4o-mini',
    AI_FALLBACK_STORE: 'true',
    AI_FALLBACK_EXTRA_HEADERS_JSON: '{"x-custom-auth":"hdr-secret-7777"}',
    ...overrides,
  });
}

function fakeProvider(
  id: 'gemini' | 'fallback',
  model: ChatModelLike,
  opts: { providerType?: 'gemini' | 'openai_compatible'; modelName?: string } = {},
): RoutedProviderEntry {
  return {
    id,
    providerType: opts.providerType ?? (id === 'gemini' ? 'gemini' : 'openai_compatible'),
    modelName: opts.modelName ?? (id === 'gemini' ? 'gemini-test' : 'fallback-test'),
    createModel: () => model,
  };
}

describe('ai.config & secret redaction', () => {
  it('supports Gemini-only mode when fallback credentials are absent', () => {
    const cfg = makeConfig({
      AI_FALLBACK_API_KEY: '',
      AI_FALLBACK_MODEL: '',
      AI_FALLBACK_BASE_URL: '',
      AI_FALLBACK_EXTRA_HEADERS_JSON: '',
    });
    expect(cfg.gemini.configured).toBe(true);
    expect(cfg.fallback.configured).toBe(false);
    expect(cfg.providerOrder).toEqual(['gemini', 'fallback']);
  });

  it('ignores placeholder keys and invalid extra headers/urls safely', () => {
    const cfg = makeConfig({
      AI_GEMINI_API_KEY: 'your_gemini_api_key_here',
      AI_FALLBACK_API_KEY: '<put_key_here>',
      AI_FALLBACK_BASE_URL: 'not-a-valid-url',
      AI_FALLBACK_EXTRA_HEADERS_JSON: '{broken json',
    });
    expect(cfg.gemini.configured).toBe(false);
    expect(cfg.fallback.configured).toBe(false);
    expect(cfg.fallback.extraHeaders).toEqual({});
  });

  it('redacts Gemini key, fallback key, and custom header values', () => {
    const cfg = makeConfig();
    const raw =
      'Failed with gm-secret-test-key-9999 and fb-secret-test-key-8888 plus hdr-secret-7777';
    const clean = redactAiSecrets(raw, cfg);
    expect(clean).not.toContain('gm-secret-test-key-9999');
    expect(clean).not.toContain('fb-secret-test-key-8888');
    expect(clean).not.toContain('hdr-secret-7777');
    expect(clean).toBe(
      'Failed with [REDACTED] and [REDACTED] plus [REDACTED]',
    );
  });
});

describe('createConfiguredProviders', () => {
  it('instantiates Gemini and optional fallback providers without throwing', () => {
    const cfgResponses = makeConfig({
      AI_FALLBACK_WIRE_API: 'responses',
      AI_FALLBACK_STORE: 'false',
    });
    const map1 = createConfiguredProviders(cfgResponses);
    expect([...map1.keys()]).toEqual(['gemini', 'fallback']);
    expect(() => map1.get('gemini')!.createModel()).not.toThrow();
    expect(() => map1.get('fallback')!.createModel()).not.toThrow();

    const cfgGeminiFallback = makeConfig({
      AI_FALLBACK_TYPE: 'gemini',
      AI_FALLBACK_MODEL: 'gemini-2.5-flash',
    });
    const map2 = createConfiguredProviders(cfgGeminiFallback);
    expect(map2.get('fallback')?.providerType).toBe('gemini');
    expect(() => map2.get('fallback')!.createModel()).not.toThrow();
  });
});

describe('LlmRouterService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('runs cleanly in Gemini-only mode when fallback is not configured', async () => {
    const cfg = makeConfig({
      AI_FALLBACK_API_KEY: '',
      AI_FALLBACK_MODEL: '',
    });
    const geminiInvoke = vi.fn(async () => new AIMessage('Xin chào từ Gemini'));
    const providers = new Map<
      'gemini' | 'fallback',
      RoutedProviderEntry
    >([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: geminiInvoke,
          stream: async function* () {},
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });
    const res = await router.invoke([new HumanMessage('Chào bạn')]);

    expect(res.providerUsed).toBe('gemini');
    expect(res.failoverOccurred).toBe(false);
    expect(res.text).toBe('Xin chào từ Gemini');
    expect(router.getStatus().providers).toEqual([
      expect.objectContaining({ id: 'gemini', configured: true }),
      expect.objectContaining({ id: 'fallback', configured: false }),
    ]);
  });

  it('fails over immediately on 429, skips open circuit during cooldown, and recovers after cooldown', async () => {
    let now = 1_000_000;
    const cfg = makeConfig({ AI_CIRCUIT_COOLDOWN_MS: '30000' });

    const geminiInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockRejectedValueOnce(
        Object.assign(new Error('Quota exceeded gm-secret-test-key-9999'), {
          status: 429,
        }),
      )
      .mockResolvedValueOnce(new AIMessage('Gemini đã hồi phục'));

    const fallbackInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockResolvedValue(new AIMessage('Trả lời từ Fallback'));

    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: geminiInvoke,
          stream: async function* () {},
        }),
      ],
      [
        'fallback',
        fakeProvider('fallback', {
          invoke: fallbackInvoke,
          stream: async function* () {},
        }),
      ],
    ]);

    const router = new LlmRouterService({
      config: cfg,
      providers,
      now: () => now,
    });

    // 1st call: Gemini 429 -> immediately opens circuit & fails over to fallback
    const first = await router.invoke([new HumanMessage('1')]);
    expect(first.providerUsed).toBe('fallback');
    expect(first.failoverOccurred).toBe(true);
    expect(geminiInvoke).toHaveBeenCalledTimes(1);
    expect(router.getStatus().providers[0]?.circuit.state).toBe('OPEN');

    // 2nd call during cooldown: skips Gemini completely
    now += 10_000;
    const second = await router.invoke([new HumanMessage('2')]);
    expect(second.providerUsed).toBe('fallback');
    expect(second.failoverOccurred).toBe(false);
    expect(geminiInvoke).toHaveBeenCalledTimes(1);

    // After cooldown expires -> HALF_OPEN probe succeeds and closes circuit
    now += 25_000;
    expect(router.getStatus().providers[0]?.circuit.state).toBe('HALF_OPEN');
    const third = await router.invoke([new HumanMessage('3')]);
    expect(third.providerUsed).toBe('gemini');
    expect(third.text).toBe('Gemini đã hồi phục');
    expect(router.getStatus().providers[0]?.circuit.state).toBe('CLOSED');
  });

  it('requires 2 consecutive 5xx failures before opening the circuit', async () => {
    const cfg = makeConfig();
    const geminiInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockRejectedValue(Object.assign(new Error('Upstream 503'), { status: 503 }));
    const fallbackInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockResolvedValue(new AIMessage('OK fallback'));

    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: geminiInvoke,
          stream: async function* () {},
        }),
      ],
      [
        'fallback',
        fakeProvider('fallback', {
          invoke: fallbackInvoke,
          stream: async function* () {},
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });

    await router.invoke([new HumanMessage('1')]);
    expect(router.getStatus().providers[0]?.circuit.state).toBe('CLOSED');
    expect(
      router.getStatus().providers[0]?.circuit.consecutiveFailures,
    ).toBe(1);

    await router.invoke([new HumanMessage('2')]);
    expect(router.getStatus().providers[0]?.circuit.state).toBe('OPEN');

    await router.invoke([new HumanMessage('3')]);
    expect(geminiInvoke).toHaveBeenCalledTimes(2);
  });

  it('does not fail over on 400 Bad Request or user AbortSignal', async () => {
    const cfg = makeConfig();
    const geminiInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockRejectedValueOnce(
        Object.assign(new Error('Invalid prompt'), { status: 400 }),
      );
    const fallbackInvoke = vi.fn<ChatModelLike['invoke']>();

    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: geminiInvoke,
          stream: async function* () {},
        }),
      ],
      [
        'fallback',
        fakeProvider('fallback', {
          invoke: fallbackInvoke,
          stream: async function* () {},
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });

    await expect(
      router.invoke([new HumanMessage('bad')]),
    ).rejects.toMatchObject({ status: 400 });
    expect(fallbackInvoke).not.toHaveBeenCalled();

    const controller = new AbortController();
    controller.abort();
    await expect(
      router.invoke([new HumanMessage('aborted')], { signal: controller.signal }),
    ).rejects.toThrow();
    expect(geminiInvoke).toHaveBeenCalledTimes(1);
    expect(fallbackInvoke).not.toHaveBeenCalled();
  });

  it('passes bound tools and throws AiUnavailableError when all providers fail', async () => {
    const cfg = makeConfig();
    const boundInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockRejectedValue(Object.assign(new Error('Down'), { status: 500 }));
    const bindTools = vi.fn(() => ({
      invoke: boundInvoke,
      stream: async function* () {},
    }));

    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: vi.fn(),
          stream: async function* () {},
          bindTools,
        }),
      ],
      [
        'fallback',
        fakeProvider('fallback', {
          invoke: vi.fn(),
          stream: async function* () {},
          bindTools,
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });
    await expect(
      router.invoke([new HumanMessage('hi')], { tools: [{ name: 't1' }] }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
    expect(bindTools).toHaveBeenCalledTimes(2);
  });

  it('streams chunks, aggregates tool_call_chunks into final event, and handles array blocks', async () => {
    const cfg = makeConfig();
    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: vi.fn(),
          stream: async () => ({
            async *[Symbol.asyncIterator]() {
              yield new AIMessageChunk({
                content: [{ type: 'text', text: 'Xin ' }],
              });
              yield new AIMessageChunk({
                content: 'chào',
                tool_call_chunks: [
                  {
                    id: 'call_1',
                    name: 'ping_loca',
                    args: '{"area":',
                    index: 0,
                  },
                ],
              });
              yield new AIMessageChunk({
                content: '',
                tool_call_chunks: [
                  {
                    id: 'call_1',
                    args: '"Tri Tôn"}',
                    index: 0,
                  },
                ],
              });
            },
          }),
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });
    const events: unknown[] = [];
    for await (const ev of router.stream([new HumanMessage('hello')])) {
      events.push(ev);
    }

    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({
      type: 'delta',
      text: 'Xin ',
      providerUsed: 'gemini',
      failoverOccurred: false,
    });
    expect(events[1]).toMatchObject({
      type: 'delta',
      text: 'chào',
      providerUsed: 'gemini',
      failoverOccurred: false,
    });
    expect(events[2]).toMatchObject({
      type: 'final',
      text: 'Xin chào',
      providerUsed: 'gemini',
      toolCalls: [{ name: 'ping_loca', args: { area: 'Tri Tôn' }, id: 'call_1' }],
    });
  });

  it('fails over transparently during stream when failure occurs BEFORE first delta', async () => {
    const cfg = makeConfig();
    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: vi.fn(),
          stream: async () => {
            throw Object.assign(new Error('Rate limited'), { status: 429 });
          },
        }),
      ],
      [
        'fallback',
        fakeProvider('fallback', {
          invoke: vi.fn(),
          stream: async () => ({
            async *[Symbol.asyncIterator]() {
              yield new AIMessageChunk({ content: 'Phản hồi dự phòng' });
            },
          }),
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });
    const events: unknown[] = [];
    for await (const ev of router.stream([new HumanMessage('test')])) {
      events.push(ev);
    }

    expect(events[0]).toMatchObject({
      type: 'delta',
      text: 'Phản hồi dự phòng',
      providerUsed: 'fallback',
      failoverOccurred: true,
    });
    expect(events[1]).toMatchObject({
      type: 'final',
      providerUsed: 'fallback',
      failoverOccurred: true,
    });
  });

  it('throws AiStreamInterruptedError WITHOUT splicing fallback if failure occurs AFTER first delta, then routes retry to fallback', async () => {
    const cfg = makeConfig();
    const fallbackStream = vi.fn(async () => ({
      async *[Symbol.asyncIterator]() {
        yield new AIMessageChunk({ content: 'Luồng mới từ fallback' });
      },
    }));

    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: vi.fn(),
          stream: async () => ({
            async *[Symbol.asyncIterator]() {
              yield new AIMessageChunk({ content: 'Nửa câu đầu ' });
              throw Object.assign(new Error('Quota hit mid-stream'), {
                status: 429,
              });
            },
          }),
        }),
      ],
      [
        'fallback',
        fakeProvider('fallback', {
          invoke: vi.fn(),
          stream: fallbackStream,
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });
    const deltas: string[] = [];

    let caught: unknown;
    try {
      for await (const ev of router.stream([new HumanMessage('test')])) {
        if (ev.type === 'delta') deltas.push(ev.text);
      }
    } catch (err) {
      caught = err;
    }

    expect(deltas).toEqual(['Nửa câu đầu ']);
    expect(caught).toBeInstanceOf(AiStreamInterruptedError);
    expect(caught).toMatchObject({
      code: 'STREAM_INTERRUPTED',
      retryable: true,
      providerId: 'gemini',
    });
    // Must NEVER call fallback mid-sentence
    expect(fallbackStream).not.toHaveBeenCalled();

    // Retry goes straight to fallback because circuit opened
    const retryEvents: unknown[] = [];
    for await (const ev of router.stream([new HumanMessage('test')])) {
      retryEvents.push(ev);
    }
    expect(fallbackStream).toHaveBeenCalledTimes(1);
    expect(retryEvents[0]).toMatchObject({
      type: 'delta',
      text: 'Luồng mới từ fallback',
      providerUsed: 'fallback',
    });
  });

  it('extractMessageText normalizes string and mixed content block arrays', () => {
    expect(extractMessageText('abc')).toBe('abc');
    expect(
      extractMessageText([
        { type: 'reasoning', summary: [] },
        { type: 'output_text', text: 'Một ' },
        { type: 'text', text: 'hai' },
      ]),
    ).toBe('Một hai');
    expect(extractMessageText(null)).toBe('');
  });

  it('classifies all-429 and cooldown CIRCUIT_OPEN(RATE_LIMIT) failures as RATE_LIMITED with retryAfterSeconds', async () => {
    let now = 2_000_000;
    const cfg = makeConfig({
      AI_CIRCUIT_COOLDOWN_MS: '65000',
      AI_FALLBACK_API_KEY: '',
      AI_FALLBACK_MODEL: '',
    });
    const geminiInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockRejectedValueOnce(
        Object.assign(
          new Error(
            '429 Too Many Requests: RESOURCE_EXHAUSTED. Please retry in 42.5s.',
          ),
          { status: 429 },
        ),
      );
    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: geminiInvoke,
          stream: async function* () {},
        }),
      ],
    ]);

    const router = new LlmRouterService({
      config: cfg,
      providers,
      now: () => now,
    });

    let err1: unknown;
    try {
      await router.invoke([new HumanMessage('hello')]);
    } catch (e) {
      err1 = e;
    }
    expect(err1).toBeInstanceOf(AiUnavailableError);
    expect((err1 as AiUnavailableError).reason).toBe('RATE_LIMITED');
    expect((err1 as AiUnavailableError).retryAfterSeconds).toBe(43);

    now += 5_000;
    let err2: unknown;
    try {
      await router.invoke([new HumanMessage('hello again')]);
    } catch (e) {
      err2 = e;
    }
    expect(err2).toBeInstanceOf(AiUnavailableError);
    expect((err2 as AiUnavailableError).reason).toBe('RATE_LIMITED');
    expect((err2 as AiUnavailableError).retryAfterSeconds).toBe(60);
  });

  it('keeps reason UNAVAILABLE when failures are non-rate-limit 5xx errors', async () => {
    const cfg = makeConfig({
      AI_FALLBACK_API_KEY: '',
      AI_FALLBACK_MODEL: '',
    });
    const geminiInvoke = vi
      .fn<ChatModelLike['invoke']>()
      .mockRejectedValue(Object.assign(new Error('Service unavailable'), { status: 503 }));
    const providers = new Map<'gemini' | 'fallback', RoutedProviderEntry>([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: geminiInvoke,
          stream: async function* () {},
        }),
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });
    let caught: unknown;
    try {
      await router.invoke([new HumanMessage('test')]);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(AiUnavailableError);
    expect((caught as AiUnavailableError).reason).toBe('UNAVAILABLE');
  });

  it('auto-appends configured free-tier preset providers (groq, cerebras, openrouter), redacts their keys, and fails over across them', async () => {
    const cfg = makeConfig({
      AI_GROQ_API_KEY: 'gsk_test_secret_groq_1111',
      AI_CEREBRAS_API_KEY: 'csk_test_secret_cerebras_2222',
      AI_OPENROUTER_API_KEY: 'sk-or-v1-test_secret_openrouter_3333',
    });
    expect(cfg.groq.configured).toBe(true);
    expect(cfg.cerebras.configured).toBe(true);
    expect(cfg.openrouter.configured).toBe(true);
    expect(cfg.providerOrder).toEqual([
      'gemini',
      'fallback',
      'groq',
      'cerebras',
      'openrouter',
    ]);

    const redacted = redactAiSecrets(
      'keys gsk_test_secret_groq_1111 csk_test_secret_cerebras_2222 sk-or-v1-test_secret_openrouter_3333',
      cfg,
    );
    expect(redacted).not.toContain('gsk_test_secret_groq_1111');
    expect(redacted).not.toContain('csk_test_secret_cerebras_2222');
    expect(redacted).not.toContain('sk-or-v1-test_secret_openrouter_3333');

    const built = createConfiguredProviders(cfg);
    expect(built.has('groq')).toBe(true);
    expect(built.has('cerebras')).toBe(true);
    expect(built.has('openrouter')).toBe(true);

    const providers = new Map<
      'gemini' | 'fallback' | 'groq' | 'cerebras' | 'openrouter',
      RoutedProviderEntry
    >([
      [
        'gemini',
        fakeProvider('gemini', {
          invoke: vi.fn().mockRejectedValue(Object.assign(new Error('503 high demand'), { status: 503 })),
          stream: async function* () {},
        }),
      ],
      [
        'fallback',
        fakeProvider('fallback', {
          invoke: vi.fn().mockRejectedValue(Object.assign(new Error('503 high demand'), { status: 503 })),
          stream: async function* () {},
        }),
      ],
      [
        'groq',
        {
          id: 'groq',
          providerType: 'openai_compatible',
          modelName: 'llama-3.3-70b-versatile',
          createModel: () => ({
            invoke: vi.fn().mockResolvedValue(new AIMessage('Phản hồi từ Groq')),
            stream: async function* () {},
          }),
        },
      ],
    ]);

    const router = new LlmRouterService({ config: cfg, providers });
    const res = await router.invoke([new HumanMessage('Xin chào')]);
    expect(res.providerUsed).toBe('groq');
    expect(res.failoverOccurred).toBe(true);
    expect(res.text).toBe('Phản hồi từ Groq');
  });
});
