import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import '../../core/services/mobile_error.dart';
import '../workspace/workspace_api.dart';
import 'ai_models.dart';

class AiStreamCancellation {
  bool _cancelled = false;
  http.Client? _client;

  bool get isCancelled => _cancelled;

  void attach(http.Client client) {
    _client = client;
    if (_cancelled) {
      client.close();
    }
  }

  void cancel() {
    _cancelled = true;
    _client?.close();
    _client = null;
  }
}

class AiApiService {
  final WorkspaceApi api;
  AiApiService(this.api);

  String? resolveMediaUrl(String? raw) {
    if (raw == null) return null;
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return null;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    if (trimmed.startsWith('/')) {
      final base = api.baseUrl.endsWith('/')
          ? api.baseUrl.substring(0, api.baseUrl.length - 1)
          : api.baseUrl;
      return '$base$trimmed';
    }
    return null;
  }

  Future<void> streamChat({
    required String message,
    required List<Map<String, String>> history,
    LatLng? userLocation,
    double? radarRadiusKm,
    String discoveryMode = 'both',
    required void Function(String label) onStatus,
    required void Function(String delta) onDelta,
    required void Function(AiStructuredPayload payload) onStructured,
    required void Function() onDone,
    required void Function(AiStreamError error) onError,
    AiStreamCancellation? cancellation,
  }) async {
    final streamClient = http.Client();
    cancellation?.attach(streamClient);
    try {
      final uri = Uri.parse('${api.baseUrl}/ai/chat/stream');
      final req = http.Request('POST', uri);
      req.headers['Content-Type'] = 'application/json';
      req.headers['Accept'] = 'text/event-stream';
      final token = api.accessToken;
      if (token != null && token.isNotEmpty) {
        req.headers['Authorization'] = 'Bearer $token';
      }

      final ctx = <String, dynamic>{
        'discoveryMode': discoveryMode,
        'modeHint': 'planning',
      };
      if (userLocation != null) {
        ctx['userLocation'] = {
          'lat': userLocation.latitude,
          'lng': userLocation.longitude,
        };
      }
      if (radarRadiusKm != null && radarRadiusKm.isFinite && radarRadiusKm > 0) {
        ctx['radarRadiusKm'] = radarRadiusKm;
      }

      req.body = jsonEncode({
        'message': message,
        'history': history,
        'context': ctx,
      });

      final streamed = await streamClient.send(req).timeout(
        const Duration(seconds: 60),
      );

      if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
        final rawBody = await streamed.stream.bytesToString();
        String msg =
            'Trợ lý LOCA hiện tạm thời bận và chưa thể phản hồi ngay. Vui lòng thử lại sau ít phút.';
        String code = streamed.statusCode == 429
            ? 'RATE_LIMITED'
            : 'AI_UNAVAILABLE';
        try {
          final parsed = jsonDecode(rawBody);
          if (parsed is Map && parsed['message'] is String) {
            msg = parsed['message'] as String;
          }
        } catch (_) {}
        onError(AiStreamError(code: code, message: msg));
        return;
      }

      String? currentEvent;
      final dataLines = <String>[];
      bool finished = false;

      void flushEvent() {
        if (dataLines.isEmpty) {
          currentEvent = null;
          return;
        }
        final eventName = currentEvent ?? 'message';
        final rawData = dataLines.join('\n').trim();
        dataLines.clear();
        currentEvent = null;
        if (rawData.isEmpty) return;

        Map<String, dynamic>? parsed;
        try {
          final decoded = jsonDecode(rawData);
          if (decoded is Map) {
            parsed = Map<String, dynamic>.from(decoded);
          }
        } catch (_) {
          return;
        }
        if (parsed == null) return;

        switch (eventName) {
          case 'status':
            final label = parsed['label']?.toString() ?? '';
            if (label.isNotEmpty) onStatus(label);
            break;
          case 'delta':
            final text = parsed['text']?.toString() ?? '';
            if (text.isNotEmpty) onDelta(text);
            break;
          case 'structured':
            onStructured(AiStructuredPayload.fromJson(parsed));
            break;
          case 'done':
            finished = true;
            onDone();
            break;
          case 'error':
            finished = true;
            onError(
              AiStreamError(
                code: parsed['code']?.toString() ?? 'AI_UNAVAILABLE',
                message:
                    parsed['message']?.toString() ??
                    'Trợ lý LOCA hiện tạm thời bận và chưa thể phản hồi ngay.',
                retryable: parsed['retryable'] != false,
              ),
            );
            break;
        }
      }

      await for (final line
          in streamed.stream
              .transform(utf8.decoder)
              .transform(const LineSplitter())) {
        if (cancellation?.isCancelled == true) return;
        if (line.isEmpty) {
          flushEvent();
          continue;
        }
        if (line.startsWith(':')) continue;
        if (line.startsWith('event:')) {
          currentEvent = line.substring(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.add(line.substring(5).trimLeft());
        }
      }
      flushEvent();
      if (!finished && cancellation?.isCancelled != true) {
        onDone();
      }
    } catch (e) {
      if (cancellation?.isCancelled == true) return;
      onError(
        AiStreamError(
          code: 'NETWORK_ERROR',
          message:
              'Không thể kết nối tới Trợ lý LOCA lúc này. Vui lòng kiểm tra mạng và thử lại.',
        ),
      );
    } finally {
      streamClient.close();
    }
  }

  Future<String?> reverseGeocode(LatLng point) async {
    try {
      final res = await api.call(
        '/geocode/reverse?lat=${point.latitude}&lng=${point.longitude}',
      );
      if (res is Map && res['address'] is String) {
        final addr = (res['address'] as String).trim();
        if (addr.isNotEmpty) return addr;
      }
    } catch (_) {}
    return null;
  }

  Future<void> createPublicServiceRequest({
    required String categoryId,
    required LatLng pickup,
    required int durationSeconds,
    required String requirement,
  }) async {
    final rand = Random();
    final idem =
        'ai-mob-${DateTime.now().millisecondsSinceEpoch}-${rand.nextInt(1 << 20)}';
    final uri = Uri.parse('${api.baseUrl}/connections/commands');
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Idempotency-Key': idem,
      if (api.accessToken != null) 'Authorization': 'Bearer ${api.accessToken}',
    };
    final resp = await api.client.post(
      uri,
      headers: headers,
      body: jsonEncode({
        'command': {
          'type': 'create',
          'categoryId': categoryId,
          'pickup': {'lat': pickup.latitude, 'lng': pickup.longitude},
          'durationSeconds': durationSeconds,
          'requirement': requirement.trim(),
        },
      }),
    );
    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      String message = 'Không thể tạo yêu cầu công khai lúc này.';
      try {
        final parsed = jsonDecode(resp.body);
        if (parsed is Map && parsed['message'] is String) {
          message = parsed['message'] as String;
        }
      } catch (_) {}
      throw MobileError(message);
    }
  }

  Future<List<TourPlanSummary>> listTours({String? source}) async {
    final qs = source != null && source != 'ALL' ? '?source=$source' : '';
    final res = await api.call('/tours$qs');
    if (res is Map && res['items'] is List) {
      return (res['items'] as List)
          .whereType<Map>()
          .map((m) => TourPlanSummary.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    }
    return const [];
  }

  Future<TourPlanDetail> getTourDetail(String id) async {
    final res = await api.call('/tours/$id');
    return TourPlanDetail.fromJson(Map<String, dynamic>.from(res as Map));
  }

  Future<TourPlanDetail> createTour({
    required String title,
    String? areaName,
    String? description,
    String source = 'MANUAL',
    required List<AiItineraryDay> days,
  }) async {
    final res = await api.call(
      '/tours',
      method: 'POST',
      body: {
        'title': title.trim(),
        if (areaName != null && areaName.trim().isNotEmpty)
          'areaName': areaName.trim(),
        if (description != null && description.trim().isNotEmpty)
          'description': description.trim(),
        'source': source,
        'days': days
            .map(
              (d) => {
                'day': d.day,
                'title': d.title,
                'stops': d.stops
                    .asMap()
                    .entries
                    .map(
                      (e) => {
                        'order': e.key + 1,
                        'period': e.value.period,
                        'entityType': e.value.entityType,
                        'entityId': e.value.entityId,
                        if (e.value.note.trim().isNotEmpty)
                          'note': e.value.note.trim(),
                      },
                    )
                    .toList(),
              },
            )
            .toList(),
      },
    );
    return TourPlanDetail.fromJson(Map<String, dynamic>.from(res as Map));
  }

  Future<TourPlanDetail> updateTour(
    String id, {
    required String title,
    String? areaName,
    String? description,
    required List<AiItineraryDay> days,
  }) async {
    final res = await api.call(
      '/tours/$id',
      method: 'PATCH',
      body: {
        'title': title.trim(),
        'areaName': areaName?.trim() ?? '',
        'description': description?.trim() ?? '',
        'days': days
            .map(
              (d) => {
                'day': d.day,
                'title': d.title,
                'stops': d.stops
                    .asMap()
                    .entries
                    .map(
                      (e) => {
                        'order': e.key + 1,
                        'period': e.value.period,
                        'entityType': e.value.entityType,
                        'entityId': e.value.entityId,
                        if (e.value.note.trim().isNotEmpty)
                          'note': e.value.note.trim(),
                      },
                    )
                    .toList(),
              },
            )
            .toList(),
      },
    );
    return TourPlanDetail.fromJson(Map<String, dynamic>.from(res as Map));
  }

  Future<void> deleteTour(String id) async {
    await api.call('/tours/$id', method: 'DELETE');
  }

  Future<List<TourCatalogItem>> searchTourCatalog({
    String? query,
    String entityType = 'all',
    String? categorySlug,
    bool includeUtility = false,
    int limit = 24,
  }) async {
    final params = <String, String>{
      'entityType': entityType,
      'limit': '$limit',
      'includeUtility': includeUtility ? 'true' : 'false',
      if (query != null && query.trim().isNotEmpty) 'q': query.trim(),
      if (categorySlug != null && categorySlug.isNotEmpty)
        'categorySlug': categorySlug,
    };
    final qs = Uri(queryParameters: params).query;
    final res = await api.call('/tours/catalog?$qs');
    if (res is Map && res['items'] is List) {
      return (res['items'] as List)
          .whereType<Map>()
          .map((m) => TourCatalogItem.fromJson(Map<String, dynamic>.from(m)))
          .toList();
    }
    return const [];
  }
}
