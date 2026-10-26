# LOCA mobile — Taste + Sleek, 2026-10-26

## Nguồn thiết kế

- [Taste Skill](../../../.agents/skills/design-taste-frontend/SKILL.md): app-screen rules; Achromatic ledger, seed393003800, giữ Roboto và màu bản đồ. Bản đồ thật là thành phần chính trả lời dịch vụ nào gần người dùng.
- [Sleek mobile skill](../../../.agents/skills/design-mobile-apps/SKILL.md): [project LOCA Mobile](https://sleek.design/project/vUGQY0hfGXy), run ubxO1g7nuWE completed. [Manifest](manifest.json) ghi component/version ID, HTML xuất từ active version1.
- Đã xuất và xem user/review shots ba màn; [ảnh tổng](all-screens.png) đã hiển thị cho người dùng. Review shot auth cho thấy CTA nằm dưới fold, được giữ trong vùng cuộn của Flutter.

## Áp dụng vào Flutter

Giữ framework, MapLibre/Goong, Lucide và API hiện hành. Không đưa ảnh avatar, địa chỉ, count/status minh họa trong HTML vào app. Bản đồ Sleek là placeholder; ứng dụng dùng bản đồ thật. Giữ quy tắc password6ký tự và mã email của API, không chép giả định8ký tự/link verification của mockup. Màu tối chuyển từ token native, không tuyên bố Sleek đã tạo ảnh dark.

- Khám phá: tên LOCA, tìm/lọc, danh sách dịch vụ thật thu gọn được, loading riêng, card phẳng, CTA chính tương phản.
- Chi tiết: identity/status, khối địa chỉ/thông số, khoảng cách gần đúng khác quãng đường khi có tuyến, CTA theo capability của workspace cũ. Không suy ra quyền đặt xe từ trạng thái AVAILABLE.
- Tài khoản: nhãn ngoài field, trạng thái login/register/verification, validation hiện có, scroll và keyboard dismiss.
- Shared theme: neutral dark, typography12/14/15/16/22, radius8/16, controls48, Android system bars theo theme.

## Bằng chứng

Analyze sạch;26tests hiện có và2tests panel mới đạt; APK debug ARM64 build thành công. Hai tests mới kiểm tra320px/chữ1.6x sáng/tối, không có tuyến giả, capability chặn CTA khi thiếu module và nút disabled không gọi booking. Taste web lint không hỗ trợ Dart, không coi đây là native inspector đạt.

Trên Redmi Note8Pro qua ADB Wi-Fi đã cài/mở APK16:29:18; Goong và2dịch vụ thật tải được, mở XanhSM thấy marker và panel. [Khám phá](native-home.png), [chi tiết](native-detail.png), [đăng nhập](native-auth.png), [đăng ký](native-register.png). Auth chưa gửi tới server; không tạo user/request mới. Ảnh chứa dữ liệu công khai, không có credential.

Chưa nghiệm thu booking hai phía, GPS di chuyển, tuyến thật/ETA, email verification thật, iOS; không tuyên bố toàn bộ mobile/Web parity hoàn tất. API development được khởi động, ADB reverse3000 được thiết lập. Không sửa env, DB, dependency/lockfile ứng dụng hoặc commit/push. Skill cũ đã được xóa theo yêu cầu; nội dung lịch sử nhắc skill cũ được giữ.

Bản cuối đã cài thành công sau chỉnh viền thẻ. Đã quan sát [map tối](native-dark.png) và [form tối với bàn phím thực](native-keyboard.png): label/field/nút login nhìn thấy, không tràn hoặc bị keyboard che. Không nhập credential hoặc gửi form. Basemap tối của Goong giữ màu nhà cung cấp; neutral dark áp dụng cho UI native.

Bản cài cuối xác nhận lastUpdateTime16:36:23; [ảnh cuối](native-final.png) cho thấy viền thẻ và2dịch vụ thật. Máy đã trả về bản đồ sáng.

Nút thu gọn danh sách đã kiểm trên bản cuối: [ảnh thu gọn](native-collapsed.png); map giữ nguyên, count và CTA vẫn hiện. Đã mở lại danh sách sau kiểm tra.
