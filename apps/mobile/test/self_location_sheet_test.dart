import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/self_location_sheet.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  http.Response response(dynamic body, [int status = 200]) => http.Response(
    jsonEncode(body),
    status,
    headers: {'content-type': 'application/json; charset=utf-8'},
  );
  Json service(String id, {String approval = 'APPROVED'}) => {
    'id': id,
    'name': 'Dịch vụ $id',
    'approvalStatus': approval,
    'isActive': false,
  };
  Widget sheet(WorkspaceApi api) => MaterialApp(
    theme: AppTheme.lightTheme,
    home: Scaffold(
      body: SelfLocationSheet(
        api: api,
        position: const LatLng(10.03, 105.77),
        onAccount: () {},
      ),
    ),
  );
  testWidgets(
    'self marker shows current address and caps quick services at two',
    (tester) async {
      final api = WorkspaceApi(
        client: MockClient((request) async {
          if (request.url.path == '/geocode/reverse') {
            expect(request.url.queryParameters['lat'], '10.03');
            expect(request.url.queryParameters['lng'], '105.77');
            return response({'address': 'Đường hiện tại, Cần Thơ'});
          }
          expect(request.url.path, '/services/my');
          expect(request.url.queryParameters['limit'], '2');
          return response({
            'data': [service('1'), service('2'), service('3')],
            'total': 3,
          });
        }),
      )..user = {'id': 'owner'};
      await tester.pumpWidget(sheet(api));
      await tester.pumpAndSettle();
      expect(find.text('Đường hiện tại, Cần Thơ'), findsOneWidget);
      expect(find.byType(Switch), findsNWidgets(2));
      expect(find.text('Dịch vụ 3'), findsNothing);
      expect(find.text('Xem tất cả 3 dịch vụ'), findsOneWidget);
      expect(find.textContaining('10.03'), findsNothing);
    },
  );
  testWidgets(
    'approved service toggle uses owner endpoint, failed updates preserve state',
    (tester) async {
      var reject = false;
      final writes = <Json>[];
      final api = WorkspaceApi(
        client: MockClient((request) async {
          if (request.method == 'PATCH') {
            expect(request.url.path, '/services/1/status');
            writes.add(jsonDecode(request.body));
            return reject
                ? response({'message': 'Không thể cập nhật lúc này'}, 409)
                : response({'isActive': true, 'status': 'AVAILABLE'});
          }
          return response(
            request.url.path == '/geocode/reverse'
                ? {'address': 'Địa chỉ hiện tại'}
                : {
                    'data': [service('1'), service('2', approval: 'PENDING')],
                    'total': 2,
                  },
          );
        }),
      )..user = {'id': 'owner'};
      await tester.pumpWidget(sheet(api));
      await tester.pumpAndSettle();
      expect(
        tester.widget<Switch>(find.byType(Switch).at(1)).onChanged,
        isNull,
      );
      await tester.tap(find.byType(Switch).first);
      await tester.pumpAndSettle();
      expect(writes.single, {'isActive': true});
      expect(find.text('Sẵn sàng'), findsOneWidget);
      reject = true;
      await tester.tap(find.byType(Switch).first);
      await tester.pumpAndSettle();
      expect(writes.last, {'isActive': false});
      expect(tester.widget<Switch>(find.byType(Switch).first).value, isTrue);
      expect(
        find.text('Thông tin vừa thay đổi. Hãy tải lại trước khi thử lại.'),
        findsOneWidget,
      );
      expect(find.text('Không thể cập nhật lúc này'), findsNothing);
    },
  );
  testWidgets('guest sees address without being forced to sign in', (
    tester,
  ) async {
    final api = WorkspaceApi(
      client: MockClient((request) async {
        expect(request.url.path, '/geocode/reverse');
        return response({'address': 'Địa chỉ hiện tại'});
      }),
    );
    await tester.pumpWidget(sheet(api));
    await tester.pumpAndSettle();
    expect(find.text('Địa chỉ hiện tại'), findsOneWidget);
    expect(find.byType(Switch), findsNothing);
    expect(find.text('Đăng nhập'), findsOneWidget);
  });
  testWidgets(
    'reverse lookup failure does not hide services, narrow large type fits',
    (tester) async {
      tester.view.physicalSize = const Size(320, 720);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = WorkspaceApi(
        client: MockClient(
          (request) async => request.url.path == '/geocode/reverse'
              ? response({}, 503)
              : response({
                  'data': [service('1')],
                  'total': 1,
                }),
        ),
      )..user = {'id': 'owner'};
      final handle = tester.ensureSemantics();
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
            child: Scaffold(
              body: SelfLocationSheet(
                api: api,
                position: const LatLng(10.03, 105.77),
                onAccount: () {},
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Chưa xác định được địa chỉ hiện tại.'), findsOneWidget);
      expect(find.text('Dịch vụ 1'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      handle.dispose();
    },
  );
}
