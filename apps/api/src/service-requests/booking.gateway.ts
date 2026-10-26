import { Inject, Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer, type OnGatewayConnection } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import type { Server, Socket } from 'socket.io';
@WebSocketGateway({ namespace:'/connections', cors:{origin:(origin:string|undefined,callback:(error:Error|null,allowed?:boolean)=>void)=>{const allowed=(process.env.CORS_ORIGINS??'http://localhost:5173,http://localhost:5174').split(',').map(x=>x.trim()).filter(Boolean);callback(null,!origin||allowed.includes(origin));},credentials:true} })
export class BookingGateway implements OnGatewayConnection {
 @WebSocketServer() server:Server;
 constructor(@Inject(JwtService) private readonly jwt:JwtService,@Inject(DataSource) private readonly db:DataSource) {}
 async handleConnection(client:Socket) {
  try {
   const token=client.handshake.auth?.token;
   if(typeof token!=='string') throw new Error('unauthorized');
   const payload=await this.jwt.verifyAsync(token);
   const [u]=await this.db.query("SELECT id FROM users WHERE id=$1 AND deleted_at IS NULL AND status='ACTIVE'",[payload.sub]);
   if(!u) throw new Error('unauthorized');
   client.data.actor=u.id;
   // No client-supplied room names, no private location broadcast. Token expiry ends socket.
   const wait=Math.max(0,payload.exp*1000-Date.now());
   if(!Number.isFinite(wait)||wait<=0) throw new Error('expired');
   const timer=setTimeout(()=>client.disconnect(true),Math.min(wait,2147483647)); timer.unref();
   client.on('disconnect',()=>clearTimeout(timer));
  } catch { client.disconnect(true); }
 }
 changed() { this.server?.emit('connections:changed',{refresh:true}); }
}
