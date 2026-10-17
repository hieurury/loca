import { ref, computed } from 'vue';
import { mapService } from './map.service.js';
import type { NearbyServiceItem } from './service.service.js';

export type VehicleType = 'bike' | 'car';

export interface NavigationSessionState {
  isActive: boolean;
  isLoading: boolean;
  service: NearbyServiceItem | null;
  originCoords: [number, number] | null; // [lng, lat]
  destinationCoords: [number, number] | null; // [lng, lat]
  vehicle: VehicleType;
  routeCoordinates: [number, number][]; // [lng, lat][]
  distanceMeters: number;
  durationSeconds: number;
  distanceText: string;
  durationText: string;
  isNearApproach: boolean; // Khoảng cách <= 100m
  lastRerouteTime: number;
  lastRerouteTarget: [number, number] | null;
  errorMessage: string | null;
}

/**
 * Tính khoảng cách (mét) giữa 2 tọa độ [lng, lat]
 */
function calculateDistanceMeters(c1: [number, number], c2: [number, number]): number {
  const R = 6371e3;
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180;
  const dLng = ((c2[0] - c1[0]) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((c1[1] * Math.PI) / 180) *
      Math.cos((c2[1] * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

class NavigationService {
  public session = ref<NavigationSessionState>({
    isActive: false,
    isLoading: false,
    service: null,
    originCoords: null,
    destinationCoords: null,
    vehicle: 'bike',
    routeCoordinates: [],
    distanceMeters: 0,
    durationSeconds: 0,
    distanceText: '',
    durationText: '',
    isNearApproach: false,
    lastRerouteTime: 0,
    lastRerouteTarget: null,
    errorMessage: null,
  });

  public isNavigating = computed(() => this.session.value.isActive);
  public isNearArrival = computed(() => this.session.value.isNearApproach);

  /**
   * Bắt đầu phiên điều hướng tới một cơ sở dịch vụ
   */
  async startNavigation(
    service: NearbyServiceItem,
    userCoords: [number, number],
    vehicle: 'bike' | 'car' = 'bike',
  ): Promise<boolean> {
    this.session.value.isActive = true;
    this.session.value.isLoading = true;
    this.session.value.errorMessage = null;
    this.session.value.service = service;
    this.session.value.originCoords = userCoords;
    this.session.value.destinationCoords = [service.longitude, service.latitude];
    this.session.value.vehicle = vehicle;
    this.session.value.lastRerouteTarget = [service.longitude, service.latitude];
    this.session.value.lastRerouteTime = Date.now();

    try {
      const result = await mapService.getDirections(userCoords, [service.longitude, service.latitude], vehicle);
      if (!result || result.coordinates.length === 0) {
        this.session.value.errorMessage = 'Không tìm thấy lộ trình di chuyển phù hợp';
        this.session.value.isLoading = false;
        return false;
      }

      this.session.value.routeCoordinates = result.coordinates;
      this.session.value.distanceMeters = result.distanceMeters;
      this.session.value.durationSeconds = result.durationSeconds;
      this.session.value.distanceText = result.distanceText;
      this.session.value.durationText = result.durationText;
      this.session.value.isNearApproach = result.distanceMeters <= 100;
      this.session.value.isLoading = false;
      return true;
    } catch (err: any) {
      console.error('[NavigationService] Lỗi khi tạo tuyến đường:', err);
      this.session.value.errorMessage = err?.message || 'Lỗi kết nối khi lấy tuyến đường';
      this.session.value.isLoading = false;
      return false;
    }
  }

  /**
   * Chuyển đổi phương tiện di chuyển (Xe máy / Ô tô)
   */
  async switchVehicle(newVehicle: VehicleType): Promise<boolean> {
    if (!this.session.value.isActive || !this.session.value.originCoords || !this.session.value.destinationCoords) {
      return false;
    }
    if (this.session.value.vehicle === newVehicle) return true;

    this.session.value.vehicle = newVehicle;
    this.session.value.isLoading = true;

    try {
      const result = await mapService.getDirections(
        this.session.value.originCoords,
        this.session.value.destinationCoords,
        newVehicle,
      );
      if (result) {
        this.session.value.routeCoordinates = result.coordinates;
        this.session.value.distanceMeters = result.distanceMeters;
        this.session.value.durationSeconds = result.durationSeconds;
        this.session.value.distanceText = result.distanceText;
        this.session.value.durationText = result.durationText;
        this.session.value.isNearApproach = result.distanceMeters <= 100;
        return true;
      }
      return false;
    } catch (err) {
      console.error('[NavigationService] Lỗi chuyển đổi phương tiện:', err);
      return false;
    } finally {
      this.session.value.isLoading = false;
    }
  }

  /**
   * Lắng nghe vị trí xe di động di chuyển qua WebSocket (Real-time Adaptive Rerouting)
   * Ngưỡng: >= 60m di chuyển và giãn cách tối thiểu 6s để bảo vệ hạn ngạch Goong API
   */
  async handleServiceMoved(serviceId: string, newCoords: [number, number]): Promise<boolean> {
    if (!this.session.value.isActive || !this.session.value.service) return false;
    if (this.session.value.service.id !== serviceId) return false;

    // Cập nhật tọa độ đích mới
    this.session.value.destinationCoords = newCoords;

    const lastTarget = this.session.value.lastRerouteTarget;
    const now = Date.now();
    const timeSinceLastReroute = (now - this.session.value.lastRerouteTime) / 1000;

    // Kiểm tra khoảng cách dịch chuyển của xe so với điểm chốt trước
    const distDelta = lastTarget ? calculateDistanceMeters(lastTarget, newCoords) : 999;

    // Nếu dịch chuyển >= 60m và đã trôi qua ít nhất 6 giây -> Tính lại lộ trình bám sát xe
    if (distDelta >= 60 && timeSinceLastReroute >= 6 && this.session.value.originCoords) {
      console.log(`[NavigationService] Xe dịch chuyển ${Math.round(distDelta)}m -> Kích hoạt Reroute lộ trình mới.`);
      this.session.value.lastRerouteTime = now;
      this.session.value.lastRerouteTarget = newCoords;

      try {
        const result = await mapService.getDirections(
          this.session.value.originCoords,
          newCoords,
          this.session.value.vehicle,
        );
        if (result && result.coordinates.length > 0) {
          this.session.value.routeCoordinates = result.coordinates;
          this.session.value.distanceMeters = result.distanceMeters;
          this.session.value.durationSeconds = result.durationSeconds;
          this.session.value.distanceText = result.distanceText;
          this.session.value.durationText = result.durationText;
          this.session.value.isNearApproach = result.distanceMeters <= 100;
          return true;
        }
      } catch (err) {
        console.warn('[NavigationService] Reroute ngầm thất bại:', err);
      }
    } else {
      // Trong thời gian chờ reroute, cập nhật khoảng cách ước lượng
      if (this.session.value.originCoords) {
        const approxDist = calculateDistanceMeters(this.session.value.originCoords, newCoords);
        this.session.value.isNearApproach = approxDist <= 100;
      }
    }

    return false;
  }

  /**
   * Cập nhật vị trí người dùng khi di chuyển
   */
  updateUserCoords(userCoords: [number, number]): void {
    if (!this.session.value.isActive) return;
    this.session.value.originCoords = userCoords;
    if (this.session.value.destinationCoords) {
      const dist = calculateDistanceMeters(userCoords, this.session.value.destinationCoords);
      this.session.value.isNearApproach = dist <= 100;
    }
  }

  /**
   * Hủy phiên điều hướng
   */
  stopNavigation(): void {
    this.session.value.isActive = false;
    this.session.value.isLoading = false;
    this.session.value.service = null;
    this.session.value.originCoords = null;
    this.session.value.destinationCoords = null;
    this.session.value.routeCoordinates = [];
    this.session.value.distanceMeters = 0;
    this.session.value.durationSeconds = 0;
    this.session.value.distanceText = '';
    this.session.value.durationText = '';
    this.session.value.isNearApproach = false;
    this.session.value.errorMessage = null;
  }
}

export const navigationService = new NavigationService();
