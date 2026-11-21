# Nghiệm thu giả lập Admin và bộ tài khoản — Task213

Ngày 19/11/2026. Dùng đúng tài khoản hiện có, không tạo tài khoản hoặc booking mới. Credential nằm ngoài repository trong nguồn owner-only; không sao chép vào bằng chứng.

## Dữ liệu

Nguồn chuẩn có 14 tài khoản. DB phát triển có 13, tất cả thuộc nguồn; thiếu Chuyển trọ Ninh Kiều 2. Giữ tài khoản thử mail Võ Minh Hiếu theo xác nhận của người dùng. Audit cuối: totalUsers=13, protected=13, outsideList=0, softDeleted=0, matchedReceipts=[]. Bản restore lịch sử là backup, không phải runtime; không sửa backup.

Migration `20261119_deleted_actor_history.sql` đã được người dùng cho phép và áp vào DB phát triển. Purge có rehearsal rollback trước khi commit: Admin cũ cùng profile/security/26 refresh token đã xóa hẳn. Giữ 29 admin audit + 6 booking audit với UUID tác giả cũ trong deleted_actor_refs, không nhận hành động cũ là của Admin mới. Theo yêu cầu bổ sung, các trường tác giả du lịch (3 địa điểm, 4 danh mục, 3 media) và người xử lý một report IN_REVIEW được chuyển sang Admin hiện hành, đồng thời giữ snapshot ID cũ. Kiểm tra bảo toàn 13 tài khoản được giữ không đổi ID/role/status.

Receipt riêng: `/tmp/loca-task213-purge-receipt.json`, `/tmp/loca-task213-authorship-before-1795072657661.json`; không chứa credential. Receipt credential của Admin đã purge được bỏ credential, giữ provenance tối thiểu.

## Kiểm chứng chức năng

- HTTP thật: không token 401, USER 403, ADMIN 200; danh sách trả 13 tài khoản/12 dịch vụ, không email/password/token.
- Tích hợp: bật mode; FIXED override độc lập, không sửa điểm đăng ký; tài khoản và mọi MOBILE cùng owner dùng một điểm; nearby kiểm tra điểm mới trước lọc khoảng cách khi dời khoảng 5 km; reset/stop xóa override.
- Browser Admin thật: nhập tọa độ Xích lô chú tư trong bảng người dùng, public detail trả chính xác 10.033482/105.788286. Trả về GPS thật sau thử. Xích lô anh Tài chạy tuyến đường bộ tới điểm cuối được cung cấp, tiến độ tăng; pause/resume/stop đạt, trả trạng thái OFFLINE và dừng mode.
- Desktop giữ bố cục Admin hiện hành. Viewport 390 px: scrollWidth=innerWidth=390, danh sách thu gọn sau chọn, các điều khiển vừa màn hình. Đã trả viewport về mặc định. Trang Admin được giữ mở tại `/simulation`, mode tắt để người dùng chủ động bật ca tiếp theo.
- Nguồn loopback5190 đã dừng, handler cũ trả 410, các entrypoint giả lập cũ đã khóa chạy; không còn dùng credential owner làm nguồn điều khiển.
- APK debug arm64 2013 build/cài thành công bằng install -r qua USB lên Redmi Note 8 Pro. Mobile chấp nhận nguồn admin_simulation đủ điều kiện chỉ đường, vẫn giữ yêu cầu GPS vật lý cho bàn giao. Cài đè giữ dữ liệu; không tuyên bố đã nghiệm thu cảm biến lại trên bản2013.

## Kiểm thử mã nguồn

Widget nguồn Admin đã thử điểm cách mục tiêu khoảng 56 m: chỉ một marker MOBILE của chủ, FIXED độc lập, màn la bàn riêng mở với đúng điểm server cấp.

217 API tests / 22 file đạt (Admin, auth location, services, tracking, booking boundary); 6 Web tests cho parser tọa độ và API security đạt; 12 Flutter tests workspace/la bàn và analyzer phạm vi đạt. API runtime typecheck và Admin build đạt. Build còn cảnh báo chunk có sẵn. Lần chạy API trong sandbox bị EPERM khi mở HTTP test server; chạy lại với quyền mạng cục bộ đạt. Kiểm thử handler legacy 410 đạt.

Ảnh nghiệm thu riêng: `/tmp/loca-admin-simulation-213.jpg` (đang chạy tuyến), `/tmp/loca-admin-simulation-213-mobile.jpg` (390 px). Không lưu ảnh chứa credential trong repository. Nghiệm thu hướng la bàn vật lý độc lập và toàn bộ luồng booking trên APK2013 chưa thực hiện; bằng chứng cảm biến Task211/212 vẫn có phạm vi riêng.

## Mã nguồn chính

- Admin: `apps/admin/src/pages/SimulationPage.vue`, route/menu, helper `simulation-point.ts`; bỏ nút điền credential cũ ở LoginPage.
- API: controller/service Admin simulation, SimulationState trong TrackingModule, tích hợp AccountLocationService/ServicesService/RedisGeo/OnlinePresence và nhánh nội bộ BookingService.
- Quy tắc/bộ tài khoản: [AGENTS](../../../AGENTS.md), [danh mục](../../architecture/controlled-test-accounts.md), [thiết kế](../../architecture/admin-simulation-213.md).

Git diff --check đạt. Liên kết mới trong tài liệu/task hợp lệ; các link lịch sử cũ trong MASTER_TASK ngoài phạm vi được giữ nguyên theo AGENTS.

## Bổ sung chế độ cấu hình / thủ công và khung tài khoản

- Nguyên nhân thiếu: UI cũ chỉ hiện nút tuyến phục vụ khi hồ sơ có routeGeometry; chưa nối lại các điểm trong nguồn tài khoản riêng. Đã bổ sung reader chỉ trả điểm/phương tiện theo owner, lựa chọn chế độ rõ ràng, danh sách điểm giữ nguyên thứ tự, marker đích thủ công màu vàng và khung nhóm tài khoản.
- 83 tests API trong 11 file Admin/account-location đạt; có kiểm tra thứ tự điểm, đường bộ qua Directions, đường thủy, không tin override client khi chạy cấu hình và không lộ email/mật khẩu trong kết quả. Typecheck runtime API và build Admin đạt. Không cài dependency/đổi lockfile hoặc migration.
- Browser thật: Xích lô anh Tài chạy cấu hình 2 điểm, tiến độ tăng; chuyển thủ công tự pause, bấm bản đồ cập nhật điểm, chạy tới điểm đó thành công. Đã trả OFFLINE và dừng mode, không giữ điểm tạm. Xích lô chú tư hiện đủ 2 điểm; Xe buýt14 hiện đủ22 điểm cấu hình. Viewport390 không tràn ngang (scrollWidth=390), hai lựa chọn xếp dọc; đã trả viewport mặc định.
- Ảnh riêng: `/tmp/loca-admin-movement-configured.jpg`, `/tmp/loca-admin-movement-manual.jpg`. Bản đồ có một lần mất context khi HMR/đổi viewport; reload trang đã hoạt động lại. Không tuyên bố đã chạy toàn bộ22chặng xe buýt hoặc kiểm thử lại mobile trong lần bổ sung UI này.

## Sửa đặt điểm tức thì và marker người dùng

- Nguyên nhân: tài khoản không có GPS mới bị trả tọa độ trống, nguồn cấu hình bỏ các dòng chỉ một điểm; chọn trước khi map tải xong chưa đưa camera tới marker. Đã bổ sung điểm khởi tạo với nhãn nguồn riêng trong Admin và tự căn bản đồ theo đối tượng chọn. Không thay AccountLocationService hoặc giả điểm cấu hình thành GPS vật lý.
- Bấm map áp dụng ngay; UI khóa lúc gửi và 3 giây sau phản hồi, API trả429 nếu đặt điểm dồn trong3giây. Hành trình MOBILE cùng chủ dừng khi Admin đặt điểm thủ công; poll cũ không ghi đè kết quả mới.
- Browser thật: khách hàng Nguyễn Minh Anh đã hiện marker tại điểm cấu hình; chủ tiệm bánh và tài khoản Xích lô anh Tài đều có marker; Võ Minh Hiếu chưa có GPS/cấu hình hiện thông báo rõ, bấm map đã sinh một marker và lưu điểm tạm ngay. Bấm hai điểm liên tiếp chỉ ghi một simulation_position trong audit (0→1), UI có đếm ngược và khóa form. Đặt điểm người dùng Xích lô anh Tài trả cùng tọa độ ở public service detail. Đã dừng mode và xóa override sau thử, không đổi trạng thái dịch vụ.
- 85 API tests /11file Admin/account-location và6Web tests parser/security đạt; API runtime typecheck, Admin build, git diff --check đạt. Test mới kiểm tra khóa đúng3giây, không ghi request bị chặn, dừng motion cùng chủ, ưu tiên override/GPS/cấu hình và FIXED độc lập. Không tài khoản/booking mới, migration hoặc dependency. Ảnh riêng `/tmp/loca-admin-instant-point.jpg`.
