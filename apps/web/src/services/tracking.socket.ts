import { io, Socket } from 'socket.io-client';
import { ref } from 'vue';

export interface ServiceMovedEvent {
  serviceId: string;
  lat: number;
  lng: number;
  bearing?: number;
  speedKmH?: number;
  status?: string;
  isActive?: boolean;
  name?: string;
  updatedAt?: number;
}

export interface AreaInitialServicesEvent {
  center: { lat: number; lng: number };
  radiusKm: number;
  items: Array<{
    id: string;
    latitude: number;
    longitude: number;
    distanceMeters: number;
    meta: Record<string, string>;
  }>;
}

class TrackingSocketService {
  private socket: Socket | null = null;
  public isConnected = ref(false);
  private listeners: {
    serviceMoved: Array<(evt: ServiceMovedEvent) => void>;
    statusChanged: Array<(evt: any) => void>;
    initialServices: Array<(evt: AreaInitialServicesEvent) => void>;
  } = {
    serviceMoved: [],
    statusChanged: [],
    initialServices: [],
  };

  /**
   * Khởi tạo kết nối WebSocket với Namespace /tracking
   */
  connect(): void {
    if (this.socket && this.socket.connected) return;

    // Lấy URL từ biến môi trường hoặc mặc định backend API localhost:3000
    const apiUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';
    const socketUrl = apiUrl.replace(/\/api\/?$/, '');

    this.socket = io(`${socketUrl}/tracking`, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    this.socket.on('connect', () => {
      console.log('[TrackingSocket] Đã kết nối WebSocket thành công tới namespace /tracking:', this.socket?.id);
      this.isConnected.value = true;
    });

    this.socket.on('disconnect', (reason) => {
      console.warn('[TrackingSocket] Mất kết nối WebSocket:', reason);
      this.isConnected.value = false;
    });

    this.socket.on('connect_error', (err) => {
      console.error('[TrackingSocket] Lỗi kết nối WebSocket:', err.message);
      this.isConnected.value = false;
    });

    // Nhận delta xe di chuyển thời gian thực từ Redis Pub/Sub broadcast
    this.socket.on('service:moved', (data: ServiceMovedEvent) => {
      for (const cb of this.listeners.serviceMoved) {
        cb(data);
      }
    });

    // Nhận sự kiện thay đổi trạng thái đóng/mở/bận
    this.socket.on('service:status_changed', (data: any) => {
      for (const cb of this.listeners.statusChanged) {
        cb(data);
      }
    });

    // Nhận snapshot nóng ban đầu khi đăng ký khu vực
    this.socket.on('area:initial_live_services', (data: AreaInitialServicesEvent) => {
      for (const cb of this.listeners.initialServices) {
        cb(data);
      }
    });
  }

  /**
   * Đăng ký theo dõi vị trí quanh tọa độ (lat, lng, radiusKm)
   */
  subscribeArea(lat: number, lng: number, radiusKm = 5.0): void {
    if (this.socket && this.socket.connected) {
      this.socket.emit('subscribe:area', { lat, lng, radiusKm });
    }
  }

  /**
   * Đăng ký callback khi có xe di chuyển
   */
  onServiceMoved(cb: (evt: ServiceMovedEvent) => void): () => void {
    this.listeners.serviceMoved.push(cb);
    return () => {
      this.listeners.serviceMoved = this.listeners.serviceMoved.filter((l) => l !== cb);
    };
  }

  /**
   * Đăng ký callback khi xe thay đổi trạng thái
   */
  onStatusChanged(cb: (evt: any) => void): () => void {
    this.listeners.statusChanged.push(cb);
    return () => {
      this.listeners.statusChanged = this.listeners.statusChanged.filter((l) => l !== cb);
    };
  }

  /**
   * Đăng ký callback khi nhận snapshot Redis live
   */
  onInitialServices(cb: (evt: AreaInitialServicesEvent) => void): () => void {
    this.listeners.initialServices.push(cb);
    return () => {
      this.listeners.initialServices = this.listeners.initialServices.filter((l) => l !== cb);
    };
  }

  /**
   * Ngắt kết nối
   */
  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected.value = false;
    }
  }
}

export const trackingSocketService = new TrackingSocketService();
