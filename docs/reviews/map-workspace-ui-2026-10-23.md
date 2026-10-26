# Trang bản đồ LOCA — khảo sát và thiết kế lại

Ngày: 23/10/2026. Phạm vi Task145: toàn bộ giao diện Web của trang bản đồ, không thiết kế lại các trang profile/auth/admin/mobile Flutter.

## Khảo sát và quyết định

| Nguồn chính thức | Điều học hỏi | Áp dụng vào LOCA |
| --- | --- | --- |
| [Mapbox Search Box](https://www.mapbox.com/search-box) | Tìm kiếm gắn với bản đồ và kết quả được chọn | Search hiện rõ; kết quả và vị trí gắn cùng ngữ cảnh |
| [Google Maps](https://blog.google/products-and-platforms/products/maps/google-maps-updates-summer-travel-2024/) | Ít tab hơn, màu pin giúp nhận diện địa điểm | Bỏ điều hướng chưa có chức năng; giữ icon/màu danh mục, nhận diện Bạn riêng |
| [Grab](https://www.grab.com/my/bottom-navigation/) | Các lựa chọn dịch vụ, ETA dễ so sánh | Thông tin xe gọn, ETA chính nổi bật; các trạng thái có hành động rõ |
| [Uber](https://www.uber.com/us/en/ride/) | Tập trung điểm đi/đến và tác vụ đặt xe | Điểm đón có tên dễ hiểu, thao tác đặt riêng ở footer, không hiển thị tọa độ |
| [Green SM](https://www.greensm.com/vn-vi) | Nhận diện dịch vụ và hành động đặt xe rõ | Giữ ảnh/tên dịch vụ thực khi hữu ích, không mượn thương hiệu/màu cyan của hãng |
| [Be](https://be.com.vn/khach-hang-ca-nhan/dich-vu-van-chuyen/) | Phân biệt phương tiện, lựa chọn và CTA | Icon xe phù hợp loại; CTA chính không cạnh tranh với thông tin phụ |

Đây là lựa chọn thiết kế cho LOCA sau khảo sát, không phải khẳng định toàn bộ các hãng có cùng bố cục. Không sao chép nguyên mẫu hay thêm giá, rating, ưu đãi, tính năng chưa có để giống ứng dụng khác.

## Hệ thống giao diện

- Bề mặt solid xanh than/neutral, teal làm điểm nhấn; typography, ảnh, icon và trạng thái có vai trò riêng. Màu/chip chỉ dùng để nhận biết, không bù cho nội dung thiếu.
- Navbar ba cụm: thương hiệu/khám phá/dịch vụ; search; tài khoản. Loại bỏ mục Địa điểm/Cộng đồng, ngôn ngữ, Đã lưu/Cài đặt do handler hiện chưa có chức năng tương ứng. Không xóa API hay phát triển chức năng thay thế trong task này.
- Dịch vụ mở được danh sách quanh bạn khi chưa lọc. Bộ lọc là các chip độc lập có icon/màu. Kết quả là các hàng có ảnh nhận diện, khoảng cách và trạng thái thực; không lặp điện thoại ở danh sách.
- Panel cao theo nội dung, có trần viewport và cuộn; quản lý chủ xe có switch ở đầu, không dùng bìa lớn hoặc hiện ô capacity không thể đổi. Không chèn owner-controls vào yêu cầu của khách.
- Đặt xe dùng nhận diện gọn thay khối ảnh trống, ETA chính rõ, vị trí/nút đặt dễ thấy. Thời hạn yêu cầu là lựa chọn5/10/15phút, không cần mở select. Phản hồi có icon nhận diện xe và CTA chọn rõ.
- Marker giữ cơ chế hợp nhất/chống chồng và phân biệt di chuyển/đứng yên; nhãn/bubble/popover dùng cùng hệ bề mặt. Bubble yêu cầu vẫn max220px/2dòng. Không ghi transform lên marker root.
- Popover không dựng lại DOM khi HTML không đổi. Mở quản lý từ marker Bạn đóng popover; viewport căn vào vùng map cạnh drawer hoặc trên sheet. Resize cũng căn lại preview/chi tiết.
- Mobile ẩn launcher khi đã mở panel, thu công cụ map về nhóm cần dùng để không che sheet. Điều hướng ghép nối/modal/tải/lỗi có cùng hệ nhận diện và vùng chạm.
- HUD dịch vụ lưu động lấy địa chỉ từ vị trí hiện tại, không dùng địa chỉ đăng ký hoặc fallback thành phố cố định. Dùng resolver/cache/backoff đã có.

Token triển khai scoped tại `apps/web/src/ui/styles/map-workspace.css`, chỉ áp dụng `.map-page[data-map-workspace]`; xem [Design system](../DESIGN_SYSTEM.md).

## Kiểm chứng

- Web build,93tests và diff check. Tests bảo vệ quyền/vòng đời đặt xe hiện hành, yêu cầu/từ chối/hủy; bổ sung framing tránh overlay, sự kiện modal và HUD không hiện địa chỉ đăng ký cho dịch vụ lưu động.
- Tính tương phản theo sRGB trên màu solid: muted sáng/white4.66:1, muted tối/surface7.50:1, muted tối/card6.04:1, white/primary6.20:1. Đây là kiểm tra token, không thay cho đánh giá toàn bộ ảnh/map tile.
- UI thật: khách5173/provider5174; service detail, owner switches chỉ đọc, list mở khi không lọc, tuyến trước gửi631m/2phút, popover chính chủ không tọa độ, đóng modal bản đồ ngoài. Không gửi yêu cầu hoặc đổi trạng thái/capacity để chụp ảnh.
- Fixture tạm cô lập chặn mọi API mutation: public summary/phản hồi, provider chưa/đã đề nghị, form từ chối, khách bị từ chối, điều hướng ghép nối; kiểm tra sáng/tối và390×844. Fixture không phải dữ liệu production hay booking mới; hai file fixture tạm đã được dọn; sau gián đoạn không truy cập được browser để xác nhận dọn tab do Work settings đã tắt local browser use.
- Ảnh bằng chứng thật: `/tmp/loca-task145-map-desktop-final.png`, `/tmp/loca-task145-booking-desktop.png`, `/tmp/loca-task145-owner-mobile.png`; ảnh fixture được đặt hậu tố fixture hoặc navigation-mobile.
- Chưa nghiệm thu thiết bị/GPS vật lý hay tạo/nhận chuyến thật mới trong Task145. Backend/domain/quyền/module/radar không thay đổi. Cảnh báo bundle lớn hiện hữu vẫn còn.

- Kiểm tra cuối sau tiếp tục:93tests/build/diff đạt. Thay đổi cuối tăng lề camera tránh nhãn bị cắt, thu identity/ETA phụ và căn draft tránh sheet được kiểm chứng source/tests; chưa xem lại ảnh do browser bị tắt. Không khẳng định đã kiểm tra điện thoại thật hoặc mọi tổ hợp trạng thái/kích thước.
