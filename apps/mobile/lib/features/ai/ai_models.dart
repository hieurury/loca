import 'package:latlong2/latlong.dart';

class AiReferenceItem {
  final String entityType; // 'tourism' | 'service'
  final String id;
  final String name;
  final String? categorySlug;
  final String? categoryCode;
  final String? categoryName;
  final String? serviceTypeName;
  final String? address;
  final LatLng? coordinates;
  final String? thumbnailUrl;
  final double? distanceKm;
  final bool? currentlyOnline;
  final bool isOwnedByCurrentUser;
  final bool hasRoute;
  final double? ratingAverage;
  final int? reviewCount;
  final String sourceLabel;

  const AiReferenceItem({
    required this.entityType,
    required this.id,
    required this.name,
    this.categorySlug,
    this.categoryCode,
    this.categoryName,
    this.serviceTypeName,
    this.address,
    this.coordinates,
    this.thumbnailUrl,
    this.distanceKm,
    this.currentlyOnline,
    this.isOwnedByCurrentUser = false,
    this.hasRoute = false,
    this.ratingAverage,
    this.reviewCount,
    this.sourceLabel = 'LOCA',
  });

  factory AiReferenceItem.fromJson(Map<String, dynamic> j) {
    LatLng? coords;
    final rawCoords = j['coordinates'];
    if (rawCoords is List &&
        rawCoords.length >= 2 &&
        rawCoords[0] is num &&
        rawCoords[1] is num) {
      final lng = (rawCoords[0] as num).toDouble();
      final lat = (rawCoords[1] as num).toDouble();
      if (lat.isFinite && lng.isFinite && lat.abs() <= 90 && lng.abs() <= 180) {
        coords = LatLng(lat, lng);
      }
    }
    return AiReferenceItem(
      entityType: j['entityType']?.toString() == 'tourism'
          ? 'tourism'
          : 'service',
      id: j['id']?.toString() ?? '',
      name: j['name']?.toString() ?? '',
      categorySlug: j['categorySlug']?.toString(),
      categoryCode: j['categoryCode']?.toString(),
      categoryName: j['categoryName']?.toString(),
      serviceTypeName: j['serviceTypeName']?.toString(),
      address: j['address']?.toString(),
      coordinates: coords,
      thumbnailUrl: j['thumbnailUrl']?.toString(),
      distanceKm: (j['distanceKm'] as num?)?.toDouble(),
      currentlyOnline: j['currentlyOnline'] is bool
          ? j['currentlyOnline'] as bool
          : null,
      isOwnedByCurrentUser: j['isOwnedByCurrentUser'] == true,
      hasRoute: j['hasRoute'] == true,
      ratingAverage: (j['ratingAverage'] as num?)?.toDouble(),
      reviewCount: (j['reviewCount'] as num?)?.toInt(),
      sourceLabel: j['sourceLabel']?.toString() ?? 'LOCA',
    );
  }
}

class AiFocusedMenuItem {
  final String name;
  final double? price;
  final String? unit;
  final String? description;

  const AiFocusedMenuItem({
    required this.name,
    this.price,
    this.unit,
    this.description,
  });

  factory AiFocusedMenuItem.fromJson(Map<String, dynamic> j) =>
      AiFocusedMenuItem(
        name: j['name']?.toString() ?? '',
        price: (j['price'] as num?)?.toDouble(),
        unit: j['unit']?.toString(),
        description: j['description']?.toString(),
      );
}

class AiReviewSample {
  final int rating;
  final String comment;
  final bool verified;
  final String? reviewerName;
  final String? createdAt;

  const AiReviewSample({
    required this.rating,
    required this.comment,
    required this.verified,
    this.reviewerName,
    this.createdAt,
  });

  factory AiReviewSample.fromJson(Map<String, dynamic> j) => AiReviewSample(
    rating: (j['rating'] as num?)?.toInt() ?? 5,
    comment: j['comment']?.toString() ?? '',
    verified: j['verified'] == true,
    reviewerName: j['reviewerName']?.toString(),
    createdAt: j['createdAt']?.toString(),
  );
}

class AiFocusedReviews {
  final int count;
  final double average;
  final int verifiedCount;
  final double? verifiedAverage;
  final int unverifiedCount;
  final double? unverifiedAverage;
  final Map<int, int> distribution;
  final String? discrepancyWarning;
  final List<AiReviewSample> samples;

  const AiFocusedReviews({
    required this.count,
    required this.average,
    required this.verifiedCount,
    this.verifiedAverage,
    required this.unverifiedCount,
    this.unverifiedAverage,
    this.distribution = const {},
    this.discrepancyWarning,
    this.samples = const [],
  });

  factory AiFocusedReviews.fromJson(Map<String, dynamic> j) {
    final dist = <int, int>{};
    if (j['distribution'] is Map) {
      for (final e in (j['distribution'] as Map).entries) {
        final k = int.tryParse(e.key.toString());
        if (k != null && e.value is num) {
          dist[k] = (e.value as num).toInt();
        }
      }
    }
    return AiFocusedReviews(
      count: (j['count'] as num?)?.toInt() ?? 0,
      average: (j['average'] as num?)?.toDouble() ?? 0,
      verifiedCount: (j['verifiedCount'] as num?)?.toInt() ?? 0,
      verifiedAverage: (j['verifiedAverage'] as num?)?.toDouble(),
      unverifiedCount: (j['unverifiedCount'] as num?)?.toInt() ?? 0,
      unverifiedAverage: (j['unverifiedAverage'] as num?)?.toDouble(),
      distribution: dist,
      discrepancyWarning: j['discrepancyWarning']?.toString(),
      samples: (j['samples'] is List)
          ? (j['samples'] as List)
                .whereType<Map>()
                .map((m) => AiReviewSample.fromJson(Map<String, dynamic>.from(m)))
                .toList()
          : const [],
    );
  }
}

class AiFocusedEntity {
  final String entityType;
  final String id;
  final String name;
  final String? categoryName;
  final String? serviceTypeName;
  final String? address;
  final LatLng? coordinates;
  final String? thumbnailUrl;
  final bool? currentlyOnline;
  final String? hours;
  final double? priceFrom;
  final double? priceTo;
  final String? priceUnit;
  final String? highlights;
  final String? notes;
  final List<AiFocusedMenuItem> menu;
  final int totalMenuCount;
  final AiFocusedReviews? reviews;

  const AiFocusedEntity({
    required this.entityType,
    required this.id,
    required this.name,
    this.categoryName,
    this.serviceTypeName,
    this.address,
    this.coordinates,
    this.thumbnailUrl,
    this.currentlyOnline,
    this.hours,
    this.priceFrom,
    this.priceTo,
    this.priceUnit,
    this.highlights,
    this.notes,
    this.menu = const [],
    this.totalMenuCount = 0,
    this.reviews,
  });

  factory AiFocusedEntity.fromJson(Map<String, dynamic> j) {
    LatLng? coords;
    final rawCoords = j['coordinates'];
    if (rawCoords is List &&
        rawCoords.length >= 2 &&
        rawCoords[0] is num &&
        rawCoords[1] is num) {
      coords = LatLng(
        (rawCoords[1] as num).toDouble(),
        (rawCoords[0] as num).toDouble(),
      );
    }
    final pr = j['priceRange'] is Map ? j['priceRange'] as Map : null;
    final menuList = (j['menu'] is List)
        ? (j['menu'] as List)
              .whereType<Map>()
              .map((m) => AiFocusedMenuItem.fromJson(Map<String, dynamic>.from(m)))
              .toList()
        : const <AiFocusedMenuItem>[];
    return AiFocusedEntity(
      entityType: j['entityType']?.toString() == 'tourism'
          ? 'tourism'
          : 'service',
      id: j['id']?.toString() ?? '',
      name: j['name']?.toString() ?? '',
      categoryName: j['categoryName']?.toString(),
      serviceTypeName: j['serviceTypeName']?.toString(),
      address: j['address']?.toString(),
      coordinates: coords,
      thumbnailUrl: j['thumbnailUrl']?.toString(),
      currentlyOnline: j['currentlyOnline'] is bool
          ? j['currentlyOnline'] as bool
          : null,
      hours: j['hours']?.toString(),
      priceFrom: (pr?['from'] as num?)?.toDouble(),
      priceTo: (pr?['to'] as num?)?.toDouble(),
      priceUnit: pr?['unit']?.toString(),
      highlights: j['highlights']?.toString(),
      notes: j['notes']?.toString(),
      menu: menuList,
      totalMenuCount: (j['totalMenuCount'] as num?)?.toInt() ?? menuList.length,
      reviews: j['reviews'] is Map
          ? AiFocusedReviews.fromJson(Map<String, dynamic>.from(j['reviews'] as Map))
          : null,
    );
  }

  AiReferenceItem toReference() => AiReferenceItem(
    entityType: entityType,
    id: id,
    name: name,
    categoryName: categoryName,
    serviceTypeName: serviceTypeName,
    address: address,
    coordinates: coordinates,
    thumbnailUrl: thumbnailUrl,
    currentlyOnline: currentlyOnline,
    ratingAverage: reviews?.average,
    reviewCount: reviews?.count,
  );
}

class AiPublicRequestDraft {
  final String categoryId;
  final String categorySlug;
  final String categoryName;
  final String requirement;
  final int durationSeconds;
  final LatLng? pickup;
  final String? pickupLabel;
  final String? urgencyNote;

  const AiPublicRequestDraft({
    required this.categoryId,
    required this.categorySlug,
    required this.categoryName,
    required this.requirement,
    required this.durationSeconds,
    this.pickup,
    this.pickupLabel,
    this.urgencyNote,
  });

  factory AiPublicRequestDraft.fromJson(Map<String, dynamic> j) {
    LatLng? pt;
    if (j['pickup'] is Map) {
      final p = j['pickup'] as Map;
      if (p['lat'] is num && p['lng'] is num) {
        pt = LatLng((p['lat'] as num).toDouble(), (p['lng'] as num).toDouble());
      }
    }
    return AiPublicRequestDraft(
      categoryId: j['categoryId']?.toString() ?? '',
      categorySlug: j['categorySlug']?.toString() ?? 'sua-chua-cuu-ho',
      categoryName: j['categoryName']?.toString() ?? 'Hỗ trợ dịch vụ',
      requirement: j['requirement']?.toString() ?? '',
      durationSeconds: (j['durationSeconds'] as num?)?.toInt() ?? 600,
      pickup: pt,
      pickupLabel: j['pickupLabel']?.toString(),
      urgencyNote: j['urgencyNote']?.toString(),
    );
  }
}

class AiItineraryStop {
  final String period; // morning | noon | afternoon | evening | any
  final String entityType; // tourism | service
  final String entityId;
  final String name;
  final String? address;
  final String? categoryName;
  final LatLng? coordinates;
  final String? thumbnailUrl;
  final bool? currentlyOnline;
  final bool available;
  final String note;

  const AiItineraryStop({
    required this.period,
    required this.entityType,
    required this.entityId,
    required this.name,
    this.address,
    this.categoryName,
    this.coordinates,
    this.thumbnailUrl,
    this.currentlyOnline,
    this.available = true,
    this.note = '',
  });

  factory AiItineraryStop.fromJson(Map<String, dynamic> j) {
    LatLng? coords;
    final rawCoords = j['coordinates'];
    if (rawCoords is List &&
        rawCoords.length >= 2 &&
        rawCoords[0] is num &&
        rawCoords[1] is num) {
      coords = LatLng(
        (rawCoords[1] as num).toDouble(),
        (rawCoords[0] as num).toDouble(),
      );
    }
    return AiItineraryStop(
      period: j['period']?.toString() ?? 'any',
      entityType: j['entityType']?.toString() == 'tourism'
          ? 'tourism'
          : 'service',
      entityId: j['entityId']?.toString() ?? j['id']?.toString() ?? '',
      name: j['name']?.toString() ?? '',
      address: j['address']?.toString(),
      categoryName: j['categoryName']?.toString(),
      coordinates: coords,
      thumbnailUrl: j['thumbnailUrl']?.toString(),
      currentlyOnline: j['currentlyOnline'] is bool
          ? j['currentlyOnline'] as bool
          : null,
      available: j['available'] != false,
      note: (j['note']?.toString() ?? '').replaceAll('**', '').trim(),
    );
  }

  AiReferenceItem toReference() => AiReferenceItem(
    entityType: entityType,
    id: entityId,
    name: name,
    categoryName: categoryName,
    address: address,
    coordinates: coordinates,
    thumbnailUrl: thumbnailUrl,
    currentlyOnline: currentlyOnline,
  );
}

class AiItineraryDay {
  final int day;
  final String title;
  final List<AiItineraryStop> stops;

  const AiItineraryDay({
    required this.day,
    required this.title,
    required this.stops,
  });

  factory AiItineraryDay.fromJson(Map<String, dynamic> j) => AiItineraryDay(
    day: (j['day'] as num?)?.toInt() ?? 1,
    title: j['title']?.toString() ?? 'Ngày 1',
    stops: (j['stops'] is List)
        ? (j['stops'] as List)
              .whereType<Map>()
              .map((m) => AiItineraryStop.fromJson(Map<String, dynamic>.from(m)))
              .toList()
        : const [],
  );
}

class AiTourDraft {
  final String title;
  final String? areaName;
  final String? description;
  final String source;
  final List<AiItineraryDay> days;
  final String? savedTourId;

  const AiTourDraft({
    required this.title,
    this.areaName,
    this.description,
    this.source = 'AI',
    required this.days,
    this.savedTourId,
  });

  int get totalStops => days.fold(0, (s, d) => s + d.stops.length);

  factory AiTourDraft.fromJson(Map<String, dynamic> j) => AiTourDraft(
    title: j['title']?.toString() ?? 'Chuyến tham quan LOCA',
    areaName: j['areaName']?.toString(),
    description: j['description']?.toString(),
    source: j['source']?.toString() ?? 'AI',
    days: (j['days'] is List)
        ? (j['days'] as List)
              .whereType<Map>()
              .map((m) => AiItineraryDay.fromJson(Map<String, dynamic>.from(m)))
              .toList()
        : const [],
    savedTourId: j['savedTourId']?.toString(),
  );
}

class AiMapAction {
  final String type; // focus_map | navigate | open_detail | show_service_route
  final String label;
  final String? entityType;
  final String? entityId;
  final String? serviceId;
  final List<String> entityIds;

  const AiMapAction({
    required this.type,
    required this.label,
    this.entityType,
    this.entityId,
    this.serviceId,
    this.entityIds = const [],
  });

  factory AiMapAction.fromJson(Map<String, dynamic> j) => AiMapAction(
    type: j['type']?.toString() ?? '',
    label: j['label']?.toString() ?? '',
    entityType: j['entityType']?.toString(),
    entityId: j['entityId']?.toString(),
    serviceId: j['serviceId']?.toString(),
    entityIds: (j['entityIds'] is List)
        ? (j['entityIds'] as List).map((e) => e.toString()).toList()
        : const [],
  );
}

class AiStructuredPayload {
  final String? verifiedAnswer;
  final List<AiItineraryDay> itinerary;
  final AiTourDraft? tourDraft;
  final List<AiReferenceItem> references;
  final AiFocusedEntity? focusedEntity;
  final AiPublicRequestDraft? publicRequestDraft;
  final List<String> missingData;
  final List<String> appliedConstraints;
  final List<String> followUpSuggestions;
  final List<AiMapAction> actions;

  const AiStructuredPayload({
    this.verifiedAnswer,
    this.itinerary = const [],
    this.tourDraft,
    this.references = const [],
    this.focusedEntity,
    this.publicRequestDraft,
    this.missingData = const [],
    this.appliedConstraints = const [],
    this.followUpSuggestions = const [],
    this.actions = const [],
  });

  factory AiStructuredPayload.fromJson(Map<String, dynamic> j) {
    final refs = (j['references'] is List)
        ? (j['references'] as List)
              .whereType<Map>()
              .map((m) => AiReferenceItem.fromJson(Map<String, dynamic>.from(m)))
              .toList()
        : const <AiReferenceItem>[];
    final itin = (j['itinerary'] is List)
        ? (j['itinerary'] as List)
              .whereType<Map>()
              .map((m) => AiItineraryDay.fromJson(Map<String, dynamic>.from(m)))
              .toList()
        : const <AiItineraryDay>[];
    final draft = j['tourDraft'] is Map
        ? AiTourDraft.fromJson(Map<String, dynamic>.from(j['tourDraft'] as Map))
        : (itin.isNotEmpty
              ? AiTourDraft(title: 'Chuyến tham quan gợi ý', days: itin)
              : null);
    return AiStructuredPayload(
      verifiedAnswer: j['verifiedAnswer']?.toString(),
      itinerary: itin,
      tourDraft: draft,
      references: refs,
      focusedEntity: j['focusedEntity'] is Map
          ? AiFocusedEntity.fromJson(
              Map<String, dynamic>.from(j['focusedEntity'] as Map),
            )
          : null,
      publicRequestDraft: j['publicRequestDraft'] is Map
          ? AiPublicRequestDraft.fromJson(
              Map<String, dynamic>.from(j['publicRequestDraft'] as Map),
            )
          : null,
      missingData: (j['missingData'] is List)
          ? (j['missingData'] as List)
                .map((e) => e is Map ? e['reason']?.toString() ?? '' : e.toString())
                .where((s) => s.trim().isNotEmpty)
                .toList()
          : const [],
      appliedConstraints: (j['appliedConstraints'] is List)
          ? (j['appliedConstraints'] as List)
                .map((e) => e.toString())
                .where((s) => s.trim().isNotEmpty)
                .toList()
          : const [],
      followUpSuggestions: (j['followUpSuggestions'] is List)
          ? (j['followUpSuggestions'] as List)
                .map((e) => e.toString())
                .where((s) => s.trim().isNotEmpty)
                .toList()
          : const [],
      actions: (j['actions'] is List)
          ? (j['actions'] as List)
                .whereType<Map>()
                .map((m) => AiMapAction.fromJson(Map<String, dynamic>.from(m)))
                .toList()
          : const [],
    );
  }
}

class AiStreamError {
  final String code;
  final String message;
  final bool retryable;

  const AiStreamError({
    required this.code,
    required this.message,
    this.retryable = true,
  });
}

class AiChatMessage {
  final String id;
  final String role; // 'user' | 'assistant'
  String content;
  AiStructuredPayload? structured;
  AiStreamError? error;
  String? failedPrompt;
  String? statusText;
  bool isStreaming;

  bool get isUser => role == 'user';

  AiChatMessage({
    required this.id,
    required this.role,
    required this.content,
    this.structured,
    this.error,
    this.failedPrompt,
    this.statusText,
    this.isStreaming = false,
  });
}

class TourPlanSummary {
  final String id;
  final String title;
  final String? areaName;
  final String? description;
  final String source; // 'AI' | 'MANUAL'
  final int daysCount;
  final int stopsCount;
  final String? previewThumbnailUrl;
  final List<String> previewStopNames;

  const TourPlanSummary({
    required this.id,
    required this.title,
    this.areaName,
    this.description,
    required this.source,
    required this.daysCount,
    required this.stopsCount,
    this.previewThumbnailUrl,
    this.previewStopNames = const [],
  });

  factory TourPlanSummary.fromJson(Map<String, dynamic> j) => TourPlanSummary(
    id: j['id']?.toString() ?? '',
    title: j['title']?.toString() ?? 'Chuyến tham quan',
    areaName: j['areaName']?.toString(),
    description: j['description']?.toString(),
    source: j['source']?.toString() ?? 'MANUAL',
    daysCount: (j['daysCount'] as num?)?.toInt() ?? 1,
    stopsCount: (j['stopsCount'] as num?)?.toInt() ?? 0,
    previewThumbnailUrl: j['previewThumbnailUrl']?.toString(),
    previewStopNames: (j['previewStopNames'] is List)
        ? (j['previewStopNames'] as List).map((e) => e.toString()).toList()
        : const [],
  );
}

class TourPlanDetail {
  final String id;
  final String title;
  final String? areaName;
  final String? description;
  final String source;
  final List<AiItineraryDay> days;

  const TourPlanDetail({
    required this.id,
    required this.title,
    this.areaName,
    this.description,
    required this.source,
    required this.days,
  });

  int get stopsCount => days.fold(0, (s, d) => s + d.stops.length);

  factory TourPlanDetail.fromJson(Map<String, dynamic> j) => TourPlanDetail(
    id: j['id']?.toString() ?? '',
    title: j['title']?.toString() ?? 'Chuyến tham quan',
    areaName: j['areaName']?.toString(),
    description: j['description']?.toString(),
    source: j['source']?.toString() ?? 'MANUAL',
    days: (j['days'] is List)
        ? (j['days'] as List)
              .whereType<Map>()
              .map((m) => AiItineraryDay.fromJson(Map<String, dynamic>.from(m)))
              .toList()
        : const [],
  );
}

class TourCatalogItem {
  final String entityType; // 'tourism' | 'service'
  final String id;
  final String name;
  final String? address;
  final String? categoryName;
  final LatLng? coordinates;
  final String? thumbnailUrl;
  final bool? currentlyOnline;

  const TourCatalogItem({
    required this.entityType,
    required this.id,
    required this.name,
    this.address,
    this.categoryName,
    this.coordinates,
    this.thumbnailUrl,
    this.currentlyOnline,
  });

  factory TourCatalogItem.fromJson(Map<String, dynamic> j) {
    LatLng? coords;
    final rawCoords = j['coordinates'];
    if (rawCoords is List &&
        rawCoords.length >= 2 &&
        rawCoords[0] is num &&
        rawCoords[1] is num) {
      coords = LatLng(
        (rawCoords[1] as num).toDouble(),
        (rawCoords[0] as num).toDouble(),
      );
    }
    return TourCatalogItem(
      entityType: j['entityType']?.toString() == 'tourism'
          ? 'tourism'
          : 'service',
      id: j['id']?.toString() ?? '',
      name: j['name']?.toString() ?? '',
      address: j['address']?.toString(),
      categoryName: j['categoryName']?.toString(),
      coordinates: coords,
      thumbnailUrl: j['thumbnailUrl']?.toString(),
      currentlyOnline: j['currentlyOnline'] is bool
          ? j['currentlyOnline'] as bool
          : null,
    );
  }
}

const kPeriodLabels = <String, String>{
  'morning': 'Sáng',
  'noon': 'Trưa',
  'afternoon': 'Chiều',
  'evening': 'Tối',
  'any': 'Linh hoạt',
};
