# Bộ tài khoản kiểm thử do người dùng kiểm soát

Quyết định người dùng ngày 19/11/2026: Agent không tự tạo tài khoản cho test, demo, seed hoặc triển khai. Chỉ tạo chính tài khoản được người dùng yêu cầu; tài khoản tạm phải được xóa hẳn sau khi xong và kiểm chứng không còn dữ liệu phụ thuộc. Ưu tiên dùng tài khoản hiện có, điều chỉnh trạng thái/vị trí bằng bộ giả lập trong Admin có xác thực ADMIN, không đăng nhập giả danh chủ dịch vụ.

Nguồn credential chính là file owner-only `~/.local/share/loca-controlled-accounts/user-table-2026-11-19.txt`. Không đưa email/mật khẩu/token vào repository, ảnh hoặc log. Alias đã được người dùng xác nhận được giữ nguyên; không tự sửa credential hoặc tạo bù tài khoản thiếu. Người dùng xác nhận lại toàn bộ14tài khoản ngày19/11/2026; nguồn hiện hành đã lưu riêng0600 và giữ file03/11 nguyên vẹn làm nguồn cũ. Danh mục dưới đây chỉ là chỉ mục không nhạy cảm.

| Mục nguồn | Tài khoản/vai trò | Tình trạng đối chiếu 19/11/2026 |
| --- | --- | --- |
| actor-01 | Khách hàng | Có trong DB |
| actor-02 | Xích lô chú tư | Có trong DB |
| actor-03 | Xích lô anh Tài | Có trong DB |
| actor-04 | Tiệm bánh mì Ngọc Ngạn | Có trong DB |
| actor-05 | Tiệm trái cây tươi 68 | Có trong DB |
| actor-06 | Xe cà phê Lộc | Có trong DB |
| actor-07 | Quản trị LOCA, ADMIN | Có trong DB |
| actor-08 | Xe du lịch thành phố 1 | Có trong DB |
| actor-09 | Xe du lịch thành phố 3 | Có trong DB |
| actor-10 | Xe buýt 14 | Có trong DB |
| actor-11 | Chuyển trọ Ninh Kiều 2 | Có trong nguồn, chưa tìm thấy tài khoản DB; không tự tạo |
| actor-12 | Giao hộ 24h | Có trong DB |
| actor-13 | Du thuyền Ninh Kiều | Có trong DB |
| actor-14 | Võ Minh Hiếu / tài khoản thử mail, ID `cfadeae1-09d2-4842-b3fe-db38fe45fb9b` | ACTIVE; tạo/xác thực theo Task210, người dùng xác nhận giữ lại lần nữa ở Task213 |

Tài khoản thử mail có bằng chứng tại [Task210](../../task/TASK_21.md#task210--hoàn-thiện-xác-thực-email-và-khôi-phục-mật-khẩu). Credential vẫn ở nguồn riêng được sử dụng khi tạo; tài liệu này không sao chép chúng.

Admin nghiệm thu Task121 đã được xóa hẳn ở Task213. Theo yêu cầu bổ sung của người dùng, tác giả/quản lý các dòng du lịch liên quan đã chuyển sang Admin hiện hành; UUID tác giả cũ giữ trong snapshot,35nhật ký không bị xóa hoặc gán hành động cũ sang Admin mới. DB hiện có13/14tài khoản được định nghĩa, thiếu Chuyển trọ Ninh Kiều2; không có tài khoản ngoài danh sách và không có đối tượng xóa mềm. Không tự tạo bù. Kết quả purge ghi ở [Task213](../../task/TASK_22.md).

Bản restore cũ là backup, không phải runtime hoặc nguồn tài khoản để đăng nhập/seed. Không đọc credential trong backup hoặc tự thay đổi backup cũ.

## Bổ sung ngày 20/11/2026 — Task216

Người dùng yêu cầu rõ tạo và giữ tài khoản Cứu hộ 24h, sau đó cấp số liên hệ cho hồ sơ. Đã đăng ký/xác thực bằng API chuẩn, role USER ACTIVE; userId `ba3f4fe2-a032-4862-a0d5-66a41b6f954b`. Nguồn owner-only hiện hành đã thêm actor-15 và giữ nguyên các dòng cũ; hiện có15mục nguồn/14tài khoản DB, vẫn không tạo bù Chuyển trọ Ninh Kiều2.

Hồ sơ Cứu hộ24h `69a9c458-022d-4d30-af32-4b85249c6fb5`, loại Cứu hộ phương tiện, được Admin hiện hành duyệt, capacity1 và bật technical_assistance. Điểm cơ sở FIXED theo tọa độ người dùng cấp; số liên hệ dùng nguyên bản đã cung cấp. Credential không được sao chép vào tài liệu. Khách/shipper dùng tài khoản hiện có. [Chi tiết](../../task/TASK_22.md#task216--mở-ba-web-kiểm-thử-với-tài-khoản-cứu-hộ-24h).
