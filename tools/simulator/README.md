# LOCA Realtime Mobile Service Simulator Engine v2.0

Công cụ CLI tương tác (Interactive Terminal UI) giả lập di chuyển thời gian thực cho các dịch vụ lưu động LOCA.

---

## 1. Điểm nổi bật trong bản thiết kế v2.0

1. **Thuật toán Arc-Length Geodesic Interpolation**:
   - Phân bổ bước di chuyển hoàn toàn đều đặn theo chiều dài cung đường thực tế dọc theo mạng lưới đường phố Goong Maps.
   - Loại bỏ triệt để hiện tượng xe bò chậm / giật cục khi qua các khúc cua có mật độ điểm polyline dày đặc.
2. **Chế độ Lộ trình Khép kín 2 Chiều (`roundtrip`)**:
   - Tự động truy vấn Goong Directions cả chặng đi ($A \to B$) và chặng về ($B \to A$) theo đúng phân luồng giao thông thực tế (không chạy lùi ngược chiều trên đường có dải phân cách/đường 1 chiều).
3. **Điểm dừng Thương mại / Phục vụ Khách (`dwellSeconds`)**:
   - Tự động dừng xe phục vụ khách tại các trạm đích với đồng hồ đếm ngược chân thực trước khi chuyển chặng tiếp theo.
4. **La bàn & Góc quay Hướng di chuyển (`Bearing 0° - 360°`)**:
   - Hiển thị mũi tên la bàn động (`↑ ↗ → ↘ ↓ ↙ ← ↖`) và phương vị địa lý chuẩn xác.
5. **Bộ đệm lộ trình thông minh (`.route-cache.json`)**:
   - Lưu trữ các tuyến đường Goong đã giải mã, giúp khởi động tức thì, chống quá tải quota và hoạt động ổn định khi mạng chập chờn.
6. **Tự động kết nối lại (Auto-Reconnect) & Dual-layer JWT Token**:
   - Tự động phát hiện khi Backend Server bật sau hoặc bị khởi động lại để kết nối lại mà không bị treo.
7. **Tối ưu Web Client (Coordinate Lerp)**:
   - Bản đồ Web (`GoongMap.vue`) tích hợp trượt tọa độ mượt mà bằng JavaScript `requestAnimationFrame`, xe lướt nhẹ nhàng bám mặt đường mà không gây lắc giật khi pan/zoom.

---

## 2. Cách chạy ứng dụng

Từ thư mục gốc dự án `Projects/`:
```bash
# Cách 1: Chạy trực tiếp qua bash script
./simulate-mobile.sh

# Cách 2: Chạy trực tiếp bằng node
node tools/simulator/simulate.js

# Hoặc chỉ định API Server khác nếu cần
node tools/simulator/simulate.js --api=http://localhost:3000

# Chế độ chạy ngầm (Headless / CI / Docker)
node tools/simulator/simulate.js --headless
```

---

## 3. Bảng điều khiển & Phím tắt tương tác

Khi chạy trong terminal tương tác, ứng dụng hiển thị bảng điều khiển trực quan cập nhật theo thời gian thực:

| Phím tắt | Chức năng | Mô tả chi tiết |
| :--- | :--- | :--- |
| `[1..N]` | **Chọn / Bỏ chọn xe** | Bật hoặc tắt xe số tương ứng trong danh sách điều khiển. |
| `[A]` | **Chọn tất cả** | Đảo trạng thái chọn tất cả xe hoặc bỏ chọn toàn bộ. |
| `[S]` hoặc `[Space]` | **Bắt đầu (Start)** | Đăng nhập tài khoản xe và bắt đầu phát tọa độ di chuyển. |
| `[P]` | **Tạm dừng (Pause)** | Giữ nguyên xe tại vị trí hiện tại trên bản đồ, ngừng gửi nhịp tick. |
| `[R]` | **Tiếp tục (Resume)** | Tiếp tục hành trình từ vị trí đang tạm dừng. |
| `[T]` | **Bật/Tắt hoạt động** | Chuyển đổi trạng thái Online (`AVAILABLE`) ⇄ Offline (`OFFLINE`). |
| `[D]` | **Dừng đỗ phục vụ** | Ép xe dừng đỗ phục vụ khách tại chỗ hoặc hủy dừng để đi tiếp ngay. |
| `[W]` | **Nhảy chặng (Skip)** | Lập tức chuyển sang chặng tiếp theo trong lộ trình. |
| `[+]` / `[-]` | **Tăng / Giảm tốc độ** | Tăng hoặc giảm vận tốc (+/- 5 km/h) của các xe được chọn. |
| `[X]` | **Dừng & Hủy (Reset)** | Dừng di chuyển và đưa xe về lại điểm xuất phát ban đầu. |
| `[C]` | **Làm mới màn hình** | Xóa màn hình và vẽ lại giao diện bảng điều khiển. |
| `[Q]` hoặc `[Ctrl+C]` | **Thoát an toàn** | Dừng tất cả các xe, phục hồi con trỏ terminal và thoát ứng dụng. |

---

## 4. Các thông số theo dõi thời gian thực

- **Trạng thái**: `[ĐANG CHẠY]`, `[ĐỖ XE (15s)]`, `[TẠM DỪNG]`, `[ĐÃ DỪNG]`, `[KẾT NỐI LẠI...]`.
- **Thanh tiến độ**: Đoạn `[████████░░░░] 67% L1` kèm mã chặng hiện tại (`L1`, `L2`).
- **Hướng & Tọa độ la bàn**: Mũi tên la bàn `🧭 ↘SE 135°` kèm tọa độ GPS `latitude, longitude`.
- **Tuyến đường**: Điểm xuất phát và điểm đến của chặng hiện tại (ví dụ: `Trần Văn Hoài ➔ 30 Tháng 4`).
- **Vận tốc**: Vận tốc thiết lập tính bằng `km/h`.
- **Mã HTTP**: Mã phản hồi từ API Server (`200 OK` hoặc mã lỗi nếu có sự cố mạng).
- **Nhật ký hoạt động (Activity Log)**: Lưu trữ 6 sự kiện mới nhất (login, cập nhật vị trí, đổi tốc độ, dừng phục vụ).

---

## 5. Cách thêm tuyến đường giả lập mới

Chỉ cần tạo thêm 1 file JSON trong thư mục `tools/simulator/configs/`, ví dụ `route-mobile-3.json`:
```json
{
  "id": "mobile-3",
  "name": "Xe Bánh Mì Nóng Giòn Cần Thơ",
  "serviceId": "<UUID của dịch vụ>",
  "ownerEmail": "mobile.bread@loca.vn",
  "ownerPassword": "Mật khẩu của chủ dịch vụ",
  "speedKmH": 20,
  "intervalMs": 2500,
  "mode": "roundtrip",
  "dwellSeconds": 15,
  "useGoongDirections": true,
  "origin": {
    "lat": 10.035000,
    "lng": 105.772000,
    "label": "Trạm A (Đường 30 Tháng 4)"
  },
  "destination": {
    "lat": 10.038000,
    "lng": 105.776000,
    "label": "Trạm B (Công viên Lưu Hữu Phước)"
  }
}
```
CLI sẽ tự động quét và nạp xe mới vào bảng điều khiển mà không cần sửa code.
