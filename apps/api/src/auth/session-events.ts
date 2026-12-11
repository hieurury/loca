import { EventEmitter } from 'node:events';

export const sessionEvents = new EventEmitter();
sessionEvents.setMaxListeners(20);

export function emitSessionRevoked(sessionId: string) {
  sessionEvents.emit('session:revoked', sessionId);
}

export function emitUserSessionsRevoked(userId: string, exceptSessionId?: string) {
  sessionEvents.emit('user:revoked', { userId, exceptSessionId });
}
