# Task218 — Trạng thái còn chờ sau khi từ chối hồ sơ

Ngày 20/11/2026. Dịch vụ người dùng chỉ ra có services.approval_status=PENDING, chưa có bản công khai, is_active=false; hai profile v1/v2 đều REJECTED và có thời điểm kiểm duyệt; không có legacy revision. Không đọc credential hoặc ghi thông tin liên hệ vào bằng chứng.

## Nguyên nhân và sửa

- [services.service.ts](../../../apps/api/src/services/services.service.ts): nhánh từ chối theo profile/revision chỉ ghi lý do lên dịch vụ, nên hồ sơ lần đầu không được chuyển REJECTED. Đã đồng bộ trạng thái trong cùng transaction với profile; dịch vụ đã công khai vẫn giữ trạng thái/bản công khai khi từ chối bản sửa. API duyệt trực tiếp cũng chặn trường hợp service còn PENDING nhưng các profile đã được xét duyệt, tránh phát hành lại hồ sơ bị từ chối.
- [service-review.ts](../../../apps/admin/src/utils/service-review.ts), [ServiceDetailPage.vue](../../../apps/admin/src/pages/services/ServiceDetailPage.vue): thao tác và tiêu đề xét duyệt dựa vào profile/revision thực sự PENDING. Lịch sử đã từ chối thắng dữ liệu pendingProfile cũ; không suy ra quyền duyệt từ hasPendingRevision hoặc trạng thái tổng bị sót. Giữ luồng legacy chưa có phiên bản; khi lịch sử tải lỗi không mở nhầm nút duyệt service-only.
- Tương thích F04 hiện hành: bản từ chối không ghi đè bản công khai, giữ quyết định/người/thời điểm duyệt. Không đổi yêu cầu sản phẩm hoặc schema.

## Dữ liệu cụ thể

Đã đồng bộ đúng một dịch vụ `0f9760e1-02bf-466a-857d-7a97fe89f2dd` từ PENDING sang REJECTED theo kết quả đã được người dùng lưu, lấy lý do từ phiên bản bị từ chối mới nhất. Transaction khóa đúng dòng, yêu cầu chưa có published và không còn profile/revision PENDING; số dòng phải bằng1. Đã thử ROLLBACK trước COMMIT. So sánh fingerprint toàn bộ profile trước/sau trong transaction xác nhận **không đổi hai phiên bản**, gồm người duyệt, thời điểm và nội dung. Không gán lại tác giả/người kiểm duyệt, không tạo lại quyết định, không xóa lịch sử. File thực thi phạm vi hẹp trong /tmp/loca218-reconcile*.sql; không phải schema migration.

## Kiểm chứng

- API: 129 tests/9 file trong src/services đạt, gồm3 ca hồi quy mới (từ chối hồ sơ lần đầu, giữ bản đã công khai, chặn duyệt lại trạng thái PENDING cũ). Lượt đầu có3 ca GeoJSON bị sandbox chặn listen; chạy lại với quyền HTTP loopback đạt129/129.
- Admin: 49 tests/8 file đạt, gồm6 ca [AdminServiceReview.test.ts](../../../apps/web/tests/AdminServiceReview.test.ts); runner Admin đã thêm ca mới.
- API/Admin build đạt, diffcheck đạt. Admin còn cảnh báo chunk lớn đã có.
- Trang quản trị thật đã tải lại bằng phiên Admin đang có: v1/v2=Bị từ chối, khu vực Vận hành và kiểm duyệt=Bị từ chối, tiêu đề=Phiên bản hồ sơ, không còn các nút duyệt/từ chối lặp lại. Không bấm phê duyệt hoặc từ chối lại. Ảnh chỉ chụp vùng kiểm duyệt để loại thông tin liên hệ.
- API dev watcher đã nạp bản build; endpoint danh mục trả200. Không tài khoản mới, dependency/lockfile, commit/push/deploy hoặc migration.

![Trạng thái kiểm duyệt đã đồng bộ](moderation-rejected.png)
