# Báo cáo, đánh giá và Admin

## Quyết định ngày 2026-11-02

Yêu cầu mới của người dùng: hoàn thiện khiếu nại dịch vụ, ngăn đánh giá không có sử dụng và đồng bộ Admin với ứng dụng. SERVICE_REVIEW có trong baseline nhưng số lần/rating chưa chốt; khoảng trống đã báo trước phát triển. Không sửa baseline product để suy ra đã được kiểm chứng.

Module feedback tách khỏi booking: đọc phiên bền vững và kiểm tra tác nhân phía server; không nhận reviewer/service tùy ý từ client. Đánh giá một lần mỗi phiên, điểm nguyên 1–5, chỉ khách và không phải owner; REQUEST phải COMPLETED có đủ hai xác nhận. CONNECTION phải hoàn tất theo máy trạng thái; READY không chứng minh hoàn tất. Huy hiệu chỉ xác nhận tương tác trên hệ thống, không chứng minh thanh toán/giao hàng.

Báo cáo được phép với người tham gia trước/sau hoàn tất, có nội dung/bằng chứng, phản hồi, ba kết luận có lý do, kháng cáo và chống xung đột lợi ích. Không tự khóa tài khoản hoặc áp chế tài từ số báo cáo. Unique/transaction bảo vệ chống gửi trùng và cạnh tranh.

Schema mới được cung cấp bằng migration riêng, chưa thực thi. Runtime phải báo chưa kích hoạt khi thiếu schema, không trả rỗng như đã triển khai. Dữ liệu cũ không chuyển đổi hoặc xóa; rollback source độc lập, không tự xóa dữ liệu phản hồi.

Admin dùng palette xanh/đỏ đất và Be Vietnam Pro của Web, tách Điều hành, Kiểm duyệt và Cấu hình. Chỉ số không có nguồn dữ liệu không được thay bằng số giả. Nhật ký quản trị chỉ xuất trường cần thiết và reason, không xuất metadata tùy ý chứa thông tin nhạy cảm.

## Phạm vi và tương thích

- Báo cáo Direct/Public Request đi qua `/feedback`; đặt trước/lấy hộ giữ luồng `/service-connections/reports`; địa điểm giữ luồng Du lịch. Admin liên kết rõ ba hàng đợi. Không tạo hai kho báo cáo cho cùng CONNECTION: Feedback từ chối loại báo cáo đó và trả đường dẫn luồng cũ trong eligibility.
- Đánh giá REQUEST cần COMPLETED và customerConfirmedAt/providerConfirmedAt/completedAt; đánh giá CONNECTION chỉ cho COLLECTION COMPLETED. PREORDER READY bị từ chối vì chưa có bước xác nhận sử dụng thật trong máy trạng thái hiện tại. Khách sử dụng dịch vụ ăn uống qua Public Request đã COMPLETED vẫn có thể đánh giá.
- Một báo cáo REQUEST/người/phiên, tiếp tục bổ sung/kháng cáo qua lịch sử; 10 báo cáo/giờ. Luồng cũ chặn báo cáo trùng chưa đóng và giới hạn 10/giờ. Không có chế tài tự động.
- Mỗi đánh giá duy nhất theo loại/mã phiên. Server suy reviewer/service, khóa tác nhân và unique constraint. Public chỉ lấy đánh giá chưa ẩn của dịch vụ được duyệt/chủ active, không lộ reviewer/source/actor; phân trang và tổng điểm từ toàn bộ đánh giá đang công khai.
- Kiểm duyệt đánh giá yêu cầu expectedHidden và reason, khóa hàng để chống ghi đè/no-op, giữ nội dung và audit. Báo cáo có expectedVersion và idempotency-key, ba kết luận, quyền kháng cáo và ngăn admin tự xét mình.
- Booking chưa lưu provider bất biến; hiện không có API chuyển chủ dịch vụ. Nguồn quyền provider REQUEST suy từ services.owner_id và review lưu snapshot providerId khi tạo. Trước khi hỗ trợ chuyển chủ/direct DB edit phải bổ sung nguồn lịch sử bất biến.
- Danh mục/type/module dùng dữ liệu authority từ DB, không lấy preset hiển thị để cấp quyền. Chỉ bật/tắt liên kết đã tồn tại với trạng thái cũ/lý do/audit; bật yêu cầu parent/type/module active và mã đã được runtime hỗ trợ. Không đổi mã/xóa module đã có liên kết hoặc cấu hình dịch vụ.
- Tắt module ngăn thao tác mới dùng module đó; Public Request theo danh mục cha có điều kiện tiếp nhận riêng, không bị diễn giải là tự tắt toàn bộ loại hình. Lịch sử vẫn được giữ.
- Báo cáo du lịch có phân trang server, lọc trạng thái/từ khóa, ưu tiên chưa xử lý; không còn giới hạn 200 hồ sơ làm khuất báo cáo cũ.
- UserDetail bổ sung đổi vai trò/xóa mềm có lý do và xác nhận nêu rõ tài khoản; server khóa chung, đọc lại ADMIN active và target, bảo vệ tự đổi/xóa, không xóa ADMIN, audit trong transaction. Không thao tác tài khoản thật trong QA.
- UI Web `/feedback` mở từ lịch sử phiên hoặc tài khoản. Public review nằm trong chi tiết dịch vụ. API trả 503 khi thiếu schema, capabilities trả false; UI báo chưa kích hoạt. Không fallback thành dữ liệu trống giả.

Dashboard tổng báo cáo chỉ tính khi cả ba nguồn có schema; nếu thiếu một nguồn trả null, không giả0. Các thao tác tài khoản chia sẻ khóa quản trị để tránh ghi role cũ; lockUser thiếu security bị từ chối vì không đủ căn cứ chặn bearer theo cơ chế hiện hành.

## Kích hoạt và nghiệm thu còn lại

Migration bổ sung: `apps/api/src/database/migrations/20261102_feedback.sql`. Chỉ tạo schema feedback và bốn bảng reviews/reports/commands/audit trong transaction; không sửa/xóa dữ liệu cũ. Cần booking và connection_workflows hiện có cùng bảng services/users. Chưa thực thi SQL, chưa chứng minh unique/race/rollback trên PostgreSQL thật. Không tự DROP schema để rollback dữ liệu sau khi đã phát sinh phản hồi; có thể trả source cũ và giữ bảng mới.

Sau khi user cho phép áp schema: xác nhận đúng DB phát triển, kiểm tra schema/constraints, chạy luồng HTTP hai vai trò (chặn outsider/self/incomplete, gửi một lần, retry, cạnh tranh, báo cáo→giải trình→quyết định→kháng cáo), kiểm duyệt ẩn/hiện và audit; chạy qua browser với backend thật. Chưa thay đổi Flutter hoặc nghiệm thu thiết bị vật lý.

## Kiểm chứng source và UI

Kết quả cuối tại [Task180](../../task/TASK_18.md). Browser UI dùng `tools/acceptance/feedback-ui-fixture-180.mjs` trên origin riêng, chặn toàn bộ fetch tới backend và gắn nhãn dữ liệu thử. Đây là kiểm chứng bố cục/tương tác với source thật, không phải nghiệm thu API/DB. Ảnh và phạm vi: [bằng chứng](../reviews/admin-feedback-180/README.md).


## Cập nhật ngày 2026-11-13

- Người dùng mở Báo cáo, Đánh giá và Theo dõi báo cáo từ chi tiết kết nối hoặc Lịch sử ngay trên bản đồ Web và Flutter. Thông báo kết quả trên Web mở hộp thoại hồ sơ trên bản đồ. Giao diện kiểm duyệt thuộc Admin.
- Báo cáo thông thường yêu cầu kết nối đã hoàn tất. Luồng giao hàng chờ xác nhận vẫn có phản ánh riêng để chặn tự đóng khi có tranh chấp. Với đặt món, trạng thái sẵn sàng chỉ đủ điều kiện sau khi khách xác nhận đã lấy món.
- Lý do lấy từ danh mục và vai trò trong phiên. Khách chọn báo cáo dịch vụ hoặc tài khoản chủ dịch vụ; chủ dịch vụ báo cáo tài khoản khách. Lý do Khác cần mô tả. Báo cáo đã có quyết định xuất hiện trong lịch sử của hai bên; bên bị báo cáo có thể kháng cáo. Admin ghi lý do và biện pháp xử lý khi xác định có căn cứ.
- Đánh giá mới có thể chỉ gồm số sao. Mỗi phiên chỉ có một đánh giá. Điểm tổng và danh sách công khai lấy từ đánh giá đang hiển thị. Admin có thể ẩn hoặc hiển thị lại với lý do kiểm duyệt.
- Tệp JPEG, PNG, WebP và MP4 dùng bảng riêng, tối đa 3 tệp mỗi hồ sơ, 15 MB mỗi tệp. API giới hạn tốc độ tải và xác minh chủ tệp cùng mục đích báo cáo hoặc đánh giá. Minh chứng báo cáo yêu cầu quyền theo hồ sơ; tệp đánh giá công khai theo trạng thái kiểm duyệt. Migration bổ sung nằm tại `20261113_feedback_media.sql` và `20261113_optional_review_comment.sql`.

Ba migration phản hồi đã áp dụng trên PostgreSQL phát triển ngày 13/11/2026. API công khai và luồng nghiệp vụ trên PostgreSQL cách ly đã được kiểm chứng.

Báo cáo theo vai trò: khách báo cáo dịch vụ, chủ dịch vụ báo cáo tài khoản khách. Sau quyết định đầu tiên, bên bị báo cáo có thể gửi giải trình hoặc kháng cáo. API lịch sử, phản hồi thao tác và tải minh chứng kiểm tra theo vai trò: người gửi xem nội dung mình gửi; bên bị báo cáo xem nội dung phản hồi mình gửi; cả hai xem quyết định Admin. Trạng thái chờ xét kháng cáo chỉ hiện với bên kháng cáo. Admin xem đầy đủ hồ sơ.

## Đánh giá trực tiếp từ trang dịch vụ

Web và Flutter gửi `serviceId` cùng số sao và nhận xét tùy chọn qua API đánh giá. API xác thực tài khoản, kiểm tra dịch vụ công khai và chặn tự đánh giá. Nguồn `SERVICE` có một bản ghi cho mỗi cặp người dùng và dịch vụ. Các nguồn `REQUEST` và `CONNECTION` giữ ràng buộc một đánh giá mỗi phiên. Danh sách công khai xác định dấu xác nhận kết nối theo nguồn. Admin có thể lọc nguồn trực tiếp và kiểm duyệt theo quy trình hiện có.

API báo khả năng đánh giá trực tiếp dựa trên chỉ mục của schema. Thay đổi lưu trữ nằm trong [migration đánh giá trực tiếp](../../apps/api/src/database/migrations/20261114_direct_service_reviews.sql). Đầu vào báo cáo tiếp tục yêu cầu nguồn phiên và quyền tham gia theo quy tắc hiện hành.
