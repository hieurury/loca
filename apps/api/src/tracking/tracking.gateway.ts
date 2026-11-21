import { Subject } from 'rxjs';
import {OnlinePresenceService} from './online-presence.service.js';
import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { socketCorsOrigin } from '../common/cors-origin.js';
import { RedisGeoService, LocationPayload } from './redis-geo.service.js';

@WebSocketGateway({
  cors: {
    origin: socketCorsOrigin,
    credentials: true,
  },
  namespace: '/tracking',
})
export class TrackingGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(TrackingGateway.name);

  private readonly mapEvents = new Subject<{ type: 'position' | 'status'; data: LocationPayload | { serviceId: string; status: string; isActive: boolean } }>();
  readonly serviceMapEvents = this.mapEvents.asObservable();

  @WebSocketServer()
  server: Server;

  constructor(private readonly redisGeoService: RedisGeoService,private readonly onlinePresence:OnlinePresenceService) {}

  afterInit() {
    this.logger.log('Tracking WebSocket Gateway đã sẵn sàng tại namespace [/tracking]');

    // Lắng nghe Redis Pub/Sub để phát tán sự kiện tới tất cả client đang kết nối
    const subClient = this.redisGeoService.getSubscriberClient();
    if (subClient) {
      subClient.subscribe('loca:chan:location_updated','loca:chan:presence_changed', (err) => {
        if (err) {
          this.logger.error(`Lỗi subscribe Redis Pub/Sub: ${err.message}`);
        } else {
          this.logger.log('Tracking Gateway đã đăng ký nhận kênh [loca:chan:location_updated]');
        }
      });

      subClient.on('message', async (channel, message) => {
        if(channel==='loca:chan:presence_changed'){try{this.broadcastServiceStatusChanged(JSON.parse(message))}catch{}return;}
        if (channel === 'loca:chan:location_updated') {
          try {
            const payload = JSON.parse(message);
            // Broadcast sự kiện service:moved tới toàn bộ client đang mở bản đồ
            if((await this.onlinePresence.visibleIds()).includes(payload.serviceId))this.broadcastServiceMoved(payload);
          } catch (e) {
            // ignore parse error
          }
        }
      });
    }
  }

  handleConnection(client: any) {
    this.logger.log(`Client kết nối WebSocket Tracking: ${client.id}`);
  }

  handleDisconnect(client: any) {
    this.logger.log(`Client ngắt kết nối WebSocket Tracking: ${client.id}`);
  }

  /**
   * Client đăng ký theo dõi khu vực quanh tọa độ hiện tại.
   * Server truy vấn ngay Redis Geo và trả về danh sách xe nóng tức thì trong < 1ms.
   */
  @SubscribeMessage('subscribe:area')
  async handleSubscribeArea(
    @ConnectedSocket() client: any,
    @MessageBody() data: { lat: number; lng: number; radiusKm?: number },
  ) {
    if (!data || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
      return { status: 'error', message: 'Tọa độ không hợp lệ' };
    }

    const radius = data.radiusKm || 5.0;
    // Lấy danh sách các xe live tức thì từ Redis Geo
    const online=new Set(await this.onlinePresence.visibleIds());
    const liveServices = await this.redisGeoService.getNearbyServices(data.lat, data.lng, radius);

    // Trả về cho riêng client này danh sách tọa độ live mới nhất
    client.emit('area:initial_live_services', {
      center: { lat: data.lat, lng: data.lng },
      radiusKm: radius,
      items: liveServices.filter(s=>online.has(s.id)),
    });

    return { status: 'ok', count: liveServices.filter(s=>online.has(s.id)).length };
  }

  /**
   * Driver hoặc Simulator bắn vị trí trực tiếp qua WebSocket
   */
  @SubscribeMessage('driver:ping_location')
  async handleDriverPing(
    @ConnectedSocket() client: any,
    @MessageBody() payload: LocationPayload,
  ) {
    return {status:'error',message:'Gửi vị trí qua PATCH /services/:id/presence có xác thực chủ dịch vụ.'};
  }

  /**
   * Cho phép các service khác gọi broadcast trực tiếp nếu cần
   */
  broadcastServiceStatusChanged(payload: { serviceId: string; status: string; isActive: boolean }) {
    this.server?.emit('service:status_changed', payload);
    this.mapEvents.next({ type: 'status', data: payload });
  }

  broadcastServiceMoved(payload: LocationPayload) {
    if (this.server) {
      this.server.emit('service:moved', payload);
    }
    const { serviceId, lat, lng, updatedAt } = payload;
    this.mapEvents.next({ type: 'position', data: { serviceId, lat, lng, updatedAt } });
  }
}
