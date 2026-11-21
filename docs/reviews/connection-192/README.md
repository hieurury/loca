# Nghiệm thu triển khai thử kết nối vận chuyển — Task192

Ngày 10/11/2026. Phạm vi người dùng duyệt: hỗ trợ tiếp cận và kết nối dịch vụ nhỏ lẻ, không điều hành giao hàng.

## Kết quả

Yêu cầu mới đi qua xác nhận hai địa chỉ và nhu cầu → dịch vụ nhận hoặc gửi đề nghị → khách xem/chấp nhận → trao đổi riêng → kết thúc kết nối. Tài xế Bận, không nhận thêm kết nối lấy–giao hộ; khách kết thúc không tự đổi tài xế thành sẵn sàng. Tài xế chủ động mở lại sau kết thúc. Không có CTA lấy/giao/xác nhận nhận hàng bắt buộc trong workflow mới. Kết thúc không mang ý nghĩa hủy thỏa thuận hoặc chứng nhận giao thành công.

Nội dung đề nghị được giữ để đối chiếu; chat còn đọc được sau đóng nhưng không gửi thêm. Báo vấn đề dùng reports riêng; gửi phản ánh không tự kết thúc kết nối. Giá bản đồ không còn hiện như giá chốt sau khi đã có thỏa thuận.

## Source tạo/sửa trong phạm vi

| Thành phần | File và lý do |
| --- | --- |
| API | [domain](../../../apps/api/src/connections/connection.domain.ts), [service](../../../apps/api/src/connections/connections.service.ts): marker do server gán, quyền đóng/mở sẵn sàng, guard lấy–giao cũ, khóa nhận theo owner trong giao dịch, trạng thái busy qua nhiều hồ sơ |
| Hợp đồng hiển thị | [model](../../../packages/connections/src/model.ts): nhãn theo workflow, trường busy của dịch vụ |
| Web | [panel](../../../apps/web/src/ui/components/MapDeliveryPanel.vue), [xem đề nghị](../../../apps/web/src/ui/components/OfferReviewDialog.vue), [modal lý do](../../../apps/web/src/ui/components/DeliveryReasonDialog.vue), [hub](../../../apps/web/src/utils/request-hub.ts): hai tab trao đổi/thỏa thuận, trạng thái và hành động đúng vai |
| Mobile | [panel Flutter](../../../apps/mobile/lib/features/workspace/delivery_panel.dart): cùng thao tác, nhãn và lưu lịch sử chat; sửa controller modal bị dispose trước khi đóng xong |
| Admin | [phản ánh](../../../apps/admin/src/pages/ConnectionReportsPage.vue): nhãn lịch sử kết nối không diễn đạt thành đã nhận hàng |
| Tests | [domain mới](../../../apps/api/src/connections/connection-only.spec.ts), [legacy](../../../apps/api/src/connections/connection.domain.spec.ts), [security harness](../../../apps/api/src/connections/connections.security-review.spec.ts), [Web](../../../apps/web/src/ui/components/MapDeliveryPanel.test.ts), [hub](../../../apps/web/src/utils/request-hub.test.ts), [Mobile](../../../apps/mobile/test/delivery_panel_test.dart), [PostgreSQL](../../../tools/acceptance/connection-only-192.mjs) |
| Tài liệu | [thiết kế kỹ thuật](../../architecture/freight-completion-plan-192.md), SRS/FUNCTIONAL_SPECIFICATIONS/FREIGHT_DESIGN/CLASS_DICTIONARY cập nhật phạm vi đã duyệt; bốn file task đồng bộ trạng thái |

Repo có nhiều thay đổi dirty/untracked từ trước. Bảng trên chỉ mô tả phần sửa tiếp trong Task192, không nhận toàn bộ diff repository là thay đổi của đợt này.

## Bằng chứng kiểm tra

- Web: toàn bộ **233/233 tests, 40 file** đạt; build/typecheck đạt. Sau chỉnh cuối, bộ này bao gồm modal xem đề nghị trước chọn, hai vai kết nối, không có mốc giao hàng, chat lịch sử chỉ đọc và phản ánh độc lập.
- API: **62/62 tests, 5 file connections** đạt; Nest build đạt. Legacy fixtures cố ý không có marker, suite mới kiểm thử workflow mặc định. Không dùng wrapper legacy để khẳng định luồng mới đã qua kiểm thử.
- PostgreSQL: **15 kiểm chứng đạt** bằng ConnectionsService thật và DataSource giao dịch, trên DB tạm trong container RAM riêng. Direct accept đấu public selectOffer qua hai hồ sơ cùng owner có đúng một thành công; busy không mất khi khách đóng; chỉ provider mở lại; replay không nhân đôi message; quyền/mốc giao hàng bị chặn. [Receipt](service-acceptance.json) ghi cleanup=true; DB tạm đã xóa, container tự dọn sau chạy.
- PostgreSQL harness dùng schema tối thiểu phục vụ service, không kiểm tra toàn bộ schema ứng dụng/Auth/Nest HTTP. Harness tổng quát cũ không chạy thành công, không dùng lần chạy đó làm bằng chứng đạt.
- Flutter: **7/7 delivery widget tests** đạt, gồm đóng kết nối rồi chủ động sẵn sàng và hồi quy mốc cũ. Analyzer file thay đổi không có issue. Chưa chạy thiết bị native thật.
- Admin build/typecheck đạt. Chỉ chỉnh nhãn theo ngữ cảnh, không thêm quy trình xử lý giao hàng.
- Git diff check và kiểm tra link nội bộ tài liệu đạt. Build Web/Admin còn cảnh báo bundle/import sẵn có; không đổi dependency hoặc lockfile trong đợt này.

## Review trình duyệt

UI fixture API bộ nhớ 3011/Web5177, tài khoản/đơn giả lập, map/directions proxy GET read-only sang API local. Đã thao tác gửi tin, khách kết thúc, xem từ vai tài xế, tài xế mở lại sẵn sàng, gửi phản ánh mà phiên vẫn kết nối. Đã xem sáng/tối,375×844,940×900 và desktop1280×720; viewport đã khôi phục.

- [Trao đổi riêng375px](connection-375.png)
- [Luồng mới940px](connection-940.png)
- [Giao diện tối940px](connection-dark-940.png)
- [Tài xế vẫn Bận sau khi khách đóng](provider-still-busy.png)
- [Modal phản ánh375px](report-375.png)

Ảnh là bằng chứng bố cục/tương tác fixture, không phải đơn hay giao hàng thật. Kiểm chứng giao dịch riêng ở mục PostgreSQL. Không tuyên bố đã nghiệm thu toàn trình Auth/HTTP/Web trên DB chính hoặc di chuyển GPS thật.

## Dữ liệu, tương thích và điểm tiếp tục

Không tạo/sửa đơn, tài khoản hay hồ sơ trong DB chính; không .env, migration, commit, push hoặc deploy. Bộ nghiệm thu PostgreSQL chỉ tạo dữ liệu tổng hợp trong DB tạm, đã dọn và lưu receipt. Không xóa/sửa dữ liệu môi trường kiểm thử cũ.

Áp dụng cho yêu cầu tạo mới. Phiên lịch sử thiếu marker giữ nguyên mốc và ý nghĩa cũ, không tự chuyển hoặc đóng. Hai trang Web dùng source Vite hiện có tại5173/5174; API hiện chạy Nest watch. Người dùng cần tạo yêu cầu mới để xem workflow mới.

Busy của đợt này thuộc kết nối lấy–giao hộ qua các hồ sơ cùng owner; chưa hợp nhất nguồn lực với generic đặt xe, điều phối đội xe hoặc lịch hẹn chuyển nhà. Chưa có chặn đối tác/chống spam mở–đóng liên tục mới trong đợt này. Đây là giới hạn của triển khai thử, không phải bảo đảm thực hiện dịch vụ. Đánh giá trải nghiệm tiếp theo dùng hai tài khoản thật do người dùng thao tác, không tự tạo đơn thử bền vững thay họ.


## Bổ sung UI chọn vị trí theo phản hồi người dùng

Nút Quay lại có nền primary, icon, target44px và focus rõ. Khi chọn điểm lấy/giao/đón/đến: navbar và controls làm mờ/inert, panel/CTA khám phá-yêu cầu-chi tiết ẩn/inert; marker không mở popup hoặc nhận focus. Bản đồ vẫn pan/zoom bằng thao tác trực tiếp và chạm để chọn. Tab giữ trong nút Quay lại, Escape thoát, trả focus về nút mở chọn điểm. Quay lại xóa chế độ chọn trong cả parent và panel, giữ dữ liệu bản nháp; map click sau hủy không sửa điểm.

Sửa tiếp HomePage.vue, GoongMap.vue, map-workspace.css, MapDeliveryPanel.vue và ServiceConnectionPanel.vue; thêm regression ở MapDeliveryPanel.test.ts. Web73tests liên quan và build/typecheck đạt; diffcheck đạt. CUA bản thật trong tab riêng đã kiểm tra chọn điểm, Esc, Tab, Quay lại/giữ điểm,940×900 và375×844 không tràn ngang; viewport khôi phục. Chỉ thao tác bản nháp, không gửi yêu cầu hoặc tạo dữ liệu nghiệp vụ mới.

- [Chọn vị trí940px](point-picker-940.png)
- [Chọn vị trí375px](point-picker-375.png)
