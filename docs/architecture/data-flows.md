# Luồng dữ liệu hệ thống LOCA (`docs/architecture/data-flows.md`)

## 1. Luồng kiểm tra trạng thái máy chủ (Health Ping Flow)
Luồng hiện tại đang hoạt động giữa Web Client và Backend API:

```text
[Web Client (HomePage.vue)]
       |
       | 1. HTTP GET /ping
       v
[NestJS HealthController]
       |
       | 2. Gọi getPing()
       v
[HealthService]
       |
       | 3. Trả về { status: "ok", message: "pong", time: ISO }
       v
[Web Client UI] -> Cập nhật Pinia Store & StatusBadge sang 'Online'
```

---

## 2. Luồng tìm kiếm dịch vụ địa phương theo bán kính (Dự trù)

```text
[User Client (Web/Mobile)]
       |
       | 1. Gửi toạ độ hiện tại (latitude, longitude, radius_meters)
       v
[NestJS ServicesController]
       |
       | 2. Query PostGIS: ST_DWithin(location, ST_MakePoint(lon, lat)::geography, radius)
       v
[PostgreSQL + PostGIS]
       |
       | 3. Trả về danh sách dịch vụ kèm khoảng cách được tính toán (ST_Distance)
       v
[User Client] -> Hiển thị các điểm ghim (markers) trên bản đồ thời gian thực
```

---

## 3. Luồng giả lập di chuyển & Đồng bộ vị trí thời gian thực (Simulator Realtime Flow)

```text
[Simulator CLI (simulate.js)]
       |
       | 1. Goong Directions API: Tìm tuyến đi/về (Roundtrip) & nội suy Arc-Length đều đặn
       v
[Simulator Engine v2]
       |
       | 2. Gửi vị trí GPS định kỳ: PATCH /services/:id/presence { latitude, longitude, accuracyM }
       v
[NestJS ServicesController & ServicePresence]
       |
       | 3. Cập nhật bảng service_presence (live_location, location_updated_at)
       v
[PostgreSQL PostGIS]
       ^
       | 4. Polling lân cận 2.5s: GET /services/nearby?lat=...&lng=...&radius=...
       |
[Web Client (GoongMap.vue)]
       |
       +--> 5. Smooth JS Coordinate Lerp (requestAnimationFrame) trượt mượt mà marker dọc mặt đường
```

---

## 4. Luồng định vị thời gian thực đa tầng (Redis Geospatial + WebSocket Push - Đang triển khai)

```text
[Simulator / Driver App]
       |
       | 1. Push GPS (1-2s): WebSocket 'driver:ping_location' hoặc PATCH /presence
       v
[NestJS Tracking Gateway]
       |
       +---> 2. Ghi RAM cực nhanh ($O(\log N)$): GEOADD loca:geo:services & HSET metadata (TTL 60s)
       |
       +---> 3. Publish Redis Pub/Sub: channel 'loca:chan:location_updated'
       |
       +---> 4. Broadcast qua WebSocket Room theo Geohash tới Web/Mobile Client (độ trễ < 50ms)
       |
[Write-Behind Worker]
       |
       +---> 5. Flush định kỳ mỗi 20s: Bulk UPDATE tọa độ bền vững vào PostgreSQL service_presence
```

---

## 5. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo sơ đồ luồng dữ liệu | Ghi nhận luồng Health Ping hiện tại và phác thảo luồng PostGIS spatial query |
| 2026-10-16 | Bổ sung luồng giả lập di chuyển thời gian thực | Mô tả luồng Goong Directions, Arc-Length simulation, Service Presence PATCH và Web Client Smooth Lerp |
| 2026-10-16 | Bổ sung luồng Redis Geospatial + WebSocket | Thiết kế luồng truyền thông thời gian thực độ trễ thấp (< 50ms) kết hợp Redis In-Memory và cơ chế Write-Behind |
