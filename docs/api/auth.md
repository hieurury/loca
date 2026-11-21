# Tài liệu kỹ thuật chi tiết: Auth API Domain (Xác thực & Quản lý tài khoản)

Tài liệu này cung cấp chi tiết toàn diện về các điểm cuối (endpoints) thuộc phân hệ **Xác thực & Người dùng (Auth Domain)** của nền tảng LOCA. Phân hệ được thiết kế theo kiến trúc 3 tầng bảo mật phân tách (`users` - `user_security` - `user_profiles`), tích hợp cơ chế xác thực kép **JWT Access Token + Database Refresh Token Rotation**, phòng chống Brute Force tự động và chuẩn hóa RESTful.

---

## 1. Thông tin tổng quan & Cấu hình môi trường

- **Base URL**: `http://localhost:3000` (hoặc `http://<domain-backend>`)
- **Swagger OpenAPI Docs**: `http://localhost:3000/docs` (JSON Schema: `http://localhost:3000/docs-json`)
- **Content-Type**: `application/json` (cho toàn bộ các request gửi payload)
- **Chuẩn xác thực**: Bearer Token (`Authorization: Bearer <JWT_ACCESS_TOKEN>`)
- **Thời hạn Token**:
  - `Access Token`: 15 phút (chứa `sub` (userId), `email`, `role`).
  - `Refresh Token`: 7 ngày (lưu trữ trong bảng `refresh_tokens`, xoay vòng phiên mỗi khi refresh).
- **Quy tắc bảo vệ Brute Force**: Nhập sai mật khẩu liên tiếp 5 lần sẽ tự động khóa tài khoản tạm thời 15 phút.

---

## 2. Bảng tổng hợp danh sách API Auth

| STT | Phương thức | Địa chỉ Endpoint | Mục đích / Nghiệp vụ | Yêu cầu xác thực |
| :---: | :---: | :--- | :--- | :---: |
| 01 | `POST` | `/auth/register` | Đăng ký tài khoản người dùng mới | Public |
| 02 | `POST` | `/auth/login` | Đăng nhập tài khoản bằng email và mật khẩu | Public |
| 03 | `POST` | `/auth/refresh` | Cấp mới Access Token bằng Refresh Token (Token Rotation) | Public |
| 04 | `POST` | `/auth/logout` | Đăng xuất và thu hồi Refresh Token trong CSDL | Public |
| 05 | `GET` | `/auth/me` | Lấy thông tin tài khoản hiện tại kèm dịch vụ sở hữu | Bearer Token |
| 06 | `PATCH` | `/auth/profile` | Cập nhật thông tin hồ sơ hiển thị cá nhân | Bearer Token |
| 07 | `POST` | `/auth/change-password` | Đổi mật khẩu tài khoản người dùng | Bearer Token |
| 08 | `POST` | `/auth/verify-email` | Xác thực kích hoạt email bằng mã số OTP | Public |
| 09 | `POST` | `/auth/forgot-password` | Yêu cầu gửi mã khôi phục mật khẩu qua email | Public |
| 10 | `POST` | `/auth/reset-password` | Xác nhận mã OTP và đặt lại mật khẩu mới | Public |
| 11 | `POST` | `/auth/resend-verification` | Gửi lại mã xác thực email cho tài khoản đang chờ | Public |

---

## 3. Chi tiết kỹ thuật từng API

### 3.1. API Đăng ký tài khoản (`POST /auth/register`)

- **Địa chỉ API**: `/auth/register`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: Không (Public)
- **Công dụng**:
  - Tiếp nhận thông tin người dùng mới, kiểm tra trùng lặp email.
  - Băm mật khẩu bằng thuật toán Bcrypt (Salt rounds = 10).
  - Khởi tạo đồng thời 3 bản ghi:
    1. Bảng `users`: Thông tin tài khoản cốt lõi (`id`, `email`, `role = USER`, `status`).
    2. Bảng `user_security`: Băm mật khẩu, bộ đếm lỗi đăng nhập.
    3. Bảng `user_profiles`: Họ tên, số điện thoại, avatar mặc định.
  - Tùy theo cấu hình `REQUIRE_EMAIL_VERIFICATION` (trong `.env`), tài khoản sẽ ở trạng thái `ACTIVE` ngay hoặc `PENDING_VERIFICATION` (sinh OTP 6 số).
  - Nếu gửi mail thất bại sau khi tài khoản đã tạo, vẫn trả 201, user.status=PENDING_VERIFICATION và message hướng dẫn gửi lại mã. Thiếu cấu hình SMTP bắt buộc trả 503 trước khi tạo tài khoản. Xem [luồng email](email.md).

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `email` | `string` | **Có** | Email hợp lệ, duy nhất toàn hệ thống | Địa chỉ email định danh người dùng |
| `password` | `string` | **Có** | Tối thiểu 6 ký tự | Mật khẩu truy cập tài khoản |
| `fullName` | `string` | **Có** | Tối thiểu 2 ký tự | Họ và tên hiển thị của người dùng |
| `phone` | `string` | Không | 10 chữ số (`^[0-9]{10}$`) | Số điện thoại liên hệ cá nhân |

#### Mẫu JSON gọi API (Request)

```json
{
  "email": "user@loca.vn",
  "password": "Loca@2026",
  "fullName": "Nguyễn Văn An",
  "phone": "0901234567"
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 201 Created)

```json
{
  "user": {
    "id": "11111111-1111-4111-8111-111111111111",
    "email": "user@loca.vn",
    "role": "USER",
    "status": "ACTIVE",
    "emailVerifiedAt": "2026-10-06T08:00:00.000Z",
    "createdAt": "2026-10-06T08:00:00.000Z",
    "updatedAt": "2026-10-06T08:00:00.000Z",
    "profile": {
      "userId": "11111111-1111-4111-8111-111111111111",
      "fullName": "Nguyễn Văn An",
      "avatarUrl": null,
      "backgroundUrl": null,
      "gender": null,
      "phone": "0901234567",
      "updatedAt": "2026-10-06T08:00:00.000Z"
    },
    "fullName": "Nguyễn Văn An",
    "avatarUrl": null,
    "backgroundUrl": null,
    "gender": null,
    "phone": "0901234567"
  }
}
```

#### Mẫu JSON phản hồi lỗi thường gặp

- **HTTP 409 Conflict** (Email đã tồn tại):
```json
{
  "statusCode": 409,
  "message": "Email này đã được sử dụng",
  "error": "Conflict"
}
```
- **HTTP 400 Bad Request** (Dữ liệu không đúng quy cách):
```json
{
  "statusCode": 400,
  "message": [
    "Email không hợp lệ",
    "Mật khẩu phải có tối thiểu 6 ký tự",
    "Số điện thoại phải gồm đúng 10 chữ số"
  ],
  "error": "Bad Request"
}
```

---

### 3.2. API Đăng nhập tài khoản (`POST /auth/login`)

- **Địa chỉ API**: `/auth/login`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: Không (Public)
- **Công dụng**:
  - Xác thực người dùng bằng `email` và `password`. Hệ thống chỉ chấp nhận đăng nhập bằng email.
  - Kiểm tra trạng thái khóa tài khoản (`status = LOCKED`, `locked_until`). Nếu hết hạn khóa 15 phút, hệ thống tự động mở khóa.
  - So khớp mật khẩu với Bcrypt:
    - Nếu sai: Tăng `failed_login_count`. Đạt 5 lần sai liên tiếp thì khóa 15 phút.
    - Nếu đúng: Reset `failed_login_count = 0`, ghi nhận `last_login_at`.
  - Sinh cặp **Access Token (15 phút)** và **Refresh Token (7 ngày)**, lưu bản ghi Refresh Token vào bảng `refresh_tokens`.

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `email` | `string` | **Có** | Email hợp lệ | Địa chỉ email đăng nhập của người dùng |
| `password` | `string` | **Có** | Chuỗi ký tự | Mật khẩu tài khoản |
| `deviceInfo` | `string` | Không | Chuỗi ký tự | Thông tin trình duyệt/thiết bị (mặc định lấy từ Header `User-Agent`) |
| `identifier` | `string` | Không | Email hợp lệ | Tương thích ngược: email đăng nhập (nếu client gửi identifier) |

#### Mẫu JSON gọi API (Request)

```json
{
  "email": "user@loca.vn",
  "password": "Loca@2026",
  "deviceInfo": "Chrome 120.0 (Windows NT 10.0)"
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXJAbG9jYS52biIsInJvbGUiOiJVU0VSIiwiaWF0IjoxNzkxMTIyMDAwLCJleHAiOjE3OTExMjI5MDB9.xyz...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJqdGkiOiJmMjFkZjQyZS1iNjY0LTQyOTAtYmY4Yi05ZTUwZjU3YzVjMTQiLCJpYXQiOjE3OTExMjIwMDAsImV4cCI6MTc5MTcyNjgwMH0.abc...",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": "11111111-1111-4111-8111-111111111111",
    "email": "user@loca.vn",
    "role": "USER",
    "status": "ACTIVE",
    "emailVerifiedAt": "2026-10-06T08:00:00.000Z",
    "createdAt": "2026-10-06T08:00:00.000Z",
    "updatedAt": "2026-10-06T08:00:00.000Z",
    "profile": {
      "userId": "11111111-1111-4111-8111-111111111111",
      "fullName": "Nguyễn Văn An",
      "avatarUrl": null,
      "backgroundUrl": null,
      "gender": null,
      "phone": "0901234567",
      "updatedAt": "2026-10-06T08:00:00.000Z"
    },
    "fullName": "Nguyễn Văn An",
    "avatarUrl": null,
    "backgroundUrl": null,
    "gender": null,
    "phone": "0901234567"
  }
}
```

#### Mẫu JSON phản hồi lỗi thường gặp

- **HTTP 401 Unauthorized** (Sai mật khẩu, báo số lần còn lại):
```json
{
  "statusCode": 401,
  "message": "Mật khẩu không chính xác. Bạn còn 4 lần thử trước khi bị khóa tạm thời",
  "error": "Unauthorized"
}
```
- **HTTP 403 Forbidden** (Bị khóa do Brute Force):
```json
{
  "statusCode": 403,
  "message": "Bạn đã nhập sai mật khẩu 5 lần. Tài khoản bị tạm khóa 15 phút",
  "error": "Forbidden"
}
```
- **HTTP 403 Forbidden** (Chưa kích hoạt email):
```json
{
  "statusCode": 403,
  "message": "Tài khoản chưa được kích hoạt email. Vui lòng xác thực trước khi đăng nhập",
  "error": "Forbidden"
}
```

---

### 3.3. API Xoay vòng Refresh Token (`POST /auth/refresh`)

- **Địa chỉ API**: `/auth/refresh`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: Không (Public)
- **Công dụng**:
  - Dùng khi Access Token hết hạn (sau 15 phút), Client gửi Refresh Token lên để xin cấp mới.
  - Cơ chế **Token Rotation**:
    1. Kiểm tra chữ ký và tìm token trong bảng `refresh_tokens`.
    2. Đánh dấu token cũ là `revoked = true` (thu hồi).
    3. Cấp cặp Access Token và Refresh Token hoàn toàn mới.
  - Ngăn chặn triệt để tấn công Replay Attack (nếu phát hiện token đã thu hồi bị dùng lại, hệ thống sẽ thu hồi toàn bộ token của tài khoản đó).

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `refreshToken` | `string` | **Có** | Chuỗi JWT hợp lệ | Refresh Token đã được cấp từ lần đăng nhập gần nhất |

#### Mẫu JSON gọi API (Request)

```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJqdGkiOiJmMjFkZjQyZS1iNjY0LTQyOTAtYmY4Yi05ZTUwZjU3YzVjMTQiLCJpYXQiOjE3OTExMjIwMDAsImV4cCI6MTc5MTcyNjgwMH0.abc..."
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJlbWFpbCI6InVzZXJAbG9jYS52biIsInJvbGUiOiJVU0VSIiwiaWF0IjoxNzkxMTIyOTA1LCJleHAiOjE3OTExMjM4MDV9.new_access...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJqdGkiOiJmOGFkZDEyMy0zYjFjLTRhOWEtYTM2Yi1kNGMyYzQ0NDBhYjEiLCJpYXQiOjE3OTExMjI5MDUsImV4cCI6MTc5MTcyNzcwNX0.new_refresh...",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": "11111111-1111-4111-8111-111111111111",
    "email": "user@loca.vn",
    "role": "USER",
    "status": "ACTIVE",
    "fullName": "Nguyễn Văn An"
  }
}
```

#### Mẫu JSON phản hồi lỗi thường gặp

- **HTTP 401 Unauthorized** (Token đã hết hạn hoặc bị thu hồi):
```json
{
  "statusCode": 401,
  "message": "Phiên làm việc đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại",
  "error": "Unauthorized"
}
```

---

### 3.4. API Đăng xuất tài khoản (`POST /auth/logout`)

- **Địa chỉ API**: `/auth/logout`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: Không (Public)
- **Công dụng**:
  - Tiếp nhận Refresh Token đang hoạt động và đánh dấu `revoked = true` trong cơ sở dữ liệu.
  - Ngắt phiên làm việc của thiết bị hiện tại, ngăn kẻ xấu lợi dụng token còn hạn.

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `refreshToken` | `string` | **Có** | Chuỗi JWT hợp lệ | Refresh Token cần hủy bỏ |

#### Mẫu JSON gọi API (Request)

```json
{
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTQxMTEtODExMS0xMTExMTExMTExMTEiLCJqdGkiOiJmMjFkZjQyZS1iNjY0LTQyOTAtYmY4Yi05ZTUwZjU3YzVjMTQiLCJpYXQiOjE3OTExMjIwMDAsImV4cCI6MTc5MTcyNjgwMH0.abc..."
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "success": true,
  "message": "Đăng xuất thành công"
}
```

---

### 3.5. API Lấy thông tin cá nhân hiện tại (`GET /auth/me`)

- **Địa chỉ API**: `/auth/me`
- **Phương thức**: `GET`
- **Yêu cầu xác thực**: **Có** (`Authorization: Bearer <accessToken>`)
- **Công dụng**:
  - Trích xuất định danh người dùng từ JWT Access Token.
  - Trả về thông tin chi tiết người dùng: tài khoản (`users`), hồ sơ (`user_profiles`), và **danh sách các dịch vụ tiện ích** mà người dùng đang sở hữu kèm trạng thái kiểm duyệt (`approvalStatus`).
  - Phục vụ tải dữ liệu khi khởi động Web App, hiển thị Avatar trên Navbar và trang Profile cá nhân.

#### Header yêu cầu

```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

#### Dữ liệu đầu vào (Request Body)
- Không có (GET Request).

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "id": "22222222-2222-4222-8222-222222222222",
  "email": "cafe@loca.vn",
  "role": "USER",
  "status": "ACTIVE",
  "emailVerifiedAt": "2026-10-06T08:00:00.000Z",
  "createdAt": "2026-10-06T08:00:00.000Z",
  "updatedAt": "2026-10-06T08:00:00.000Z",
  "profile": {
    "userId": "22222222-2222-4222-8222-222222222222",
    "fullName": "Trần Thị Mai",
    "avatarUrl": "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&q=80",
    "backgroundUrl": null,
    "gender": "FEMALE",
    "phone": "0918888777",
    "updatedAt": "2026-10-06T08:00:00.000Z"
  },
  "fullName": "Trần Thị Mai",
  "avatarUrl": "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&q=80",
  "backgroundUrl": null,
  "gender": "FEMALE",
  "phone": "0918888777",
  "services": [
    {
      "id": "33333333-3333-4333-8333-333333333333",
      "name": "Cà Phê Muối Chú Long",
      "description": "Cà phê pha phin truyền thống thơm nồng...",
      "avatarUrl": "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80",
      "backgroundUrl": "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80",
      "phone": "0918888777",
      "website": "https://facebook.com/caphemuoichulong",
      "address": "3/2 Đường 30 Tháng 4, Phường Hưng Lợi, Quận Ninh Kiều, Cần Thơ",
      "approvalStatus": "APPROVED",
      "rejectionReason": null,
      "createdAt": "2026-10-06T08:00:00.000Z",
      "serviceTypeName": "Quán Cafe / Trà Sữa",
      "serviceTypeSlug": "quan-cafe-tra-sua",
      "categoryName": "Ẩm thực & Đồ uống",
      "categorySlug": "am-thuc-do-uong"
    }
  ]
}
```

#### Mẫu JSON phản hồi lỗi thường gặp

- **HTTP 401 Unauthorized** (Thiếu hoặc Token hết hạn):
```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

---

### 3.6. API Cập nhật hồ sơ người dùng (`PATCH /auth/profile`)

- **Địa chỉ API**: `/auth/profile`
- **Phương thức**: `PATCH`
- **Yêu cầu xác thực**: **Có** (`Authorization: Bearer <accessToken>`)
- **Công dụng**:
  - Cho phép người dùng chỉnh sửa thông tin cá nhân lưu trong bảng `user_profiles`.
  - Hỗ trợ cập nhật từng trường riêng lẻ (Partial Update) không bắt buộc gửi toàn bộ.

#### Header yêu cầu

```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `fullName` | `string` | Không | 2 đến 100 ký tự | Họ và tên hiển thị |
| `avatarUrl` | `string` | Không | URL hợp lệ hoặc `/uploads/...` | Đường dẫn ảnh đại diện cá nhân |
| `backgroundUrl` | `string` | Không | URL hợp lệ hoặc `/uploads/...` | Đường dẫn ảnh bìa trang cá nhân |
| `phone` | `string` | Không | Đúng 10 chữ số | Số điện thoại liên hệ |
| `gender` | `string` | Không | Giá trị: `MALE` hoặc `FEMALE` | Giới tính người dùng |

#### Mẫu JSON gọi API (Request)

```json
{
  "fullName": "Nguyễn Văn An (Đã cập nhật)",
  "avatarUrl": "/uploads/users/avatar_11111111.png",
  "phone": "0909888999",
  "gender": "MALE"
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "id": "11111111-1111-4111-8111-111111111111",
  "email": "user@loca.vn",
  "role": "USER",
  "status": "ACTIVE",
  "fullName": "Nguyễn Văn An (Đã cập nhật)",
  "avatarUrl": "/uploads/users/avatar_11111111.png",
  "backgroundUrl": null,
  "gender": "MALE",
  "phone": "0909888999",
  "services": []
}
```

---

### 3.7. API Đổi mật khẩu (`POST /auth/change-password`)

- **Địa chỉ API**: `/auth/change-password`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: **Có** (`Authorization: Bearer <accessToken>`)
- **Công dụng**:
  - Xác minh mật khẩu hiện tại trong bảng `user_security`.
  - Cập nhật mật khẩu mới đã băm Bcrypt, cập nhật thời gian `password_changed_at`.
  - Reset bộ đếm lỗi đăng nhập.
  - Thu hồi toàn bộ Refresh Token cũ và mã khôi phục chưa dùng trong cùng giao dịch. Access token cũ bị từ chối theo phiên bản thông tin đăng nhập.

#### Header yêu cầu

```http
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `currentPassword` | `string` | **Có** | Chuỗi ký tự | Mật khẩu hiện tại để xác minh chính chủ |
| `newPassword` | `string` | **Có** | Tối thiểu 6 ký tự | Mật khẩu mới mong muốn thiết lập |

#### Mẫu JSON gọi API (Request)

```json
{
  "currentPassword": "Loca@2026",
  "newPassword": "LocaNewPass@2026"
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "success": true,
  "message": "Đổi mật khẩu thành công"
}
```

#### Mẫu JSON phản hồi lỗi thường gặp

- **HTTP 401 Unauthorized** (Mật khẩu hiện tại không khớp):
```json
{
  "statusCode": 401,
  "message": "Mật khẩu hiện tại không chính xác",
  "error": "Unauthorized"
}
```
- **HTTP 400 Bad Request** (Mật khẩu mới không đủ độ dài):
```json
{
  "statusCode": 400,
  "message": ["Mật khẩu mới phải có tối thiểu 6 ký tự"],
  "error": "Bad Request"
}
```

---

### 3.8. API Kích hoạt xác thực Email (`POST /auth/verify-email`)

- **Địa chỉ API**: `/auth/verify-email`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: Không (Public)
- **Công dụng**:
  - Dành cho quy trình đăng ký yêu cầu xác thực email (`REQUIRE_EMAIL_VERIFICATION=true`).
  - So khớp mã OTP 6 số người dùng nhập với mã băm trong bảng `verification_tokens` (loại `EMAIL_VERIFY`, còn hạn trong vòng 24 giờ).
  - Khi hợp lệ: Đánh dấu `used_at = NOW()`, cập nhật `status = ACTIVE` và `email_verified_at = NOW()` trong bảng `users`.

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `email` | `string` | **Có** | Email hợp lệ | Địa chỉ email cần kích hoạt |
| `code` | `string` | **Có** | 6 ký tự | Mã số OTP đã gửi tới hòm thư |

#### Mẫu JSON gọi API (Request)

```json
{
  "email": "user@loca.vn",
  "code": "123456"
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "success": true,
  "message": "Kích hoạt email thành công. Bạn có thể đăng nhập ngay bây giờ"
}
```

#### Mẫu JSON phản hồi lỗi thường gặp

- **HTTP 400 Bad Request** (Mã OTP sai hoặc hết hạn):
```json
{
  "statusCode": 400,
  "message": "Mã xác thực không đúng hoặc đã hết hạn",
  "error": "Bad Request"
}
```

---

### 3.9. API Yêu cầu khôi phục mật khẩu (`POST /auth/forgot-password`)

- **Địa chỉ API**: `/auth/forgot-password`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: Không (Public)
- **Công dụng**:
  - Người dùng nhập email khi quên mật khẩu.
  - Sinh mã OTP 6 số (thời hạn 15 phút), băm và lưu vào bảng `verification_tokens` (loại `PASSWORD_RESET`).
  - **Bảo mật chống User Enumeration**: Dù email có tồn tại hay không, API vẫn trả về thông báo thành công chung để bảo vệ quyền riêng tư người dùng. Trong môi trường Development, mã `code` có thể được trả về để thuận tiện test.

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `email` | `string` | **Có** | Email hợp lệ | Địa chỉ email nhận mã đặt lại mật khẩu |

#### Mẫu JSON gọi API (Request)

```json
{
  "email": "user@loca.vn"
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "success": true,
  "message": "Đã tiếp nhận yêu cầu. Nếu email đủ điều kiện khôi phục, hãy kiểm tra hộp thư và thư rác. Nếu chưa nhận được mã, hãy thử gửi lại sau ít phút.",
  "code": "654321"
}
```
*(Lưu ý: Trường `code` chỉ hiển thị khi `NODE_ENV=development`)*.

Phản hồi 200 xác nhận tiếp nhận yêu cầu; không xác nhận thư đã được giao. Nhánh gửi lại mã xác thực có cùng nguyên tắc phản hồi chung, chỉ cấp mã cho tài khoản PENDING_VERIFICATION và vô hiệu mã email cũ. Xem [cấu hình và xử lý lỗi SMTP](email.md).

---

### 3.10. API Đặt lại mật khẩu mới (`POST /auth/reset-password`)

- **Địa chỉ API**: `/auth/reset-password`
- **Phương thức**: `POST`
- **Yêu cầu xác thực**: Không (Public)
- **Công dụng**:
  - Tiếp nhận mã OTP khôi phục mật khẩu và mật khẩu mới từ người dùng.
  - Kiểm tra tính hợp lệ và thời hạn của token trong bảng `verification_tokens`.
  - Cập nhật mật khẩu băm mới vào bảng `user_security`.
  - Nếu tài khoản đang bị khóa tạm thời (`status = LOCKED`), hệ thống sẽ mở khóa ngay lập tức về `ACTIVE`.
  - Thu hồi toàn bộ Refresh Token của tài khoản trên mọi thiết bị nhằm bảo đảm an toàn.

#### Dữ liệu đầu vào (Request Body)

| Trường | Kiểu dữ liệu | Bắt buộc | Ràng buộc / Định dạng | Ý nghĩa công dụng |
| :--- | :--- | :---: | :--- | :--- |
| `email` | `string` | **Có** | Email hợp lệ | Email tài khoản cần đặt lại mật khẩu |
| `code` | `string` | **Có** | 6 ký tự | Mã xác thực OTP khôi phục đã nhận |
| `newPassword` | `string` | **Có** | Tối thiểu 6 ký tự | Mật khẩu mới thay thế |

#### Mẫu JSON gọi API (Request)

```json
{
  "email": "user@loca.vn",
  "code": "654321",
  "newPassword": "LocaNewPassword@2026"
}
```

#### Mẫu JSON phản hồi thành công (Response HTTP 200 OK)

```json
{
  "success": true,
  "message": "Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới"
}
```

#### Mẫu JSON phản hồi lỗi thường gặp

- **HTTP 400 Bad Request** (Mã OTP sai hoặc hết hạn):
```json
{
  "statusCode": 400,
  "message": "Mã xác thực không đúng hoặc đã hết hạn",
  "error": "Bad Request"
}
```

---

## 4. Hướng dẫn kiểm thử tương tác trên Swagger UI

Hệ thống đã thiết lập đầy đủ giao diện Swagger tương tác:
1. Mở trình duyệt truy cập: **`http://localhost:3000/docs`**
2. Tại nhóm **`auth`**, bạn có thể bấm vào từng API, chọn nút **Try it out** để gửi trực tiếp dữ liệu mẫu.
3. Đối với các API yêu cầu xác thực (`/auth/me`, `/auth/profile`, `/auth/change-password`):
   - Gọi API `/auth/login` để lấy `accessToken`.
   - Cuộn lên đầu trang Swagger UI, bấm nút xanh **Authorize** (hình ổ khóa).
   - Dán token vào ô `Value` dạng: `Bearer <accessToken>` hoặc `<accessToken>` rồi bấm **Authorize**.
   - Các API bảo mật sau đó sẽ tự động được gắn Authorization Header khi gọi.
