import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';

import 'package:loca_mobile/features/ai/ai_api_service.dart';
import 'package:loca_mobile/features/ai/ai_assistant_sheet.dart';
import 'package:loca_mobile/features/ai/ai_cards.dart';
import 'package:loca_mobile/features/ai/ai_markdown_widget.dart';
import 'package:loca_mobile/features/ai/ai_models.dart';
import 'package:loca_mobile/features/workspace/map_workspace_chrome.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

Widget _wrap(Widget child) {
  return MaterialApp(
    home: Scaffold(body: child),
  );
}

void main() {
  group('interleaveMarkdownWithEntities', () {
    test('places entity card below intro and detail bullets', () {
      const md =
          '1. **Xe buýt 14** (cách 1.6 km)\n\n- Hoạt động 05:30 - 19:00\n- Có tuyến cố định';
      final refs = [
        const AiReferenceItem(
          entityType: 'service',
          id: 'svc-14',
          name: 'Xe buýt 14',
        ),
      ];
      final segments = interleaveMarkdownWithEntities(md, refs);
      expect(segments.length, 2);
      expect(segments[0], isA<AiMarkdownTextSegment>());
      expect(
        (segments[0] as AiMarkdownTextSegment).markdown,
        contains('Hoạt động 05:30 - 19:00'),
      );
      expect(segments[1], isA<AiMarkdownEntitySegment>());
      expect((segments[1] as AiMarkdownEntitySegment).ref.id, 'svc-14');
    });

    test('suppresses entity mentioned only after Vietnamese exclusion cue', () {
      const md = 'Ngoài Quán Cũ ra, bạn có thể thử **Phở Ngon Cần Thơ**.';
      final refs = [
        const AiReferenceItem(
          entityType: 'service',
          id: 'svc-old',
          name: 'Quán Cũ',
        ),
        const AiReferenceItem(
          entityType: 'service',
          id: 'svc-pho',
          name: 'Phở Ngon Cần Thơ',
        ),
      ];
      final segments = interleaveMarkdownWithEntities(md, refs);
      final entityIds = segments
          .whereType<AiMarkdownEntitySegment>()
          .map((s) => s.ref.id)
          .toList();
      expect(entityIds, ['svc-pho']);
    });
  });

  group('AiEntityCard', () {
    testWidgets('hides navigate button and distance for owned service', (
      tester,
    ) async {
      await tester.pumpWidget(
        _wrap(
          AiEntityCard(
            item: const AiReferenceItem(
              entityType: 'service',
              id: 'own-1',
              name: 'Quán Của Tôi',
              coordinates: LatLng(10.03, 105.76),
              distanceKm: 0.0,
              isOwnedByCurrentUser: true,
            ),
            onOpenDetail: () {},
            onNavigate: () {},
          ),
        ),
      );

      expect(find.text('Dịch vụ của bạn'), findsOneWidget);
      expect(find.text('Chỉ đường'), findsNothing);
      expect(find.text('Chi tiết'), findsOneWidget);
    });

    testWidgets('shows navigate button and distance for external service', (
      tester,
    ) async {
      await tester.pumpWidget(
        _wrap(
          AiEntityCard(
            item: const AiReferenceItem(
              entityType: 'service',
              id: 'ext-1',
              name: 'Bánh Xèo Mười Xiềm',
              coordinates: LatLng(10.04, 105.77),
              distanceKm: 1.7,
              currentlyOnline: true,
            ),
            onOpenDetail: () {},
            onNavigate: () {},
          ),
        ),
      );

      expect(find.text('Đang trực tuyến'), findsOneWidget);
      expect(find.text('1.7 km'), findsOneWidget);
      expect(find.text('Chỉ đường'), findsOneWidget);
    });
  });

  group('AiFocusedEntityCard', () {
    testWidgets('expands menu > 6 items and shows verified review split', (
      tester,
    ) async {
      final menu = List.generate(
        8,
        (i) => AiFocusedMenuItem(name: 'Món ${i + 1}', price: (i + 1) * 15000),
      );
      final entity = AiFocusedEntity(
        entityType: 'service',
        id: 'svc-menu',
        name: 'Quán Đặc Sản',
        menu: menu,
        totalMenuCount: 8,
        reviews: const AiFocusedReviews(
          average: 4.6,
          count: 12,
          verifiedCount: 9,
          unverifiedCount: 3,
          discrepancyWarning: 'Đánh giá xác thực cao hơn đánh giá trực tiếp.',
          distribution: {5: 8, 4: 3, 3: 1, 2: 0, 1: 0},
          samples: [
            AiReviewSample(
              rating: 5,
              comment: 'Rất ngon!',
              reviewerName: 'Minh',
              verified: true,
            ),
          ],
        ),
      );

      await tester.pumpWidget(
        _wrap(SingleChildScrollView(child: AiFocusedEntityCard(entity: entity))),
      );

      expect(find.text('Thực đơn (8 món)'), findsOneWidget);
      expect(find.text('Món 7'), findsNothing);
      expect(find.text('Đã xác thực: 9'), findsOneWidget);
      expect(find.textContaining('Đánh giá xác thực cao hơn'), findsOneWidget);

      await tester.tap(find.text('Xem toàn bộ thực đơn (8 món)'));
      await tester.pumpAndSettle();
      expect(find.text('Món 7'), findsOneWidget);
    });
  });

  group('TourItineraryTimelineWidget', () {
    testWidgets('renders day pill, timeline, and switches stops', (
      tester,
    ) async {
      const days = [
        AiItineraryDay(
          day: 1,
          title: 'Ngày 1',
          stops: [
            AiItineraryStop(
              entityType: 'tourism',
              entityId: 'p1',
              name: 'Bến Ninh Kiều',
              period: 'morning',
              coordinates: LatLng(10.03, 105.78),
            ),
            AiItineraryStop(
              entityType: 'service',
              entityId: 's1',
              name: 'Cơm Cháy Kho Quẹt',
              period: 'noon',
              coordinates: LatLng(10.04, 105.77),
            ),
          ],
        ),
      ];

      await tester.pumpWidget(
        _wrap(const TourItineraryTimelineWidget(days: days)),
      );

      expect(find.text('Ngày 1 · Cả ngày'), findsOneWidget);
      expect(find.text('Bến Ninh Kiều'), findsAtLeastNWidgets(1));
      expect(find.text('Chặng 1/2 · Sáng'), findsOneWidget);

      await tester.tap(find.byTooltip('Điểm tiếp'));
      await tester.pumpAndSettle();
      expect(find.text('Chặng 2/2 · Trưa'), findsOneWidget);
    });
  });

  group('AiAssistantSheet & AiMapDirectorBanner', () {
    testWidgets('renders paginated list for 4+ references', (tester) async {
      final controller = AiAssistantController();
      final refs = List.generate(
        6,
        (i) => AiReferenceItem(
          entityType: 'service',
          id: 's-$i',
          name: 'Dịch vụ số ${i + 1}',
          currentlyOnline: i.isEven,
        ),
      );
      controller.messages.addAll([
        AiChatMessage(
          id: 'u1',
          role: 'user',
          content: 'Xem tất cả dịch vụ',
        ),
        AiChatMessage(
          id: 'a1',
          role: 'assistant',
          content: 'Dưới đây là các dịch vụ nổi bật quanh bạn.',
          structured: AiStructuredPayload(references: refs),
        ),
      ]);

      await tester.pumpWidget(
        _wrap(
          AiAssistantSheet(
            controller: controller,
            aiApi: AiApiService(WorkspaceApi()),
            isAuthenticated: false,
            onClose: () {},
          ),
        ),
      );

      expect(find.text('Danh sách kết quả (6/6)'), findsOneWidget);
      expect(find.text('Trang 1/2'), findsOneWidget);
      expect(find.text('Dịch vụ số 1'), findsOneWidget);
      expect(find.text('Dịch vụ số 5'), findsNothing);
    });

    testWidgets('AiMapDirectorBanner shows text and triggers close', (
      tester,
    ) async {
      var closed = false;
      await tester.pumpWidget(
        _wrap(
          AiMapDirectorBanner(
            visible: true,
            meta: 'Xe buýt 14',
            onClose: () => closed = true,
          ),
        ),
      );

      expect(
        find.textContaining('Bản đồ được điều phối bởi Trợ lý LOCA'),
        findsOneWidget,
      );
      await tester.tap(find.byType(InkWell));
      expect(closed, isTrue);
    });
  });
}
