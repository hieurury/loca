/// AppEnv — Cấu hình môi trường và API Keys của LOCA Mobile
class AppEnv {
  AppEnv._();

  /// Địa chỉ Backend API Server
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000',
  );

  /// Goong API Key (dùng cho định vị, geocoding và directions)
  static const String goongApiKey = String.fromEnvironment(
    'GOONG_API_KEY',
    defaultValue: 'koWLsUj8bzVctiHU9fJVVHcHsbnJlz6iaFj1W5Yx',
  );

  /// Goong Map Tiles Key
  static const String goongMapTilesKey = String.fromEnvironment(
    'GOONG_MAPTILES_KEY',
    defaultValue: 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51',
  );

  /// URL nguồn bản đồ đường phố không watermark và cực kỳ sắc nét
  static const String mapTileUrl = String.fromEnvironment(
    'MAP_TILE_URL',
    defaultValue: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
  );

  /// URL nguồn bản đồ fallback
  static const String mapFallbackTileUrl = String.fromEnvironment(
    'MAP_FALLBACK_TILE_URL',
    defaultValue: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
  );
}
