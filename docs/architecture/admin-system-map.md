# Bản đồ hệ thống quản trị

Quản trị tìm tài khoản, dịch vụ thuộc tài khoản và địa điểm du lịch trên cùng bản đồ. Tài khoản xuất hiện trong danh sách. Marker thuộc về dịch vụ có tọa độ đăng ký hoặc vị trí đã báo cáo, hoặc địa điểm du lịch có tọa độ. Nền Goong giữ đường, thủy hệ, địa danh và attribution. Lớp POI của nhà cung cấp được ẩn.

Trang Vue dùng KeepAlive để giữ camera, bộ lọc và đối tượng đã chọn. Store Pinia giữ snapshot phân trang trong phiên quản trị. Việc đổi lớp hoặc bộ lọc dùng dữ liệu đã có. Snapshot được làm mới khi trang hiện, mỗi phút khi có luồng sự kiện và khoảng 20 giây khi luồng gián đoạn. Các nguồn tải độc lập để lỗi một nguồn vẫn hiển thị được những nguồn đã tải.

API quản trị chuyển tiếp sự kiện vị trí và trạng thái của tracking qua SSE có Bearer token và quyền ADMIN. Luồng có heartbeat và đóng sau hai phút để lần kết nối tiếp theo xác thực lại. Trang đã cache tiếp tục nhận sự kiện khi chuyển mục. Rời phiên quản trị xóa snapshot và đóng luồng. Khi Redis hoặc kết nối gián đoạn, giao diện vẫn dùng dữ liệu đã tải. Tọa độ được ghép theo dấu thời gian. Trạng thái tiếp nhận được trình bày riêng với trạng thái phê duyệt và nhãn kết nối chỉ xác nhận luồng sự kiện của màn hình.

Lớp Tất cả hiển thị đồng thời tài khoản, dịch vụ và du lịch. Kết quả tìm kiếm tự mở danh sách, gồm cả tài khoản không có điểm trên bản đồ. Khối chi tiết nổi ở bên phải và chuyển xuống cạnh dưới trên màn hình hẹp. Nội dung cuộn độc lập và ưu tiên trạng thái, vị trí, lịch phục vụ. Hồ sơ phục vụ được tải khi chọn dịch vụ và tuyến đã khai báo được vẽ trên bản đồ đang dùng. Trang dịch vụ, tài khoản và địa điểm vẫn giữ luồng sửa và xét duyệt. Marker dùng chung glyph dịch vụ và quy tắc ẩn POI với web.
