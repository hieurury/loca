# Thiết Kế Hệ Thống Điều Hướng Dịch Vụ LOCA (Navigation System Architecture Plan)

## 1. Tổng Quan Nghiệp Vụ & Yêu Cầu

Hệ thống điều hướng LOCA hỗ trợ người dùng tìm và di chuyển tiếp cận các cơ sở dịch vụ trên bản đồ Goong Maps. Yêu cầu bao gồm 2 nhóm dịch vụ với tính chất vận hành khác biệt:

```
                            [ Người Dùng Chọn Dịch Vụ Trên Bản Đồ ]
                                                │
                                    ┌───────────┴───────────┐
                                    ▼                       ▼
                         [ Dịch Vụ Cố Định ]       [ Dịch Vụ Di Động ]
                                    │                       │
                ┌───────────────────┴──────────┐            │
                ▼                              ▼            ▼
     [ Điều Hướng LOCA ]          [ Bản Đồ Ngoài ]   [ Điều Hướng LOCA Real-time ]
         (In-App)                 (Google/Apple)     (Tự động Reroute bám đuôi xe)
                │                              │            │
      Khoảng cách <= 100m                      │    Cảnh báo khi chọn
                │                              │    Bản đồ ngoài
                ▼                              │            │
    [ Chế Độ Cự Ly Gần HUD ]                   └────────────┘
```

---

## 2. Phân Tích Hai Trường Hợp Điều Hướng

### Trường hợp 1: Điều Hướng Dịch Vụ Cố Định (Fixed Service Navigation)
- **Đặc điểm**: Tọa độ đích đến là bất biến (`latitude`, `longitude` cố định).
- **Luồng xử lý**:
  1. Người dùng bấm **"Điều hướng LOCA"** trên Popover ghim hoặc Bottom Sheet chi tiết.
  2. Frontend gửi request tới API `GET /directions?origin={userLat},{userLng}&destination={svcLat},{svcLng}&vehicle=bike`.
  3. Bản đồ vẽ tuyến đường Polyline màu xanh thương hiệu (`#0F6E56` Teal 600) với hiệu ứng viền tương phản cao và fit khung nhìn bản đồ (`map.fitBounds`).
  4. Hiển thị thanh thông tin hành trình (**Navigation HUD**): Thời gian dự kiến, khoảng cách, phương tiện di chuyển.
  5. **Chế độ Cự ly gần (Arrival / Near-Approach Mode)**:
     - Khi khoảng cách giữa vị trí GPS của người dùng và dịch vụ còn **dưới 100 mét**:
     - Hệ thống tự động chuyển giao diện sang chế độ cự ly gần:
       + Hiển thị biểu tượng mũi tên chỉ hướng tiếp cận lớn.
       + Hiển thị khoảng cách đếm ngược từng mét (ví dụ: *"Còn 65 m nữa là đến nơi"*).
       + Nhãn trạng thái nổi bật: *"Đang tiếp cận cơ sở dịch vụ"*.
- **Điều hướng bên ngoài (External Maps)**:
  - Cho phép mở trực tiếp qua liên kết Google Maps / Apple Maps:
    `https://www.google.com/maps/dir/?api=1&destination={latitude},{longitude}`.
  - Không cần cảnh báo vì vị trí cố định không thay đổi.

---

### Trường hợp 2: Điều Hướng Dịch Vụ Di Động (Mobile Service Real-time Navigation)
- **Đặc điểm**: Nhà cung cấp dịch vụ liên tục di chuyển trên đường phố (xe cà phê dạo, cứu hộ lưu động, sửa khóa lưu động...).
- **Thách thức kỹ thuật**:
  - Nếu vẽ đường tĩnh một lần, xe dịch vụ sẽ nhanh chóng rời xa điểm đích ban đầu, khiến người dùng đi lạc.
  - Nếu gọi Directions API liên tục mỗi giây sẽ gây quá tải Rate Limit của Goong API (giới hạn 60 req/phút/IP) và làm giật lag giao diện người dùng.
- **Giải pháp Điều hướng Tự thích ứng (Adaptive Real-time Rerouting)**:
  1. Khi bắt đầu điều hướng, kết nối WebSocket `/tracking` lắng nghe sự kiện `service:moved` của riêng `serviceId` đó.
  2. Trên bản đồ: Marker của xe lưu động tiếp tục lướt mượt mà theo thời gian thực (nhờ công nghệ Redis Geo + lerp 60fps).
  3. **Thuật toán Tái tính toán Tuyến đường (Smart Rerouting Thresholds)**:
     - **Điều kiện kích hoạt Reroute**:
       + Xe dịch vụ di chuyển cách điểm đích của tuyến đường hiện tại **$\ge 60\text{ m}$**.
       + Hoặc người dùng di chuyển lệch khỏi lộ trình ban đầu $> 40\text{ m}$.
     - **Throttling an toàn**: Khoảng cách tối thiểu giữa 2 lần tính lại tuyến đường là **$6 - 8\text{ giây}$** để bảo vệ hạn ngạch API.
     - **Nối tuyến đường động (Dynamic Tail Elastic)**: Trong khoảng 6-8 giây giữa 2 lần reroute, đoạn cuối cùng của đường đi trên bản đồ sẽ tự động co giãn nối mượt mà từ điểm nút cuối tới vị trí xe đang lướt, đảm bảo người dùng luôn thấy đường nối liền mạch đến xe.
- **Điều hướng bên ngoài đối với Dịch vụ Di động**:
  - Vì ứng dụng bên thứ 3 (Google Maps) chỉ nhận tọa độ tĩnh lúc mở và **không thể theo dõi thời gian thực**, người dùng rất dễ mất dấu dịch vụ.
  - Khi người dùng bấm "Điều hướng ứng dụng ngoài", hệ thống sẽ hiển thị **Hộp thoại Cảnh báo Rủi ro (Risk Confirmation Modal)**:
    > *"Dịch vụ này là dịch vụ lưu động và đang di chuyển liên tục. Ứng dụng bản đồ bên ngoài sẽ không thể cập nhật vị trí xe theo thời gian thực. Bạn có chắc muốn tiếp tục mở ứng dụng ngoài không?"*
    > - Nút 1 (Ưu tiên): **"Tiếp tục dùng điều hướng LOCA (Khuyên dùng)"**
    > - Nút 2: **"Vẫn mở bản đồ ngoài"**

---

## 3. Thiết Kế Kiến Trúc & Các Thành Phần Triển Khai

### 3.1. Frontend Web Client (`apps/web`)

```
apps/web/src/
├── services/
│   ├── map.service.ts              # Bổ sung getDirections(origin, destination, vehicle)
│   └── navigation.service.ts       # Quản lý State điều hướng, đo khoảng cách, threshold reroute
├── ui/
│   ├── components/
│   │   ├── GoongMap.vue            # Bổ sung Source & Layer GeoJSON Route, drawRoute, clearRoute
│   │   ├── NavigationHudBar.vue    # [MỚI] Thanh HUD nổi điều hướng (km, phút, nút Hủy, chuyển phương tiện)
│   │   ├── NearApproachCard.vue    # [MỚI] Thẻ điều hướng cự ly gần (<100m, mũi tên, đếm lùi)
│   │   ├── ServiceDetailBottomPanel.vue # Tách 2 nút: "Điều hướng LOCA" & "Bản đồ ngoài"
│   │   └── ExternalNavWarningModal.vue  # [MỚI] Hộp thoại cảnh báo rủi ro khi điều hướng ngoài xe lưu động
│   └── pages/
│       └── HomePage.vue            # Tích hợp luồng điều hướng, quản lý activeNavigation
```

### 3.2. Cấu Trúc Dữ Liệu Quản Lý Tuyến Đường (State Management)

```typescript
export interface NavigationSession {
  isActive: boolean;
  serviceId: string;
  serviceName: string;
  locationType: 'fixed' | 'mobile';
  destinationCoords: [number, number]; // [lng, lat]
  vehicle: 'bike' | 'car';
  routeCoordinates: [number, number][]; // LineString
  distanceMeters: number;
  durationSeconds: number;
  distanceText: string;
  durationText: string;
  isNearApproach: boolean; // true khi khoảng cách <= 100m
  lastRerouteTime: number;
  lastRerouteTarget: [number, number];
}
```

### 3.3. Tối Ưu Render Trên GoongJS

- Tuyến đường được vẽ dưới dạng GeoJSON `FeatureCollection` gồm:
  - **Lớp Vỏ Ngoài (Route Casing)**: Màu trắng `#FFFFFF`, độ rộng `8px`, bo góc `round` tạo độ tương phản cao trên cả nền bản đồ sáng lẫn tối.
  - **Lớp Ruột (Route Inner)**: Màu thương hiệu LOCA `#0F6E56` (Teal 600), độ rộng `5px`, hiệu ứng chuyển tiếp mượt mà.
- Khi điều hướng: Tự động zoom và căn lề bản đồ (`fitBounds`) để luôn hiển thị trọn vẹn cả người dùng và cơ sở dịch vụ trên màn hình.

---

## 4. Kế Hoạch Triển Khai Phân Kỳ (Implementation Roadmap)

| Giai đoạn | Nội dung thực hiện | Kết quả mong đợi |
| --- | --- | --- |
| **P1. API Service & State** | Bổ sung hàm `getDirections` trong `map.service.ts` kết nối endpoint backend `/directions`. Xây dựng reactive store/state quản lý phiên điều hướng. | Gọi API nhận lộ trình GeoJSON chuẩn xác. |
| **P2. Map Route Rendering** | Nâng cấp `GoongMap.vue`: Thêm hàm `drawRoute(lineString)`, `clearRoute()`, highlight điểm đầu/cuối, fitBounds. | Vẽ đường đi sắc nét trên bản đồ Goong. |
| **P3. UI Navigation HUD** | Xây dựng component `NavigationHudBar.vue` (thời gian, km, nút hủy) và `NearApproachCard.vue` (cự ly gần <100m với mũi tên lớn). | Giao diện điều hướng chuyên nghiệp chuẩn Design System. |
| **P4. Popover & External Nav** | Bổ sung nút "Điều hướng LOCA" và "Bản đồ ngoài" trên Popover ghim bản đồ & Bottom Sheet. Tạo Modal cảnh báo khi mở map ngoài cho xe lưu động. | Người dùng dễ dàng kích hoạt điều hướng từ cả 2 vị trí. |
| **P5. Mobile Real-time Rerouting** | Tích hợp sự kiện WebSocket `service:moved`, kiểm tra ngưỡng di chuyển $\ge 60\text{m}$ và tự động reroute lộ trình bám sát xe lưu động. | Xe chạy đến đâu, đường đi tự động điều chỉnh theo đến đó. |
| **P6. Kiểm thử & Tài liệu** | Kiểm thử đầu cuối với cả xe cố định và xe di động (Simulator), cập nhật tài liệu kiến trúc và task log. | Hệ thống hoạt động trơn tru không lỗi. |
