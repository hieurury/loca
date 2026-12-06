import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AccountLocationService } from '../auth/account-location.service.js';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy.js';
import { ConnectionsService } from '../connections/connections.service.js';
import { FeedbackService } from '../feedback/feedback.service.js';
import { MapService } from '../map/map.service.js';
import { BookingService } from '../service-requests/booking.service.js';
import { ServicesService } from '../services/services.service.js';
import { TourismService } from '../tourism/tourism.service.js';
import { ToursService } from '../tours/tours.service.js';
import {
  AiUsageService,
  type AiAdminAnalyticsResponse,
  type AiUsageStatus,
} from './ai-usage.service.js';
import {
  type AiConfig,
  loadAiConfig,
  redactAiSecrets,
} from './ai.config.js';
import {
  AI_CONFIG_TOKEN,
  type AiAdminReindexDto,
  type AiChatRequestDto,
} from './ai.dto.js';
import {
  type AiChatResponse,
  type AiStreamErrorPayload,
  type AiStreamEvent,
  extractProvinceFromAddress,
  needsCurrentProvinceHint,
  runLocaAgentGraph,
} from './graph/index.js';
import {
  AiStreamInterruptedError,
  AiUnavailableError,
  LlmRouterService,
  type LlmRouterStatus,
} from './providers/index.js';
import {
  HybridRetrieverService,
  RagIndexerService,
  type RagReindexSummary,
  type RagStatusSnapshot,
} from './rag/index.js';
import {
  type AiToolsDeps,
  buildAuthorizedTools,
  createActorFromUser,
  createToolExecutionContext,
  GeocodeCacheService,
} from './tools/index.js';

export interface AiAdminStatusResponse extends LlmRouterStatus {
  hasConfiguredProvider: boolean;
  ragMode: 'hybrid_vector' | 'postgis_lexical';
  rag: RagStatusSnapshot | null;
  limits: {
    timeoutMs: number;
    maxToolSteps: number;
    maxDirectionsCalls: number;
    rateLimitGuestPerMin: number;
    rateLimitUserPerMin: number;
  };
}

function isAbortError(err: unknown): boolean {
  return Boolean(
    err && typeof err === 'object' && (err as { name?: unknown }).name === 'AbortError',
  );
}

@Injectable()
export class AiAgentService {
  private readonly logger = new Logger(AiAgentService.name);
  private readonly config: AiConfig;

  constructor(
    @Inject(LlmRouterService) private readonly llmRouter: LlmRouterService,
    @Inject(GeocodeCacheService)
    private readonly geocodeCache: GeocodeCacheService,
    @Inject(MapService) private readonly mapService: MapService,
    @Inject(TourismService) private readonly tourismService: TourismService,
    @Inject(ServicesService) private readonly servicesService: ServicesService,
    @Inject(FeedbackService) private readonly feedbackService: FeedbackService,
    @Optional()
    @Inject(AccountLocationService)
    private readonly accountLocationService?: AccountLocationService,
    @Optional()
    @Inject(ConnectionsService)
    private readonly connectionsService?: ConnectionsService,
    @Optional()
    @Inject(BookingService)
    private readonly bookingService?: BookingService,
    @Optional()
    @Inject(AI_CONFIG_TOKEN)
    configOverride?: AiConfig,
    @Optional()
    @Inject(HybridRetrieverService)
    private readonly hybridRetriever?: HybridRetrieverService,
    @Optional()
    @Inject(RagIndexerService)
    private readonly ragIndexer?: RagIndexerService,
    @Optional()
    @Inject(ToursService)
    private readonly toursService?: ToursService,
    @Optional()
    @Inject(AiUsageService)
    private readonly aiUsageService?: AiUsageService,
  ) {
    this.config = configOverride ?? loadAiConfig();
  }

  getAnalytics(days?: number): Promise<AiAdminAnalyticsResponse> {
    if (!this.aiUsageService) {
      return Promise.resolve({
        schemaReady: false,
        days: Number.isFinite(Number(days)) ? Math.max(1, Math.min(90, Math.round(Number(days)))) : 14,
        timeZone: 'Asia/Ho_Chi_Minh',
        generatedAt: new Date().toISOString(),
        summary: {
          totalRequests: 0,
          successRequests: 0,
          outOfScopeRequests: 0,
          errorRequests: 0,
          successRate: 0,
          totalInputTokens: 0,
          totalOutputTokens: 0,
          totalTokens: 0,
          avgTokensPerRequest: 0,
          avgDurationMs: 0,
          failoverCount: 0,
          uniqueUsers: 0,
          guestRequests: 0,
          userRequests: 0,
        },
        daily: [],
        hourlyDistribution: [],
        topQuestions: [],
        byProvider: [],
        byStatus: [],
        recentLogs: [],
      });
    }
    return this.aiUsageService.getAnalytics(days);
  }

  isEnabled(): boolean {
    return this.config.enabled;
  }

  async getStatus(): Promise<AiAdminStatusResponse> {
    const routerStatus = this.llmRouter.getStatus();
    const ragStatus = this.ragIndexer
      ? await this.ragIndexer.getStatusSnapshot()
      : null;
    const hybridReady = Boolean(
      ragStatus?.schemaReady && ragStatus.embedding.configured,
    );
    return {
      ...routerStatus,
      hasConfiguredProvider: routerStatus.providers.some((p) => p.configured),
      ragMode: hybridReady ? 'hybrid_vector' : 'postgis_lexical',
      rag: ragStatus,
      limits: {
        timeoutMs: this.config.timeoutMs,
        maxToolSteps: this.config.maxToolSteps,
        maxDirectionsCalls: this.config.maxDirectionsCalls,
        rateLimitGuestPerMin: this.config.rateLimitGuestPerMin,
        rateLimitUserPerMin: this.config.rateLimitUserPerMin,
      },
    };
  }

  async triggerReindex(
    dto?: AiAdminReindexDto,
  ): Promise<RagReindexSummary> {
    if (!this.ragIndexer) {
      throw new ServiceUnavailableException({
        code: 'RAG_NOT_AVAILABLE',
        message: 'Dịch vụ đồng bộ chỉ mục RAG chưa được khởi tạo.',
      });
    }
    return this.ragIndexer.reindexAll({
      sourceType: dto?.sourceType ?? 'all',
      force: Boolean(dto?.force),
    });
  }

  private assertEnabled(): void {
    if (!this.config.enabled) {
      throw new ServiceUnavailableException({
        code: 'AI_DISABLED',
        message: 'Tính năng Trợ lý AI hiện đang tạm tắt trên máy chủ.',
      });
    }
  }

  private createToolsDeps(): AiToolsDeps {
    return {
      mapService: this.mapService,
      geocodeCache: this.geocodeCache,
      tourismService: this.tourismService,
      servicesService: this.servicesService,
      feedbackService: this.feedbackService,
      hybridRetriever: this.hybridRetriever,
      accountLocationService: this.accountLocationService,
      connectionsService: this.connectionsService,
      bookingService: this.bookingService,
      toursService: this.toursService,
    };
  }

  private async resolveCurrentProvinceHint(
    dto: AiChatRequestDto,
  ): Promise<string | null> {
    const loc = dto.context?.userLocation;
    if (
      !loc ||
      !needsCurrentProvinceHint(dto.message) ||
      typeof this.mapService?.reverseGeocode !== 'function'
    ) {
      return null;
    }
    try {
      const rev = await this.mapService.reverseGeocode(loc.lat, loc.lng);
      return extractProvinceFromAddress(
        rev?.address ?? null,
        rev?.compound ?? null,
      );
    } catch {
      // Reverse geocode lookup is best-effort; never fail chat on Goong 429 or upstream errors.
      return null;
    }
  }

  private async prepareRun(
    dto: AiChatRequestDto,
    user: Partial<AuthenticatedUser> | null | undefined,
    onProgress?: (event: {
      stage: 'tool_start' | 'tool_end';
      tool: string;
      label: string;
    }) => void,
  ) {
    const actor = createActorFromUser(user);
    const currentProvince = await this.resolveCurrentProvinceHint(dto);
    const toolCtx = createToolExecutionContext(actor, {
      maxDirectionsCalls: this.config.maxToolSteps ? this.config.maxDirectionsCalls : 3,
      retrievalMode: 'postgis_lexical',
      userLocation: dto.context?.userLocation ?? null,
      radarRadiusKm: dto.context?.radarRadiusKm ?? null,
      currentProvince,
      onProgress,
    });
    const tools = buildAuthorizedTools(this.createToolsDeps(), toolCtx);
    return { actor, toolCtx, tools, currentProvince };
  }

  private formatUnavailablePayload(
    err: AiUnavailableError,
  ): AiStreamErrorPayload {
    if (err.reason === 'RATE_LIMITED') {
      const retryAfterSeconds = err.retryAfterSeconds ?? 60;
      const message =
        retryAfterSeconds >= 120
          ? `Trợ lý LOCA đang tạm đạt giới hạn lượt xử lý và đang hồi phục. Vui lòng thử lại sau khoảng ${Math.ceil(retryAfterSeconds / 60)} phút.`
          : 'Trợ lý LOCA đang tạm đạt giới hạn lượt xử lý và đang hồi phục. Vui lòng thử lại sau ít phút.';
      return {
        code: 'RATE_LIMITED',
        message,
        retryable: true,
        retryAfterSeconds,
      };
    }

    return {
      code: 'AI_UNAVAILABLE',
      message:
        'Trợ lý LOCA hiện tạm thời bận và chưa thể phản hồi ngay. Vui lòng thử lại sau ít phút.',
      retryable: true,
      ...(err.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: err.retryAfterSeconds }
        : {}),
    };
  }

  async chat(
    dto: AiChatRequestDto,
    user?: Partial<AuthenticatedUser> | null,
    signal?: AbortSignal,
  ): Promise<AiChatResponse> {
    this.assertEnabled();
    const startedAt = Date.now();
    const { actor, toolCtx, tools, currentProvince } = await this.prepareRun(dto, user);

    try {
      const response = await runLocaAgentGraph({
        message: dto.message,
        history: dto.history,
        userLocation: dto.context?.userLocation ?? null,
        discoveryMode: dto.context?.discoveryMode ?? 'both',
        modeHint: dto.context?.modeHint ?? 'planning',
        currentProvince,
        toolCtx,
        tools,
        config: this.config,
        llmRouter: this.llmRouter,
        signal,
      });
      void this.aiUsageService?.recordUsage({
        actorType: actor.isAuthenticated ? 'user' : 'guest',
        userId: actor.userId,
        channel: 'chat',
        question: dto.message,
        status: response.meta.outOfScope ? 'out_of_scope' : 'success',
        providerUsed: response.meta.providerUsed,
        modelName: response.meta.modelName ?? null,
        failoverOccurred: response.meta.failoverOccurred,
        retrievalMode: response.meta.retrievalMode,
        stepsUsed: response.meta.stepsUsed,
        inputTokens: response.meta.usage?.inputTokens ?? 0,
        outputTokens: response.meta.usage?.outputTokens ?? 0,
        totalTokens: response.meta.usage?.totalTokens ?? 0,
        tokenEstimated: Boolean(response.meta.usage?.estimated),
        durationMs: response.meta.durationMs,
      });
      return response;
    } catch (err) {
      const durationMs = Math.max(0, Date.now() - startedAt);
      if (signal?.aborted || isAbortError(err)) {
        void this.aiUsageService?.recordUsage({
          actorType: actor.isAuthenticated ? 'user' : 'guest',
          userId: actor.userId,
          channel: 'chat',
          question: dto.message,
          status: 'aborted',
          durationMs,
          errorCode: 'ABORTED',
        });
        throw err;
      }
      if (err instanceof AiUnavailableError) {
        const payload = this.formatUnavailablePayload(err);
        const status: AiUsageStatus =
          payload.code === 'RATE_LIMITED' ? 'rate_limited' : 'unavailable';
        void this.aiUsageService?.recordUsage({
          actorType: actor.isAuthenticated ? 'user' : 'guest',
          userId: actor.userId,
          channel: 'chat',
          question: dto.message,
          status,
          durationMs,
          errorCode: payload.code,
        });
        if (payload.code === 'RATE_LIMITED') {
          throw new HttpException(payload, HttpStatus.TOO_MANY_REQUESTS);
        }
        throw new ServiceUnavailableException(payload);
      }
      void this.aiUsageService?.recordUsage({
        actorType: actor.isAuthenticated ? 'user' : 'guest',
        userId: actor.userId,
        channel: 'chat',
        question: dto.message,
        status: 'error',
        durationMs,
        errorCode: 'INTERNAL_ERROR',
      });
      const raw = err instanceof Error ? err.message : 'Unknown AI error';
      this.logger.error(
        `AI chat failed: ${redactAiSecrets(raw, this.config).slice(0, 240)}`,
      );
      throw err;
    }
  }

  async streamChat(
    dto: AiChatRequestDto,
    user: Partial<AuthenticatedUser> | null | undefined,
    emit: (event: AiStreamEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    this.assertEnabled();
    const startedAt = Date.now();

    const { actor, toolCtx, tools, currentProvince } = await this.prepareRun(dto, user, (progress) => {
      emit({
        event: 'status',
        data: {
          stage: progress.stage,
          tool: progress.tool,
          label: progress.label,
        },
      });
    });

    try {
      const response = await runLocaAgentGraph({
        message: dto.message,
        history: dto.history,
        userLocation: dto.context?.userLocation ?? null,
        discoveryMode: dto.context?.discoveryMode ?? 'both',
        modeHint: dto.context?.modeHint ?? 'planning',
        currentProvince,
        toolCtx,
        tools,
        config: this.config,
        llmRouter: this.llmRouter,
        signal,
        onStatus: (status) => {
          emit({ event: 'status', data: status });
        },
        onDelta: (delta) => {
          emit({ event: 'delta', data: delta });
        },
        onStructured: (structured) => {
          emit({ event: 'structured', data: structured });
        },
      });

      void this.aiUsageService?.recordUsage({
        actorType: actor.isAuthenticated ? 'user' : 'guest',
        userId: actor.userId,
        channel: 'stream',
        question: dto.message,
        status: response.meta.outOfScope ? 'out_of_scope' : 'success',
        providerUsed: response.meta.providerUsed,
        modelName: response.meta.modelName ?? null,
        failoverOccurred: response.meta.failoverOccurred,
        retrievalMode: response.meta.retrievalMode,
        stepsUsed: response.meta.stepsUsed,
        inputTokens: response.meta.usage?.inputTokens ?? 0,
        outputTokens: response.meta.usage?.outputTokens ?? 0,
        totalTokens: response.meta.usage?.totalTokens ?? 0,
        tokenEstimated: Boolean(response.meta.usage?.estimated),
        durationMs: response.meta.durationMs,
      });

      if (!signal?.aborted) {
        emit({
          event: 'done',
          data: { meta: response.meta },
        });
      }
    } catch (err) {
      const durationMs = Math.max(0, Date.now() - startedAt);
      if (signal?.aborted || isAbortError(err)) {
        void this.aiUsageService?.recordUsage({
          actorType: actor.isAuthenticated ? 'user' : 'guest',
          userId: actor.userId,
          channel: 'stream',
          question: dto.message,
          status: 'aborted',
          durationMs,
          errorCode: 'ABORTED',
        });
        return;
      }

      if (err instanceof AiStreamInterruptedError) {
        void this.aiUsageService?.recordUsage({
          actorType: actor.isAuthenticated ? 'user' : 'guest',
          userId: actor.userId,
          channel: 'stream',
          question: dto.message,
          status: 'interrupted',
          durationMs,
          errorCode: 'STREAM_INTERRUPTED',
        });
        emit({
          event: 'error',
          data: {
            code: 'STREAM_INTERRUPTED',
            message:
              'Phản hồi của Trợ lý LOCA bị ngắt giữa chừng. Vui lòng thử lại sau ít phút.',
            retryable: true,
          },
        });
        return;
      }

      if (err instanceof AiUnavailableError) {
        const payload = this.formatUnavailablePayload(err);
        void this.aiUsageService?.recordUsage({
          actorType: actor.isAuthenticated ? 'user' : 'guest',
          userId: actor.userId,
          channel: 'stream',
          question: dto.message,
          status:
            payload.code === 'RATE_LIMITED' ? 'rate_limited' : 'unavailable',
          durationMs,
          errorCode: payload.code,
        });
        emit({
          event: 'error',
          data: payload,
        });
        return;
      }

      void this.aiUsageService?.recordUsage({
        actorType: actor.isAuthenticated ? 'user' : 'guest',
        userId: actor.userId,
        channel: 'stream',
        question: dto.message,
        status: 'error',
        durationMs,
        errorCode: 'INTERNAL_ERROR',
      });
      const raw = err instanceof Error ? err.message : 'Unknown AI stream error';
      this.logger.error(
        `AI stream failed: ${redactAiSecrets(raw, this.config).slice(0, 240)}`,
      );
      emit({
        event: 'error',
        data: {
          code: 'INTERNAL_ERROR',
          message:
            'Đã xảy ra sự cố khi xử lý yêu cầu. Vui lòng thử lại sau ít phút.',
          retryable: true,
        },
      });
    }
  }
}
