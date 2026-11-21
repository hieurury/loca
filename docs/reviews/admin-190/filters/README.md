# Bộ lọc Admin — bổ sung ngày 2026-11-06

Tiếp tục Task190 theo yêu cầu sửa checkbox/select, căn lại nhóm lọc và bổ sung tiêu chí danh mục trong các danh sách. Giữ nghiệp vụ, quyền truy cập và dữ liệu hiện hành.

## Thay đổi

| Khu vực | Bộ lọc và bố cục |
| --- | --- |
| Dùng chung | Loại checkbox/radio khỏi quy tắc chiều rộng ô tìm kiếm; checkbox18px, select có chevron/chừa khoảng chữ, color-scheme theo theme; nhóm nhãn/control/nút có thể xuống dòng và không làm tràn trang |
| Loại hình dịch vụ | Theo danh mục dịch vụ, chức năng có liên kết, tìm tên/mã và hiện mục ngừng sử dụng; phối hợp tiêu chí và nút đặt lại |
| Chức năng dịch vụ | Theo danh mục và loại hình liên kết; đổi danh mục xóa lựa chọn loại hình con, không giữ tiêu chí không còn hợp lệ. Liên kết gồm cả liên kết đang tắt; trạng thái chức năng vẫn lọc riêng bằng checkbox hiện mục ngừng dùng |
| Du lịch | Danh sách địa điểm lọc phân loại + trạng thái + tìm tên ở API trước phân trang. Danh sách phân loại lọc tên/mã và trạng thái cho phép chọn mới. Phân biệt rõ form thêm mới với thanh lọc |
| Dịch vụ, người dùng, audit | Gắn nhãn, căn cùng hệ thống thanh lọc; giữ bộ lọc danh mục/loại hình/vận hành/hình thức, vai trò/trạng thái và hành động/đối tượng hiện có |
| Báo cáo kết nối | Bổ sung PREORDER/COLLECTION và đặt lại. Giá trị kiểm tra ở API, bind vào cả count/list trước LIMIT/OFFSET; không lọc riêng20 dòng của một trang |
| Đánh giá | Bổ sung số sao1–5 và nguồn REQUEST/CONNECTION; API kiểm tra và áp dụng vào count/list. Đổi tab xóa tiêu chí đánh giá, không chuyển chúng sang báo cáo |
| Tiếp nhận/chính sách | Lọc danh sách dịch vụ theo phê duyệt, bật/tắt tiếp nhận/chưa cấp trần, còn/đầy chỗ. Sự kiện hủy theo đã/chưa có quyết định; hạn chế theo còn hiệu lực/hết hạn/đã gỡ. Chỉ lọc snapshot đầy đủ đã tải, giữ tổng dashboard và các hành động ghi |

Các file UI chính: `apps/admin/src/style.css`, CatalogPage, TourismPage, ServicesPage, UsersPage, FeedbackPage, ConnectionReportsPage, AuditLogsPage, BookingControlPage. Backend: `connections.service.ts`, `connections.controller.ts`, `feedback.service.ts`. Giữ các thay đổi dirty/untracked đã có trước phiên, không refactor toàn ứng dụng.

## Kiểm tra

- Build Admin và API đạt. Admin31/31 tests (5file), API106/106 tests liên quan (9file: Admin, phản hồi và báo cáo kết nối) đạt. Không coi106 là tổng toàn bộ API.
- Thêm2test component Catalog: phối hợp danh mục/chức năng, lọc chức năng theo danh mục/loại hình và reset con khi đổi cha; thêmtest frontend đánh giá số sao/nguồn/reset tab. API kiểm tra bind loại kết nối, từ chối loại không hợp lệ, số sao/nguồn và count/pagination. Runner Admin và cấu hình transform Vue đã thêm test Catalog.
- CUA trên phiên Admin chính/dữ liệu thật: Di chuyển trả5/13loại hình; chức năng theo Ăn uống trả3/4; Du lịch theo Di tích lịch sử trả2/3địa điểm. Không tạo/sửa/xóa bản ghi nghiệp vụ để kiểm tra.
- Quan sát1440 và390px, kiểm tra thêm934px: trang không tràn ngang; checkbox18×18px; dropdown và nhóm lọc căn nhãn, mobile xuống dòng. Bảng rộng cuộn trong khung. Ảnh lưu riêng vùng không có thông tin đăng nhập: [mobile390](catalog-390.jpg), [chiều rộng934](catalog-934.jpg).
- Build vẫn có cảnh báo bundle ECharts/Goong và dynamic import auth đã ghi từ đợt trước; không cài thêm dependency trong lần sửa này. `git diff --check` đạt.

## Giới hạn và dữ liệu

DB thật hiện chưa có nguồn phản hồi/đánh giá; không tự migration để bật nó. Phần bộ lọc đánh giá được kiểm tra bằng tests, không ghi là đã nghiệm thu với bản ghi thật. Các lựa chọn của danh sách nghiệp vụ được đọc từ nguồn đầy đủ hoặc thực hiện ở server; không sửa dữ liệu để làm bộ lọc có kết quả.

Không tạo tài khoản/hồ sơ/kết nối/báo cáo test mới nên không có dữ liệu nghiệp vụ test cần dọn. API3000/Admin5174 được khởi động lại để xem bản sửa; giữ phiên Admin chính và trả viewport về mặc định sau QA. Không .env/migration/commit/push/deploy. Task190 tiếp tục các phần hoàn thiện Admin còn lại.
