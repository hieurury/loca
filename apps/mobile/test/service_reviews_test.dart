import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/features/workspace/service_reviews.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  testWidgets(
    'shows reviewer and connection badges and asks guests to sign in on tap',
    (tester) async {
      final api = WorkspaceApi(
        client: MockClient(
          (_) async => http.Response(
            jsonEncode({
              'summary': {'average': 4.5, 'count': 2},
              'directReviewEnabled': true,
              'reviews': [
                {
                  'rating': 5,
                  'reviewerName': 'Minh An',
                  'verified': true,
                  'comment': 'Đón đúng giờ.',
                },
                {'rating': 4, 'reviewerName': 'Thanh Mai', 'verified': false},
              ],
            }),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          ),
        ),
      );
      addTearDown(api.dispose);
      var loginCount = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ServiceReviews(
                api: api,
                serviceId: 'service',
                login: () async {
                  loginCount++;
                  return false;
                },
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Minh An'), findsOneWidget);
      expect(find.text('Thanh Mai'), findsOneWidget);
      expect(find.text('Đón đúng giờ.'), findsOneWidget);
      expect(find.text('Đã kết nối'), findsOneWidget);
      expect(find.text('Chưa kết nối'), findsOneWidget);
      expect(find.byIcon(Icons.star_rounded), findsWidgets);
      expect(find.text('Đăng nhập để đánh giá'), findsNothing);
      await tester.tap(find.text('Viết đánh giá'));
      await tester.pumpAndSettle();
      expect(loginCount, 1);
    },
  );
}
