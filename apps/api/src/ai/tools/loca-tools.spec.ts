import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ServicesService } from '../../services/services.service.js';
import { TourismService } from '../../tourism/tourism.service.js';
import {
  type AiToolsDeps,
  buildAuthorizedTools,
  createActorFromUser,
  createGuestActor,
  createToolExecutionContext,
  GeocodeCacheService,
  stripVietnameseDiacritics,
} from './index.js';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_9 = '99999999-9999-4999-8999-999999999999';

function createMockDeps(overrides: Partial<AiToolsDeps> = {}): AiToolsDeps {
  return {
    mapService: {
      getDirections: vi.fn(async () => ({
        routes: [
          {
            legs: [
              {
                distance: { text: '4,2 km', value: 4200 },
                duration: { text: '9 phút', value: 540 },
              },
            ],
          },
        ],
      })),
    },
    geocodeCache: {
      lookup: vi.fn(async (area: string) => ({
        found: true,
        query: area,
        latitude: 10.4218,
        longitude: 105.0021,
        formattedAddress: 'Tri Tôn, An Giang',
        cached: false,
      })),
    },
    tourismService: {
      publicCategories: vi.fn(async () => [
        { code: 'khu-sinh-thai', name: 'Khu sinh thái', description: 'Sinh thái', is_active: true },
        { code: 'di-tich-lich-su', name: 'Di tích lịch sử', description: 'Di tích', is_active: true },
      ]),
      searchPublicForAi: vi.fn(async () => ({
        features: [
          {
            type: 'Feature',
            id: UUID_2,
            geometry: { type: 'Point', coordinates: [104.9964, 10.4095] },
            distanceKm: 1.5,
            properties: {
              name: 'Hồ Tà Pạ',
              summary: 'Hồ nước trên núi tại Tri Tôn',
              address: 'Núi Tô, Tri Tôn, An Giang',
              categories: [{ code: 'khu-sinh-thai', name: 'Khu sinh thái' }],
              media: [{ url: '/uploads/ta-pa.jpg', is_cover: true }],
              operation_status: 'OPEN',
              opening_hours: [],
              admission: null,
            },
          },
        ],
        total: 1,
        retrievalMode: 'postgis_lexical' as const,
      })),
      publicPlace: vi.fn(async (id: string) => ({
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [104.9964, 10.4095] },
        properties: {
          name: 'Hồ Tà Pạ',
          address: 'Núi Tô, Tri Tôn, An Giang',
          administrative_area: { district: 'Tri Tôn', province: 'An Giang' },
          summary: 'Cảnh đẹp Tri Tôn',
          description: 'Mô tả chi tiết hồ nước',
          visit_notes: 'Đi buổi sáng nắng đẹp',
          opening_hours: [],
          admission: null,
          operation_status: 'OPEN',
          categories: [{ code: 'khu-sinh-thai', name: 'Khu sinh thái' }],
        },
      })),
    },
    servicesService: {
      getCategories: vi.fn(async () => [
        {
          slug: 'an-uong',
          name: 'Ăn uống',
          description: 'Ẩm thực',
          isActive: true,
          types: [{ slug: 'quan-com', name: 'Quán cơm', isActive: true }],
        },
        {
          slug: 'di-chuyen',
          name: 'Di chuyển',
          description: 'Đưa đón',
          isActive: true,
          types: [],
        },
      ]),
      searchCatalogForPlanning: vi.fn(async () => ({
        items: [
          {
            id: UUID_1,
            name: 'Quán Bò Nướng Tri Tôn',
            description: 'Đặc sản bò nướng lá chúc và cháo bò',
            address: 'Thị trấn Tri Tôn, An Giang',
            locationType: 'fixed',
            latitude: 10.422,
            longitude: 105.003,
            avatarUrl: '/uploads/bo-nuong.jpg',
            distanceKm: 0.4,
            categorySlug: 'an-uong',
            categoryName: 'Ăn uống',
            serviceTypeSlug: 'quan-com',
            serviceTypeName: 'Quán cơm',
            currentlyOnline: false,
            operatingStatus: 'OFFLINE',
            connectionDetails: {
              hours: '16:00 - 22:00',
              priceFrom: 80000,
              priceTo: 250000,
              priceUnit: 'VND',
            },
          },
        ],
        count: 1,
        mode: 'planning' as const,
        retrievalMode: 'postgis_lexical' as const,
      })),
      getServiceById: vi.fn(async (id: string) => ({
        id,
        ownerId: 'owner-secret-uuid',
        name: 'Quán Bò Nướng Tri Tôn',
        description: 'Đặc sản Tri Tôn',
        address: 'Thị trấn Tri Tôn, An Giang',
        phone: '0900000000',
        website: '',
        locationType: 'fixed',
        latitude: 10.422,
        longitude: 105.003,
        approvalStatus: 'APPROVED',
        suspendedUntil: null,
        online: false,
        operatingStatus: 'OFFLINE',
        categorySlug: 'an-uong',
        categoryName: 'Ăn uống',
        serviceTypeSlug: 'quan-com',
        serviceTypeName: 'Quán cơm',
        enabledModules: ['order_food'],
        connectionDetails: { hours: '16:00 - 22:00' },
        rejectionReason: 'should-not-leak',
        pendingProfile: { name: 'unapproved-draft' },
      })),
    },
    feedbackService: {
      publicReviews: vi.fn(async () => ({
        reviews: [
          {
            id: 'rev-1',
            rating: 5,
            comment: 'B'.repeat(260),
            verified: true,
            createdAt: '2026-11-20T10:00:00.000Z',
            reviewerName: 'Secret Reviewer',
          },
        ],
        summary: { count: 1, average: 5 },
        directReviewEnabled: true,
        pagination: { page: 1, limit: 5, total: 1 },
      })),
    },
    accountLocationService: {
      get: vi.fn(async () => ({
        location: { lat: 10.42, lng: 105.0, source: 'gps' as const },
      })),
    },
    connectionsService: {
      mine: vi.fn(async () => ({
        sessions: [
          {
            id: 'sess-1',
            kind: 'PREORDER',
            status: 'COMPLETED',
            serviceId: UUID_1,
            serviceName: 'Quán Bò Nướng Tri Tôn',
            createdAt: '2026-11-25T10:00:00.000Z',
          },
        ],
        reports: [{ id: 'rep-secret', reason: 'PRIVATE_REPORT' }],
      })),
    },
    bookingService: {
      snapshot: vi.fn(async () => ({
        requests: [
          {
            id: 'own-req-1',
            customerId: 'user-1',
            requestKind: 'RIDE',
            status: 'COMPLETED',
            serviceId: UUID_1,
            categoryId: 'cat-1',
            createdAt: 1700000000000,
          },
          {
            id: 'other-user-radar-req',
            customerId: 'other-customer-999',
            requestKind: 'RIDE',
            status: 'PENDING_OFFERS',
            pickup: { lat: 10.1, lng: 105.1 },
          },
        ],
        positions: { 'own-req-1': { driver: { lat: 10.2, lng: 105.2 } } },
      })),
    },
    ...overrides,
  };
}

function findTool(tools: ReturnType<typeof buildAuthorizedTools>, name: string) {
  const t = tools.find((item) => item.name === name);
  if (!t) throw new Error(`Missing tool ${name}`);
  return t;
}

describe('Phase 2 AI Tools RBAC & Grounding', () => {
  it('binds 12 public tools for Guest and 14 tools for authenticated USER with session', () => {
    const deps = createMockDeps();
    const guestCtx = createToolExecutionContext(createGuestActor());
    const guestTools = buildAuthorizedTools(deps, guestCtx);
    expect(guestTools.map((t) => t.name)).toHaveLength(12);
    expect(guestTools.map((t) => t.name)).toContain('configure_trip_constraints');
    expect(guestTools.map((t) => t.name)).toContain('present_recommendations');
    expect(guestTools.map((t) => t.name)).toContain('draft_public_service_request');
    expect(guestTools.map((t) => t.name)).not.toContain('get_my_saved_location');
    expect(guestTools.map((t) => t.name)).not.toContain(
      'get_my_recent_connections',
    );

    const userActor = createActorFromUser({
      id: 'user-1',
      role: 'USER' as any,
      status: 'ACTIVE' as any,
      sessionId: 'sess-user-1',
    });
    const userCtx = createToolExecutionContext(userActor);
    const userTools = buildAuthorizedTools(deps, userCtx);
    expect(userTools.map((t) => t.name)).toHaveLength(14);
    expect(userTools.map((t) => t.name)).toContain('configure_trip_constraints');
    expect(userTools.map((t) => t.name)).toContain('get_my_saved_location');
    expect(userTools.map((t) => t.name)).toContain('get_my_recent_connections');

    const toursListMock = vi.fn(async () => ({
      items: [
        {
          id: UUID_1,
          title: 'Tour Cần Thơ',
          areaName: 'Ninh Kiều',
          source: 'AI' as const,
          status: 'ACTIVE' as const,
          daysCount: 1,
          stopsCount: 2,
          previewThumbnailUrl: null,
          previewStopNames: ['Bến Ninh Kiều'],
          createdAt: '2026-11-28T08:00:00Z',
          updatedAt: '2026-11-28T08:00:00Z',
        },
      ],
      total: 1,
    }));
    const depsWithTours = createMockDeps({
      toursService: { listMine: toursListMock },
    });
    expect(
      buildAuthorizedTools(depsWithTours, createToolExecutionContext(createGuestActor())).map(
        (t) => t.name,
      ),
    ).not.toContain('list_my_tours');
    const authToolsWithTours = buildAuthorizedTools(
      depsWithTours,
      createToolExecutionContext(userActor),
    );
    expect(authToolsWithTours.map((t) => t.name)).toHaveLength(15);
    expect(authToolsWithTours.map((t) => t.name)).toContain('list_my_tours');
  });

  it('downgrades inactive or deleted user to Guest actor', () => {
    expect(
      createActorFromUser({
        id: 'u1',
        status: 'LOCKED' as any,
        sessionId: 's1',
      }).isAuthenticated,
    ).toBe(false);
    expect(
      createActorFromUser({
        id: 'u1',
        status: 'ACTIVE' as any,
        deletedAt: new Date(),
        sessionId: 's1',
      }).isAuthenticated,
    ).toBe(false);
  });

  it('isolates get_my_recent_connections to actor own records and hides reports/positions/other radar requests', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(
      createActorFromUser({
        id: 'user-1',
        role: 'USER' as any,
        status: 'ACTIVE' as any,
        sessionId: 'sess-1',
      }),
    );
    const tools = buildAuthorizedTools(deps, ctx);
    const res = JSON.parse(
      await findTool(tools, 'get_my_recent_connections').invoke({}),
    );
    expect(res.connectionSessions).toHaveLength(1);
    expect(res.ownBookingRequests).toHaveLength(1);
    expect(res.ownBookingRequests[0].id).toBe('own-req-1');
    expect(JSON.stringify(res)).not.toContain('other-user-radar-req');
    expect(JSON.stringify(res)).not.toContain('PRIVATE_REPORT');
    expect(JSON.stringify(res)).not.toContain('105.2');
  });

  it('blocks personal tool execution if actor authentication is revoked at runtime', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(
      createActorFromUser({
        id: 'user-1',
        role: 'USER' as any,
        status: 'ACTIVE' as any,
        sessionId: 'sess-1',
      }),
    );
    const tools = buildAuthorizedTools(deps, ctx);
    const locTool = findTool(tools, 'get_my_saved_location');
    const connTool = findTool(tools, 'get_my_recent_connections');

    ctx.actor = createGuestActor();
    const locRes = JSON.parse(await locTool.invoke({}));
    const connRes = JSON.parse(await connTool.invoke({}));
    expect(locRes.available).toBe(false);
    expect(connRes.error).toBeTruthy();
    expect(deps.accountLocationService!.get).not.toHaveBeenCalled();
    expect(deps.connectionsService!.mine).not.toHaveBeenCalled();
  });

  it('calls getServiceById purely as public viewer and blocks unapproved or suspended services', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(createGuestActor());
    const tools = buildAuthorizedTools(deps, ctx);
    const detailTool = findTool(tools, 'get_service_detail');

    const ok = JSON.parse(await detailTool.invoke({ serviceId: UUID_1 }));
    expect(deps.servicesService.getServiceById).toHaveBeenCalledWith(UUID_1);
    expect(ok.found).toBe(true);
    expect(ok.ownerId).toBeUndefined();
    expect(ok.rejectionReason).toBeUndefined();
    expect(ok.pendingProfile).toBeUndefined();
    expect(ctx.evidenceRegistry.has(`service:${UUID_1}`)).toBe(true);

    (deps.servicesService.getServiceById as any).mockResolvedValueOnce({
      id: UUID_9,
      approvalStatus: 'PENDING',
    });
    const pending = JSON.parse(await detailTool.invoke({ serviceId: UUID_9 }));
    expect(pending.found).toBe(false);
    expect(ctx.evidenceRegistry.has(`service:${UUID_9}`)).toBe(false);

    (deps.servicesService.getServiceById as any).mockResolvedValueOnce({
      id: UUID_9,
      approvalStatus: 'APPROVED',
      suspendedUntil: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const suspended = JSON.parse(
      await detailTool.invoke({ serviceId: UUID_9 }),
    );
    expect(suspended.found).toBe(false);
  });

  it('records NO_MATCHING_CATEGORY when searching missing category luu-tru and registers valid planning services', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(createGuestActor());
    const tools = buildAuthorizedTools(deps, ctx);
    const searchTool = findTool(tools, 'search_services_catalog');

    const missing = JSON.parse(
      await searchTool.invoke({ categorySlug: 'luu-tru', keyword: 'Tri Tôn' }),
    );
    expect(missing.items).toEqual([]);
    expect(missing.missingCategory).toBe('luu-tru');
    expect(ctx.missingData).toEqual([
      expect.objectContaining({
        category: 'luu-tru',
        reasonCode: 'NO_MATCHING_CATEGORY',
      }),
    ]);

    const food = JSON.parse(
      await searchTool.invoke({
        categorySlug: 'an-uong',
        lat: 10.42,
        lng: 105.0,
        mode: 'planning',
      }),
    );
    expect(food.count).toBe(1);
    expect(food.items[0].currentlyOnline).toBe(false);
    expect(food.items[0].trangThaiHoatDong).toBe('Hiện chưa mở trực tuyến');
    expect(JSON.stringify(food)).not.toContain('"OFFLINE"');
    expect(ctx.evidenceRegistry.get(`service:${UUID_1}`)).toMatchObject({
      name: 'Quán Bò Nướng Tri Tôn',
      currentlyOnline: false,
      thumbnailUrl: '/uploads/bo-nuong.jpg',
      sourceLabel: 'Dịch vụ LOCA',
    });
  });

  it('registers PUBLISHED tourism places and handles NotFoundException safely', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(createGuestActor());
    const tools = buildAuthorizedTools(deps, ctx);

    const searched = JSON.parse(
      await findTool(tools, 'search_tourism_places').invoke({
        lat: 10.42,
        lng: 105.0,
      }),
    );
    expect(searched.count).toBe(1);
    expect(ctx.evidenceRegistry.has(`tourism:${UUID_2}`)).toBe(true);

    (deps.tourismService.publicPlace as any).mockRejectedValueOnce(
      new NotFoundException('Không tìm thấy địa điểm'),
    );
    const hiddenRes = JSON.parse(
      await findTool(tools, 'get_tourism_place_detail').invoke({
        placeId: UUID_9,
      }),
    );
    expect(hiddenRes.error).toContain('Không tìm thấy');
  });

  it('validates propose_itinerary against evidenceRegistry and rejects hallucinated UUIDs', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(createGuestActor());
    const tools = buildAuthorizedTools(deps, ctx);

    // Populate evidenceRegistry with real tourism & service tools first
    await findTool(tools, 'search_tourism_places').invoke({ lat: 10.42, lng: 105.0 });
    await findTool(tools, 'search_services_catalog').invoke({
      categorySlug: 'an-uong',
      mode: 'planning',
    });

    const propose = findTool(tools, 'propose_itinerary');
    const rejected = JSON.parse(
      await propose.invoke({
        days: [
          {
            day: 1,
            title: 'Ngày 1',
            stops: [
              {
                period: 'evening',
                entityType: 'service',
                entityId: UUID_9,
                note: 'Khách sạn tự bịa',
              },
            ],
          },
        ],
      }),
    );
    expect(rejected.accepted).toBe(false);
    expect(rejected.invalidIds).toEqual([
      { entityType: 'service', entityId: UUID_9 },
    ]);
    expect(ctx.proposedItinerary).toBeNull();

    const accepted = JSON.parse(
      await propose.invoke({
        title: 'Khám phá & Ẩm thực Tri Tôn',
        areaName: 'Tri Tôn, An Giang',
        days: [
          {
            day: 1,
            title: 'Ngày 1 quanh Tri Tôn',
            stops: [
              {
                period: 'afternoon',
                entityType: 'tourism',
                entityId: UUID_2,
                note: 'Tham quan sau giờ công tác',
              },
              {
                period: 'evening',
                entityType: 'service',
                entityId: UUID_1,
                note: 'Ăn tối đặc sản bò nướng',
              },
            ],
          },
        ],
      }),
    );
    expect(accepted).toMatchObject({
      accepted: true,
      title: 'Khám phá & Ẩm thực Tri Tôn',
      dayCount: 1,
      stopCount: 2,
      requiresUserConfirmation: true,
    });
    expect(ctx.proposedItinerary?.[0]?.stops[0]?.name).toBe('Hồ Tà Pạ');
    expect(ctx.proposedItinerary?.[0]?.stops[0]?.thumbnailUrl).toBe(
      '/uploads/ta-pa.jpg',
    );
    expect(ctx.proposedItinerary?.[0]?.stops[1]?.coordinates).toEqual([
      105.003, 10.422,
    ]);
    expect(ctx.proposedItinerary?.[0]?.stops[1]?.currentlyOnline).toBe(false);
    expect(ctx.proposedTourDraft).toMatchObject({
      title: 'Khám phá & Ẩm thực Tri Tôn',
      areaName: 'Tri Tôn, An Giang',
      requiresConfirmation: true,
    });
  });

  it('allows authenticated users to read their saved tours via list_my_tours only for actorId', async () => {
    const listMine = vi.fn(async () => ({
      items: [
        {
          id: UUID_1,
          title: 'Tour Ninh Kiều',
          areaName: 'Ninh Kiều, Cần Thơ',
          source: 'AI' as const,
          status: 'ACTIVE' as const,
          daysCount: 1,
          stopsCount: 3,
          previewThumbnailUrl: null,
          previewStopNames: ['Bến Ninh Kiều'],
          createdAt: '2026-11-28T08:00:00Z',
          updatedAt: '2026-11-28T08:00:00Z',
        },
      ],
      total: 1,
    }));
    const deps = createMockDeps({ toursService: { listMine } });
    const ctx = createToolExecutionContext(
      createActorFromUser({
        id: 'user-tour-1',
        role: 'USER' as any,
        status: 'ACTIVE' as any,
        sessionId: 'sess-tour-1',
      }),
    );
    const tools = buildAuthorizedTools(deps, ctx);
    const res = JSON.parse(await findTool(tools, 'list_my_tours').invoke({}));
    expect(listMine).toHaveBeenCalledWith('user-tour-1', {
      status: 'ACTIVE',
      limit: 10,
    });
    expect(res.available).toBe(true);
    expect(res.tours[0]?.title).toBe('Tour Ninh Kiều');
  });

  it('hydrates saved tour stops into grounded itinerary and map draft via list_my_tours & get_my_tour_detail', async () => {
    const TOUR_1 = '33333333-3333-4333-8333-333333333333';
    const TOUR_2 = '44444444-4444-4444-8444-444444444444';
    const listMine = vi.fn(async () => ({
      items: [
        {
          id: TOUR_1,
          title: 'Chuyến tham quan mới',
          areaName: 'Cần Thơ',
          source: 'MANUAL' as const,
          status: 'ACTIVE' as const,
          daysCount: 2,
          stopsCount: 2,
          previewThumbnailUrl: null,
          previewStopNames: ['Giao hộ 24h', 'Hồ Tà Pạ'],
          createdAt: '2026-11-30T08:00:00Z',
          updatedAt: '2026-11-30T08:00:00Z',
        },
        {
          id: TOUR_2,
          title: 'Tour thứ hai',
          areaName: 'An Giang',
          source: 'AI' as const,
          status: 'ACTIVE' as const,
          daysCount: 1,
          stopsCount: 1,
          previewThumbnailUrl: null,
          previewStopNames: ['Hồ Tà Pạ'],
          createdAt: '2026-11-29T08:00:00Z',
          updatedAt: '2026-11-29T08:00:00Z',
        },
      ],
      total: 2,
    }));

    const getById = vi.fn(async (_ownerId: string, id: string) => ({
      id,
      title: id === TOUR_1 ? 'Chuyến tham quan mới' : 'Tour thứ hai',
      description: 'Lịch trình đã lưu',
      areaName: id === TOUR_1 ? 'Cần Thơ' : 'An Giang',
      source: id === TOUR_1 ? ('MANUAL' as const) : ('AI' as const),
      status: 'ACTIVE' as const,
      daysCount: id === TOUR_1 ? 2 : 1,
      stopsCount: id === TOUR_1 ? 2 : 1,
      previewThumbnailUrl: '/uploads/ta-pa.jpg',
      previewStopNames: ['Hồ Tà Pạ'],
      createdAt: '2026-11-30T08:00:00Z',
      updatedAt: '2026-11-30T08:00:00Z',
      days:
        id === TOUR_1
          ? [
              {
                day: 1,
                title: 'Ngày 1',
                stops: [
                  {
                    order: 1,
                    period: 'morning' as const,
                    entityType: 'service' as const,
                    entityId: UUID_1,
                    name: 'Giao hộ 24h',
                    address: 'Ninh Kiều, Cần Thơ',
                    categoryName: 'Vận chuyển',
                    coordinates: [105.772, 10.028] as [number, number],
                    thumbnailUrl: '/uploads/service.jpg',
                    currentlyOnline: false,
                    available: true,
                    note: 'Đón buổi sáng',
                  },
                ],
              },
              {
                day: 2,
                title: 'Ngày 2',
                stops: [
                  {
                    order: 2,
                    period: 'afternoon' as const,
                    entityType: 'tourism' as const,
                    entityId: UUID_2,
                    name: 'Hồ Tà Pạ',
                    address: 'Tri Tôn, An Giang',
                    categoryName: 'Khu sinh thái',
                    coordinates: [104.9964, 10.4095] as [number, number],
                    thumbnailUrl: '/uploads/ta-pa.jpg',
                    available: true,
                    note: 'Ngắm cảnh',
                  },
                ],
              },
            ]
          : [
              {
                day: 1,
                title: 'Ngày 1 An Giang',
                stops: [
                  {
                    order: 1,
                    period: 'morning' as const,
                    entityType: 'tourism' as const,
                    entityId: UUID_2,
                    name: 'Hồ Tà Pạ',
                    address: 'Tri Tôn, An Giang',
                    categoryName: 'Khu sinh thái',
                    coordinates: [104.9964, 10.4095] as [number, number],
                    thumbnailUrl: '/uploads/ta-pa.jpg',
                    available: true,
                    note: 'Tham quan',
                  },
                ],
              },
            ],
    }));

    const deps = createMockDeps({ toursService: { listMine, getById } });
    const ctx = createToolExecutionContext(
      createActorFromUser({
        id: 'user-tour-1',
        role: 'USER' as any,
        status: 'ACTIVE' as any,
        sessionId: 'sess-tour-1',
      }),
    );
    const tools = buildAuthorizedTools(deps, ctx);
    expect(tools.map((t) => t.name)).toContain('get_my_tour_detail');

    const listRes = JSON.parse(
      String(await findTool(tools, 'list_my_tours').invoke({})),
    );
    expect(getById).toHaveBeenCalledWith('user-tour-1', TOUR_1);
    expect(listRes.mapLoaded).toBe(true);
    expect(ctx.proposedItinerary).toHaveLength(2);
    expect(ctx.proposedTourDraft).toMatchObject({
      title: 'Chuyến tham quan mới',
      requiresConfirmation: false,
      savedTourId: TOUR_1,
    });
    expect(ctx.evidenceRegistry.get(`service:${UUID_1}`)?.coordinates).toEqual([
      105.772, 10.028,
    ]);

    const detailRes = JSON.parse(
      String(
        await findTool(tools, 'get_my_tour_detail').invoke({ tourId: TOUR_2 }),
      ),
    );
    expect(detailRes.found).toBe(true);
    expect(detailRes.mapLoaded).toBe(true);
    expect(ctx.proposedItinerary).toHaveLength(1);
    expect(ctx.proposedTourDraft).toMatchObject({
      title: 'Tour thứ hai',
      requiresConfirmation: false,
      savedTourId: TOUR_2,
    });
  });

  it('enforces estimate_route Directions quota cap and degrades cleanly on 429', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(createGuestActor(), {
      maxDirectionsCalls: 1,
    });
    const tools = buildAuthorizedTools(deps, ctx);
    const routeTool = findTool(tools, 'estimate_route');

    const fast = JSON.parse(
      await routeTool.invoke({
        originLat: 10.42,
        originLng: 105.0,
        destLat: 10.41,
        destLng: 104.99,
      }),
    );
    expect(fast.mode).toBe('haversine');
    expect(deps.mapService.getDirections).not.toHaveBeenCalled();

    const firstDetailed = JSON.parse(
      await routeTool.invoke({
        originLat: 10.42,
        originLng: 105.0,
        destLat: 10.41,
        destLng: 104.99,
        detailed: true,
      }),
    );
    expect(firstDetailed.mode).toBe('goong_directions');
    expect(deps.mapService.getDirections).toHaveBeenCalledTimes(1);

    const capped = JSON.parse(
      await routeTool.invoke({
        originLat: 10.42,
        originLng: 105.0,
        destLat: 10.41,
        destLng: 104.99,
        detailed: true,
      }),
    );
    expect(capped.mode).toBe('haversine_cap_fallback');
    expect(deps.mapService.getDirections).toHaveBeenCalledTimes(1);
  });

  it('truncates review snippets and marks untrustedUserContent', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(createGuestActor());
    const tools = buildAuthorizedTools(deps, ctx);
    const res = JSON.parse(
      await findTool(tools, 'get_service_reviews_summary').invoke({
        serviceId: UUID_1,
      }),
    );
    expect(res.untrustedUserContent).toBe(true);
    expect(res.snippets[0].comment.length).toBeLessThanOrEqual(200);
    expect(JSON.stringify(res)).not.toContain('Secret Reviewer');
  });
});

describe('GeocodeCacheService', () => {
  it('normalizes Vietnamese queries, caches in Redis/memory, and handles 429 cleanly', async () => {
    const forwardGeocode = vi.fn(async () => ({
      latitude: 10.4218,
      longitude: 105.0021,
      formattedAddress: 'Tri Tôn, An Giang',
    }));
    const redisStore = new Map<string, string>();
    const redisClient = {
      status: 'ready',
      get: vi.fn(async (k: string) => redisStore.get(k) ?? null),
      set: vi.fn(async (k: string, v: string) => {
        redisStore.set(k, v);
        return 'OK';
      }),
    };

    const cache = new GeocodeCacheService(
      { forwardGeocode } as any,
      { getPresenceClient: () => redisClient } as any,
    );

    const first = await cache.lookup('Tri Tôn, An Giang');
    expect(first.found).toBe(true);
    expect(first.cached).toBe(false);
    expect(forwardGeocode).toHaveBeenCalledTimes(1);
    expect(redisClient.set).toHaveBeenCalledTimes(1);

    const second = await cache.lookup('  tri ton,   an giang ');
    expect(second.found).toBe(true);
    expect(second.cached).toBe(true);
    expect(forwardGeocode).toHaveBeenCalledTimes(1);

    forwardGeocode.mockRejectedValueOnce(
      Object.assign(new Error('429'), { status: 429 }),
    );
    const rateLimited = await cache.lookup('Châu Đốc');
    expect(rateLimited.found).toBe(false);
    expect(rateLimited.rateLimited).toBe(true);
  });
});

describe('ServicesService & TourismService AI search SQL', () => {
  it('ServicesService.searchCatalogForPlanning distinguishes planning vs realtime and degrades without unaccent', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM pg_extension')) {
        return [];
      }
      return [];
    });

    const svc = Object.assign(Object.create(ServicesService.prototype), {
      dataSource: { query },
      onlinePresence: { visibleIds: vi.fn(async () => [UUID_1]) },
    });

    await svc.searchCatalogForPlanning({
      lat: 10.42,
      lng: 105.0,
      keyword: 'bò nướng',
      categorySlug: 'an-uong',
      maxPrice: 200000,
      mode: 'planning',
    });

    const searchCall = query.mock.calls.find(
      ([sql]) => typeof sql === 'string' && sql.includes('FROM services s'),
    );
    expect(searchCall).toBeTruthy();
    const sqlPlanning = searchCall![0] as string;
    expect(sqlPlanning).toContain("s.approval_status = 'APPROVED'");
    expect(sqlPlanning).toContain('s.suspended_until IS NULL');
    expect(sqlPlanning).toContain('translate(');
    expect(sqlPlanning).not.toContain('AND s.id = ANY($1::uuid[])');
    expect(searchCall![1]).toContain(
      `%${stripVietnameseDiacritics('bò nướng')}%`,
    );

    // Now test with unaccent + pg_trgm enabled & mode = realtime
    query.mockClear();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM pg_extension')) {
        return [{ extname: 'unaccent' }, { extname: 'pg_trgm' }];
      }
      return [];
    });
    const svcWithExt = Object.assign(Object.create(ServicesService.prototype), {
      dataSource: { query },
      onlinePresence: { visibleIds: vi.fn(async () => [UUID_1]) },
    });
    await svcWithExt.searchCatalogForPlanning({
      keyword: 'cháo bò',
      mode: 'realtime',
    });
    const rtCall = query.mock.calls.find(
      ([sql]) => typeof sql === 'string' && sql.includes('FROM services s'),
    );
    expect(rtCall![0]).toContain('unaccent(');
    expect(rtCall![0]).toContain('similarity(');
    expect(rtCall![0]).toContain('AND s.id = ANY($1::uuid[])');
  });

  it('TourismService.searchPublicForAi enforces PUBLISHED and supports PostGIS + extensions', async () => {
    const queries: Array<{ sql: string; args?: unknown[] }> = [];
    const manager = {
      query: vi.fn(async (sql: string, args?: unknown[]) => {
        queries.push({ sql, args });
        if (sql.includes('to_regclass')) return [{ ready: true }];
        if (sql.includes('FROM pg_extension')) {
          return [{ extname: 'unaccent' }];
        }
        return [];
      }),
    };
    const tourism = Object.assign(Object.create(TourismService.prototype), {
      db: {
        transaction: async (fn: (m: typeof manager) => Promise<unknown>) =>
          fn(manager),
      },
    });

    const result = await tourism.searchPublicForAi({
      lat: 10.42,
      lng: 105.0,
      radiusKm: 20,
      categoryCode: 'khu-sinh-thai',
      keyword: 'Tà Pạ',
    });

    expect(result.retrievalMode).toBe('postgis_lexical');
    const selectCall = queries.find((q) =>
      q.sql.includes('FROM tourism_places p'),
    );
    expect(selectCall?.sql).toContain("p.publication_status = 'PUBLISHED'");
    expect(selectCall?.sql).toContain('ST_DWithin(');
    expect(selectCall?.sql).toContain('unaccent(');
    expect(selectCall?.args).toContain('khu-sinh-thai');
  });

  it('configures mixed per-entity scopes via configure_trip_constraints and enforces independent tourism vs food bounds', async () => {
    const deps = createMockDeps();
    const ctx = createToolExecutionContext(createGuestActor(), {
      userLocation: { lat: 10.4218, lng: 105.0021 },
      currentProvince: 'Cần Thơ',
    });
    const tools = buildAuthorizedTools(deps, ctx);
    const configure = findTool(tools, 'configure_trip_constraints');
    const searchTourism = findTool(tools, 'search_tourism_places');
    const searchServices = findTool(tools, 'search_services_catalog');
    const propose = findTool(tools, 'propose_itinerary');

    const cfgRes = JSON.parse(
      String(
        await configure.invoke({
          daysCount: 1,
          overallAreaScope: 'mixed',
          targetArea: 'Cần Thơ',
          sequencePreference: 'play_then_eat',
          tourism: {
            anchor: 'target_area',
            areaName: 'Cần Thơ',
          },
          services: [
            {
              anchor: 'user_location',
              maxDistanceKm: 0.5,
              categorySlugOrCode: 'an-uong',
              minCount: 1,
            },
          ],
        }),
      ),
    );
    expect(cfgRes.configured).toBe(true);
    expect(cfgRes.summaryLabels).toEqual([
      '1 ngày',
      'Tham quan: Cần Thơ',
      'Ăn uống: ≤ 500 m quanh bạn',
      'Thứ tự: Đi chơi trước, ăn sau',
    ]);

    // Tourism search scopes to province Cần Thơ WITHOUT clamping radiusKm to the 0.5 km food service limit.
    await searchTourism.invoke({ radiusKm: 25 });
    expect(deps.tourismService.searchPublicForAi).toHaveBeenCalledWith(
      expect.objectContaining({
        radiusKm: 25,
        province: 'Cần Thơ',
      }),
    );

    // Food service search independently clamps radiusKm to 0.5 km around userLocation.
    await searchServices.invoke({ radiusKm: 10, categorySlug: 'an-uong' });
    expect(deps.servicesService.searchCatalogForPlanning).toHaveBeenCalledWith(
      expect.objectContaining({
        lat: 10.4218,
        lng: 105.0021,
        radiusKm: 0.5,
      }),
    );

    // Missing required food service (minCount: 1) when an in-range food result exists in evidence -> rejected.
    const missingFoodRes = JSON.parse(
      String(
        await propose.invoke({
          title: 'Thiếu quán ăn',
          days: [
            {
              day: 1,
              title: 'Ngày 1',
              stops: [
                {
                  period: 'morning',
                  entityType: 'tourism',
                  entityId: UUID_2,
                  note: 'Tham quan',
                },
              ],
            },
          ],
        }),
      ),
    );
    expect(missingFoodRes.accepted).toBe(false);
    expect(missingFoodRes.error).toContain('tối thiểu 1');

    // Wrong sequence (eat -> play) -> rejected.
    const wrongOrderRes = JSON.parse(
      String(
        await propose.invoke({
          title: 'Sai thứ tự',
          days: [
            {
              day: 1,
              title: 'Ngày 1',
              stops: [
                {
                  period: 'morning',
                  entityType: 'service',
                  entityId: UUID_1,
                  note: 'Ăn trước',
                },
                {
                  period: 'afternoon',
                  entityType: 'tourism',
                  entityId: UUID_2,
                  note: 'Chơi sau',
                },
              ],
            },
          ],
        }),
      ),
    );
    expect(wrongOrderRes.accepted).toBe(false);
    expect(wrongOrderRes.error).toContain('tham quan trước');

    // Mixed scopes accepted: tourism (~1.5 km, province-wide) + food service (~0.1 km, <= 0.5 km) in play_then_eat order.
    const rightOrderRes = JSON.parse(
      String(
        await propose.invoke({
          title: 'Đúng thứ tự & tách phạm vi',
          days: [
            {
              day: 1,
              title: 'Ngày 1',
              stops: [
                {
                  period: 'morning',
                  entityType: 'tourism',
                  entityId: UUID_2,
                  note: 'Đi chơi trước',
                },
                {
                  period: 'afternoon',
                  entityType: 'service',
                  entityId: UUID_1,
                  note: 'Đi ăn sau',
                },
              ],
            },
          ],
        }),
      ),
    );
    expect(rightOrderRes.accepted).toBe(true);

    // Out-of-range food service (> 0.5 km from moved GPS coordinates) -> rejected specifically for the food stop.
    ctx.userLocation = { lat: 10.4095, lng: 104.9964 };
    const farFoodRes = JSON.parse(
      String(
        await propose.invoke({
          title: 'Quán ăn quá xa',
          days: [
            {
              day: 1,
              title: 'Ngày 1',
              stops: [
                {
                  period: 'morning',
                  entityType: 'tourism',
                  entityId: UUID_2,
                  note: 'Tham quan',
                },
                {
                  period: 'afternoon',
                  entityType: 'service',
                  entityId: UUID_1,
                  note: 'Ăn xa',
                },
              ],
            },
          ],
        }),
      ),
    );
    expect(farFoodRes.accepted).toBe(false);
    expect(farFoodRes.outOfRangeStops?.[0]?.name).toBe('Quán Bò Nướng Tri Tôn');
  });

  it('returns full menu (>6 items), fair review analytics with discrepancy warning, and populates focusedEntity', async () => {
    const bigMenu = Array.from({ length: 12 }, (_, i) => ({
      name: `Bánh ngọt số ${i + 1}`,
      price: 25000 + i * 5000,
      unit: 'cái',
      description: i === 10 ? 'Bánh kem bắp ít ngọt đặc biệt' : undefined,
    }));
    const deps = createMockDeps();
    deps.servicesService.getServiceById = vi.fn().mockResolvedValue({
      id: UUID_1,
      name: 'Tiệm Bánh Mùa Thu',
      description: 'Chuyên bánh kem và bánh ngọt thủ công.',
      address: '12 Đường 3/2, Ninh Kiều, Cần Thơ',
      approvalStatus: 'APPROVED',
      online: true,
      categorySlug: 'an-uong',
      categoryName: 'Ăn uống',
      serviceTypeName: 'Tiệm bánh',
      location: { type: 'Point', coordinates: [105.77, 10.03] },
      connectionDetails: {
        hours: '07:00 - 21:00',
        priceFrom: 25000,
        priceTo: 80000,
        priceUnit: 'VND',
        menu: bigMenu,
      },
    });
    deps.feedbackService.publicReviewsAnalytics = vi.fn().mockResolvedValue({
      summary: {
        count: 10,
        average: 3.9,
        verifiedCount: 6,
        verifiedAverage: 4.8,
        unverifiedCount: 4,
        unverifiedAverage: 2.5,
        distribution: { 5: 5, 4: 1, 3: 1, 2: 1, 1: 2 },
        discrepancyWarning:
          'Đánh giá đã xác thực từ kết nối thực tế (4.8★ / 6 lượt) cao hơn đáng kể so với đánh giá trực tiếp chưa qua kết nối (2.5★ / 4 lượt).',
      },
      samples: [
        {
          id: 'r-1',
          rating: 5,
          comment: 'Bánh kem bắp ngon, ít ngọt, giao đúng hẹn.',
          verified: true,
          reviewerName: 'Lan',
          sentiment: 'positive',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
        {
          id: 'r-2',
          rating: 1,
          comment: 'Không thích.',
          verified: false,
          reviewerName: 'Ẩn danh',
          sentiment: 'critical',
          createdAt: '2026-12-02T09:00:00.000Z',
        },
      ],
    });

    const ctx = createToolExecutionContext(createGuestActor());
    const tools = buildAuthorizedTools(deps, ctx);
    const getDetail = tools.find((t) => t.name === 'get_service_detail')!;
    const getReviews = tools.find(
      (t) => t.name === 'get_service_reviews_summary',
    )!;

    const detailRes = JSON.parse(
      String(await getDetail.invoke({ serviceId: UUID_1 })),
    );
    expect(detailRes.details.menu).toHaveLength(12);
    expect(detailRes.details.menu[10].name).toBe('Bánh ngọt số 11');
    expect(detailRes.details.menu[10].description).toContain('Bánh kem bắp');

    const reviewsRes = JSON.parse(
      String(await getReviews.invoke({ serviceId: UUID_1 })),
    );
    expect(reviewsRes.summary.verifiedAverage).toBe(4.8);
    expect(reviewsRes.summary.discrepancyWarning).toContain('cao hơn đáng kể');

    const inspected = ctx.inspectedEntities.get(`service:${UUID_1}`);
    expect(inspected?.menu).toHaveLength(12);
    expect(inspected?.reviews?.verifiedCount).toBe(6);
    expect(inspected?.reviews?.samples).toHaveLength(2);
  });

  it('supports excludeOwned, excludeIds, soft matchLevel tagging, and present_recommendations curation', async () => {
    const UUID_OWN = '00000000-0000-4000-8000-000000000101';
    const UUID_EXACT = '00000000-0000-4000-8000-000000000102';
    const UUID_SEMANTIC = '00000000-0000-4000-8000-000000000103';
    const UUID_FAKE = '00000000-0000-4000-8000-000000000999';

    const deps = createMockDeps();
    (deps.servicesService.searchCatalogForPlanning as any).mockResolvedValue({
      items: [
        {
          id: UUID_OWN,
          ownerId: 'owner-user-1',
          name: 'Tiệm trái cây tươi 68',
          description: 'Trái cây cắt sẵn',
          address: 'An Khánh, Cần Thơ',
          latitude: 10.03,
          longitude: 105.76,
          currentlyOnline: true,
          categorySlug: 'an-uong',
          categoryName: 'Ăn uống',
          serviceTypeName: 'Tiệm trái cây',
        },
        {
          id: UUID_EXACT,
          ownerId: 'other-user-2',
          name: 'Tiệm bánh mì Ngọc Ngạn',
          description: 'Bánh mì thịt chả nóng giòn',
          address: 'Hưng Lợi, Cần Thơ',
          latitude: 10.02,
          longitude: 105.77,
          currentlyOnline: false,
          categorySlug: 'an-uong',
          categoryName: 'Ăn uống',
          serviceTypeName: 'Tiệm bánh',
        },
        {
          id: UUID_SEMANTIC,
          ownerId: 'other-user-3',
          name: 'Xe cà phê Lộc',
          description: 'Cà phê đá và trà tắc giải khát',
          address: 'Xuân Khánh, Cần Thơ',
          latitude: 10.025,
          longitude: 105.772,
          currentlyOnline: false,
          categorySlug: 'an-uong',
          categoryName: 'Ăn uống',
          serviceTypeName: 'Quán cà phê',
        },
      ],
      count: 3,
      mode: 'planning',
      retrievalMode: 'hybrid_pgvector',
    });

    const ownerActor = createActorFromUser({
      id: 'owner-user-1',
      role: 'USER' as any,
      status: 'ACTIVE' as any,
      sessionId: 'sess-owner-1',
    });
    const ctx = createToolExecutionContext(ownerActor);
    const tools = buildAuthorizedTools(deps, ctx);
    const searchServices = tools.find((t) => t.name === 'search_services_catalog')!;
    const presentRecs = tools.find((t) => t.name === 'present_recommendations')!;

    // 1. excludeOwned: true filters out owner's own shop; matchLevel tags exact vs semantic
    const searchRes = JSON.parse(
      String(
        await searchServices.invoke({
          keyword: 'bánh mì',
          excludeOwned: true,
        }),
      ),
    );
    expect(searchRes.items.map((i: any) => i.id)).toEqual([
      UUID_EXACT,
      UUID_SEMANTIC,
    ]);
    expect(searchRes.items[0].matchLevel).toBe('exact');
    expect(searchRes.items[1].matchLevel).toBe('semantic');

    // 2. excludeIds filters out rejected service
    const excludedRes = JSON.parse(
      String(
        await searchServices.invoke({
          keyword: 'bánh mì',
          excludeOwned: true,
          excludeIds: [UUID_EXACT],
        }),
      ),
    );
    expect(excludedRes.items.map((i: any) => i.id)).toEqual([UUID_SEMANTIC]);

    // 3. present_recommendations validates against evidenceRegistry and rejects hallucinated UUIDs
    const recRes = JSON.parse(
      String(
        await presentRecs.invoke({
          items: [
            { entityType: 'service', id: UUID_EXACT, note: 'Khớp bánh mì' },
            { entityType: 'service', id: UUID_FAKE },
          ],
        }),
      ),
    );
    expect(recRes.ok).toBe(true);
    expect(recRes.acceptedCount).toBe(1);
    expect(recRes.rejectedIds).toEqual([UUID_FAKE]);
    expect(ctx.presentedRecommendations).toHaveLength(1);
    expect(ctx.presentedRecommendations![0]!.id).toBe(UUID_EXACT);
  });
});
