# Đối chiếu tài khoản kiểm soát — 2026-11-03

- Nguồn: bảng mới người dùng gửi, bản gốc owner-only ngoài Git tại `~/.local/share/loca-controlled-accounts/user-table-2026-11-03.txt`. Không lưu credential trong tài liệu này.
- Bảng có11tài khoản;10đã tồn tại, Chuyển trọ Ninh Kiều2 chưa có trongDB. Không tự tạo tài khoản thiếu trong tác vụ dọn.
- Đối chiếu owner và tên dịch vụ: giữ10account và8dịch vụ đúng bảng;14account và15dịch vụ ngoài phạm vi.
- Có1admin test đang được hồ sơ published được giữ tham chiếu reviewed_by, đồng thời tạo3địa điểm/4danh mục Du lịch và3media. Không tự chuyển các giá trị tác giả/reviewer sang admin chính.
- Transaction dự kiến dọn13account,15dịch vụ và7phiên connection test cùng booking/audit phụ thuộc; giữ1admin có lịch sử dùng chung. Automatic approval review từ chối trước thực thi vì chưa duyệt rõ xóa các lịch sử phụ thuộc. Chưa có dữ liệu nào bị xóa ở lượt này.
- Cần duyệt phạm vi lịch sử test và phương án cho tài khoản tác giả cũ (giữ dấu vết hay cho phép chuyển quyền quản lý với ghi nhận riêng); không giả danh người duyệt.
- AGENTS.md đã bổ sung nguồn bảng hiện hành và yêu cầu theo dõi/dọn ID test sau kiểm thử.


- Task183 cập nhật2026-11-03 sau user xác nhận rõ xóa lịch sử test: đã COMMIT dọn13user/15service/7connection sessions/43booking requests và rows phụ thuộc; giữ11user hiện hữu/9service trong bảng,5connection sessions của phạm vi giữ. DB còn3category/13type. Admin cũea47ee92 bịDEACTIVATED+deleted_at và revoke refresh; giữ1bản ghi tác giả do hồ sơ published/Du lịch tham chiếu, chưa hard-delete để bảo toàn lịch sử. Không gán reviewer/tác giả sang admin chính. Giao hộ24h giữ nguyên; account Chuyển trọNinhKiều2 chưa được tạo. Không còn15hồ sơ ngoài bảng;13account ngoài bảng đãharddelete. Còn giới hạn:1historical actor tombstone trongDB,khôngđăngnhậpđược.
