# Workspace bản đồ dùng chung

## Quyết định sau phản hồi người dùng

Một HomePage có tên MapWorkspace sở hữu duy nhất GoongMap. Route chính `/`; các URL `/services` cũ chỉ redirect về cùng workspace với `layers=services`. Chế độ tourism/services/both là trạng thái lớp hiển thị và query để mở lại/chia sẻ, không phải ba trang hoặc ba map.

App KeepAlive riêng MapWorkspace, không key theo fullPath. Khi đi profile/auth rồi trở lại, canvas/instance được giữ, chỉ resize. `services/map-workspace.ts` dùng shallowRef giữ map không qua deep proxy, cùng state mode. Không serialize map vào localStorage. GoongMap vẫn là chủ vòng đời duy nhất; hủy thực sự mới remove.

## Lớp và tải dữ liệu

TourismExplorer không có map/navbar/control riêng. Nó dùng instance và map API từ workspace. Source `tourism`/symbol `tourism-landmarks` tồn tại ổn định; đổi mode đổi visibility. Service DOM markers giữ nguyên, ẩn bằng lớp CSS khi không chọn Dịch vụ; không truyền [] chỉ vì chuyển mode. Luồng kết nối độc quyền vẫn giữ quy tắc riêng cũ.

Cấu hình `/map` cache single-flight trong map.service; lỗi bỏ cache để thử lại. Không setStyle khi đổi mode. Chỉ đổi theme/nền thật mới setStyle. Du lịch không có interval30s; tải theo viewport/bộ lọc, có debounce300ms và vùng dữ liệu đệm30%/TTL90s. Một vùng đã có dữ liệu không fetch lại chỉ vì toggle mode. Dịch vụ giữ socket/booking; polling discovery tạm bỏ qua khi layer tắt hoặc workspace deactivated.

Navigation Bản đồ / Danh mục, search và MapRightControls dùng chung. Trang Danh mục dạng card chưa triển khai. Bản đồ mặc định both; bộ lọc dưới navigation là Cả hai / Danh mục / Dịch vụ. Chọn riêng một lớp mới hiện bộ lọc riêng tương ứng. Công cụ radius chỉ dành Dịch vụ. Chọn điểm du lịch đóng lựa chọn dịch vụ và ngược lại; chỉ đường dùng cùng route overlay và instance.

## Hiển thị

Du lịch dùng pin nền trung tính với hình kiến trúc, không tô màu riêng từng phân loại. Nhãn tuân theo zoom/collision. Dịch vụ giữ glyph loại hình hiện có. Có lựa chọn Cả hai.

Chi tiết dùng TourismPlaceDetail: ảnh thật/gallery, tên/phân loại/địa chỉ, thông tin tham quan, giới thiệu/lưu ý/liên hệ và CTA chỉ đường. Không có nguồn tham khảo/geocode trong nội dung người xem. Tác giả/giấy phép ảnh nhỏ là ghi công bản quyền riêng, không phải nguồn tham khảo bài giới thiệu. Không bịa giờ, giá hoặc đánh giá.

## Dữ liệu và kiểm chứng

Ba điểm hiện có được bổ sung ảnh có quyền dùng; manifest tại `../reviews/tourism-refactor-171/photos.json`. Chỉ gỡ đoạn provenance đã do Task170 chèn vào visit_notes, không xóa ghi chú do người dùng biên tập. Không đổi schema hoặc liên kết địa điểm với SERVICE.

Kiểm chứng trên browser thật: cùng data-map-instance và một canvas qua12chuyển mode; không request /map hoặc tiles/style Goong do chuyển mode. Bằng chứng cuối và giới hạn ghi trong report171. HMR khi chỉnh source hoặc reload chủ động trong quá trình phát triển không được tính là hành vi người dùng đổi lớp.

Du lịch dùng bốn danh mục khu-du-lich/khu-sinh-thai/di-tich-lich-su/khu-vuc-van-hoa; toolbar là nút icon cùng hàng với Dịch vụ. Bỏ place_kind và hai select, lọc bằng category_id. Cả hai hiển thị hai custom list chọn danh mục độc lập bên phải, dùng MapCategorySelect; khi chọn riêng một lớp vẫn dùng hàng nút icon.
