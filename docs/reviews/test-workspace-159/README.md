# Task159 — Tài khoản và control mô phỏng

Task159 đã dừng. Tài khoản bootstrap đã xóa mềm và lịch sử được giữ trong [Task196](../report-demo-196/README.md). Dùng LOCA Demo báo cáo cho lần trình diễn tiếp theo.


Đã hoàn tất chuẩn bị và nghiệm thu trên môi trường cách ly Task159. Database hiện tại `loca_db` chưa bị reset hoặc rollout.

## Kết quả

- Đủ **10 tài khoản theo bảng người dùng và 8 dịch vụ đã duyệt**. Hai email được sửa đúng xác nhận; mật khẩu không đưa vào repo/report. Một bootstrap admin kỹ thuật riêng không thuộc 10 tài khoản này. [Receipt đầy đủ](isolated-seed.json), [pha tài khoản](isolated-accounts.json).
- Ba cửa hàng giữ đúng tọa độ. Hai xe du lịch giữ thứ tự 8/7 điểm, xe buýt giữ đủ 22 điểm. Hai đoạn xích lô là đường mô phỏng, không phải tuyến phục vụ công bố. Không tự giả định waypoint là trạm; stops ban đầu rỗng. [Kế hoạch dữ liệu](account-plan.json).
- API/Web/Admin hỗ trợ tuyến 2–64 điểm, optional stops tự khai báo. DEV Web159 dùng đúng vị trí khách 10.030927,105.771390; production bỏ mô phỏng, provider dùng vị trí dịch vụ chính chủ. [Thiết kế](../../architecture/test-workspace-159.md).
- Control thật: [http://127.0.0.1:5190](http://127.0.0.1:5190/). Web cách ly: [http://127.0.0.1:5182](http://127.0.0.1:5182/). API3157, PostgreSQL55459, Redis56359. Cấu hình control có 9 actor, Admin không được mô phỏng.
- Các cấu hình riêng ở thư mục owner-only ngoài Git `~/.local/share/loca-test-workspaces/task159/`, không phụ thuộc `/tmp`. [Hướng dẫn seed](../../../tools/acceptance/account-seed-159.README.md), [control](../../../tools/simulator/control/README.md).

## Kiểm chứng

- API214 tests, Web148 tests và ba build đạt. Sau thay đổi pacing, 24 tests route liên quan và API/Web build được chạy lại đạt.
- Engine/server16 + seed5 = **21 tests Node** đạt: lỗi Goong không fallback, không báo phát giả, singleflight, pause/stop, reset lượt hoàn tất, ACL nguồn simulation, CSRF và che credentials.
- [Control/API/PostgreSQL thật](live-control.json): **18 kiểm tra đạt**, gồm Directions, phát vị trí mới, tốc độ40km/h, pause/resume/stop, giữ điểm cuối, đối chiếu live_location và không đổi availability/booking. Xe buýt đang được điều khiển nên guard không can thiệp; bài kiểm tra dùng xích lô02 và kết thúc ở trạng thái stopped, tốc độ25km/h. Các actor khác không bị dừng/reset.
- [Xe buýt hoàn tất lượt chạy](bus-completed.json): quan sát chỉ đọc đủ22 điểm, tiến độ100% và vị trí đã phát thành công; không tự lặp hoặc reset xe này.
- Goong thật trên UI: quan sát xe buýt22 điểm và hai xe du lịch đang phát theo đường đã tải. Đây là vị trí do phần mềm tạo, không phải GPS vật lý. [Desktop](control-live-desktop.png), [tablet](control-live-tablet.png), [mobile](control-live-mobile.png).
- DOM không tràn ngang ở1440/768/390. Font local Be Vietnam Pro, chữ nhìn thấy không dưới11px; Taste lint0FAIL/0WARN. [Design notes](design-notes.md). [Preview desktop](control-preview-desktop.png), [tablet](control-preview-tablet.png), [mobile](control-preview-mobile.png) chỉ là bằng chứng giai đoạn xem trước, đã được thay bằng control thật.
- Đã phát hiện và sửa lỗi thiếu source/layer tuyến trước lần draw đầu; mở lại và quan sát đường, marker, tiến độ thật. Lỗi vẽ bản đồ được tách khỏi trạng thái kết nối control, không khóa điều khiển.
- Khách chưa có phiên ACCEPTED: báo chưa có bên nhận và không gửi vị trí; UI nói rõ chỉ phát riêng trong phiên, không public khách.

## Quyền và phạm vi

Automatic approval review từng từ chối nạp Goong từ `.env`, kể cả sau khi dẫn quyền cũ. User đã xác nhận lại quyền đọc riêng hai key, giữ trong bộ nhớ cho API cách ly; thao tác sau xác nhận đã thành công. Không lưu key Goong hoặc nạp cấu hình database hiện tại. Không truy cập nguồn secret khác để vượt giới hạn.

Task157 cũ được giữ nguyên. Task159 dùng container/database mới, dữ liệu theo bảng user; seed accounts-only chạy lại không tạo trùng tài khoản. Không tự cấp module, bật hoạt động, nhận chuyến hoặc khởi chạy hàng loạt actor trong seed. Việc phát vị trí không thay trạng thái hoạt động hoặc vòng đời yêu cầu.

## Chưa thực hiện trên hệ thống hiện tại

[Reset plan](reset-plan.md), [counts](reset-impact.json), [FK graph](current-fk-plan.json) và [SQL review](reset-plan.sql) mới là chuẩn bị. Snapshot có13 tài khoản,13 dịch vụ và26 bảng dữ liệu liên quan;5 bảng taxonomy/config được giữ. SQL chưa chạy và kết thúc ROLLBACK.

User chỉ xác nhận **chuẩn bị** reset. Chưa backup, sao chép full dữ liệu, xóa tài khoản hoặc áp migration lên `loca_db`; gate [Task158](../../architecture/connection-rollout-158.md) vẫn còn. Không coi phép nạp Goong là phép reset/rollout. Mobile tiếp tục tạm dừng; không commit/push/deploy.
