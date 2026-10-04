# Đặc tả Chức năng Hệ thống LOCA (Functional Specifications)

Tài liệu này mô tả chi tiết toàn bộ các chức năng hiện tại của hệ sinh thái LOCA (Backend API, Web Client, Admin Dashboard). Mỗi chức năng được chuẩn hóa theo cấu trúc: **Tên chức năng**, **Vai trò đáp ứng**, **Các điều kiện ràng buộc**, **Chi tiết chức năng**, **Chi tiết từng bước**, và **Các kết quả mong đợi**.

---

## BẢNG TỔNG HỢP CÁC PHÂN HỆ VÀ VAI TRÒ HỆ THỐNG

### 1. Phân loại vai trò người dùng (Roles & Actors)
- **Khách vãng lai (Guest)**: Người dùng chưa đăng nhập, sử dụng Web Client để tìm kiếm và xem bản đồ dịch vụ.
- **Người dùng (USER)**: Tài khoản đã xác thực. Mang vai trò tiêu chuẩn `USER`. Người dùng có thể tiêu dùng dịch vụ, đồng thời có quyền tự đăng ký và quản lý một hoặc nhiều cơ sở kinh doanh theo mô hình **Resource Ownership**.
- **Chủ cơ sở dịch vụ (Service Owner)**: Người dùng mang vai trò `USER` nhưng là chủ sở hữu hợp pháp của một cơ sở dịch vụ (`services.provider_id === users.id`).
- **Quản trị viên (ADMIN)**: Người quản trị toàn bộ hệ thống qua cổng quản trị độc lập (`apps/admin`), kiểm duyệt hồ sơ, xử lý vi phạm và giám sát.

---

# PHẦN 1. PHÂN HỆ ĐỊNH DANH VÀ XÁC THỰC (AUTHENTICATION & AUTHORIZATION)

---

### Chức năng 1.1: Đăng ký tài khoản người dùng (Register User Account)

- **Vai trò đáp ứng**: Khách vãng lai (Guest).
- **Các điều kiện ràng buộc**:
  - `email`: Bắt buộc, đúng định dạng email RFC 5322, chưa từng tồn tại trong hệ thống (kiểm tra tính duy nhất `UNIQUE`).
  - `fullName`: Bắt buộc, chuỗi từ 2 đến 100 ký tự.
  - `password`: Bắt buộc, tối thiểu 6 ký tự.
  - `phone`: Tùy chọn, đúng định dạng số điện thoại Việt Nam (10 chữ số), không trùng lặp nếu được cung cấp.
  - Không cho phép người dùng tự chỉ định vai trò (`role`) khi đăng ký; hệ thống luôn gán mặc định vai trò `USER`.
- **Chi tiết chức năng**:
  - Cho phép người dùng tạo tài khoản mới để tham gia vào hệ sinh thái LOCA.
  - Mật khẩu được mã hóa an toàn bằng thuật toán `bcrypt` với 10 vòng salt (`salt rounds = 10`) trước khi lưu trữ vào CSDL.
  - Tài khoản mới tạo có trạng thái mặc định `user_status = 'ACTIVE'` (hoặc `PENDING_VERIFICATION` nếu kích hoạt OTP qua email).
- **Chi tiết từng bước**:
  1. Người dùng mở modal/trang đăng ký trên Web Client (`/register`).
  2. Nhập thông tin: Họ tên, Email, Mật khẩu, Số điện thoại (tùy chọn) và nhấn "Đăng ký".
  3. Client gửi request `POST /api/v1/auth/register` với payload `RegisterDto`.
  4. Server kiểm tra tính hợp lệ dữ liệu và sự tồn tại của Email/Phone.
  5. Server băm mật khẩu bằng `bcrypt`, ghi bản ghi mới vào bảng `users`.
  6. Server trả về thông tin tài khoản (loại bỏ trường `password_hash`).
- **Các kết quả mong đợi**:
  - **HTTP Status**: `201 Created`.
  - **Dữ liệu trả về**: Thông tin người dùng (`id`, `email`, `fullName`, `role = 'USER'`, `status = 'ACTIVE'`).
  - **Database**: Bổ sung 1 dòng dữ liệu trong bảng `users`, trường `password_hash` được mã hóa chuẩn bcrypt.

---

### Chức năng 1.2: Đăng nhập & Khóa Brute-force (Login & Brute-force Lockout)

- **Vai trò đáp ứng**: Khách vãng lai (Guest) / Người dùng đã có tài khoản.
- **Các điều kiện ràng buộc**:
  - `identifier`: Bắt buộc (nhận Email hoặc Số điện thoại).
  - `password`: Bắt buộc.
  - Tài khoản không ở trạng thái `user_status = 'LOCKED'` hoặc `user_status = 'DEACTIVATED'`.
  - Nếu `failed_login_count >= 5` và thời điểm hiện tại nhỏ hơn `locked_until`, yêu cầu đăng nhập lập tức bị từ chối với mã lỗi `403 Forbidden`.
- **Chi tiết chức năng**:
  - Xác thực danh tính người dùng bằng Email/Phone và Mật khẩu.
  - Cơ chế tự động chống tấn công dò quét mật khẩu (Brute-force Protection):
    - Đăng nhập sai: Tăng biến đếm `failed_login_count`.
    - Khi sai liên tiếp 5 lần: Tài khoản tự động bị khóa trong vòng 15 phút (`locked_until = now() + 15m`).
    - Đăng nhập đúng: Reset `failed_login_count = 0` và xóa `locked_until`.
  - Khi xác thực thành công, server cấp phát cặp token: Access Token (JWT, hạn 15 phút) và Refresh Token (chuỗi ngẫu nhiên 96 ký tự băm SHA-256, hạn 7 ngày).
- **Chi tiết từng bước**:
  1. Người dùng nhập định danh và mật khẩu trên form đăng nhập (`/login`).
  2. Client gửi request `POST /api/v1/auth/login`.
  3. Server tìm tài khoản theo Email hoặc Phone.
  4. Nếu tài khoản đang bị khóa tạm thời (`locked_until > now()`), server trả về lỗi `403 Forbidden` kèm thời gian còn lại.
  5. So khớp mật khẩu qua `bcrypt.compare()`:
     - Nếu sai: Tăng `failed_login_count`, nếu đạt 5 lần thì gán `locked_until = now() + 15m`, trả về lỗi `401 Unauthorized`.
     - Nếu đúng: Đặt lại `failed_login_count = 0`, sinh Access Token và Refresh Token, lưu bản ghi băm SHA-256 vào bảng `refresh_tokens`.
  6. Client lưu trữ token vào LocalStorage/Cookie và cập nhật trạng thái Auth Store.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Dữ liệu trả về**: `{ accessToken, refreshToken, expiresIn: 900, user: { id, email, fullName, role, status } }`.
  - **Database**: Bổ sung 1 bản ghi trong `refresh_tokens`. Cập nhật `users.failed_login_count = 0`.

---

### Chức năng 1.3: Cấp mới phiên làm việc qua Refresh Token Rotation

- **Vai trò đáp ứng**: Người dùng đã đăng nhập (Client tự động thực thi dưới nền).
- **Các điều kiện ràng buộc**:
  - `refreshToken`: Bắt buộc, chuỗi hợp lệ đã được cấp trước đó.
  - Token chưa bị thu hồi (`revoked_at IS NULL`) và chưa hết hạn (`expires_at > now()`).
- **Chi tiết chức năng**:
  - Khi Access Token hết hạn (sau 15 phút), Client gửi Refresh Token để lấy cặp token mới mà không làm gián đoạn trải nghiệm người dùng.
  - Áp dụng cơ chế **Refresh Token Rotation**: Token cũ lập tức bị đánh dấu thu hồi (`revoked_at = now()`), sinh ra một Refresh Token hoàn toàn mới thay thế.
  - **Phát hiện tấn công Replay Attack**: Nếu một token đã bị thu hồi được gửi lên lại, hệ thống từ chối ngay lập tức với mã `401 Unauthorized`.
- **Chi tiết từng bước**:
  1. Client phát hiện Access Token hết hạn (qua interceptor hoặc mã 401).
  2. Gửi request `POST /api/v1/auth/refresh` kèm `refreshToken`.
  3. Server băm token bằng SHA-256, tìm kiếm bản ghi trong `refresh_tokens`.
  4. Kiểm tra tính hợp lệ: nếu đã bị thu hồi hoặc hết hạn, trả về `401`.
  5. Thu hồi token cũ (`revoked_at = now()`), sinh cặp Access/Refresh token mới và lưu vào DB.
  6. Trả về cặp token mới cho Client tiếp tục phiên làm việc.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Dữ liệu trả về**: `{ accessToken, refreshToken, expiresIn, user }`.
  - **Database**: Token cũ có `revoked_at = now()`, bản ghi token mới được tạo.

---

### Chức năng 1.4: Đăng xuất hệ thống (Logout & Token Revocation)

- **Vai trò đáp ứng**: Người dùng đã đăng nhập (`USER` / `ADMIN`).
- **Các điều kiện ràng buộc**:
  - Yêu cầu gửi kèm `refreshToken` cần hủy.
- **Chi tiết chức năng**:
  - Chấm dứt phiên làm việc của người dùng trên thiết bị hiện tại bằng cách thu hồi Refresh Token tương ứng trong CSDL.
- **Chi tiết từng bước**:
  1. Người dùng nhấn nút "Đăng xuất" trên giao diện Web hoặc Admin.
  2. Client gửi `POST /api/v1/auth/logout` kèm `refreshToken`.
  3. Server tìm bản ghi token trong CSDL và cập nhật `revoked_at = now()`.
  4. Client xóa toàn bộ token lưu trữ trong bộ nhớ và chuyển hướng về màn hình đăng nhập.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Dữ liệu trả về**: `{"success": true, "message": "Đăng xuất thành công"}`.
  - **Database**: Token tương ứng bị thu hồi vĩnh viễn.

---

### Chức năng 1.5: Tra cứu thông tin cá nhân & Dịch vụ sở hữu (Get Profile / Me)

- **Vai trò đáp ứng**: Người dùng đã đăng nhập (`USER` / `ADMIN`).
- **Các điều kiện ràng buộc**:
  - Header: `Authorization: Bearer <accessToken>`.
- **Chi tiết chức năng**:
  - Cung cấp thông tin đầy đủ về hồ sơ cá nhân của người dùng hiện tại.
  - Đồng thời truy vấn danh sách cơ sở dịch vụ mà người dùng sở hữu trong bảng `services` (thông qua liên kết `services.provider_id = users.id`), bao gồm tên, địa chỉ, trạng thái phê duyệt (`approval_status`), lý do đình chỉ (`suspension_reason`), thời hạn đình chỉ (`suspended_until`).
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Dữ liệu trả về**: `{ id, email, fullName, phone, role, status, services: [...], activeService: {...} }`.

---

# PHẦN 2. PHÂN HỆ KHÁM PHÁ VÀ BẢN ĐỒ DỊCH VỤ (DISCOVERY & GEOLOCATION - WEB CLIENT)

---

### Chức năng 2.1: Định vị GPS thời gian thực & Bộ lọc chống rung lắc (Realtime GPS & Signal Stabilizer)

- **Vai trò đáp ứng**: Mọi người dùng (Khách vãng lai, Người dùng).
- **Các điều kiện ràng buộc**:
  - Trình duyệt và thiết bị hỗ trợ Geolocation API và người dùng cấp quyền truy cập vị trí.
- **Chi tiết chức năng**:
  - Định vị tọa độ kinh độ/vĩ độ của người dùng liên tục trên bản đồ GoongJS/MapLibre.
  - Tích hợp bộ lọc chuyên sâu `GpsSignalStabilizer` độc quyền:
    - Loại bỏ nhiễu sai số lớn (bỏ qua các xung GPS có sai số `accuracy > 140m`).
    - Vùng đệm đứng yên (Deadband ~ 8m): Khi người dùng đứng yên, tọa độ marker không bị giật rung lắc.
    - Làm mịn tọa độ theo giải thuật trung bình trượt mũ (EMA) khi di chuyển thực tế.
  - Hiển thị chấm vị trí người dùng kèm hiệu ứng sóng radar và vòng bán kính quét động.
- **Chi tiết từng bước**:
  1. Người dùng truy cập trang chủ `/`.
  2. Trình duyệt yêu cầu cấp quyền vị trí GPS.
  3. Ứng dụng lắng nghe qua `navigator.geolocation.watchPosition`.
  4. Dữ liệu thô đi qua bộ lọc `GpsSignalStabilizer`, làm mịn tọa độ.
  5. Cập nhật vị trí ghim của người dùng trên bản đồ, camera tự động di chuyển nhẹ nhàng (`flyTo`) về vị trí hiện tại.
- **Các kết quả mong đợi**:
  - Vị trí hiển thị mượt mà, chính xác, không bị giật hình khi đứng yên.

---

### Chức năng 2.2: Quét dịch vụ lân cận theo bán kính không gian (Spatial Search Nearby)

- **Vai trò đáp ứng**: Mọi người dùng.
- **Các điều kiện ràng buộc**:
  - Tọa độ tâm: `lat` (vĩ độ), `lng` (kinh độ) hợp lệ.
  - Bán kính quét: `radius` (mặc định từ 0.5km đến 10km).
  - Chỉ quét và hiển thị các cơ sở dịch vụ có `approval_status = 'APPROVED'` và không bị xóa (`deleted_at IS NULL`).
- **Chi tiết chức năng**:
  - Tận dụng sức mạnh của PostGIS với chỉ mục không gian GIST:
    - Hàm `ST_DWithin(location, ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography, radius * 1000)` để lọc cực nhanh các điểm nằm trong hình tròn bán kính.
    - Hàm `ST_Distance(location, ...)` để tính toán chính xác khoảng cách đường chim bay từ người dùng đến từng cơ sở.
  - Trả về danh sách cơ sở kèm trạng thái vận hành hiện tại (`AVAILABLE`, `BUSY`, `PAUSED`, `OFFLINE`).
- **Chi tiết từng bước**:
  1. Khi bản đồ di chuyển hoặc người dùng thay đổi vị trí/bán kính quét, Client kích hoạt truy vấn `GET /api/v1/services/nearby?lat=...&lng=...&radius=...`.
  2. Server thực thi truy vấn không gian trên PostgreSQL.
  3. Kết quả được render thành các ghim đánh dấu (Markers) trên bản đồ GoongJS.
  4. Màu sắc ghim biểu thị trạng thái vận hành: Xanh lá (`AVAILABLE`), Vàng cam (`BUSY`), Xám/Đỏ (`OFFLINE`/`PAUSED`).
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Dữ liệu trả về**: Danh sách dịch vụ lân cận sắp xếp theo khoảng cách từ gần đến xa, kèm thông tin tọa độ, khoảng cách (km), danh mục, trạng thái mở cửa.

---

### Chức năng 2.3: Lọc dịch vụ theo danh mục & Tìm kiếm từ khóa

- **Vai trò đáp ứng**: Mọi người dùng.
- **Các điều kiện ràng buộc**:
  - `category`: Slug danh mục hợp lệ (ví dụ: `am-thuc`, `mua-sam`, `sua-chua`, `van-chuyen`, ...) hoặc `all`.
  - `keyword`: Chuỗi tìm kiếm tên hoặc địa chỉ cơ sở.
- **Chi tiết chức năng**:
  - Thanh danh mục nổi bật phía trên bản đồ cho phép người dùng lọc nhanh các cơ sở thuộc nhóm quan tâm.
  - Ô tìm kiếm hỗ trợ tra cứu tên quán, mặt hàng hoặc địa chỉ cụ thể.
- **Các kết quả mong đợi**:
  - Bản đồ và danh sách kết quả (Drawer) cập nhật tức thì theo bộ lọc được chọn.

---

### Chức năng 2.4: Xem thông tin tóm tắt & Bottom Sheet chi tiết dịch vụ

- **Vai trò đáp ứng**: Mọi người dùng.
- **Các điều kiện ràng buộc**:
  - Dịch vụ đang hiển thị trên bản đồ.
- **Chi tiết chức năng**:
  - Nhấp vào một ghim (Marker) trên bản đồ: Hiển thị Popover tóm tắt thông tin (ảnh đại diện, tên cơ sở, khoảng cách, trạng thái mở cửa, đánh giá sao).
  - Nhấp "Xem chi tiết": Mở bảng trượt (Bottom Sheet / Drawer) hiển thị toàn bộ hồ sơ cơ sở (số điện thoại, website, địa chỉ chi tiết, danh sách tính năng được hỗ trợ như đặt món, gọi xe, đặt lịch hẹn, giao hàng).
- **Các kết quả mong đợi**:
  - Giao diện phản hồi mượt mà, hỗ trợ đóng/mở linh hoạt trên cả máy tính và điện thoại.

---

### Chức năng 2.5: Đổi chế độ bản đồ & Giao diện sáng/tối (Map Controls & Dual Theme)

- **Vai trò đáp ứng**: Mọi người dùng.
- **Chi tiết chức năng**:
  - Bộ điều khiển MapRightControls cho phép:
    - Bật/tắt chế độ bản đồ vệ tinh (Satellite Mode) và bản đồ đường phố (Street Mode).
    - Phóng to, thu nhỏ, xoay la bàn về hướng Bắc.
    - Nút định vị nhanh: Đưa tâm bản đồ quay về vị trí GPS người dùng.
    - Chuyển đổi giao diện Sáng / Tối (Light / Dark Theme) đồng bộ với giao diện bản đồ ban đêm.

---

# PHẦN 3. PHÂN HỆ ĐĂNG KÝ VÀ QUẢN LÝ DỊCH VỤ (SERVICE REGISTRATION & OWNERSHIP)

---

### Chức năng 3.1: Đăng ký hồ sơ dịch vụ mới (Wizard 4 bước)

- **Vai trò đáp ứng**: Mọi người dùng đã đăng nhập (`USER`).
- **Các điều kiện ràng buộc**:
  - Người dùng phải đăng nhập hợp lệ (`JwtAuthGuard`).
  - **Bước 1 (Thông tin cơ bản)**: Tên dịch vụ (3-150 ký tự), Mô tả (tối thiểu 10 ký tự), Số điện thoại liên hệ (10 chữ số).
  - **Bước 2 (Phân loại & Module)**: Chọn Danh mục cha, Danh mục con và kích hoạt ít nhất 1 trong 4 module tiện ích (`order_food`, `booking_service`, `ride_hailing`, `delivery`).
  - **Bước 3 (Vị trí)**: Chọn loại hình `FIXED` (Cố định) hoặc `MOBILE` (Di động). Nếu là `FIXED`, bắt buộc chọn điểm ghim tọa độ chính xác trên bản đồ GoongJS và nhập địa chỉ cụ thể.
  - **Bước 4 (Hình ảnh thương hiệu)**: Ảnh đại diện/logo cơ sở.
- **Chi tiết chức năng**:
  - Giúp bất kỳ người dùng nào của LOCA cũng có thể đưa cơ sở kinh doanh, xe bán hàng rong hoặc dịch vụ của mình lên bản đồ.
  - Hồ sơ sau khi đăng ký được đưa vào trạng thái chờ duyệt: `approval_status = 'PENDING'`, `operating_status = 'OFFLINE'`.
- **Chi tiết từng bước**:
  1. Người dùng nhấn nút "Đăng ký dịch vụ" trên Profile hoặc Menu điều hướng (`/services/register`).
  2. Thực hiện tuần tự qua 4 bước của Wizard:
     - Bước 1: Điền tên quán, mô tả, số điện thoại, website (nếu có).
     - Bước 2: Chọn danh mục ngành nghề và cấu hình module tính năng.
     - Bước 3: Ghim vị trí tọa độ cơ sở trên bản đồ tương tác hoặc chọn loại hình lưu động.
     - Bước 4: Tải ảnh bìa, avatar thương hiệu và kiểm tra lại thông tin tổng thể.
  3. Nhấn "Gửi hồ sơ đăng ký". Client gửi `POST /api/v1/services`.
  4. Server tạo bản ghi trong bảng `services` với `provider_id = user.id`.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `201 Created`.
  - **Dữ liệu trả về**: Thông tin dịch vụ vừa tạo với trạng thái `PENDING`.
  - **Database**: Bổ sung bản ghi mới trong bảng `services`. Tọa độ được lưu dưới dạng `geometry(Point, 4326)`.

---

### Chức năng 3.2: Quản lý danh sách dịch vụ sở hữu (My Services)

- **Vai trò đáp ứng**: Chủ cơ sở dịch vụ (`USER` sở hữu dịch vụ).
- **Chi tiết chức năng**:
  - Hiển thị trên trang cá nhân (`/profile`) danh sách toàn bộ các dịch vụ mà tài khoản đang sở hữu.
  - Phân tách rõ ràng giữa:
    - Cơ sở đang hoạt động (`APPROVED`).
    - Cơ sở đang chờ duyệt (`PENDING`), bị từ chối (`REJECTED`) hoặc bị đình chỉ (`SUSPENDED`).
  - Cho phép xem nhanh thông tin tóm tắt và đường dẫn quản lý.

---

### Chức năng 3.3: Chuyển đổi trạng thái vận hành & Tạm dừng có thời hạn (Operating Status)

- **Vai trò đáp ứng**: Chủ cơ sở dịch vụ (`service.provider_id === user.id`) hoặc `ADMIN`.
- **Các điều kiện ràng buộc**:
  - Cơ sở phải đang ở trạng thái đã duyệt (`approval_status = 'APPROVED'`). Nếu đang `PENDING`, `REJECTED` hoặc `SUSPENDED` thì không được phép mở bán.
  - `status`: Một trong các giá trị ENUM: `AVAILABLE`, `BUSY`, `PAUSED`, `OFFLINE`.
  - Nếu chọn `PAUSED`: Cho phép cung cấp thêm `pausedUntil` (thời điểm mở lại, định dạng ISO 8601).
- **Chi tiết chức năng**:
  - Cho phép chủ cơ sở bật/tắt trạng thái mở cửa tức thì để khách hàng trên bản đồ biết quán có đang phục vụ hay không.
  - Khi chủ quán bận hoặc đi nghỉ lễ, có thể chọn `PAUSED` kèm hẹn giờ tự động mở lại.
- **Chi tiết từng bước**:
  1. Chủ cơ sở vào phần quản lý trạng thái dịch vụ.
  2. Chọn trạng thái mới (ví dụ: `BUSY` hoặc `PAUSED` kèm thời hạn).
  3. Client gửi request `PATCH /api/v1/services/:id/status` kèm `{ status, pausedUntil }`.
  4. Server xác thực quyền sở hữu cơ sở và cập nhật vào CSDL.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Database**: Cập nhật `services.operating_status` và `services.paused_until`. Trên bản đồ, màu sắc ghim của quán thay đổi tức thì.

---

### Chức năng 3.4: Đề xuất chỉnh sửa thông tin dịch vụ (2-phase Revision Workflow)

- **Vai trò đáp ứng**: Chủ cơ sở dịch vụ (`service.provider_id === user.id`).
- **Các điều kiện ràng buộc**:
  - Yêu cầu xác thực quyền sở hữu.
- **Chi tiết chức năng**:
  - Để đảm bảo tính trung thực và ngăn chặn gian lận vị trí, quy trình chỉnh sửa thông tin được chia làm 2 nhánh:
    - **Nhánh 1 (Cơ sở chưa duyệt - PENDING / REJECTED)**: Cho phép cập nhật trực tiếp vào bảng `services`.
    - **Nhánh 2 (Cơ sở đã duyệt - APPROVED)**: Nếu chủ cơ sở thay đổi các thông tin nhạy cảm (Tên cơ sở, Tọa độ bản đồ, Địa chỉ, Loại hình vị trí), hệ thống **không ghi đè trực tiếp** vào cơ sở đang chạy mà tạo một bản đề xuất thay đổi trong bảng `service_revisions` với trạng thái `PENDING`. Dịch vụ cũ vẫn tiếp tục phục vụ trên bản đồ cho đến khi Quản trị viên duyệt bản cập nhật mới.
- **Chi tiết từng bước**:
  1. Chủ cơ sở gửi thông tin chỉnh sửa qua `PATCH /api/v1/services/:id`.
  2. Server kiểm tra trạng thái hiện tại của cơ sở:
     - Nếu đang `APPROVED`: Tạo bản ghi mới trong bảng `service_revisions` với snapshot dữ liệu mới và trả về `{ directUpdate: false, message: "Đã tạo đề xuất chỉnh sửa chờ Admin duyệt" }`.
     - Nếu chưa `APPROVED`: Cập nhật trực tiếp vào `services` và trả về `{ directUpdate: true }`.
- **Các kết quả mong đợi**:
  - Đảm bảo tính ổn định và an toàn thông tin dịch vụ trên bản đồ công cộng.

---

### Chức năng 3.5: Tiếp nhận cảnh báo vi phạm & Đình chỉ dịch vụ (`SUSPENDED`)

- **Vai trò đáp ứng**: Chủ cơ sở dịch vụ.
- **Chi tiết chức năng**:
  - Khi cơ sở vi phạm chính sách và bị Quản trị viên xử lý kỷ luật chuyển sang `approval_status = 'SUSPENDED'`:
    - Dịch vụ lập tức bị gỡ khỏi kết quả tìm kiếm trên bản đồ công cộng.
    - Trên trang cá nhân (`ProfilePage.vue`), thẻ dịch vụ hiển thị viền đỏ nổi bật, huy hiệu `SUSPENDED` kèm:
      - Lý do đình chỉ chi tiết (`suspension_reason`).
      - Thời hạn đình chỉ (`suspended_until`), hiển thị rõ số ngày còn lại hoặc thông báo "Đình chỉ vô thời hạn".
- **Các kết quả mong đợi**:
  - Chủ cơ sở nắm rõ nguyên nhân bị xử lý và thời hạn khắc phục.

---

# PHẦN 4. PHÂN HỆ QUẢN TRỊ VÀ GIÁM SÁT HỆ THỐNG (ADMIN DASHBOARD)

---

### Chức năng 4.1: Dashboard thống kê KPI & Phân tích tổng quan

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Các điều kiện ràng buộc**:
  - Token hợp lệ và người dùng mang vai trò `role = 'ADMIN'`.
- **Chi tiết chức năng**:
  - Cung cấp bức tranh toàn cảnh về tình trạng vận hành hệ sinh thái LOCA:
    - Tổng số người dùng, phân loại theo vai trò (`USER`, `ADMIN`).
    - Số lượng cơ sở dịch vụ phân loại theo trạng thái kiểm duyệt: Đang chờ duyệt (`PENDING`), Đã duyệt (`APPROVED`), Bị từ chối (`REJECTED`), Bị đình chỉ (`SUSPENDED`).
    - Số lượng dịch vụ đang mở cửa hoạt động thực tế (`AVAILABLE`).
- **Các kết quả mong đợi**:
  - Dữ liệu trực quan hóa bằng biểu đồ số liệu thời gian thực, cập nhật chính xác từ CSDL.

---

### Chức năng 4.2: Bản đồ giám sát dịch vụ toàn hệ thống (Admin Map Monitor)

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Chi tiết chức năng**:
  - Bản đồ địa không gian tích hợp GoongJS hiển thị toàn bộ vị trí cơ sở dịch vụ trên cả nước.
  - Cho phép Admin lọc theo trạng thái duyệt (`PENDING`, `APPROVED`, `SUSPENDED`), nhấp vào từng ghim để xem nhanh thông tin cơ sở, chủ sở hữu và chuyển nhanh sang trang kiểm duyệt.

---

### Chức năng 4.3: Quản lý danh sách & Phê duyệt cơ sở dịch vụ mới (Approve Service)

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Các điều kiện ràng buộc**:
  - Dịch vụ phải đang ở trạng thái `approval_status = 'PENDING'`.
- **Chi tiết chức năng**:
  - Admin tra cứu danh sách cơ sở chờ duyệt, xem xét tài liệu, ảnh chụp thực tế, loại hình kinh doanh, địa chỉ và tọa độ ghim trên bản đồ.
  - Phê duyệt cơ sở: Chuyển trạng thái `approval_status = 'APPROVED'`, xóa lý do từ chối (nếu có).
  - Tự động ghi nhận nhật ký quản trị viên vào bảng `admin_audit_logs`.
- **Chi tiết từng bước**:
  1. Admin mở trang chi tiết dịch vụ (`/services/:id`).
  2. Xem xét các thông tin và nhấn "Duyệt hồ sơ".
  3. Hộp thoại xác nhận (ConfirmDialog) hiển thị yêu cầu xác thực hành động.
  4. Admin xác nhận, Client gửi `POST /api/v1/admin/services/:id/approve`.
  5. Server cập nhật `approval_status = 'APPROVED'`, lưu vết audit log.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Database**: `services.approval_status = 'APPROVED'`. Cơ sở bắt đầu hiển thị trên bản đồ tìm kiếm người dùng.

---

### Chức năng 4.4: Từ chối hồ sơ dịch vụ kèm lý do (Reject Service)

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Các điều kiện ràng buộc**:
  - `rejectionReason`: Bắt buộc, chuỗi văn bản nêu rõ lý do không đạt chuẩn (ví dụ: thông tin không chính xác, thiếu giấy tờ, vi phạm thuần phong mỹ tục...).
- **Chi tiết chức năng**:
  - Chuyển trạng thái dịch vụ sang `approval_status = 'REJECTED'`, lưu lý do vào trường `rejection_reason`.
  - Chủ cơ sở có thể đọc lý do này để bổ sung thông tin và nộp lại hồ sơ.
- **Chi tiết từng bước**:
  1. Admin nhấn "Từ chối" trên trang chi tiết dịch vụ.
  2. Modal hiển thị ô nhập lý do từ chối bắt buộc.
  3. Nhập lý do và xác nhận. Client gửi `POST /api/v1/admin/services/:id/reject` kèm `{ reason }`.
  4. Server lưu thông tin và trả về trạng thái cập nhật.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Database**: `services.approval_status = 'REJECTED'`, `services.rejection_reason = '...'`.

---

### Chức năng 4.5: Xử lý vi phạm & Đình chỉ dịch vụ có thời hạn (Suspend Service)

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Các điều kiện ràng buộc**:
  - Dịch vụ đang ở trạng thái `approval_status = 'APPROVED'`.
  - `reason`: Bắt buộc, ghi rõ hành vi vi phạm chính sách của cơ sở.
  - `suspendedUntil`: Tùy chọn thời hạn (3 ngày, 7 ngày, 14 ngày, 30 ngày, tùy chọn thời điểm cụ thể hoặc để trống nếu vô thời hạn).
- **Chi tiết chức năng**:
  - Tước quyền hoạt động tạm thời hoặc vô thời hạn của cơ sở kinh doanh có dấu hiệu vi phạm (lừa đảo, phản ánh tiêu cực, vi phạm pháp luật).
  - Tự động chuyển `operating_status` về `OFFLINE` và ngắt hiển thị trên bản đồ công khai.
- **Chi tiết từng bước**:
  1. Trên trang chi tiết dịch vụ (`ServiceDetailPage.vue`), Admin nhấn nút "Đình chỉ dịch vụ".
  2. Modal đình chỉ xuất hiện:
     - Chọn thời hạn định sẵn (3 ngày, 7 ngày, 14 ngày, 30 ngày) hoặc nhập thời hạn tùy chỉnh.
     - Nhập chi tiết lý do đình chỉ.
  3. Admin nhấn "Xác nhận đình chỉ". Client gửi `POST /api/v1/admin/services/:id/suspend`.
  4. Server cập nhật `approval_status = 'SUSPENDED'`, ghi nhận `suspension_reason`, `suspended_until`, `suspended_at = now()`, `suspended_by = admin.id`.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **UI Admin**: Banner màu đỏ cảnh báo vi phạm hiển thị nổi bật trên đầu trang chi tiết dịch vụ kèm đầy đủ thông tin đình chỉ.

---

### Chức năng 4.6: Hủy đình chỉ & Khôi phục hoạt động dịch vụ (Unsuspend Service)

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Các điều kiện ràng buộc**:
  - Dịch vụ phải đang ở trạng thái `approval_status = 'SUSPENDED'`.
- **Chi tiết chức năng**:
  - Cho phép Admin mở lại quyền hoạt động cho cơ sở sau khi chủ quán đã hoàn thành thời hạn đình chỉ hoặc đã khắc phục vi phạm.
  - Xóa bỏ `suspension_reason`, đặt lại `suspended_until = null`, `suspended_at = null`, `suspended_by = null`, chuyển trạng thái về `approval_status = 'APPROVED'`.
- **Chi tiết từng bước**:
  1. Admin mở cơ sở đang bị đình chỉ, nhấn nút "Hủy đình chỉ / Mở lại".
  2. Xác nhận trong ConfirmDialog.
  3. Client gửi `POST /api/v1/admin/services/:id/unsuspend`.
  4. Server phục hồi dịch vụ về trạng thái `APPROVED`.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Database**: `services.approval_status = 'APPROVED'`, các trường đình chỉ được dọn sạch.

---

### Chức năng 4.7: Kiểm duyệt bản đề xuất chỉnh sửa thông tin (Service Revisions)

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Các điều kiện ràng buộc**:
  - Bản đề xuất có trạng thái `revision_status = 'PENDING'`.
- **Chi tiết chức năng**:
  - Admin so sánh đối chiếu giữa thông tin cũ đang chạy và thông tin mới được đề xuất (Diff Viewer: Tên mới, Tọa độ mới, Địa chỉ mới).
  - Nếu chấp thuận (`Approve Revision`): Server tự động sao chép toàn bộ thông tin mới từ bảng `service_revisions` sang bảng chính `services`, giữ nguyên `approval_status = 'APPROVED'`, cập nhật bản ghi revision thành `APPROVED`.
  - Nếu từ chối (`Reject Revision`): Cập nhật bản ghi revision thành `REJECTED` kèm lý do từ chối. Bản ghi chính `services` không bị thay đổi.
- **Các kết quả mong đợi**:
  - Dữ liệu dịch vụ được cập nhật chính xác và an toàn tuyệt đối.

---

### Chức năng 4.8: Quản trị tài khoản người dùng: Khóa và Mở khóa tài khoản (Lock / Unlock User)

- **Vai trò đáp ứng**: Quản trị viên (`ADMIN`).
- **Các điều kiện ràng buộc**:
  - Không được phép tự khóa tài khoản của chính mình (`user.id !== admin.id`).
  - Không được phép khóa tài khoản của Quản trị viên khác (`user.role !== 'ADMIN'`).
- **Chi tiết chức năng**:
  - Danh sách người dùng (`UsersPage.vue`) hỗ trợ tìm kiếm theo Họ tên, Email, Số điện thoại và lọc theo vai trò (`USER`, `ADMIN`), trạng thái (`ACTIVE`, `LOCKED`).
  - Trang chi tiết người dùng (`UserDetailPage.vue`):
    - **Khóa tài khoản**: Chuyển `user_status` sang `LOCKED`. Thu hồi toàn bộ Refresh Token đang hoạt động của người dùng, khiến họ bị đăng xuất ngay lập tức khỏi mọi thiết bị.
    - **Mở khóa tài khoản**: Chuyển `user_status` trở lại `ACTIVE`, đặt lại `failed_login_count = 0` và xóa `locked_until`.
- **Chi tiết từng bước**:
  1. Admin mở trang chi tiết người dùng.
  2. Nhấn "Khóa tài khoản" hoặc "Mở khóa tài khoản".
  3. Xác nhận qua ConfirmDialog.
  4. Client gửi `PATCH /api/v1/admin/users/:id/lock` hoặc `PATCH /api/v1/admin/users/:id/unlock`.
  5. Server cập nhật trạng thái trong CSDL.
- **Các kết quả mong đợi**:
  - **HTTP Status**: `200 OK`.
  - **Database**: Cập nhật trường `users.status`. Người dùng bị khóa không thể đăng nhập vào hệ thống.

---

### Chức năng 4.9: Ghi vết kiểm toán hành động quản trị viên (Admin Audit Log)

- **Vai trò đáp ứng**: Hệ thống tự động ghi nhận khi `ADMIN` thực hiện hành động.
- **Chi tiết chức năng**:
  - Bảng `admin_audit_logs` tự động lưu lại toàn bộ các hành động có tác động dữ liệu của Admin:
    - ID quản trị viên thực hiện (`admin_id`).
    - Hành động (`action`: ví dụ `approve_service`, `reject_service`, `suspend_service`, `unsuspend_service`, `lock_user`, `unlock_user`).
    - Loại thực thể và ID đối tượng bị tác động (`target_type`, `target_id`).
    - Dữ liệu chi tiết (`details`: lưu dạng JSONB lý do từ chối/đình chỉ, snapshot trạng thái cũ và mới).
    - Địa chỉ IP và thời điểm thực hiện (`created_at`).
- **Các kết quả mong đợi**:
  - Đảm bảo tính minh bạch, phục vụ tra cứu và kiểm toán bảo mật khi có sự cố.

---

## BẢNG MA TRẬN PHÂN QUYỀN CHỨC NĂNG (RBAC & RESOURCE MATRIX)

| Mã CN | Tên chức năng | Guest | USER (Khách) | USER (Chủ dịch vụ) | ADMIN | Ràng buộc chính |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **CN 1.1** | Đăng ký tài khoản | Có | - | - | - | Email/Phone duy nhất |
| **CN 1.2** | Đăng nhập & Brute-force | Có | Có | Có | Có | Sai 5 lần khóa 15p |
| **CN 1.3** | Refresh Token Rotation | - | Có | Có | Có | Token xoay vòng 1 lần |
| **CN 1.4** | Đăng xuất | - | Có | Có | Có | Thu hồi Refresh Token |
| **CN 1.5** | Tra cứu hồ sơ & Dịch vụ | - | Có | Có | Có | Bearer Token hợp lệ |
| **CN 2.1** | Định vị GPS thời gian thực | Có | Có | Có | Có | Cấp quyền Geolocation |
| **CN 2.2** | Quét dịch vụ lân cận | Có | Có | Có | Có | Dịch vụ đã APPROVED |
| **CN 2.3** | Lọc danh mục / Từ khóa | Có | Có | Có | Có | Theo slug danh mục |
| **CN 2.4** | Xem chi tiết dịch vụ | Có | Có | Có | Có | Popover / Bottom Sheet |
| **CN 2.5** | Điều khiển bản đồ & Theme | Có | Có | Có | Có | Street / Satellite, Dark/Light |
| **CN 3.1** | Đăng ký cơ sở dịch vụ mới | - | Có | Có | - | Wizard 4 bước, PENDING |
| **CN 3.2** | Quản lý dịch vụ cá nhân | - | - | Có | - | services.provider_id = user.id |
| **CN 3.3** | Bật/tắt trạng thái mở cửa | - | - | Có | Có | Có thể hẹn giờ paused_until |
| **CN 3.4** | Đề xuất chỉnh sửa hồ sơ | - | - | Có | - | 2-phase revision workflow |
| **CN 3.5** | Xem cảnh báo đình chỉ | - | - | Có | - | Hiển thị lý do & thời hạn |
| **CN 4.1** | Dashboard thống kê KPI | - | - | - | Có | Số liệu thực từ CSDL |
| **CN 4.2** | Bản đồ giám sát toàn quốc | - | - | - | Có | Xem toàn bộ dịch vụ |
| **CN 4.3** | Duyệt dịch vụ mới | - | - | - | Có | Chuyển sang APPROVED |
| **CN 4.4** | Từ chối dịch vụ kèm lý do | - | - | - | Có | Bắt buộc nhập lý do |
| **CN 4.5** | Đình chỉ dịch vụ vi phạm | - | - | - | Có | Kèm lý do và thời hạn |
| **CN 4.6** | Hủy đình chỉ dịch vụ | - | - | - | Có | Khôi phục APPROVED |
| **CN 4.7** | Duyệt bản sửa đổi (Revision)| - | - | - | Có | Diff viewer & merge |
| **CN 4.8** | Khóa / Mở khóa người dùng | - | - | - | Có | Không được tự khóa mình |
| **CN 4.9** | Ghi vết kiểm toán tự động | - | - | - | Hệ thống | Bảng admin_audit_logs |
