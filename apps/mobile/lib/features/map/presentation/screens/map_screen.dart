import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:geolocator/geolocator.dart';
import '../../../../core/theme/app_colors.dart';
import '../widgets/category_chip_bar.dart';
import '../widgets/floating_map_controls.dart';
import '../widgets/map_search_bar.dart';
import '../widgets/quick_place_sheet.dart';
import '../widgets/service_marker_pin.dart';

class SamplePlace {
  final String id;
  final String title;
  final String categorySlug;
  final String categoryName;
  final LatLng position;
  final String address;
  final String phone;
  final double rating;
  final IconData icon;
  final Color color;

  const SamplePlace({
    required this.id,
    required this.title,
    required this.categorySlug,
    required this.categoryName,
    required this.position,
    required this.address,
    required this.phone,
    required this.rating,
    required this.icon,
    required this.color,
  });
}

class MapScreen extends StatefulWidget {
  final VoidCallback onToggleTheme;
  final bool isDark;

  const MapScreen({
    super.key,
    required this.onToggleTheme,
    required this.isDark,
  });

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  late final MapController _mapController;

  // Tọa độ trung tâm mặc định: Bờ Hồ Hoàn Kiếm, Hà Nội
  static const LatLng _initialCenter = LatLng(21.028511, 105.854444);
  LatLng _userPosition = _initialCenter;
  double _currentZoom = 15.0;

  String _selectedCategorySlug = 'all';
  SamplePlace? _selectedPlace;
  final TextEditingController _searchController = TextEditingController();

  // Goong Map Tiles Key từ cấu hình LOCA
  static const String _goongTileKey = 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51';

  // Danh sách địa điểm mẫu thực tế
  final List<SamplePlace> _samplePlaces = const [
    SamplePlace(
      id: '1',
      title: 'Cà phê Giảng - Trứng',
      categorySlug: 'an-uong',
      categoryName: 'Ẩm thực & Đồ uống',
      position: LatLng(21.0336, 105.8524),
      address: '39 Nguyễn Hữu Huân, Hoàn Kiếm, Hà Nội',
      phone: '0989 123 456',
      rating: 4.9,
      icon: LucideIcons.utensils,
      color: AppColors.catFood,
    ),
    SamplePlace(
      id: '2',
      title: 'Taxi Xanh SM Bờ Hồ',
      categorySlug: 'di-chuyen',
      categoryName: 'Di chuyển & Vận tải',
      position: LatLng(21.0265, 105.8562),
      address: 'Đinh Tiên Hoàng, Hoàn Kiếm, Hà Nội',
      phone: '1900 2088',
      rating: 4.8,
      icon: LucideIcons.car,
      color: AppColors.catTransport,
    ),
    SamplePlace(
      id: '3',
      title: 'Khách sạn Metropole',
      categorySlug: 'luu-tru',
      categoryName: 'Lưu trú & Khách sạn',
      position: LatLng(21.0252, 105.8576),
      address: '15 Ngô Quyền, Hoàn Kiếm, Hà Nội',
      phone: '024 3826 6919',
      rating: 4.9,
      icon: LucideIcons.bed,
      color: AppColors.catHotel,
    ),
    SamplePlace(
      id: '4',
      title: 'Tiệm Sửa Xe Tuấn Đạt',
      categorySlug: 'sua-chua',
      categoryName: 'Sửa chữa & Kỹ thuật',
      position: LatLng(21.0305, 105.8492),
      address: '12 Hàng Gai, Hoàn Kiếm, Hà Nội',
      phone: '0912 345 678',
      rating: 4.6,
      icon: LucideIcons.wrench,
      color: AppColors.catRepair,
    ),
    SamplePlace(
      id: '5',
      title: 'Viện Thẩm Mỹ Thu Cúc',
      categorySlug: 'lam-dep-suc-khoe',
      categoryName: 'Làm đẹp & Sức khỏe',
      position: LatLng(21.0298, 105.8584),
      address: '52 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội',
      phone: '1900 1920',
      rating: 4.7,
      icon: LucideIcons.sparkles,
      color: AppColors.catBeauty,
    ),
  ];

  @override
  void initState() {
    super.initState();
    _mapController = MapController();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  // Lọc địa điểm theo danh mục và từ khóa tìm kiếm
  List<SamplePlace> get _filteredPlaces {
    return _samplePlaces.where((p) {
      final matchCat = _selectedCategorySlug == 'all' || p.categorySlug == _selectedCategorySlug;
      final keyword = _searchController.text.trim().toLowerCase();
      final matchKeyword = keyword.isEmpty ||
          p.title.toLowerCase().contains(keyword) ||
          p.address.toLowerCase().contains(keyword);
      return matchCat && matchKeyword;
    }).toList();
  }

  // Định vị GPS hiện tại
  Future<void> _handleMyLocation() async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        _moveToPosition(_userPosition);
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied) {
          _moveToPosition(_userPosition);
          return;
        }
      }

      if (permission == LocationPermission.deniedForever) {
        _moveToPosition(_userPosition);
        return;
      }

      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 5),
        ),
      );

      final newPos = LatLng(position.latitude, position.longitude);
      setState(() {
        _userPosition = newPos;
      });
      _moveToPosition(newPos);
    } catch (_) {
      // Fallback nếu không lấy được GPS thiết bị
      _moveToPosition(_userPosition);
    }
  }

  void _moveToPosition(LatLng pos) {
    _mapController.move(pos, 16.0);
  }

  void _zoomIn() {
    setState(() {
      _currentZoom = (_currentZoom + 1).clamp(3.0, 19.0);
    });
    _mapController.move(_mapController.camera.center, _currentZoom);
  }

  void _zoomOut() {
    setState(() {
      _currentZoom = (_currentZoom - 1).clamp(3.0, 19.0);
    });
    _mapController.move(_mapController.camera.center, _currentZoom);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        children: [
          // ─── 1. Bản đồ tương tác (Flutter Map) ───
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _initialCenter,
              initialZoom: _currentZoom,
              minZoom: 4.0,
              maxZoom: 19.0,
              onTap: (tapPosition, point) {
                if (_selectedPlace != null) {
                  setState(() => _selectedPlace = null);
                }
              },
            ),
            children: [
              // Tile Layer: Goong Map raster tiles kết hợp OSM fallback
              TileLayer(
                urlTemplate: 'https://tiles.goong.io/{z}/{x}/{y}.png?api_key=$_goongTileKey',
                fallbackUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.loca.loca_mobile',
                maxZoom: 19,
              ),

              // Marker Layer: Vị trí người dùng và các điểm dịch vụ
              MarkerLayer(
                markers: [
                  // Ghim vị trí người dùng
                  Marker(
                    point: _userPosition,
                    width: 44,
                    height: 44,
                    child: const UserLocationPin(),
                  ),

                  // Ghim các cơ sở dịch vụ
                  ..._filteredPlaces.map((place) {
                    final isSelected = _selectedPlace?.id == place.id;
                    return Marker(
                      point: place.position,
                      width: 90,
                      height: 60,
                      alignment: Alignment.topCenter,
                      child: ServiceMarkerPin(
                        title: place.title,
                        icon: place.icon,
                        color: place.color,
                        isSelected: isSelected,
                        onTap: () {
                          setState(() => _selectedPlace = place);
                          _moveToPosition(place.position);
                        },
                      ),
                    );
                  }),
                ],
              ),
            ],
          ),

          // ─── 2. Thanh tìm kiếm và bộ lọc trên đỉnh ───
          SafeArea(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
                  child: MapSearchBar(
                    controller: _searchController,
                    onChanged: (_) => setState(() {}),
                    onFilterTap: () {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Bộ lọc chi tiết đang được mở rộng'),
                          duration: Duration(seconds: 1),
                        ),
                      );
                    },
                  ),
                ),

                // Dải chọn danh mục nằm ngay dưới ô tìm kiếm
                CategoryChipBar(
                  selectedSlug: _selectedCategorySlug,
                  onSelected: (slug) {
                    setState(() {
                      _selectedCategorySlug = slug;
                    });
                  },
                ),
              ],
            ),
          ),

          // ─── 3. Cụm nút điều khiển nổi (Floating Controls) ───
          Positioned(
            right: 16,
            bottom: _selectedPlace != null ? 240 : 36,
            child: FloatingMapControls(
              onMyLocationTap: _handleMyLocation,
              onZoomInTap: _zoomIn,
              onZoomOutTap: _zoomOut,
              onToggleThemeTap: widget.onToggleTheme,
              isDark: widget.isDark,
            ),
          ),

          // ─── 4. Quick Place Bottom Sheet (khi chọn địa điểm) ───
          if (_selectedPlace != null)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: QuickPlaceSheet(
                title: _selectedPlace!.title,
                categoryName: _selectedPlace!.categoryName,
                address: _selectedPlace!.address,
                phone: _selectedPlace!.phone,
                rating: _selectedPlace!.rating,
                onCloseTap: () => setState(() => _selectedPlace = null),
                onDirectionsTap: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text('Đang tìm tuyến đường đến ${_selectedPlace!.title}...'),
                      duration: const Duration(seconds: 2),
                    ),
                  );
                },
                onCallTap: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text('Đang kết nối gọi điện: ${_selectedPlace!.phone}'),
                      duration: const Duration(seconds: 2),
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}
