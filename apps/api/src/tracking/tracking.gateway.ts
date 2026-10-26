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
import { RedisGeoService, LocationPayload } from './redis-geo.service.js';

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/tracking',
})
export class TrackingGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(TrackingGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(private readonly redisGeoService: RedisGeoService) {}

  afterInit() {
    this.logger.log('Tracking WebSocket Gateway đã sẵn sàng tại namespace [/tracking]');

    // Lắng nghe Redis Pub/Sub để phát tán sự kiện tới tất cả client đang kết nối
    const subClient = this.redisGeoService.getSubscriberClient();
    if (subClient) {
      subClient.subscribe('loca:chan:location_updated', (err) => {
        if (err) {
          this.logger.error(`Lỗi subscribe Redis Pub/Sub: ${err.message}`);
        } else {
          this.logger.log('Tracking Gateway đã đăng ký nhận kênh [loca:chan:location_updated]');
        }
      });

      subClient.on('message', (channel, message) => {
        if (channel === 'loca:chan:location_updated') {
          try {
            const payload = JSON.parse(message);
            // Broadcast sự kiện service:moved tới toàn bộ client đang mở bản đồ
            this.server.emit('service:moved', payload);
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
    const liveServices = await this.redisGeoService.getNearbyServices(data.lat, data.lng, radius);

    // Trả về cho riêng client này danh sách tọa độ live mới nhất
    client.emit('area:initial_live_services', {
      center: { lat: data.lat, lng: data.lng },
      radiusKm: radius,
      items: liveServices,
    });

    return { status: 'ok', count: liveServices.length };
  }

  /**
   * Driver hoặc Simulator bắn vị trí trực tiếp qua WebSocket
   */
  @SubscribeMessage('driver:ping_location')
  async handleDriverPing(
    @ConnectedSocket() client: any,
    @MessageBody() payload: LocationPayload,
  ) {
    if (!payload || !payload.serviceId) {
      return { status: 'error', message: 'Thiếu thông tin serviceId' };
    }

    // Ghi vào Redis Geo (tự động publish ra kênh Pub/Sub và broadcast tới các client)
    await this.redisGeoService.updateLocation(payload);
    return { status: 'ok' };
  }

  /**
   * Cho phép các service khác gọi broadcast trực tiếp nếu cần
   */
  broadcastServiceStatusChanged(payload: { serviceId: string; status: string; isActive: boolean }) {
    this.server?.emit('service:status_changed', payload);
  }

  broadcastServiceMoved(payload: LocationPayload) {
    if (this.server) {
      this.server.emit('service:moved', payload);
    }
  }
}
