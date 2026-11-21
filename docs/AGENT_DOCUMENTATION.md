# Phân loại tài liệu cho developer và Agent

Mục đích: định tuyến đọc tài liệu theo nhu cầu; đây là tài liệu vận hành, không phải đặc tả sản phẩm.

## Tách biệt báo cáo luận văn

Báo cáo luận văn, mẫu trình bày, tài liệu tham khảo cho báo cáo và các bản xuất Word/PDF được quản lý ngoài repository. Không lưu nội dung báo cáo vào `docs/`, `outputs/` hoặc nhật ký task của hệ thống.

Tài liệu trong repository phục vụ đặc tả, thiết kế và hỗ trợ Agent phát triển, kiểm chứng hệ thống. Báo cáo có thể tham khảo các nguồn này nhưng có văn phong, bố cục và quy cách trình bày riêng. Việc biên tập báo cáo không tự thay đổi yêu cầu nghiệp vụ, thiết kế đã duyệt hoặc trạng thái hoàn thiện của hệ thống.

| Nguồn hiện có | Phân loại theo nội dung | Khi nào đọc |
| --- | --- | --- |
| [Architecture hub](ARCHITECTURE.md) | Developer, có đường dẫn và lịch sử triển khai | Cần định vị module |
| [Đặc tả chức năng](architecture/functional-specifications.md) | Trộn nghiệp vụ và kỹ thuật | Tra quy tắc chức năng, không suy ra trạng thái code |
| [Đặt phương tiện](architecture/service-request-ride-hailing.md) | Trộn nghiệp vụ, kỹ thuật và kế hoạch | Tra booking, xác nhận gặp, hủy và chế tài |
| [Điều hướng](architecture/navigation-system.md) | Developer và yêu cầu map/GPS | Công việc bản đồ, GPS, tuyến đường |
| [Luồng dữ liệu](architecture/data-flows.md) | Developer | Công việc giao tiếp dữ liệu |
| [Design system](DESIGN_SYSTEM.md) | Developer/UI | Sửa UI và tra token |
| [Auth](api/auth.md) | Developer/API | Công việc xác thực |

## Ranh giới product và developer

Product phải mô tả độc lập: lớp khái niệm, quan hệ, vai trò, nghiệp vụ, điều kiện, luồng và kết quả.
Không đưa đường dẫn file triển khai, DTO, endpoint, trạng thái đã/chưa implement hoặc nhật ký refactor vào bản product.
Giữ yêu cầu map/GPS, booking, moderation và các yêu cầu chưa triển khai; không thêm chức năng suy đoán.
Developer được ghi framework, API, DTO, database, migration và hướng dẫn kiểm chứng.

Tài liệu gốc là nguồn đối chiếu; biên soạn product cần review riêng để bảo toàn yêu cầu, không sao chép nguyên khối tài liệu kỹ thuật.
Hai bản Auth hiện trùng nội dung; chỉ hợp nhất hoặc tạo stub khi có phạm vi riêng được duyệt.

## Phân loại link khi review sau

- RELATIVE_PATH: sai gốc tương đối; ví dụ link docs/architecture trong docs/ARCHITECTURE sẽ bị resolve lặp docs.
- MISSING_DOCUMENT: đích chưa tồn tại, như TASK_11; TASK_13 được tổng hợp ghi là dự kiến chưa tạo.
- INVALID_ANCHOR: file tồn tại nhưng heading/anchor không khớp; cần kiểm tra riêng, chưa suy ra từ lỗi đường dẫn.
- WRONG_TARGET: đường dẫn tồn tại nhưng trỏ nhầm nội dung; cần đối chiếu ý nghĩa trước khi sửa.

Audit Phase 2 ghi nhận 149 lượt link lỗi đích trong phạm vi mở rộng, gồm 137 sai đường dẫn tương đối, 11 đích TASK_11 chưa tồn tại và 1 tham chiếu TASK_13 dự kiến. Anchor Task 55 còn lỗi sau khi sửa gốc đường dẫn; không suy đoán anchor thay thế.
Chỉ sửa link chắc chắn trong file thuộc phạm vi cho phép, kể cả dirty/untracked sau khi đọc trạng thái mới nhất và bảo toàn nội dung có sẵn. Không tự tạo tài liệu hoặc xóa tham chiếu để làm hết lỗi.
Không đọc/xuất secrets từ tài liệu, log hoặc cấu hình; tài liệu developer cũng phải tránh chứa credential thực.


## Nguồn product chính thức và routing

Bộ tài liệu thiết kế sản phẩm tại [product index](product/README.md). Chỉ mở mục/tài liệu liên quan; không nạp toàn bộ Markdown hoặc MDJ theo mặc định.
Khi thay đổi nghiệp vụ, xác định yêu cầu/chức năng/lớp/quan hệ chịu tác động rồi báo cáo khác biệt trước khi đề nghị sửa baseline.
SRS được mở rộng theo yêu cầu mới được duyệt; các baseline khác không được tự sửa để ép thống nhất.

## Đối chiếu baseline tài liệu — 2026-10-20

### Nguồn và tính toàn vẹn

Bốn file product đã có trước đợt tích hợp, được giữ nguyên byte; không có bản V2 độc lập để chứng minh chúng khớp nguồn đã duyệt ngoài repository.
Không tìm được bản sơ đồ trước bổ sung trong phạm vi nguồn được cung cấp; không khẳng định nhóm quan hệ mới chỉ dựa trên dạng ID.
MDJ đọc được dưới dạng JSON: 1.151 ID duy nhất, không tham chiếu treo; 21 UMLClass, 68 UMLAssociation, 32 UMLAssociationView.
Từ điển có 20 lớp; các trường chung khớp tên, ngoại trừ khác biệt kiểu được ghi dưới đây.
SRS FR-01–FR-12 ánh xạ theo chủ đề tới F01–F12; tác nhân Guest, USER, chủ dịch vụ và ADMIN thống nhất ở mức tổng quan.
Các kiểm tra này không xác nhận runtime hoặc thay thế kiểm tra trực quan StarUML.

### Khác biệt cần phê duyệt

| Mã | Bằng chứng | Ảnh hưởng | Đề xuất, chưa thực hiện |
| --- | --- | --- | --- |
| D01 | MDJ có SERVICE_PRESENCE.booking_enabled:boolean; từ điển chưa có | F06/F07 chưa có định nghĩa cờ bật booking riêng từng dịch vụ | Duyệt ý nghĩa, mặc định, điều kiện bật/tắt và vị trí mô tả |
| D02 | MDJ có REQUEST_OFFER.estimated_distance_m:double và estimated_duration_s:int; từ điển chưa có | F07/F08 có ước tính nhưng chưa rõ mốc chụp dữ liệu offer so với booking | Duyệt cách mô tả estimate từng đề nghị và quan hệ với bản booking |
| D03 | MDJ có SERVICE_REQUEST.cancelled_at:Date; từ điển chưa có | Chưa rõ mốc hủy yêu cầu so với REQUEST_CANCELLATION.created_at | Duyệt nguồn thời gian, tính tùy chọn và quy tắc cập nhật |
| D04 | MDJ có BOOKING_POLICY không thuộc tính, quan hệ CONFIG_MODULE 1 → policy 0..*; từ điển thiếu lớp | F10 nói policy, SRS còn mở chế tài; chưa đủ dữ liệu định nghĩa chính sách | Duyệt lớp, thuộc tính, phiên bản/phạm vi và quy tắc lựa chọn; không tự phát minh |
| D05 | SERVICE_REVIEW.rating là varchar trong MDJ, int trong từ điển; created_at là varchar so với Date | Không thống nhất kiểu và cách diễn giải dữ liệu đánh giá | Người dùng chọn kiểu chuẩn trước khi sửa tài liệu nào |
| D06 | Một số bội số MDJ nằm trong name (27 đầu quan hệ dùng dấu ba chấm), không ở multiplicity | Nhãn nhìn thấy không bảo đảm UML diễn giải được bội số | Kiểm tra trực quan và ngữ nghĩa, giữ ID/quan hệ cũ |
| D07 | Phần mở đầu từ điển nói USER_SECURITY/PROFILE một–một; mục USER nói 1–0..1; MDJ account/profile ghi 1 trong name; presence tương tự | Chưa rõ bắt buộc hay tùy chọn trong vòng đời tài khoản/dịch vụ | Duyệt bội số theo vòng đời và biểu diễn UML chuẩn |
| D08 | F08 dùng customer_demands và PROVIDER_TO_CUSTOMER; F07 nói trip session; F11 dùng admin_audit_logs; F05 nhắc approval_status/SUSPENDED | Không có lớp/trường tương ứng đầy đủ trong mô hình; có thể là thuật ngữ nghiệp vụ hoặc thiếu mô hình, chưa được kết luận | Xác nhận mapping khái niệm, không tự thêm lớp hoặc trường |
| D09 | SERVICE_REQUEST/REQUEST_OFFER chưa có enum đầy đủ trong từ điển, MDJ không có UMLEnumeration; F07/F09/F10 dùng các trạng thái cụ thể | Không kiểm chứng được bảng chuyển trạng thái và các kết quả cuối đầy đủ | Duyệt bảng chuyển trạng thái và điều kiện; không suy đoán enum |
| D10 | SRS để mở quyền Guest tạo yêu cầu; F07 nói khách đủ điều kiện booking chưa xác định rõ xác thực | Có thể hiểu khác nhau về quyền đặt phương tiện | Chốt tác nhân/tiền điều kiện và cập nhật theo phê duyệt |
| D11 | Từ điển có quy ước PK/FK, nhưng vai trò khóa chưa đánh dấu đều từng trường; MDJ thiếu isID/constraint rõ ràng tại nhiều lớp | JSON/ref hợp lệ không chứng minh được PK/FK, khóa kết hợp hoặc nullability nhất quán | Review riêng id, user_id, service_id, request_id và khóa đôi SERVICE_TYPE_MODULE |

### Nhóm 12 quan hệ có UUID

Cả 12 quan hệ dưới đây có ID và hai đầu tham chiếu hợp lệ, có UMLAssociationView liên kết model:

- USER → REQUEST_CANCELLATION: cancelled_by (1 → 0..*).
- USER → USER_RESTRICTION: restrictions (1 → 0..*).
- USER → USER_DEVICE: devices (1 → 0..*, composite tại đầu USER).
- USER → NOTIFICATION: notifications (1 → 0..*, composite tại đầu USER).
- USER → SERVICE_REVIEW: reviewer_id (1 → 0..*).
- SERVICE → SERVICE_REVIEW: service_reviews (1 → 0..*).
- CONFIG_MODULE → BOOKING_POLICY: booking_policy (1 → 0..*).
- SERVICE_REQUEST → REQUEST_BOOKING: booking (1 → 0..1, composite tại đầu request).
- SERVICE_REQUEST → REQUEST_CANCELLATION: cancellation (1 → 0..1).
- SERVICE_REQUEST → NOTIFICATION: request_notifications (1 → 0..*).
- SERVICE_REQUEST → SERVICE_REVIEW: request_review (1 → 0..1).
- REQUEST_CANCELLATION → USER_RESTRICTION: penalty_source (1 → 0..*).

Đây là ứng viên đối chiếu “12 quan hệ mới”, chưa xác nhận lịch sử nếu thiếu sơ đồ cũ.
36/68 quan hệ không có UMLAssociationView; không đồng nghĩa dữ liệu bị mất, nhưng cần phân biệt model với phần được vẽ.
Không xóa quan hệ trùng/không hiển thị, không thay đổi aggregation hoặc bội số để làm sơ đồ trông thống nhất.

### Quyết định tiếp theo

Ưu tiên duyệt D01–D05 và D09–D10 trước phát triển booking; sau đó review bội số, PK/FK và bố cục StarUML.
Đối chiếu bản V2 độc lập nếu được cung cấp để xác nhận phiên bản; mọi thay đổi baseline phải có phê duyệt cụ thể.
Chưa đề nghị refactor runtime hoặc triển khai schema theo các khác biệt này.
