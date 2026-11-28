import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mapService, type DirectionsResult } from './map.service';
import { navigationService } from './navigation.service';
import type { NearbyServiceItem } from './service.service';

const baseService: NearbyServiceItem = {
  id: 'svc-1',
  name: 'Cà phê Bến Ninh Kiều',
  address: 'Số 2 Hai Bà Trưng',
  latitude: 10.032,
  longitude: 105.786,
  locationType: 'fixed',
  isLiveLocation: false,
  categoryId: 'cat-food',
  categorySlug: 'an-uong',
  categoryName: 'Ăn uống',
  operatingStatus: 'AVAILABLE',
  approvalStatus: 'APPROVED',
  isActive: true,
};

function makeRoute(vehicle: 'bike' | 'car', distanceText = '1,2 km', durationText = '4 phút'): DirectionsResult {
  return {
    coordinates: [
      [105.77, 10.03],
      [105.786, 10.032],
    ],
    distanceMeters: 1200,
    durationSeconds: 240,
    distanceText,
    durationText,
    vehicle,
  };
}

describe('navigationService (KT26)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    navigationService.stopNavigation();
  });

  it('clears stale route metrics when a new navigation request fails and recovers on retryNavigation', async () => {
    const spy = vi
      .spyOn(mapService, 'getDirections')
      .mockResolvedValueOnce(makeRoute('bike', '2,5 km', '8 phút'))
      .mockRejectedValueOnce(new Error('Dịch vụ định tuyến tạm gián đoạn'))
      .mockResolvedValueOnce(makeRoute('bike', '1,8 km', '6 phút'));

    await expect(
      navigationService.startNavigation(baseService, [105.77, 10.03], 'bike'),
    ).resolves.toBe(true);
    expect(navigationService.session.value.routeCoordinates).toHaveLength(2);
    expect(navigationService.session.value.distanceText).toBe('2,5 km');

    const failed = await navigationService.startNavigation(
      { ...baseService, id: 'svc-2', name: 'Quán mới' },
      [105.77, 10.03],
      'bike',
    );
    expect(failed).toBe(false);
    expect(navigationService.session.value.routeCoordinates).toEqual([]);
    expect(navigationService.session.value.distanceText).toBe('');
    expect(navigationService.session.value.durationText).toBe('');
    expect(navigationService.session.value.errorMessage).toContain('gián đoạn');

    const retried = await navigationService.retryNavigation();
    expect(retried).toBe(true);
    expect(spy).toHaveBeenCalledTimes(3);
    expect(navigationService.session.value.errorMessage).toBeNull();
    expect(navigationService.session.value.distanceText).toBe('1,8 km');
    expect(navigationService.session.value.durationText).toBe('6 phút');
  });

  it('preserves previous vehicle and existing route on switchVehicle failure or empty route, and updates cleanly on success', async () => {
    const spy = vi
      .spyOn(mapService, 'getDirections')
      .mockResolvedValueOnce(makeRoute('bike', '1,2 km', '4 phút'))
      .mockRejectedValueOnce(new Error('Không lấy được lộ trình ô tô'))
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(makeRoute('car', '1,9 km', '5 phút'));

    await navigationService.startNavigation(baseService, [105.77, 10.03], 'bike');

    const failedSwitch = await navigationService.switchVehicle('car');
    expect(failedSwitch).toBe(false);
    expect(navigationService.session.value.vehicle).toBe('bike');
    expect(navigationService.session.value.routeCoordinates).toHaveLength(2);
    expect(navigationService.session.value.errorMessage).toContain('ô tô');

    const emptySwitch = await navigationService.switchVehicle('car');
    expect(emptySwitch).toBe(false);
    expect(navigationService.session.value.vehicle).toBe('bike');
    expect(navigationService.session.value.errorMessage).toContain('Không tìm thấy');

    const okSwitch = await navigationService.switchVehicle('car');
    expect(okSwitch).toBe(true);
    expect(spy).toHaveBeenCalledTimes(4);
    expect(navigationService.session.value.vehicle).toBe('car');
    expect(navigationService.session.value.errorMessage).toBeNull();
    expect(navigationService.session.value.distanceText).toBe('1,9 km');
    expect(navigationService.session.value.durationText).toBe('5 phút');
  });
});
