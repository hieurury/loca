import {
  AIMessage,
  type BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';
import type { ToolCall } from '@langchain/core/messages/tool';
import type { StructuredToolInterface } from '@langchain/core/tools';
import {
  Annotation,
  END,
  messagesStateReducer,
  START,
  StateGraph,
} from '@langchain/langgraph';
import type { AiConfig, AiProviderId } from '../ai.config.js';
import {
  extractMessageText,
  extractTokenUsage,
  LlmRouterService,
} from '../providers/index.js';
import {
  type AiToolExecutionContext,
  type GroundedEntity,
  type ItineraryDay,
  type MissingDataItem,
  type RetrievalMode,
} from '../tools/index.js';
import {
  type AiChatResponse,
  type AiResponseMeta,
  type AiStreamDeltaPayload,
  type AiStreamStatusPayload,
  type AiStructuredPayload,
  verifyGrounding,
} from './grounding-verifier.js';
import {
  assessPromptScope,
  MIXED_INTENT_REINFORCEMENT_PROMPT,
  OUT_OF_SCOPE_REFUSAL_MESSAGE,
} from './scope-guard.js';
import { buildLocaSystemPrompt } from './system-prompt.js';

const MAX_TOOL_OUTPUT_CHARS = 12_000;

export interface LocaChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface LocaRunOptions {
  message: string;
  history?: LocaChatHistoryTurn[];
  userLocation?: { lat: number; lng: number } | null;
  discoveryMode?: 'tourism' | 'services' | 'both';
  modeHint?: 'planning' | 'realtime';
  currentProvince?: string | null;
  toolCtx: AiToolExecutionContext;
  tools: StructuredToolInterface[];
  config: Pick<AiConfig, 'maxToolSteps'>;
  llmRouter: Pick<LlmRouterService, 'stream'> &
    Partial<Pick<LlmRouterService, 'getToolExecutorProvider'>>;
  signal?: AbortSignal;
  onStatus?: (payload: AiStreamStatusPayload) => void;
  onDelta?: (payload: AiStreamDeltaPayload) => void;
  onStructured?: (payload: AiStructuredPayload) => void;
}

export const LocaAgentAnnotation = Annotation.Root({
  messages: Annotation<BaseMessage[]>({
    reducer: messagesStateReducer,
    default: () => [],
  }),
  stepCount: Annotation<number>({
    reducer: (_prev, next) => next,
    default: () => 0,
  }),
  evidenceRegistry: Annotation<Record<string, GroundedEntity>>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  proposedItinerary: Annotation<ItineraryDay[] | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  missingData: Annotation<MissingDataItem[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),
  routeCallsCount: Annotation<number>({
    reducer: (_prev, next) => next,
    default: () => 0,
  }),
  providerUsed: Annotation<AiProviderId | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  failoverOccurred: Annotation<boolean>({
    reducer: (prev, next) => prev || next,
    default: () => false,
  }),
  retrievalMode: Annotation<RetrievalMode>({
    reducer: (_prev, next) => next,
    default: () => 'postgis_lexical',
  }),
  answer: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => '',
  }),
  structured: Annotation<AiStructuredPayload | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
});

export type LocaAgentState = typeof LocaAgentAnnotation.State;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Request aborted', 'AbortError');
  }
}

function isAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'AbortError';
}

function serializeToolOutput(value: unknown): string {
  let raw: string;
  if (typeof value === 'string') {
    raw = value;
  } else {
    try {
      raw = JSON.stringify(value) ?? '';
    } catch {
      raw = '{"error":"Không thể tuần tự hóa kết quả công cụ."}';
    }
  }
  if (raw.length <= MAX_TOOL_OUTPUT_CHARS) {
    return raw;
  }
  return `${raw.slice(0, MAX_TOOL_OUTPUT_CHARS - 3)}...`;
}

function readMessageToolCalls(msg: BaseMessage | undefined): ToolCall[] {
  if (!msg || typeof msg !== 'object') return [];
  const raw = (msg as Partial<AIMessage>).tool_calls;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (tc): tc is ToolCall =>
      Boolean(tc) &&
      typeof tc === 'object' &&
      typeof tc.name === 'string' &&
      tc.name.trim().length > 0,
  );
}

function formatErrorReason(err: unknown): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message.slice(0, 240);
  }
  return 'Công cụ tạm thời gặp lỗi khi xử lý tham số.';
}

export async function runLocaAgentGraph(
  options: LocaRunOptions,
): Promise<AiChatResponse> {
  const { toolCtx, tools, config, llmRouter, signal } = options;
  throwIfAborted(signal);
  const maxToolSteps = Math.max(1, config.maxToolSteps);
  const startedAt = Date.now();
  const toolByName = new Map(tools.map((t) => [t.name, t]));
  let streamedDeltaChars = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let hasEstimatedUsage = false;
  let lastModelName: string | null = null;

  const estimateMessagesTokens = (msgs: BaseMessage[]): number => {
    let chars = 0;
    for (const m of msgs) {
      chars += extractMessageText(m.content).length;
    }
    return Math.max(1, Math.ceil(chars / 4));
  };

  const scopeAssessment = assessPromptScope(options.message);
  if (scopeAssessment.decision === 'block_off_topic') {
    const emptyStructured: AiStructuredPayload = {
      itinerary: [],
      references: [],
      missingData: [],
      actions: [],
    };
    options.onDelta?.({ text: OUT_OF_SCOPE_REFUSAL_MESSAGE });
    options.onStructured?.(emptyStructured);
    return {
      answer: OUT_OF_SCOPE_REFUSAL_MESSAGE,
      ...emptyStructured,
      meta: {
        providerUsed: null,
        modelName: null,
        failoverOccurred: false,
        retrievalMode: toolCtx.retrievalMode,
        stepsUsed: 0,
        durationMs: Math.max(0, Date.now() - startedAt),
        outOfScope: true,
        usage: {
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          estimated: false,
        },
      },
    };
  }

  const deferStreamingUntilVerified =
    scopeAssessment.decision === 'mixed_intent_reinforce';

  const systemPrompt = buildLocaSystemPrompt({
    actor: toolCtx.actor,
    userLocation: options.userLocation ?? null,
    radarRadiusKm: toolCtx.radarRadiusKm ?? null,
    discoveryMode: options.discoveryMode ?? 'both',
    modeHint: options.modeHint ?? 'planning',
    currentProvince: options.currentProvince ?? null,
  });

  const initialMessages: BaseMessage[] = [new SystemMessage(systemPrompt)];
  if (Array.isArray(options.history)) {
    for (const turn of options.history.slice(-10)) {
      const content = turn.content.trim();
      if (!content) continue;
      if (turn.role === 'user') {
        initialMessages.push(new HumanMessage(content));
      } else if (turn.role === 'assistant') {
        initialMessages.push(new AIMessage(content));
      }
    }
  }
  initialMessages.push(new HumanMessage(options.message.trim()));
  if (deferStreamingUntilVerified) {
    initialMessages.push(new SystemMessage(MIXED_INTENT_REINFORCEMENT_PROMPT));
  }

  const agentNode = async (
    state: LocaAgentState,
  ): Promise<Partial<LocaAgentState>> => {
    throwIfAborted(signal);

    if (state.stepCount === 0) {
      options.onStatus?.({
        stage: 'planning',
        tool: 'planner',
        label: 'Đang phân tích yêu cầu và chuẩn bị tra cứu LOCA...',
      });
    }

    const reachedStepLimit = state.stepCount >= maxToolSteps;
    const messagesForModel = reachedStepLimit
      ? [
          ...state.messages,
          new SystemMessage(
            'Đã đạt giới hạn bước tra cứu công cụ. Hãy tổng hợp ngay câu trả lời cuối cùng CHỈ dựa trên các dữ liệu công cụ đã có và thông báo rõ các hạng mục còn thiếu (nếu có).',
          ),
        ]
      : state.messages;

    let finalMessage: AIMessage | null = null;
    let providerUsed: AiProviderId | null = state.providerUsed;
    let failoverOccurred = state.failoverOccurred;

    const executorProvider =
      typeof llmRouter.getToolExecutorProvider === 'function'
        ? llmRouter.getToolExecutorProvider()
        : null;
    const isToolDispatchStep =
      !reachedStepLimit && tools.length > 0 && state.stepCount === 0;
    const preferredProvider =
      isToolDispatchStep && executorProvider ? executorProvider : undefined;

    for await (const ev of llmRouter.stream(messagesForModel, {
      tools: reachedStepLimit || tools.length === 0 ? undefined : tools,
      signal,
      preferredProvider,
    })) {
      throwIfAborted(signal);
      if (ev.type === 'delta') {
        if (!deferStreamingUntilVerified && ev.text.length > 0) {
          streamedDeltaChars += ev.text.length;
          options.onDelta?.({ text: ev.text });
        }
        continue;
      }
      finalMessage = ev.message;
      providerUsed = ev.providerUsed;
      lastModelName = ev.modelName || lastModelName;
      failoverOccurred = failoverOccurred || ev.failoverOccurred;
      const stepUsage = ev.tokenUsage ?? extractTokenUsage(ev.message);
      if (stepUsage && stepUsage.totalTokens > 0) {
        totalInputTokens += stepUsage.inputTokens;
        totalOutputTokens += stepUsage.outputTokens;
      } else {
        hasEstimatedUsage = true;
        const estIn = estimateMessagesTokens(messagesForModel);
        const estOutChars =
          extractMessageText(ev.message?.content).length +
          JSON.stringify(readMessageToolCalls(ev.message)).length;
        const estOut = Math.max(1, Math.ceil(estOutChars / 4));
        totalInputTokens += estIn;
        totalOutputTokens += estOut;
      }
    }

    const resolvedMessage =
      finalMessage ?? new AIMessage({ content: '' });

    return {
      messages: [resolvedMessage],
      providerUsed,
      failoverOccurred,
    };
  };

  const toolsNode = async (
    state: LocaAgentState,
  ): Promise<Partial<LocaAgentState>> => {
    throwIfAborted(signal);
    const lastMessage = state.messages[state.messages.length - 1];
    const toolCalls = readMessageToolCalls(lastMessage);
    const toolMessages: ToolMessage[] = [];

    for (let i = 0; i < toolCalls.length; i += 1) {
      throwIfAborted(signal);
      const call = toolCalls[i]!;
      const toolCallId =
        typeof call.id === 'string' && call.id.trim().length > 0
          ? call.id
          : `loca_call_${state.stepCount}_${i}`;
      const matchedTool = toolByName.get(call.name);

      if (!matchedTool) {
        toolMessages.push(
          new ToolMessage({
            tool_call_id: toolCallId,
            name: call.name,
            content: JSON.stringify({
              error:
                'Công cụ này không tồn tại hoặc không thuộc quyền truy cập của phiên hiện tại.',
            }),
          }),
        );
        continue;
      }

      try {
        const result = await matchedTool.invoke(call.args ?? {}, { signal });
        toolMessages.push(
          new ToolMessage({
            tool_call_id: toolCallId,
            name: call.name,
            content: serializeToolOutput(result),
          }),
        );
      } catch (err) {
        if (isAbortLikeError(err) || signal?.aborted) {
          throw err;
        }
        toolMessages.push(
          new ToolMessage({
            tool_call_id: toolCallId,
            name: call.name,
            content: JSON.stringify({
              error: formatErrorReason(err),
            }),
          }),
        );
      }
    }

    return {
      messages: toolMessages,
      stepCount: state.stepCount + 1,
      evidenceRegistry: Object.fromEntries(toolCtx.evidenceRegistry.entries()),
      proposedItinerary: toolCtx.proposedItinerary,
      missingData: [...toolCtx.missingData],
      routeCallsCount: toolCtx.routeCallsCount,
      retrievalMode: toolCtx.retrievalMode,
    };
  };

  const routeAfterAgent = (
    state: LocaAgentState,
  ): 'tools' | 'verify_grounding' => {
    const lastMessage = state.messages[state.messages.length - 1];
    const toolCalls = readMessageToolCalls(lastMessage);
    if (toolCalls.length > 0 && state.stepCount < maxToolSteps) {
      return 'tools';
    }
    return 'verify_grounding';
  };

  const verifyGroundingNode = (
    state: LocaAgentState,
  ): Partial<LocaAgentState> => {
    throwIfAborted(signal);
    options.onStatus?.({
      stage: 'verifying',
      tool: 'verify_grounding',
      label: 'Đang kiểm chứng địa điểm công khai và hoàn thiện gợi ý...',
    });

    const lastMessage = state.messages[state.messages.length - 1];
    const rawAnswer = extractMessageText(lastMessage?.content);
    const verified = verifyGrounding({
      rawAnswer,
      ctx: toolCtx,
      userMessage: options.message,
    });

    return {
      answer: verified.answer,
      structured: verified.structured,
      retrievalMode: toolCtx.retrievalMode,
      missingData: verified.structured.missingData,
      proposedItinerary:
        verified.structured.itinerary.length > 0
          ? verified.structured.itinerary
          : null,
    };
  };

  const finalizeNode = (state: LocaAgentState): Partial<LocaAgentState> => {
    throwIfAborted(signal);
    const structured: AiStructuredPayload = state.structured ?? {
      itinerary: [],
      references: [],
      missingData: [],
      actions: [],
    };
    if (streamedDeltaChars === 0 && state.answer.trim().length > 0) {
      streamedDeltaChars += state.answer.length;
      options.onDelta?.({ text: state.answer });
    }
    options.onStructured?.(structured);
    return {};
  };

  const compiled = new StateGraph(LocaAgentAnnotation)
    .addNode('agent', agentNode)
    .addNode('tools', toolsNode)
    .addNode('verify_grounding', verifyGroundingNode)
    .addNode('finalize', finalizeNode)
    .addEdge(START, 'agent')
    .addConditionalEdges('agent', routeAfterAgent, {
      tools: 'tools',
      verify_grounding: 'verify_grounding',
    })
    .addEdge('tools', 'agent')
    .addEdge('verify_grounding', 'finalize')
    .addEdge('finalize', END)
    .compile();

  const finalState = await compiled.invoke(
    {
      messages: initialMessages,
      retrievalMode: toolCtx.retrievalMode,
    },
    { signal },
  );

  const structured: AiStructuredPayload = finalState.structured ?? {
    itinerary: [],
    references: [],
    missingData: [],
    actions: [],
  };

  const meta: AiResponseMeta = {
    providerUsed: finalState.providerUsed ?? null,
    modelName: lastModelName,
    failoverOccurred: Boolean(finalState.failoverOccurred),
    retrievalMode: finalState.retrievalMode ?? toolCtx.retrievalMode,
    stepsUsed: finalState.stepCount ?? 0,
    durationMs: Math.max(0, Date.now() - startedAt),
    usage: {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      totalTokens: totalInputTokens + totalOutputTokens,
      estimated: hasEstimatedUsage,
    },
  };

  return {
    answer: finalState.answer ?? '',
    itinerary: structured.itinerary,
    references: structured.references,
    missingData: structured.missingData,
    actions: structured.actions,
    ...(structured.tourDraft ? { tourDraft: structured.tourDraft } : {}),
    meta,
  };
}
