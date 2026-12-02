import { EventEmitter } from 'node:events';

export type RagSourceType = 'tourism' | 'service';
export type RagSyncAction = 'upsert' | 'delete';

export interface RagSyncEventPayload {
  sourceType: RagSourceType;
  sourceId: string;
  action: RagSyncAction;
}

const RAG_SYNC_EVENT = 'loca.ai.rag.sync';
const ragSyncEmitter = new EventEmitter();
ragSyncEmitter.setMaxListeners(20);

export function emitRagSyncEvent(payload: RagSyncEventPayload): void {
  if (!payload?.sourceId || typeof payload.sourceId !== 'string') {
    return;
  }
  try {
    ragSyncEmitter.emit(RAG_SYNC_EVENT, payload);
  } catch {
    // Sync events must never interrupt core domain writes.
  }
}

export function onRagSyncEvent(
  handler: (payload: RagSyncEventPayload) => void | Promise<void>,
): () => void {
  const listener = (payload: RagSyncEventPayload) => {
    void Promise.resolve(handler(payload)).catch(() => {
      // Errors inside async listeners are handled/logged locally without throwing.
    });
  };
  ragSyncEmitter.on(RAG_SYNC_EVENT, listener);
  return () => {
    ragSyncEmitter.off(RAG_SYNC_EVENT, listener);
  };
}
