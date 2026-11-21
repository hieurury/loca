# Gói chuyển đổi kết nối — Task158

Ngày 2026-10-30. Đích đang xét là môi trường hiện tại `loca_db`/API/Web/Admin của dự án, không mặc định suy ra một production server khác. Mobile vẫn dừng.

## Phạm vi mã đã kiểm chứng

Catalog/schema hồ sơ dùng chung; đặt trước nhẹ, READY kết thúc chờ; lấy hộ độc lập do khách thuê; ACL vị trí và offer; báo cáo/phản hồi/kháng cáo. Không tồn kho, thu tiền, phân chia tiền, tự cấp module hoặc tự xử phạt. Luồng ride cũ giữ namespace và quy tắc capacity hiện hành.

Hai migration theo thứ tự:

1. `apps/api/src/database/migrations/20261029_connection_workflows.sql`: schema `connection_workflows`, năm bảng sessions/events/commands/positions/reports và indexes/constraints.
2. `apps/api/src/database/migrations/20261030_catalog_integrity.sql`: unique index profile(id,service_id), FK published profile cùng service và FK module_code. Preflight abort nếu dữ liệu cũ sai; không backfill hoặc sửa lịch sử tự động.

Cả hai có transaction, lock_timeout5s/statement_timeout60s. Hash của bản SQL đã nghiệm thu nằm trong [receipt migration](../reviews/connection-followup-158/migration-rehearsal.json). Khi source đổi, chạy lại diễn tập và cập nhật receipt; không duyệt chỉ theo tên file.

## Bằng chứng và điều kiện còn thiếu

[Report158](../reviews/connection-followup-158/README.md) ghi API202/Web142 tests, ba build, HTTP tương thích24, concurrency10, APIinvariants14, SQLinvariants25, FK3 và schema rehearsal6. Goong thật và tạo request lấy hộ bằng hai địa chỉ qua UI đã được quan sát. MDJ giữ mô hình nền, IDs/refs hợp lệ; chưa render trong StarUML.

Preflight READ ONLY trên database hiện tại:13service/21profile, không profile công bố sai chủ/thiếu, không module_code lạ; schema mới chưa tồn tại. Đây là một snapshot, không thay preflight tại thời điểm rollout. Diễn tập hiện có chỉ restore schema, không dữ liệu.

Gate chưa đạt: backup và restore **toàn bộ dữ liệu** sang một database mới trong container cách ly. Automatic approval review đã từ chối vì chưa có quyền sao chép dữ liệu có thể nhạy cảm. Không retry/bypass. Cần phép rõ ràng trước thao tác này và trước migration database hiện tại, theo AGENTS.md: “Không tự commit, push, merge, deploy, rotate secret hoặc chạy migration.”

## Trình tự sau khi được duyệt

1. Xác nhận đúng đích `loca_db`, source revision/diff và hash hai migration; không dùng runtime/credentials Task157 cho đích hiện tại. Xác nhận role database thực tế của API. Không in hoặc đưa env/credentials vào report.
2. Đọc backup nhất quán bằng pg_dump; archive mã hóa AES-256-GCM, key lưu riêng ngoài repo, thư mục0700/file0600. Không ghi dump rõ hoặc sao chép `.env`. Restore từ archive đã giải mã vào **DB mới trong container cách ly**. Không tạo DB restore trên server hiện tại. Sao chép này bao gồm dữ liệu tài khoản/hồ sơ/lịch sử, cần phép riêng đã nêu.
3. So số hàng và fingerprint từng bảng giữa snapshot và bản restore; nếu nguồn đổi trong lúc so, dừng và tạo snapshot mới trong cửa sổ bảo trì. Không sửa nguồn để ép kết quả. Áp hai migration lên bản restore, so lại mọi bảng cũ. Hash/fingerprint chỉ phục vụ đối chiếu, không xuất hàng dữ liệu hoặc credentials.
4. Chỉ khi restore và diễn tập dữ liệu đạt mới bắt đầu cửa sổ chuyển đổi. Tạm dừng API nhận ghi, không dừng/xóa database. Tạo backup mới cho thời điểm chuyển đổi; xác minh khôi phục tương tự. Backup diễn tập cũ không thay backup cutover.
5. Chạy `node tools/acceptance/connection-release-preflight.mjs --current-read-only`. Schema phải chưa tồn tại hoặc phải khớp hoàn toàn signature. Role có quyền đọc admin chưa chứng minh quyền của role API.
6. Chạy hai migration theo thứ tự bằng role API (hoặc DBA đã được duyệt). Nếu dùng role khác, cấp USAGE schema và từng quyền SELECT/INSERT/UPDATE/DELETE trên đúng năm bảng cho role API có chủ đích; không GRANT PUBLIC, không mở mạng hoặc tự cấp quyền dịch vụ. Chạy kiểm tra cấu trúc và quyền bằng **chính role API**. Preflight tool chạy bằng POSTGRES_USER của container; chỉ dùng nó làm bằng chứng role API khi đã xác nhận hai role trùng nhau.
7. Đối chiếu dữ liệu cũ với backup; cấu trúc workflow phải khớp [signature](../reviews/connection-followup-158/workflow-schema-signature.json), mọi CHECK/FK validated. Không xem `/capabilities` đơn lẻ là đủ vì endpoint kiểm tra sự hiện diện bảng.
8. Khởi động API build đã kiểm chứng, rồi Web/Admin cùng gói. Kiểm tra đăng nhập hiện có, catalog, hồ sơ công bố, ride, bản đồ và `/service-connections/capabilities`. Không ghi test fixture vào database hiện tại nếu chưa được duyệt. Không sao chép tài khoản QA hoặc module grant cách ly sang đích.
9. Chỉ mở đặt trước/lấy hộ ở các service có grant hợp lệ và owner chủ động bật. Không giả định migration tự làm mọi dịch vụ nhận yêu cầu. Ghi receipt thời điểm, hash, role-check và kết quả; không secrets. Giữ backup, không tự xóa.

## Khôi phục khi có lỗi

- SQL lỗi/timeout: transaction của migration đó rollback. Migration trước có thể đã commit; giữ API dừng ghi, đọc trạng thái thật và dừng triển khai, không tự chạy câu sửa dữ liệu. Hai migration độc lập nên phải kiểm tra từng receipt.
- Lỗi mã trước khi nhận dữ liệu mới: quay về artifact mã đã được giữ cho lần chạy trước, giữ schema additive và dữ liệu cũ. Không tự drop schema hoặc xóa bảng để rollback giao diện.
- Sau khi đã có phiên mới: tạm ngừng ghi và giữ lại toàn bộ dữ liệu mới; không restore đè backup cũ làm mất phiên/báo cáo. Chuẩn bị đối soát/xuất dữ liệu và chỉ restore sau quyết định được duyệt.
- Chỉ restore vào database hiện tại trong cửa sổ bảo trì được phép rõ, từ backup có key/checksum và đã diễn tập. Không dùng schema-only rehearsal để tuyên bố có thể phục hồi dữ liệu thật.

## Kết luận có giới hạn

Mã và schema đã qua nghiệm thu cách ly; phần concurrency từng thiếu đã được sửa và kiểm chứng. Chưa tuyên bố đã triển khai hoặc đủ điều kiện mở ghi trên database hiện tại cho tới khi gate full-data backup/restore và quyền rollout được đáp ứng. GPS di chuyển vật lý, push nền, mobile parity và production server khác không thuộc bằng chứng này.

## Cập nhật sau phê duyệt 2026-10-30 — Task162

Người dùng đã duyệt rõ backup/restore toàn bộ và apply vào `loca_db`. Gate quyền và dữ liệu ở trên đã được giải quyết: archive mã hóa/key riêng, full-data restore container không mạng,32bảng cũ nguyên vẹn trước/sau diễn tập và apply; hai migration đã áp. Signature/quyền và role API thực tế xác nhận đạt. API3000/hai Web5173/5174 đã chạy và UI PREORDER hai phía đạt đến READY, lưu bền,0vị trí. Chi tiết [nghiệm thu chính162](../reviews/main-preorder-162/README.md). Các đoạn “chưa rollout” phía trên là trạng thái tại thời điểm lập kế hoạch; không chạy lại rollout hoặc reset dữ liệu khi tiếp tục. Bài test này chưa thay cho regression ride/shipping toàn bộ trên DB chính hoặc triển khai máy chủ production khác.
