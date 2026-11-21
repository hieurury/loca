# Kế hoạch củng cố LOCA — 2026-11-05

Phạm vi được user duyệt: lập kế hoạch và sửa lần lượt theo review tổng thể. Giữ kiến trúc modular monolith và các vòng đời nghiệp vụ riêng. Không tự migration, deploy hoặc tạo dữ liệu test bền vững. Ngoại lệ dependency được user chọn trong phiên: Nodemailer và TypeScript types cho SMTP.

| Đợt | Nội dung | Điều kiện hoàn tất |
|---|---|---|
| 1 | Auth: trạng thái tài khoản, rotation nguyên tử, thu hồi refresh khi đổi mật khẩu, OTP an toàn; GPS retry | Test hồi quy, API suite/build, review diff; ghi rõ giới hạn |
| 2 | Củng cố auth còn lại: chính sách access token cũ, transaction đổi/reset mật khẩu, gửi email và giới hạn thử/gửi lại | Kiểm tra cạnh tranh PostgreSQL cách ly; không tự chọn nhà cung cấp email hoặc sửa secret |
| 3 | Phản hồi/Admin: xác minh schema và nghiệm thu quyền, đánh giá, báo cáo, giải trình, kháng cáo | Test DB cách ly + UI hai vai; schema thực chỉ áp khi được phép |
| 4 | Mobile chủ dịch vụ và nghiệm thu Web↔Mobile | Form đăng ký/chỉnh sửa đúng revision/moderation; test liên ứng dụng, GPS/quyền trên thiết bị thật |
| 5 | Hiệu năng booking/map | Đo tải trước; thay khóa toàn cục/truy vấn toàn lịch sử theo kết quả, giữ invariants capacity/idempotency |
| 6 | Du lịch và tài liệu vận hành | Nghiệm thu nhập/trùng/báo cáo; trang Danh mục thẻ; cập nhật README và trạng thái hiện hành |

## Quyết định đợt 1

- Không đổi contract token hoặc schema. JWT chỉ chấp nhận ACTIVE; LOCKED hết hạn cần qua login để quy trình hiện có khôi phục trạng thái.
- Rotation khóa bản ghi refresh bằng pessimistic_write, thu hồi và lưu token thay thế cùng transaction; lỗi cấp mới rollback. Không join quan hệ nullable trong câu khóa PostgreSQL.
- Đổi mật khẩu thu hồi refresh cũ. Access token hiện có tiếp tục theo TTL; chưa tuyên bố thu hồi tức thời. Transaction mật khẩu và cạnh tranh refresh/đổi mật khẩu nằm đợt 2.
- GPS lỗi từng bản ghi được trả lại hàng đợi trong RAM, không đè bản mới; UPDATE kiểm tra timestamp để bản cũ không đè DB. Chưa bền vững khi process crash; không tự thêm queue/dependency.
- Test mock xác nhận contract khóa/transaction, không thay thế kiểm tra cạnh tranh PostgreSQL thật.

## Kết quả đợt 1

API391/391 tests, build và diff check đạt ngày2026-11-05. Thêm12test về eligibility/refresh và retry GPS; thêm assertion đổi mật khẩu thu hồi refresh. Không nghiệm thu DB concurrency thật, không thay dữ liệu hoặc restart runtime. Các đợt2–6 chưa hoàn tất.

## Tiếp tục ngày 2026-11-05 — đợt 2–4

- Auth dùng khóa user trước token/security, đăng nhập giữ bộ đếm lỗi trong transaction; đăng ký user/security/profile cùng transaction. Kiểm tra password hash hiện hành khi cấp token để không dùng kết quả xác thực cũ.
- Access JWT mang credentialVersion từ password_changed_at (độ chính xác mili giây), kiểm tra lại mỗi request. Token cũ không có claim chỉ còn dùng được khi chưa từng đổi mật khẩu; tài khoản đã đổi mật khẩu cần đăng nhập lại sau cập nhật. Không migration hoặc rotate secret.
- Đổi/reset mật khẩu và thu hồi refresh cùng transaction. Reset dùng mã một lần, vô hiệu hóa mã reset còn lại. Khóa tạm do đăng nhập sai có thể phục hồi bằng reset; khóa Admin không được reset tự mở. Xác thực email chỉ áp dụng PENDING_VERIFICATION, không kích hoạt lại tài khoản bị khóa/vô hiệu hóa.
- Guard Redis giới hạn register/verify/reset/resend theo IP và email (hash trong key), cửa sổ15phút; IP30, email10, forgot5. Redis lỗi trả503 thay vì bỏ giới hạn. Không tin forwarded header tự gửi.
- User chọn Nodemailer trong phiên. Đã thay adapter HTTP dự thảo bằng SMTP: SMTP_HOST/PORT/SECURE/USER/PASSWORD/FROM, TLS465 hoặc STARTTLS bắt buộc; timeout, không log SMTP/OTP, không đọc attachment/URL. Thêm POST /auth/resend-verification. SMTP chưa cấu hình trả503, development khônghost giữ mã dev. Đã kiểm chứng Nodemailer thật với SMTP TLS sink loopback và chứng chỉ CA tạm; không gửi ra ngoài. Còn cấu hình SMTP thật do user quản lý. [Hướng dẫn](../api/email.md).
- Nghiệm thu PostgreSQL: tools/acceptance/auth-transactions-189.mjs tạo container dùng một lần, schema fixture tối thiểu, không đọc .env/DB chính, không chạy migration. Đạt rotation đồng thời, rollback cấp token, access/refresh revocation, reset một lần và rollback mật khẩu khi thu hồi phiên lỗi. Container đã dọn.
- tools/acceptance/feedback-database-189.mjs chạy trong cùng DB tạm: quyền đánh giá, unique/race, idempotency, quyền kiểm duyệt/stale state, báo cáo→giải trình→quyết định→kháng cáo→đóng đạt. Không thay thế rehearsal schema production hoặc UI toàn trình.
- Mobile bổ sung ServiceProfileScreen: đăng ký/chỉnh sửa trường chung qua POST/PATCH dịch vụ, chọn taxonomy hiện hành và điểm rõ ràng; giữ pending profile/menu/route/thông tin riêng. PATCH không gửi tọa độ khi chưa chọn lại. Account/owner sheet cuộn được, không phụ thuộc quyền bật booking để sửa hồ sơ. Giữ Flutter/theme/API moderation; chưa thêm editor toàn bộ trường riêng/menu/ảnh/tuyến.
- Taste: framed-sheet seed1333146598, giữ palette/type hiện có, settings xếp một cột; câu hỏi chính là hồ sơ nào được gửi xét duyệt. Ảnh widget Flutter320tối ở /tmp/loca-profile-189-dark.png; chưa ảnh Android/iOS thật.

## Trạng thái bàn giao cuối lượt tiếp tục

[Bằng chứng và giới hạn](../reviews/stabilization-189/README.md): API401,Web214,Admin24,Flutter49tests; builds đạt. Đã bổ sung Nodemailer theo lựa chọn user, recovery/verify/resend Web/Mobile, form hồ sơ chung Flutter, kiểm chứng DB auth/feedback, tests Admin, sửa import Du lịch, trang Danh mục thẻ và tối ưu CPU dựngcapacity. Không cần viết lại các phần đã có.

Kế hoạch chưa hoàn tất toàn bộ: SMTP thật, schema rehearsal/E2E thực, thiết bị/GPS, editor trường riêng Mobile và tải/khóa/retention booking còn lại. Ưu tiên tiếp theo là cấu hình SMTP riêng và môi trường nghiệm thu được phép; sau đó hoàn thiện parity Mobile và đo tải trước thay khóa. Không tự apply migration hoặc tạo account test bền vững.
