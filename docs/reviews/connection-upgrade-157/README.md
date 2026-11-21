# Task157 — Nâng cấp kiến trúc kết nối

Môi trường QA157 đã được dọn trong [Task196](../report-demo-196/README.md). Các địa chỉ và lệnh bên dưới thuộc lần nghiệm thu cũ.


Cập nhật2026-10-30. Trạng thái: hoàn thành phạm vi source và nghiệm thu môi trường cách ly được duyệt; chưa rollout database hiện tại. Các mục2026-10-29 dưới đây là bằng chứng trước khi nghiệm thu thật.

## Thay đổi

- Nền catalog: `packages/service-catalog/src/index.ts` dùng chung Web/Admin; taxonomy đăng ký đến từ API, category mới có generic fallback. `profileKind/profileSchemaVersion` chọn mẫu hồ sơ, legacy aliases giữ tương thích v1/v2. Không cấp module từ hồ sơ.
- API: `apps/api/src/connections/` tách khỏi ride, có transaction/row lock/version/idempotency và projection ACL. Mục tiêu PREORDER/COLLECTION có lifecycle riêng, trao đổi qua event riêng, báo cáo/giải trình/kháng cáo không tự khóa tài khoản.
- Web: `LocalConnectionsPage.vue`, client typed/shared model, `CollectionPointsMap.vue`, thông báo polling có quyền theo tài khoản, entry từ hồ sơ/menu map và detail dịch vụ đủ điều kiện.
- Admin: `ConnectionReportsPage.vue` xem chứng cứ/lịch sử/giải trình/quyết định/kháng cáo; admin liên quan không tự quyết định.
- Tài liệu product bổ sung quyết định được duyệt; [kế hoạch](../../architecture/connection-upgrade-plan.md), [API contract](../../architecture/local-connections-api.md).

## Kiểm chứng

- API đầy đủ:198/198 tests,15files. Lần đầu sandbox không mở được cổng Supertest; chạy lại với quyền bind tạm đạt. Cảnh báo429 trong test MapService là tình huống mock kiểm thử backoff, không phải kết quả gọi Goong thật.
- Web đầy đủ:134/134 tests,19files. Tám test Vue renderer dùng state machine API thật: preorder khôngGPS, accept/READY, offer/select, giải trình kháng cáo, admin conflict, missing schema và mất HTTP response/idempotent retry.
- API/Web/Admin build đạt. Cảnh báo chunk lớn/Goong dynamic import còn, không thay dependency hoặc mở refactor bundling.
- Script `tools/connection-workflows-smoke.mjs`: syntax/help đạt; chưa chạy vì chưa có schema/fixtures được duyệt. Kiểm tra tĩnh migration không chứng minh SQL chạy đạt trên PostgreSQL.
- Taste lint4component:0FAIL; shadow notification là overlay thật. Map marker đổi sang màu thương hiệu. Dùng design system LOCA/BeVietnamPro hiện có, không đổi hướng thị giác toàn app.

## Quan sát giao diện

Dùng component thật trên Vite QA cách ly5180; auth/API aliases chỉ dữ liệu minh họa ở `/tmp/loca157-ui`, có banner QA cố định. Không dùng tài khoản/database thật, không bịa route/GPS. Đã xem guest thật tại Web5173; fixture customer READY, chọn menu15k/qty2/time, gửi form, provider accept→READY. Admin giải trình/quyết định/kháng cáo đã mở để quan sát. Kiểm tra390px sáng và desktop tối/sáng; không thấy tràn ngang ở viewport390 đã đo. Tablet768 đã đo không tràn ngang; Goong thật và GPS vật lý chưa nghiệm thu.

- [Khách READY tối](customer-ready-dark.png)
- [Khách READY điện thoại](customer-ready-mobile.png)
- [Form đặt trước desktop](preorder-form-desktop.png)
- [Provider READY](provider-ready.png)
- [Admin kháng cáo](admin-appeal.png)

Ảnh chỉ chứng minh UI fixture, không chứng minh backend/DB hoạt động thật. Header QA hiện rõ trong ảnh. Không coi gửi thành công trong fixture là kết quả ghi database.

## Rollout và còn lại

Migration `apps/api/src/database/migrations/20261029_connection_workflows.sql` tạo schema riêng5bảng, không sửa services/profile/quyền type hiện có; chưa áp dụng. Theo AGENTS cần phê duyệt trước migration. Sau phê duyệt: preflight schema/dữ liệu, backup phù hợp, áp dụng trong môi trường được chọn, chuẩn bị fixtures riêng rồi nghiệm thu API/ACL/races và UI ba vai trò. Không tự cấp module cho dịch vụ thật hoặc chạy smoke trên dữ liệu người dùng.

Chưa có: migration PostgreSQL/race thật, toàn trình thực, push nền, gateway mới, adapter báo cáo ride, tự chế tài, thanh toán/tồn kho hoặc production load. Mapping profile schema vẫn registry được kiểm soát trong code; guards đổi taxonomy ở app layer, chưa chứng minh an toàn concurrent reclassification.

Sơ đồ StarUML baseline chưa mở rộng các khái niệm phiên mới; dictionary đã bổ sung khái niệm, sơ đồ developer trong API contract là nguồn thiết kế bổ sung. Không tuyên bố MDJ đồng bộ toàn bộ baseline.


## Nghiệm thu thật trên môi trường cách ly — 2026-10-30

Người dùng duyệt rõ môi trường cách ly, giữ nguyên database hiện tại. Đã tạo PostGIS/Redis Task157 riêng và áp dụng migration tại đó, không vào loca_db hoặc dùng credentials hiện có. Bootstrap AppModule trực tiếp, không đọc .env. Dữ liệu tài khoản/dịch vụ đều gắn QA157; credentials ở file riêng0600 ngoài repository.

- API3157 / PostgreSQL55457 / Redis56357. Web5182, chủ dịch vụ5184 và Admin5183 nối API thật; không dùng fixture aliases.
-21/21 kiểm tra HTTP workflow đạt: tạo/replay/collision, projection privacy, ACL, race chọn một đề nghị, location revocation và report/appeal.
-25/25 kiểm tra PostgreSQL độc lập đạt trong outer ROLLBACK: JSON null/missing/shape, column mirror, kind/status/version, tọa độ, unique event và atomic rollback.
-14/14 kiểm tra API độc lập đạt: thu hồi module trước chọn, rollback state/event/idempotency, vị trí và báo cáo, hủy sau lấy; cấu hình test đã khôi phục.
- Full Web cuối142/142tests20files; API198/198 trước đó vẫn là lần full suite gần nhất, các thay đổi sau là migration/scripts/Web. API/Web/Admin build cuối đạt. Taste0FAIL/1WARN shadow của notification overlay thật.
- Sửa thêm qua review: tin nhắn không phát lại thông báo READY/ACCEPTED; đổi tài khoản/xuất phiên xóa private state và bỏ phản hồi async actor cũ.12Vue/domain +4notice regression tests đạt.

### UI thật qua xác thực chuẩn

- Khách chọn menu Bánh Flan trứng15k tham khảo, số lượng2, giờ nhận sau30phút và ghi chú; quán nhận rồi READY; khách thấy thông báo trong ứng dụng. Không GPS khách, không bắt xác nhận nhận hàng/thanh toán cho đặt trước. Trao đổi sau READY giữ nguyên trạng thái.
- Khách báo cáo tổng hợp QA, quán giải trình, admin kết luận chưa đủ căn cứ, khách kháng cáo, admin review CLOSED. Không có lệnh chế tài tự động.
- Lấy hộ: tạo request qua API với hai điểm tổng hợp vì runtime không có cấu hình Goong; shipper xem public redacted, gửi điều kiện ứng30k/phí20k/tổng50k, khách chọn; shipper báo đã lấy/đã giao, khách xác nhận nhận. Không thực hiện giao hàng hoặc thanh toán thật, không xin quyền GPS trình duyệt.

[Receipt setup/smoke](isolated-runtime.json), [SQL invariants](postgres-invariants.json), [API invariants](api-invariants.json), [UI receipt](live-ui.json), [sơ đồ kiến trúc](architecture.svg).

Ảnh UI thật: [READY và thông báo](live-preorder-ready.png), [Admin kháng cáo](live-admin-appeal.png), [lấy hộ hoàn tất](live-collection-completed.png). Ảnh fixture ở mục trước vẫn giữ và phân biệt rõ với các ảnh live này.

### Phần chưa xác minh hoặc chưa mở rộng

- Goong/địa chỉ/tuyến thật và GPS vật lý chưa nghiệm thu: không đọc/copy key vào runtime cách ly. Không claim form tạo lấy hộ bằng map đạt toàn trình; điểm request UI ship được chuẩn bị qua API, phần offer/selection/lifecycle chạy UI thật.
- Chưa rollout DB hiện tại/production; không commit/push/deploy, không đổi mobile. Báo cáo chưa gộp ride legacy; chưa push nền, chế tài tự động, phân trang/radar lớn hoặc production load.
- Source profile mapping là registry có kiểm soát; hardening FK/concurrent reclassification là phạm vi tiếp theo. MDJ baseline chưa mở rộng; SVG/Mermaid developer và dictionary bổ sung giữ vai trò mô tả kiến trúc mới.

### Xem lại môi trường nghiệm thu

Web khách: http://127.0.0.1:5182/local-connections ; chủ dịch vụ/shipper: http://127.0.0.1:5184/local-connections ; Admin: http://127.0.0.1:5183/connection-reports . Chỉ dữ liệu QA cách ly. Không để password/token trong URL hoặc tài liệu.

Khởi động lại sau khi dừng: `node tools/acceptance/connections-isolated.mjs --serve-only` (không seed/migrate lại); `node tools/acceptance/connections-web.mjs web`, `provider`, `admin`. Các lệnh cần chạy tại root và chỉ giữ các runtime Task157. Container/data thử được giữ để kiểm tra; không tự DROP/xóa lịch sử hoặc sửa runtime khác.
