# Tài liệu thiết kế sản phẩm LOCA

Bộ tài liệu mô tả yêu cầu, chức năng, mô hình lớp và quan hệ sản phẩm độc lập với mã nguồn.
Trạng thái dưới đây là metadata phê duyệt tài liệu, không xác nhận mức hoàn thiện ứng dụng.

## Vai trò và trạng thái

| Tài liệu | Vai trò | Trạng thái |
| --- | --- | --- |
| [SRS](SRS.md) | Mục tiêu, phạm vi, tác nhân, yêu cầu và các điểm còn mở | APPROVED — EVOLVING |
| [Class Dictionary](CLASS_DICTIONARY.md) | Lớp, thuộc tính, kiểu dữ liệu, quan hệ và quy tắc dữ liệu | APPROVED — BASELINE |
| [Functional Specifications](FUNCTIONAL_SPECIFICATIONS.md) | F01–F12, luồng chính, ngoại lệ, nghiệm thu và lớp tham gia | APPROVED — BASELINE |
| [Class Diagram](CLASS_DIAGRAM.mdj) | Mô hình lớp StarUML và quan hệ trực quan | ACCEPTED — VISUAL VALIDATION PENDING |

Trạng thái được ghi theo phê duyệt của người dùng. Các khác biệt giữa tài liệu cần được duyệt riêng; trạng thái baseline không có nghĩa mọi khác biệt đã được giải quyết.

## Đọc theo nhu cầu

- Tìm hiểu mục tiêu/phạm vi/tác nhân: mở mục liên quan trong SRS.
- Xử lý một chức năng: mở F tương ứng trong Functional Specifications, sau đó chỉ các lớp được tham chiếu trong Class Dictionary.
- Tra dữ liệu hoặc quan hệ: mở lớp liên quan trong Class Dictionary; chỉ mở MDJ trong StarUML khi cần xem sơ đồ.
- Đánh giá thay đổi nghiệp vụ: đối chiếu yêu cầu, chức năng, lớp và quan hệ chịu tác động.
- Không đọc toàn bộ bộ tài liệu theo mặc định; không đưa toàn bộ MDJ vào context khi chỉ cần một lớp.

## Đồng bộ và bảo toàn

- Không tự viết lại tài liệu đã duyệt, đổi tên lớp/trường, enum, trạng thái hoặc thêm/bớt chức năng.
- SRS tiếp tục mở rộng theo yêu cầu mới được phê duyệt; việc mở rộng cần đánh giá tác động tới chức năng, từ điển và sơ đồ liên quan.
- Khi phát hiện khác biệt, ghi nhận ảnh hưởng và đề xuất đồng bộ để duyệt; không tự chọn một bản làm đúng để sửa bản khác.
- Bảo toàn ID, cấu trúc và các liên kết UML; không xóa quan hệ chỉ vì chưa hiển thị trên sơ đồ.
- Nội dung product không chứa đường dẫn file triển khai, DTO, endpoint, trạng thái implement hoặc nhật ký refactor.

## Nguồn và giới hạn kiểm định

Bốn tài liệu trong thư mục này được tiếp nhận ở trạng thái hiện có và giữ nguyên nội dung.
Chưa có bản nguồn V2 độc lập hoặc sơ đồ trước bổ sung để xác minh phiên bản và lịch sử 12 quan hệ được nhắc tới.
Sơ đồ vẫn cần mở bằng StarUML để kiểm tra bố cục, nhãn, bội số và đường nối trực quan.

## Phân hệ Du lịch

[Thiết kế và đặc tả use case](TOURISM_DESIGN.md) bổ sung phạm vi đã thống nhất: chỉ ADMIN tạo/sửa/nhập dữ liệu, USER báo cáo điểm hiện có; Du lịch mặc định và độc lập Dịch vụ. Có hình sơ đồ lớp đầy đủ thuộc tính và sơ đồ UML use case kèm nguồn chỉnh sửa.

Thiết kế Du lịch hiện hành dùng profile 1–1, sửa trực tiếp; hình được duyệt là [sơ đồ profile](diagrams/tourism-classes-profile.png). Các tệp tourism-classes.png/puml và tourism-schema.json trước đó là bản đề xuất cũ, không dùng triển khai. Không còn UC-DL12 hoặc bảng lưu nguồn/lần nhập.
