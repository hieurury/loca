import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ConnectionsModule } from '../connections/connections.module.js';
import { FeedbackModule } from '../feedback/feedback.module.js';
import { MapModule } from '../map/map.module.js';
import { ServiceRequestsModule } from '../service-requests/service-requests.module.js';
import { ServicesModule } from '../services/services.module.js';
import { TourismModule } from '../tourism/tourism.module.js';
import { ToursModule } from '../tours/tours.module.js';
import { TrackingModule } from '../tracking/tracking.module.js';
import { AiAdminController } from './ai-admin.controller.js';
import { AiAgentService } from './ai-agent.service.js';
import { AiUsageService } from './ai-usage.service.js';
import { type AiConfig, loadAiConfig } from './ai.config.js';
import { AiController } from './ai.controller.js';
import { AI_CONFIG_TOKEN } from './ai.dto.js';
import { AiRateLimitGuard } from './guards/ai-rate-limit.guard.js';
import { LlmRouterService } from './providers/index.js';
import {
  EmbeddingService,
  HybridRetrieverService,
  RagIndexerService,
} from './rag/index.js';
import { GeocodeCacheService } from './tools/index.js';

@Module({
  imports: [
    TrackingModule,
    AuthModule,
    MapModule,
    ServicesModule,
    TourismModule,
    ToursModule,
    FeedbackModule,
    ConnectionsModule,
    ServiceRequestsModule,
  ],
  controllers: [AiController, AiAdminController],
  providers: [
    {
      provide: AI_CONFIG_TOKEN,
      useFactory: (): AiConfig => loadAiConfig(),
    },
    {
      provide: LlmRouterService,
      useFactory: (config: AiConfig): LlmRouterService =>
        new LlmRouterService({ config }),
      inject: [AI_CONFIG_TOKEN],
    },
    EmbeddingService,
    RagIndexerService,
    HybridRetrieverService,
    GeocodeCacheService,
    AiRateLimitGuard,
    AiUsageService,
    AiAgentService,
  ],
  exports: [
    AiAgentService,
    AiUsageService,
    LlmRouterService,
    EmbeddingService,
    RagIndexerService,
    HybridRetrieverService,
  ],
})
export class AiModule {}
