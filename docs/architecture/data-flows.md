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

## 3. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo sơ đồ luồng dữ liệu | Ghi nhận luồng Health Ping hiện tại và phác thảo luồng PostGIS spatial query |
