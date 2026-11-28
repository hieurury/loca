import { createPinia } from 'pinia';
import { createSSRApp, h } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { describe, expect, it } from 'vitest';
import type { NavigationSessionState } from '../../services/navigation.service';
import type { NearbyServiceItem } from '../../services/service.service';
import MapRightControls from './MapRightControls.vue';
import NavigationHudBar from './NavigationHudBar.vue';
import ServicesResultsDrawer from './ServicesResultsDrawer.vue';

function render(component: any, props: Record<string, any>) {
  const app = createSSRApp({ render: () => h(component, props) });
  app.use(createPinia());
  return renderToString(app);
}

const sampleBusService: NearbyServiceItem = {
  id: 'bus-14',
  name: 'Xe buýt 14 - Trạm Bến Ninh Kiều',
  address: 'Đường Hai Bà Trưng, Ninh Kiều',
  latitude: 10.031,
  longitude: 105.787,
  locationType: 'fixed',
  isLiveLocation: false,
  categoryId: 'cat-transport',
  categorySlug: 'van-chuyen',
  categoryName: 'Di chuyển',
  operatingStatus: 'AVAILABLE',
  approvalStatus: 'APPROVED',
  isActive: true,
  navigationStop: {
    waypointIndex: 0,
    label: 'Trạm Bến Ninh Kiều',
    number: '1',
    color: '#0F6E56',
    latitude: 10.031,
    longitude: 105.787,
    address: 'Đường Hai Bà Trưng, Ninh Kiều',
    vehicleId: 'bus-14',
    vehicleName: 'Xe buýt 14',
    vehicleLatitude: 10.038,
    vehicleLongitude: 105.775,
    vehicleType: 'car',
  },
};

function baseSession(overrides: Partial<NavigationSessionState> = {}): NavigationSessionState {
  return {
    isActive: true,
    isLoading: false,
    service: sampleBusService,
    originCoords: [105.77, 10.03],
    destinationCoords: [105.787, 10.031],
    vehicle: 'bike',
    routeCoordinates: [
      [105.77, 10.03],
      [105.787, 10.031],
    ],
    distanceMeters: 1200,
    durationSeconds: 240,
    distanceText: '1,2 km',
    durationText: '4 phút',
    vehicleLeg: null,
    legs: [],
    isNearApproach: false,
    lastRerouteTime: 0,
    lastRerouteTarget: null,
    errorMessage: null,
    ...overrides,
  };
}

describe('Map discovery & navigation UI controls (KT24–KT28)', () => {
  it('renders an alert error state with a retry button in ServicesResultsDrawer instead of empty results', async () => {
    const html = await render(ServicesResultsDrawer, {
      isOpen: true,
      services: [],
      isLoading: false,
      errorMessage: 'Không thể kết nối máy chủ.',
      currentRadius: 3,
      activeCategory: 'all',
    });

    expect(html).toContain('role="alert"');
    expect(html).toContain('Chưa tải được danh sách dịch vụ');
    expect(html).toContain('Không thể kết nối máy chủ.');
    expect(html).toContain('Thử lại');
    expect(html).not.toContain('Không tìm thấy dịch vụ nào');
  });

  it('renders retry action on NavigationHudBar error, shows fixed stop address, and shows tourism category badge', async () => {
    const errorHtml = await render(NavigationHudBar, {
      session: baseSession({
        routeCoordinates: [],
        errorMessage: 'Dịch vụ tìm đường đang bận.',
      }),
    });
    expect(errorHtml).toContain('Dịch vụ tìm đường đang bận.');
    expect(errorHtml).toContain('Thử lại');

    const fixedStopHtml = await render(NavigationHudBar, {
      session: baseSession(),
    });
    expect(fixedStopHtml).toContain('Đường Hai Bà Trưng, Ninh Kiều');
    expect(fixedStopHtml).not.toContain('Đường đi cập nhật theo vị trí dịch vụ lưu động');

    const tourismHtml = await render(NavigationHudBar, {
      session: baseSession({
        service: {
          ...sampleBusService,
          id: 'tourism:nam-nha',
          name: 'Chùa Nam Nhã',
          categoryId: 'tourism',
          categorySlug: 'tourism',
          categoryName: 'Di tích lịch sử',
          navigationStop: undefined,
        },
      }),
    });
    expect(tourismHtml).toContain('Di tích lịch sử');
    expect(tourismHtml).toContain('Chùa Nam Nhã');
  });

  it('renders 5 km radius badge and Toàn bản đồ toggle title in MapRightControls', async () => {
    const html5km = await render(MapRightControls, {
      showRadius: true,
      selectedRadius: 5,
    });
    expect(html5km).toContain('5km');

    const htmlAll = await render(MapRightControls, {
      showRadius: true,
      selectedRadius: null,
    });
    expect(htmlAll).toContain('Toàn bản đồ');
    expect(htmlAll).toContain('Toàn bản đồ (Nhấn để bật 1km)');
  });
});
