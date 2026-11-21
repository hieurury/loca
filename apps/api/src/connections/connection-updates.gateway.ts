import {Inject} from '@nestjs/common';
import {WebSocketGateway,WebSocketServer,type OnGatewayConnection} from '@nestjs/websockets';
import {JwtService} from '@nestjs/jwt';
import {JwtStrategy} from '../auth/strategies/jwt.strategy.js';
import {DataSource} from 'typeorm';
import type {Server,Socket} from 'socket.io';
import { socketCorsOrigin } from '../common/cors-origin.js';

@WebSocketGateway({
  namespace: '/service-connections',
  cors: { origin: socketCorsOrigin, credentials: true },
})
export class ConnectionUpdatesGateway implements OnGatewayConnection {
 @WebSocketServer() server:Server;
 constructor(@Inject(JwtService)private readonly jwt:JwtService,@Inject(JwtStrategy)private readonly auth:JwtStrategy,@Inject(DataSource)private readonly db:DataSource){}
 async handleConnection(socket:Socket){
  try{
   const token=socket.handshake.auth?.token;if(typeof token!=='string')throw Error();
   const payload=await this.jwt.verifyAsync(token),user=await this.auth.validate(payload);
   const wait=payload.exp*1000-Date.now();if(!Number.isFinite(wait)||wait<=0)throw Error();
   await socket.join(`session:${user.sessionId}`);
   const timer=setTimeout(()=>socket.disconnect(true),Math.min(wait,2147483647));timer.unref();socket.on('disconnect',()=>clearTimeout(timer));
  }catch{socket.disconnect(true)}
 }
 async changed(id:string){
  const sessions: {id:string}[]=await this.db.query(`SELECT token.id FROM connection_workflows.sessions AS connection
   JOIN refresh_tokens token ON token.user_id IN (connection.customer_id,connection.provider_id)
   WHERE connection.id=$1 AND token.revoked_at IS NULL AND token.expires_at>clock_timestamp()`,[id]);
  if(!sessions.length)return;
  // Invalidation only. No message bodies/locations or client-chosen subscriptions.
  this.server?.to(sessions.map(session=>`session:${session.id}`)).emit('service-connections:changed',{sessionId:id});
 }
}
