import { ref, computed } from 'vue';
import { mapService } from './map.service.js';
import type { NearbyServiceItem } from './service.service.js';

export type VehicleType = 'bike' | 'car';

export interface NavigationRouteLeg {
  id: string;
  role: 'customer' | 'driver';
  label: string;
  originLabel: string;
  destinationLabel: string;
  originCoords: [number, number];
  destinationCoords: [number, number];
  vehicle: VehicleType;
  coordinates: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
  distanceText: string;
  durationText: string;
}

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
  vehicleLeg?: NavigationRouteLeg | null;
  legs?: NavigationRouteLeg[];
  isNearApproach: boolean; // Khoảng cách <= 100m
  lastRerouteTime: number;
  lastRerouteTarget: [number, number] | null;
  lastVehicleRerouteTime?: number;
  lastVehicleRerouteOrigin?: [number, number] | null;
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
    vehicleLeg: null,
    legs: [],
    isNearApproach: false,
    lastRerouteTime: 0,
    lastRerouteTarget: null,
    lastVehicleRerouteTime: 0,
    lastVehicleRerouteOrigin: null,
    errorMessage: null,
  });

  public isNavigating = computed(() => this.session.value.isActive);
  public isNearArrival = computed(() => this.session.value.isNearApproach);

  private buildLeg(
    params: Omit<NavigationRouteLeg, 'coordinates' | 'distanceMeters' | 'durationSeconds' | 'distanceText' | 'durationText'>,
    result: {
      coordinates: [number, number][];
      distanceMeters: number;
      durationSeconds: number;
      distanceText: string;
      durationText: string;
    },
  ): NavigationRouteLeg {
    return {
      ...params,
      coordinates: result.coordinates,
      distanceMeters: result.distanceMeters,
      durationSeconds: result.durationSeconds,
      distanceText: result.distanceText,
      durationText: result.durationText,
    };
  }

  /**
   * Bắt đầu phiên điều hướng tới một cơ sở dịch vụ hoặc trạm dừng
   */
  async startNavigation(
    service: NearbyServiceItem,
    userCoords: [number, number],
    vehicle: 'bike' | 'car' = 'bike',
  ): Promise<boolean> {
    const stop = service.navigationStop;
    const destCoords: [number, number] = stop
      ? [stop.longitude, stop.latitude]
      : [service.longitude, service.latitude];
    const destLabel = stop ? stop.label : (service.name || 'Điểm đến');

    this.session.value.isActive = true;
    this.session.value.isLoading = true;
    this.session.value.errorMessage = null;
    this.session.value.service = service;
    this.session.value.originCoords = userCoords;
    this.session.value.destinationCoords = destCoords;
    this.session.value.vehicle = vehicle;
    this.session.value.routeCoordinates = [];
    this.session.value.distanceMeters = 0;
    this.session.value.durationSeconds = 0;
    this.session.value.distanceText = '';
    this.session.value.durationText = '';
    this.session.value.vehicleLeg = null;
    this.session.value.legs = [];
    this.session.value.isNearApproach = false;
    this.session.value.lastRerouteTarget = destCoords;
    this.session.value.lastRerouteTime = Date.now();
    this.session.value.lastVehicleRerouteTime = 0;
    this.session.value.lastVehicleRerouteOrigin = null;

    const hasVehicleLeg =
      Boolean(stop) &&
      Number.isFinite(stop!.vehicleLongitude) &&
      Number.isFinite(stop!.vehicleLatitude);
    const vehicleCoords: [number, number] | null = hasVehicleLeg
      ? [stop!.vehicleLongitude!, stop!.vehicleLatitude!]
      : null;
    const vehicleType: VehicleType = stop?.vehicleType || 'car';
    const sameSpotAsStop =
      vehicleCoords != null &&
      Math.abs(vehicleCoords[0] - destCoords[0]) + Math.abs(vehicleCoords[1] - destCoords[1]) < 1e-5;

    try {
      const [result, vehResult] = await Promise.all([
        mapService.getDirections(userCoords, destCoords, vehicle),
        vehicleCoords && !sameSpotAsStop
          ? mapService.getDirections(vehicleCoords, destCoords, vehicleType).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!result || result.coordinates.length === 0) {
        this.session.value.errorMessage = 'Không tìm thấy lộ trình di chuyển phù hợp';
        this.session.value.isLoading = false;
        return false;
      }

      const userLeg = this.buildLeg(
        {
          id: 'user-to-dest',
          role: 'customer',
          label: `Bạn → ${destLabel}`,
          originLabel: 'Vị trí của bạn',
          destinationLabel: destLabel,
          originCoords: userCoords,
          destinationCoords: destCoords,
          vehicle,
        },
        result,
      );

      let vehicleLeg: NavigationRouteLeg | null = null;
      if (vehicleCoords) {
        const vehicleLabel = stop?.vehicleName || service.name || 'Phương tiện';
        if (sameSpotAsStop) {
          vehicleLeg = {
            id: 'vehicle-to-stop',
            role: 'driver',
            label: `${vehicleLabel} → ${destLabel}`,
            originLabel: vehicleLabel,
            destinationLabel: destLabel,
            originCoords: vehicleCoords,
            destinationCoords: destCoords,
            vehicle: vehicleType,
            coordinates: [],
            distanceMeters: 0,
            durationSeconds: 0,
            distanceText: 'Đã tại trạm',
            durationText: '0 phút',
          };
        } else if (vehResult && vehResult.coordinates.length > 0) {
          vehicleLeg = this.buildLeg(
            {
              id: 'vehicle-to-stop',
              role: 'driver',
              label: `${vehicleLabel} → ${destLabel}`,
              originLabel: vehicleLabel,
              destinationLabel: destLabel,
              originCoords: vehicleCoords,
              destinationCoords: destCoords,
              vehicle: vehicleType,
            },
            vehResult,
          );
          this.session.value.lastVehicleRerouteTime = Date.now();
          this.session.value.lastVehicleRerouteOrigin = vehicleCoords;
        }
      }

      this.session.value.routeCoordinates = result.coordinates;
      this.session.value.distanceMeters = result.distanceMeters;
      this.session.value.durationSeconds = result.durationSeconds;
      this.session.value.distanceText = result.distanceText;
      this.session.value.durationText = result.durationText;
      this.session.value.vehicleLeg = vehicleLeg;
      this.session.value.legs = vehicleLeg ? [userLeg, vehicleLeg] : [userLeg];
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
   * Thử lại tải tuyến đường khi phiên điều hướng hiện tại gặp lỗi
   */
  async retryNavigation(): Promise<boolean> {
    if (!this.session.value.service || !this.session.value.originCoords) {
      return false;
    }
    return this.startNavigation(
      this.session.value.service,
      this.session.value.originCoords,
      this.session.value.vehicle,
    );
  }

  /**
   * Chuyển đổi phương tiện di chuyển (Xe máy / Ô tô)
   */
  async switchVehicle(newVehicle: VehicleType): Promise<boolean> {
    if (!this.session.value.isActive || !this.session.value.originCoords || !this.session.value.destinationCoords) {
      return false;
    }
    if (this.session.value.vehicle === newVehicle) return true;

    const prevVehicle = this.session.value.vehicle;
    this.session.value.isLoading = true;

    try {
      const result = await mapService.getDirections(
        this.session.value.originCoords,
        this.session.value.destinationCoords,
        newVehicle,
      );
      if (result && result.coordinates.length > 0) {
        const stop = this.session.value.service?.navigationStop;
        const destLabel = stop ? stop.label : (this.session.value.service?.name || 'Điểm đến');
        const userLeg = this.buildLeg(
          {
            id: 'user-to-dest',
            role: 'customer',
            label: `Bạn → ${destLabel}`,
            originLabel: 'Vị trí của bạn',
            destinationLabel: destLabel,
            originCoords: this.session.value.originCoords,
            destinationCoords: this.session.value.destinationCoords,
            vehicle: newVehicle,
          },
          result,
        );
        this.session.value.vehicle = newVehicle;
        this.session.value.errorMessage = null;
        this.session.value.routeCoordinates = result.coordinates;
        this.session.value.distanceMeters = result.distanceMeters;
        this.session.value.durationSeconds = result.durationSeconds;
        this.session.value.distanceText = result.distanceText;
        this.session.value.durationText = result.durationText;
        this.session.value.legs = this.session.value.vehicleLeg
          ? [userLeg, this.session.value.vehicleLeg]
          : [userLeg];
        this.session.value.isNearApproach = result.distanceMeters <= 100;
        return true;
      }
      this.session.value.vehicle = prevVehicle;
      this.session.value.errorMessage = 'Không tìm thấy lộ trình cho phương tiện đã chọn.';
      return false;
    } catch (err: any) {
      console.error('[NavigationService] Lỗi chuyển đổi phương tiện:', err);
      this.session.value.vehicle = prevVehicle;
      this.session.value.errorMessage = err?.message || 'Không thể đổi phương tiện lúc này. Vui lòng thử lại.';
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

    const stop = this.session.value.service.navigationStop;
    const now = Date.now();

    if (stop) {
      // Điều hướng tới trạm: giữ nguyên đích trạm, chỉ cập nhật chặng Xe → Trạm
      stop.vehicleLongitude = newCoords[0];
      stop.vehicleLatitude = newCoords[1];
      const stopCoords: [number, number] = [stop.longitude, stop.latitude];
      this.session.value.destinationCoords = stopCoords;

      if (this.session.value.vehicleLeg) {
        this.session.value.vehicleLeg.originCoords = newCoords;
        if (this.session.value.vehicleLeg.coordinates.length > 0) {
          this.session.value.vehicleLeg.coordinates[0] = newCoords;
        }
      }

      const lastOrigin = this.session.value.lastVehicleRerouteOrigin ?? null;
      const elapsed = (now - (this.session.value.lastVehicleRerouteTime || 0)) / 1000;
      const movedMeters = lastOrigin ? calculateDistanceMeters(lastOrigin, newCoords) : 999;
      if (movedMeters >= 60 && elapsed >= 6) {
        this.session.value.lastVehicleRerouteTime = now;
        this.session.value.lastVehicleRerouteOrigin = newCoords;
        try {
          const vehicleType: VehicleType = stop.vehicleType || 'car';
          const vehResult = await mapService.getDirections(newCoords, stopCoords, vehicleType);
          if (vehResult && vehResult.coordinates.length > 0) {
            const vehicleLabel = stop.vehicleName || this.session.value.service.name || 'Phương tiện';
            const updatedVehicleLeg = this.buildLeg(
              {
                id: 'vehicle-to-stop',
                role: 'driver',
                label: `${vehicleLabel} → ${stop.label}`,
                originLabel: vehicleLabel,
                destinationLabel: stop.label,
                originCoords: newCoords,
                destinationCoords: stopCoords,
                vehicle: vehicleType,
              },
              vehResult,
            );
            this.session.value.vehicleLeg = updatedVehicleLeg;
            const userLeg = this.session.value.legs?.[0];
            this.session.value.legs = userLeg ? [userLeg, updatedVehicleLeg] : [updatedVehicleLeg];
            return true;
          }
        } catch (err) {
          console.warn('[NavigationService] Reroute chặng xe → trạm thất bại:', err);
        }
      }
      return false;
    }

    // Điều hướng trực tiếp tới dịch vụ di động: cập nhật tọa độ đích mới
    this.session.value.destinationCoords = newCoords;

    const lastTarget = this.session.value.lastRerouteTarget;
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
          const destLabel = this.session.value.service.name || 'Điểm đến';
          const userLeg = this.buildLeg(
            {
              id: 'user-to-dest',
              role: 'customer',
              label: `Bạn → ${destLabel}`,
              originLabel: 'Vị trí của bạn',
              destinationLabel: destLabel,
              originCoords: this.session.value.originCoords,
              destinationCoords: newCoords,
              vehicle: this.session.value.vehicle,
            },
            result,
          );
          this.session.value.routeCoordinates = result.coordinates;
          this.session.value.distanceMeters = result.distanceMeters;
          this.session.value.durationSeconds = result.durationSeconds;
          this.session.value.distanceText = result.distanceText;
          this.session.value.durationText = result.durationText;
          this.session.value.legs = [userLeg];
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
    this.session.value.vehicleLeg = null;
    this.session.value.legs = [];
    this.session.value.isNearApproach = false;
    this.session.value.lastVehicleRerouteTime = 0;
    this.session.value.lastVehicleRerouteOrigin = null;
    this.session.value.errorMessage = null;
  }
}

export const navigationService = new NavigationService();
