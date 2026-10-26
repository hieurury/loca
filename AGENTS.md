# LOCA — chỉ dẫn Agent

## Phạm vi
- Làm đúng yêu cầu được duyệt; không mở rộng thành refactor ứng dụng.
- Các app: API tại apps/api, web tại apps/web, quản trị tại apps/admin, mobile tại apps/mobile.
- Không suy đoán mức hoàn thiện sản phẩm từ tên file hoặc thư mục.

## Đọc ngữ cảnh theo nhu cầu
- Mặc định đọc file này; đọc [CURRENT](task/CURRENT.md) khi cần tiến độ hoặc bàn giao.
- Với task cụ thể, chỉ đọc source, tài liệu và skill liên quan.
- Tra lịch sử qua [INDEX](task/INDEX.md), rồi mở đúng TASK_n cần thiết.
- Chỉ đọc [MASTER_TASK](task/MASTER_TASK.md) khi cần đối chiếu tổng hợp lịch sử.
- Không đọc toàn bộ docs, skills, task hoặc backup theo mặc định.

## An toàn
- Kiểm tra Git status và đọc trạng thái mới nhất trước khi sửa; bảo toàn thay đổi có sẵn.
- Được sửa file dirty/untracked trong phạm vi được giao sau khi đọc, đánh giá và bảo đảm diff kiểm tra được; không ghi đè nội dung người dùng.
- Nếu file cần sửa xung đột với công việc hiện có, bỏ qua và báo cáo.
- Không mở/ghi đè .env; .env trong backup không phải nguồn cấu hình.
- Tránh đọc secrets; không xuất secrets từ bất kỳ tài liệu, log, cấu hình hoặc công cụ nào; chỉ đọc đoạn cần thiết và che giá trị nhạy cảm khi báo cáo.
- Không xóa/sửa backup; không tự clean, reset --hard hoặc rewrite lịch sử Git.
- Không tự commit, push, merge, deploy, rotate secret hoặc chạy migration.
- Không sửa runtime, database, dependency hoặc lockfile trong công việc quản lý ngữ cảnh.
- Dùng Git diff để review; backup độc lập chỉ khi rủi ro lớn và được phép.

## Skills có điều kiện
- Công việc dài/chuyển phiên, tiến độ, review hoặc đổi thiết kế: [kiến trúc và nhật ký](.agents/skills/kien-truc-va-nhat-ky-cong-viec/SKILL.md).
- Tạo/sửa UI: [Taste Skill](.agents/skills/design-taste-frontend/SKILL.md); màn hình ứng dụng dùng references/app-screens.md, Flutter kiểm chứng bằng ảnh thiết bị và widget tests.
- Thiết kế mobile với Sleek: [design-mobile-apps](.agents/skills/design-mobile-apps/SKILL.md); giữ Flutter hiện có, kết nối tài khoản khi được người dùng cho phép.
- Thao tác chỉ đọc không tự tạo task hoặc cập nhật log.

## Task và tài liệu
- CURRENT là trạng thái hiện hành; INDEX là chỉ mục; MASTER_TASK tổng hợp lâu dài; TASK_n lưu chi tiết.
- SMALL không bắt buộc tạo task; STANDARD tạo khi cần theo dõi; ARCHITECTURAL phải phân tích, phác thảo trước, có task chi tiết và kiểm tra sau.
- Khi tạo task: tra ID đã cấp, không tái sử dụng/lấp khoảng thiếu; đồng bộ bốn loại file đúng vai trò, không chép chi tiết vào CURRENT/INDEX.
- Không dựng lại lịch sử thiếu; dùng MISSING_DETAIL khi chưa đủ chi tiết, PARTIAL_STRUCTURE khi còn nội dung nhưng hỏng cấu trúc; nêu bằng chứng.
- Không tuyên bố chức năng hoàn thành nếu chưa kiểm chứng; phân biệt nhật ký với bằng chứng mới.
- Product mô tả nghiệp vụ, lớp khái niệm, quan hệ và luồng; không đường dẫn file triển khai, DTO, endpoint, trạng thái implement hoặc nhật ký refactor.
- Developer có thể mô tả kỹ thuật, API, database và cách test.
- Phân loại tài liệu hiện tại: [hướng dẫn tài liệu](docs/AGENT_DOCUMENTATION.md).

## Lệnh tham khảo
- Từ [README](README.md): API `cd apps/api` rồi `npm run start:dev`.
- Từ README: web `cd apps/web` rồi `npm run dev`.
- Từ README: database `cd services` rồi `docker compose up -d`; chỉ chạy khi phạm vi cho phép.
- API/web có script `npm test`; kiểm tra test và môi trường liên quan trước khi chạy.
- Không chạy full build cho thay đổi thuần tài liệu nếu không có lý do riêng.

## Bàn giao
- Nêu file tạo/sửa, lý do, bằng chứng kiểm tra và vấn đề còn lại.
- Review diff và liên kết trong file vừa thay đổi; không sửa hàng loạt link lịch sử.
- Tôn trọng phạm vi và điểm dừng được người dùng yêu cầu; không tự chuyển sang công việc chưa được duyệt.

## Product Documentation

Tài liệu thiết kế sản phẩm nằm tại `docs/product/`.

- SRS.md: Yêu cầu và phạm vi hệ thống.
- CLASS_DICTIONARY.md: Mô hình lớp và dữ liệu.
- FUNCTIONAL_SPECIFICATIONS.md: Đặc tả chức năng.
- CLASS_DIAGRAM.mdj: Sơ đồ lớp StarUML.

Chỉ đọc tài liệu liên quan đến nhiệm vụ hiện tại.

Khi thay đổi nghiệp vụ:
1. Xác định những yêu cầu và lớp bị ảnh hưởng.
2. Đối chiếu với tài liệu sản phẩm.
3. Báo cáo điểm không thống nhất trước khi sửa.
4. Không tự ý thay đổi nội dung đã được duyệt.

SRS là tài liệu mở, được cập nhật khi có
yêu cầu mới được phê duyệt.