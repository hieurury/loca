import { Inject, Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer, type OnGatewayConnection } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { JwtStrategy } from '../auth/strategies/jwt.strategy.js';
import type { Server, Socket } from 'socket.io';
import { socketCorsOrigin } from '../common/cors-origin.js';
import { sessionEvents } from '../auth/session-events.js';

@WebSocketGateway({
  namespace: '/connections',
  cors: { origin: socketCorsOrigin, credentials: true },
})
export class BookingGateway implements OnGatewayConnection {
 @WebSocketServer() server:Server;
 constructor(@Inject(JwtService) private readonly jwt:JwtService,@Inject(JwtStrategy) private readonly auth:JwtStrategy) {
   sessionEvents.on('session:revoked', (sessionId: string) => this.disconnectSession(sessionId));
   sessionEvents.on('user:revoked', ({ userId, exceptSessionId }: { userId: string; exceptSessionId?: string }) => {
     void this.disconnectUser(userId, exceptSessionId);
   });
 }
 async handleConnection(client:Socket) {
  try {
   const token=client.handshake.auth?.token;
   if(typeof token!=='string') throw new Error('unauthorized');
   const payload=await this.jwt.verifyAsync(token);
   const u=await this.auth.validate(payload);
   client.data.actor=u.id;
   client.data.sessionId=u.sessionId;
   await client.join(`user:${u.id}`);
   await client.join(`session:${u.sessionId}`);
   // No client-supplied room names, no private location broadcast. Token expiry ends socket.
   const wait=Math.max(0,payload.exp*1000-Date.now());
   if(!Number.isFinite(wait)||wait<=0) throw new Error('expired');
   const timer=setTimeout(()=>client.disconnect(true),Math.min(wait,2147483647)); timer.unref();
   client.on('disconnect',()=>clearTimeout(timer));
  } catch { client.disconnect(true); }
 }
 disconnectSession(sessionId: string) {
   this.server?.in(`session:${sessionId}`).disconnectSockets(true);
 }
 async disconnectUser(userId: string, exceptSessionId?: string) {
   if (!this.server) return;
   if (!exceptSessionId) {
     this.server.in(`user:${userId}`).disconnectSockets(true);
     return;
   }
   const sockets = await this.server.in(`user:${userId}`).fetchSockets();
   for (const s of sockets) {
     if (s.data?.sessionId !== exceptSessionId) {
       s.disconnect(true);
     }
   }
 }
 changed() { this.server?.emit('connections:changed',{refresh:true}); }
}
