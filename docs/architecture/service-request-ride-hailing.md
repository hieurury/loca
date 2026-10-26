# Kiến trúc Kỹ thuật: Phân hệ Yêu cầu Dịch vụ & Module Đặt phương tiện (Service Request - Ride Hailing)

Tài liệu này đặc tả toàn diện kiến trúc kỹ thuật, mô hình dữ liệu, giao thức truyền thông thời gian thực (WebSocket/Redis), quy trình xác nhận kết tập 2 chiều và chế tài xử lý vi phạm cho tính năng **Yêu cầu dịch vụ (Service Request)** với module đầu tiên là **Đặt phương tiện (Ride Hailing)** trong hệ sinh thái LOCA.

---

## 1. Tổng quan & Các điều kiện nghiệp vụ

### 1.1. Phạm vi tính năng
Phân hệ cho phép kết nối hai chiều theo thời gian thực giữa Khách hàng (Customer) và Nhà cung cấp dịch vụ vận chuyển (Driver / Service Provider) trong bán kính lân cận:
1. **Chiều Khách đặt xe (Customer-to-Provider)**: Khách hàng chọn một tài xế/xe lưu động đang trực tuyến trên bản đồ và gửi yêu cầu đón.
2. **Chiều Tài xế đón khách công khai (Provider-to-Customer Demand)**: Khách hàng bật chế độ tìm xe công khai quanh vị trí của mình; các tài xế trong khu vực nhìn thấy nhu cầu và chủ động gửi đề nghị đón.

### 1.2. Điều kiện tiên quyết
- **Phía Dịch vụ/Tài xế**:
  - Cơ sở/phương tiện đã được Admin phê duyệt (`approval_status = 'APPROVED'`).
  - Dịch vụ đang hoạt động kinh doanh (`is_active = true`).
  - Đã kích hoạt module cấu hình `ride_hailing` (`service_module_configs.is_enabled = true`).
  - Trạng thái vận hành tức thời đang trực tuyến và sẵn sàng nhận cuốc (`service_presence.status = 'AVAILABLE'`).
- **Phía Khách hàng**:
  - Đã đăng nhập tài khoản người dùng (`USER`) hợp lệ.
  - Thiết bị đã cấp quyền truy cập GPS và có tọa độ vị trí đón xác thực.
  - Tài khoản không trong thời gian chịu hình phạt tạm khóa yêu cầu (`user_penalties.expires_at < now()`).

---

## 2. Quy trình Nghiệp vụ Chi tiết (Workflows)

```mermaid
sequenceDiagram
    autonumber
    actor C as Khách hàng (Customer)
    participant S as Server (NestJS + Redis)
    actor D as Tài xế (Driver / Provider)

    Note over C, D: Giai đoạn 1: Ước tính & Gửi yêu cầu
    C->>S: POST /estimate (tính khoảng cách & ETA từ xe đến khách)
    S-->>C: Trả về cự ly (m), ETA (giây), tuyến đường sơ bộ
    C->>S: POST /service-requests (Xác nhận đặt xe)
    S->>S: Tạo Request (PENDING), kích hoạt Timer 30s
    S->>D: Socket event [request:incoming] + Chuông/Rung/Popup (30s)

    Note over C, D: Giai đoạn 2: Ghép nối & Phản hồi (30s Countdown)
    alt Tài xế Chấp thuận trong 30s
        D->>S: POST /service-requests/:id/accept
        S->>S: Cập nhật ACCEPTED, khởi tạo Kênh riêng (Room trip:id)
        S->>C: Socket event [request:accepted]
        S->>D: Socket event [request:accepted]
    else Tài xế Từ chối hoặc Hết 30s
        D->>S: POST /service-requests/:id/reject (hoặc Timer tự timeout)
        S->>C: Socket event [request:rejected / request:expired]
        Note over C: Thông báo tài xế bận, quay lại bản đồ
    end

    Note over C, D: Giai đoạn 3: Di chuyển & Realtime Tracking trên Kênh riêng
    loop Mỗi 1-3 giây (Stream GPS)
        D->>S: Socket emit [trip:driver_location] (lat, lng, bearing)
        S->>C: Socket emit [trip:driver_moved] (cập nhật vị trí xe & ETA)
    end

    Note over C, D: Giai đoạn 4: Chức năng Kết tập (Rendezvous Protocol)
    par Hai chiều xác nhận gặp nhau
        D->>S: POST /driver-arrived (Tài xế đã đến điểm đón)
        S->>C: Socket emit [trip:driver_arrived] (Hiển thị "Tài xế đã đến nơi")
        C->>S: POST /customer-met (Khách xác nhận "Đã gặp tài xế")
    and
        C->>S: POST /customer-met (Khách bấm trước "Đã gặp tài xế")
        S->>D: Socket emit [trip:customer_notified] (Nhắc tài xế xác nhận)
        D->>S: POST /driver-arrived (Tài xế bấm xác nhận đã đón)
    end

    Note over C, D: Giai đoạn 5: Hoàn tất & Đóng kênh
    S->>S: Kiểm tra CẢ HAI đã xác nhận -> Đóng kênh riêng, hủy Room
    S->>C: Socket emit [trip:completed]
    S->>D: Socket emit [trip:completed]
```

---

## 3. Thiết kế Cơ sở dữ liệu (Database Schema)

### 3.1. Các bảng dữ liệu mới

#### Bảng 1: `service_module_configs`
Quản lý trạng thái bật/tắt và cấu hình chi tiết cho từng module tính năng trên mỗi cơ sở dịch vụ.
```sql
CREATE TABLE IF NOT EXISTS service_module_configs (
    service_id          UUID NOT NULL REFERENCES services (id) ON DELETE CASCADE,
    module_code         VARCHAR(100) NOT NULL, -- 'ride_hailing', 'order_food', 'booking_service', 'delivery'
    is_enabled          BOOLEAN NOT NULL DEFAULT true,
    config_data         JSONB, -- { "vehicle_type": "motorbike", "license_plate": "65A1-12345", "max_seats": 2 }
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (service_id, module_code)
);
CREATE INDEX IF NOT EXISTS idx_smc_service_code ON service_module_configs (service_id, module_code);
```

#### Bảng 2: `customer_demands`
Lưu trữ nhu cầu tìm xe công khai của hành khách xung quanh để tài xế chủ động tiếp cận.
```sql
CREATE TYPE customer_demand_status AS ENUM ('OPEN', 'MATCHED', 'EXPIRED', 'CANCELLED');

CREATE TABLE IF NOT EXISTS customer_demands (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id         UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    module_code         VARCHAR(100) NOT NULL DEFAULT 'ride_hailing',
    pickup_location     GEOGRAPHY(POINT, 4326) NOT NULL,
    pickup_address      TEXT NOT NULL,
    destination_location GEOGRAPHY(POINT, 4326),
    destination_address TEXT,
    note                VARCHAR(255),
    status              customer_demand_status NOT NULL DEFAULT 'OPEN',
    expires_at          TIMESTAMPTZ NOT NULL, -- Mặc định mở trong 15 phút
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_demands_location_gist ON customer_demands USING GIST (pickup_location)
    WHERE status = 'OPEN';
CREATE INDEX IF NOT EXISTS idx_customer_demands_status ON customer_demands (status);
```

#### Bảng 3: `service_requests`
Bản ghi yêu cầu nối kết dịch vụ (cuốc xe), xử lý đếm ngược 30s và trạng thái ghép nối.
```sql
CREATE TYPE service_request_direction AS ENUM ('CUSTOMER_TO_PROVIDER', 'PROVIDER_TO_CUSTOMER');
CREATE TYPE service_request_status AS ENUM (
    'PENDING_ACCEPTANCE',
    'ACCEPTED',
    'REJECTED',
    'EXPIRED',
    'CANCELLED',
    'COMPLETED'
);

CREATE TABLE IF NOT EXISTS service_requests (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    direction               service_request_direction NOT NULL,
    customer_id             UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    service_id              UUID NOT NULL REFERENCES services (id) ON DELETE RESTRICT,
    provider_id             UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    demand_id               UUID REFERENCES customer_demands (id) ON DELETE SET NULL,
    pickup_location         GEOGRAPHY(POINT, 4326) NOT NULL,
    pickup_address          TEXT NOT NULL,
    destination_location    GEOGRAPHY(POINT, 4326),
    destination_address     TEXT,
    estimated_distance_m    NUMERIC(10, 2),
    estimated_duration_s    INT,
    status                  service_request_status NOT NULL DEFAULT 'PENDING_ACCEPTANCE',
    expires_at              TIMESTAMPTZ NOT NULL, -- 30s countdown từ thời điểm tạo
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_requests_customer ON service_requests (customer_id, status);
CREATE INDEX IF NOT EXISTS idx_service_requests_service ON service_requests (service_id, status);
CREATE INDEX IF NOT EXISTS idx_service_requests_pending ON service_requests (status) WHERE status = 'PENDING_ACCEPTANCE';
```

#### Bảng 4: `service_trip_sessions`
Phiên kết nối kênh riêng sau khi ghép nối thành công, quản lý tiến trình đón xe và xác nhận kết tập.
```sql
CREATE TYPE trip_session_status AS ENUM (
    'ON_THE_WAY',
    'DRIVER_ARRIVED',
    'CUSTOMER_CONFIRMED',
    'BOTH_CONFIRMED',
    'CANCELLED'
);

CREATE TABLE IF NOT EXISTS service_trip_sessions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id              UUID NOT NULL UNIQUE REFERENCES service_requests (id) ON DELETE CASCADE,
    room_code               VARCHAR(100) NOT NULL UNIQUE, -- 'trip_<uuid>'
    status                  trip_session_status NOT NULL DEFAULT 'ON_THE_WAY',
    driver_arrived_at       TIMESTAMPTZ,
    customer_confirmed_at   TIMESTAMPTZ,
    completed_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sts_room_code ON service_trip_sessions (room_code);
CREATE INDEX IF NOT EXISTS idx_sts_request_id ON service_trip_sessions (request_id);
```

#### Bảng 5: `service_cancellations`
Nhật ký chi tiết các lượt hủy yêu cầu và hủy cuốc sau khi đã ghép nối.
```sql
CREATE TABLE IF NOT EXISTS service_cancellations (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id          UUID NOT NULL REFERENCES service_requests (id) ON DELETE CASCADE,
    cancelled_by        UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    cancelled_role      VARCHAR(20) NOT NULL, -- 'CUSTOMER' | 'PROVIDER'
    phase               VARCHAR(30) NOT NULL, -- 'PENDING_COUNTDOWN' | 'MATCHED_ON_THE_WAY' | 'DRIVER_ARRIVED'
    reason_code         VARCHAR(100) NOT NULL,
    reason_text         TEXT,
    is_penalty_applied  BOOLEAN NOT NULL DEFAULT false,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cancellations_user ON service_cancellations (cancelled_by, created_at DESC);
```

#### Bảng 6: `user_penalties`
Lưu trữ các hình phạt áp dụng cho tài khoản lạm dụng hủy cuốc sau khi ghép nối.
```sql
CREATE TYPE user_penalty_type AS ENUM (
    'WARNING',
    'LOCK_REQUEST_15M',
    'LOCK_REQUEST_1H',
    'LOCK_REQUEST_24H'
);

CREATE TABLE IF NOT EXISTS user_penalties (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    penalty_type        user_penalty_type NOT NULL,
    reason              TEXT NOT NULL,
    cancellation_id     UUID REFERENCES service_cancellations (id) ON DELETE SET NULL,
    expires_at          TIMESTAMPTZ, -- NULL nếu là WARNING vĩnh viễn
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_penalties_user ON user_penalties (user_id, expires_at);
```

---

## 4. Giao thức Realtime & WebSocket Gateway

### 4.1. Namespace & Socket Rooms
- **Namespace**: `/service-request` (hỗ trợ JWT Authentication guard).
- **Cấu trúc Room**:
  - `user:<userId>`: Room cá nhân để nhận thông báo cuốc mới, đếm ngược 30s.
  - `trip:<tripSessionId>`: Kênh riêng bí mật chỉ có Khách hàng và Tài xế của cuốc xe đó sau khi chấp thuận ghép nối.

### 4.2. Danh mục Sự kiện Realtime (Socket Events)

| Sự kiện | Chiều | Ý nghĩa | Payload |
| --- | --- | --- | --- |
| `request:new_incoming` | Server -> Driver | Thông báo nổi cuốc mới, chuông reo, bắt đầu đếm 30s | `{ requestId, customerName, pickupAddress, pickupLocation, distanceMeters, durationSeconds, expiresAt }` |
| `request:accepted` | Server -> Cả 2 | Ghép nối thành công, cấp phòng kênh riêng | `{ requestId, tripSessionId, roomCode, driverInfo, customerInfo }` |
| `request:rejected` | Server -> Customer | Tài xế từ chối nhận cuốc | `{ requestId, reason: 'Tài xế bận' }` |
| `request:expired` | Server -> Cả 2 | Hết hạn 30s không phản hồi | `{ requestId, message: 'Yêu cầu hết hạn' }` |
| `request:cancelled` | Server -> Đối phương | Đối phương bấm hủy cuốc | `{ requestId, cancelledRole, reason }` |
| `trip:driver_stream_gps` | Driver -> Server (Room) | Tài xế bắn tọa độ real-time khi đang di chuyển | `{ tripId, lat, lng, bearing, speed }` |
| `trip:driver_moved` | Server -> Customer (Room) | Khách nhận tọa độ tài xế để cập nhật marker và polyline | `{ lat, lng, bearing, etaSeconds, distanceMeters }` |
| `trip:driver_arrived` | Server -> Customer (Room) | Tài xế bấm đã tới điểm đón | `{ tripId, arrivedAt }` |
| `trip:customer_met` | Server -> Driver (Room) | Khách bấm đã gặp tài xế | `{ tripId, confirmedAt }` |
| `trip:completed` | Server -> Cả 2 (Room) | Cả 2 đã xác nhận kết tập, xóa kênh riêng | `{ tripId, completedAt, summary }` |

---

## 5. Quy trình Kết tập (Rendezvous Confirmation)

Để giải quyết bài toán đón khách trong môi trường thực tế (đông đúc, khuất tầm nhìn, địa chỉ phức tạp), hệ thống hỗ trợ cơ chế xác nhận gặp nhau linh hoạt:

1. **Kịch bản A (Tài xế bấm đến trước)**:
   - Tài xế đến tọa độ đón -> Bấm **"Đã đến điểm đón"** trên app.
   - Server cập nhật `driver_arrived_at = now()`, phát sự kiện `trip:driver_arrived` vào kênh riêng.
   - App khách hàng rung chuông và đổi nút chính thành màu nổi bật: **"Xác nhận đã gặp tài xế"**.
   - Khách bấm nút -> Gửi xác nhận -> Cả 2 bên hoàn tất kết tập.

2. **Kịch bản B (Khách nhìn thấy xe bấm trước)**:
   - Khách thấy xe tài xế trờ tới -> Bấm **"Đã gặp tài xế"** trên app.
   - Server cập nhật `customer_confirmed_at = now()`, phát sự kiện `trip:customer_met` sang app tài xế.
   - App tài xế hiển thị thông báo: *"Khách báo đã gặp bạn, bấm để xác nhận đã đón khách"*.
   - Tài xế bấm nút xác nhận -> Cả 2 bên hoàn tất kết tập.

3. **Đóng kênh & Thu dọn phiên làm việc**:
   - Khi cả 2 cờ `driver_arrived_at` và `customer_confirmed_at` đều đã được kích hoạt:
   - Server cập nhật trạng thái session thành `BOTH_CONFIRMED`, `completed_at = now()`.
   - Cập nhật request thành `COMPLETED`.
   - Server phát lệnh `trip:completed` và hủy Socket Room `trip:<id>`.
   - Cả 2 app trở về trạng thái bình thường kèm thông báo đón khách thành công.

---

## 6. Chính sách Hủy & Chế tài Xử phạt (Cancellation & Penalty Rules)

### 6.1. Nguyên tắc công bằng
- **Hủy trong giai đoạn 30s kết nối**: Miễn phí, không bị tính vi phạm (vì chưa thành lập thỏa ước dịch vụ).
- **Tài xế từ chối cuốc trong 30s**: Không tính vi phạm nhưng ghi nhận tỉ lệ nhận cuốc (Acceptance Rate) để xếp hạng hiển thị.
- **Hủy sau khi ĐÃ GHÉP NỐI THÀNH CÔNG**:
  - Gây lãng phí công sức di chuyển của tài xế hoặc thời gian chờ đợi của hành khách.
  - Áp dụng cơ chế bậc thang vi phạm trong vòng 24 giờ.

### 6.2. Cơ chế xử phạt bậc thang
1. **Lần 1 trong ngày**: Cảnh cáo bằng Popup thông báo nhắc nhở quy chuẩn ứng xử văn minh.
2. **Lần 2 trong ngày**: Cảnh cáo nghiêm khắc, ghi nhận vào hồ sơ rủi ro.
3. **Lần 3 trong ngày**: Tạm khóa tính năng tạo yêu cầu / nhận cuốc trong **15 phút**.
4. **Lần 4 trong ngày**: Tạm khóa tính năng trong **1 giờ**.
5. **Lần 5+ trong ngày**: Tạm khóa tính năng trong **24 giờ** và thông báo Quản trị viên kiểm tra.

*Ngoại lệ*: Nếu đối phương đứng yên không di chuyển quá 5 phút hoặc sai lệch khoảng cách quá xa so với lộ trình đón, bên hủy được quyền chọn lý do "Tài xế/Khách hàng không phản hồi" và được miễn trừ hình phạt sau khi hệ thống đối soát dữ liệu GPS.

---

## 7. Thiết kế Giao diện Người dùng (UI/UX - Mobile & Web)

Tuân thủ nghiêm ngặt **Design System LOCA** (bảng màu Teal 600 `#0F6E56` chủ đạo, Coral 400 `#E06D53` cảnh báo/hủy, phông chữ Inter, bo góc chuẩn mực `AppRadius.lg` 16px, đổ bóng mềm mại `AppShadows`):

### 7.1. Phía Khách hàng (Mobile Flutter & Web)
1. **Nút "Đặt xe ngay"** trên QuickPlaceSheet: Chỉ hiển thị khi dịch vụ có `ride_hailing = true` và `operatingStatus == 'AVAILABLE'`.
2. **Booking Preview Card**:
   - Khoảng cách đón (m/km), thời gian dự kiến tài xế tới (phút).
   - Địa chỉ đón hiện tại (tự động nhận diện từ GPS hoặc chọn điểm trên bản đồ).
   - Nút xác nhận đặt xe (Teal 600, nổi bật).
3. **Connecting Dialog (30s)**:
   - Vòng tròn tiến trình đếm ngược 30 giây chuyển động mượt mà.
   - Dòng chữ: *"Đang kết nối tới tài xế... Vui lòng đợi trong giây lát"*.
   - Nút *"Hủy yêu cầu"* (Neutral / không phạt).
4. **Active Trip HUD (Theo dõi xe đón)**:
   - Bản đồ hiển thị đường nối Polyline màu xanh Teal từ vị trí xe tài xế đến điểm đón.
   - Marker xe di chuyển mượt mà (smooth coordinate lerp 60fps) theo từng bước GPS từ WebSocket.
   - Thanh HUD dưới đáy hiển thị thông tin tài xế, biển số, khoảng cách còn lại và thời gian dự kiến.
   - Nút lớn: *"Đã gặp tài xế"*.

### 7.2. Phía Tài xế / Nhà cung cấp
1. **Chế độ Trực tuyến & Nhận cuốc**:
   - Nút gạt Toggle *"Bật đón khách xe lưu động"* trên thanh điều khiển.
2. **Màn hình Nhận cuốc (Incoming Request Modal / Banner)**:
   - Phát âm thanh chuông báo liên tục kèm rung thiết bị.
   - Hiển thị vị trí khách, địa chỉ đón, cự ly và thời gian cần di chuyển.
   - Thanh đếm ngược 30 giây.
   - 2 nút lớn: **[Từ chối]** (Coral 400) và **[Nhận cuốc ngay]** (Teal 600).
3. **Màn hình Dẫn đường đón khách (Turn-by-turn HUD)**:
   - Dẫn đường bám theo mạng lưới đường bộ Goong Directions tới điểm đón của khách.
   - Nút bấm trạng thái: **"Tôi đã đến điểm đón"** (Driver Arrived).
   - Khi khách xác nhận: Hiện thông báo chúc mừng cuốc xe bắt đầu và hoàn tất kết tập.

---

## 8. Lộ trình Phân rã Triển khai (Phased Implementation Plan)

- **Giai đoạn 1: Database Migration & Backend Entities**
  - Tạo migration DDL cho 6 bảng mới (`service_module_configs`, `customer_demands`, `service_requests`, `service_trip_sessions`, `service_cancellations`, `user_penalties`).
  - Xây dựng TypeORM entities tương ứng trong `apps/api/src/service-requests/entities/`.
  - Bổ sung seed dữ liệu cho cấu hình module `ride_hailing` của các dịch vụ mẫu hiện có.

- **Giai đoạn 2: Backend Core Services & WebSocket Gateway**
  - Xây dựng `ServiceRequestsModule`, `ServiceRequestsController`, `ServiceRequestsService`.
  - Xây dựng `ServiceRequestsGateway` (Namespace `/service-request`, xử lý đếm ngược 30s Redis/in-memory timer).
  - Tích hợp logic tính cự ly/thời gian trước khi xác nhận đặt xe.
  - Xây dựng `PenaltyService` kiểm soát vi phạm hủy cuốc.

- **Giai đoạn 3: Mobile Client - Luồng Khách hàng (Customer Experience)**
  - Thêm nút "Đặt xe" trên `quick_place_sheet.dart` cho dịch vụ có `ride_hailing`.
  - Xây dựng `BookingPreviewSheet`, `ConnectingCountdownDialog` (đếm ngược 30s).
  - Xây dựng màn hình theo dõi hành trình đón xe thời gian thực `ActiveTripTrackingScreen` với Polyline và Marker xe di chuyển live qua Socket.
  - Cụm nút xác nhận gặp tài xế ("Đã gặp tài xế").

- **Giai đoạn 4: Mobile Client - Luồng Tài xế (Driver Experience) & Âm thanh/Thông báo**
  - Xây dựng UI thông báo cuốc mới nổi bật (kèm chuông và rung thiết bị khi có request).
  - Xây dựng màn hình nhận cuốc 30s với 2 nút Chấp thuận / Từ chối.
  - Xây dựng chế độ dẫn đường tài xế tới điểm đón và nút "Tôi đã đến điểm đón".

- **Giai đoạn 5: Chức năng Khách công khai nhu cầu & Tích hợp Web Client**
  - Khách hàng bật/tắt nhu cầu công khai tìm xe trên bản đồ.
  - Tài xế nhìn thấy hành khách chờ xe xung quanh và gửi đề nghị đón.
  - Tích hợp quản lý trạng thái module `ride_hailing` trên Web Provider.

- **Giai đoạn 6: Kiểm thử E2E & Tối ưu hóa**
  - Kiểm thử mô phỏng 2 thiết bị (Khách hàng <-> Tài xế) chạy song song qua WebSocket.
  - Kiểm thử các ca biên: timeout 30s, từ chối, hủy giữa đường, kiểm tra khóa tài khoản vi phạm.
  - Biên dịch APK debug và kiểm chứng trên thiết bị Android thật.
