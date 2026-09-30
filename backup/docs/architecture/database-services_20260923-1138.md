# Kiến trúc Database & Hạ tầng Dịch vụ (`services/`)

## 1. Vai trò và Công nghệ
- **Engine**: PostgreSQL 16 kết hợp tiện ích mở rộng PostGIS.
- **Image**: `postgis/postgis:16-3.4-alpine`.
- **Mục tiêu**: Lưu trữ dữ liệu hệ thống LOCA và hỗ trợ tính toán không gian địa lý (GIS spatial calculations) phục vụ tìm kiếm dịch vụ trong bán kính tọa độ.
- **Cổng mặc định**: `5432`.

---

## 2. Cấu hình Docker Compose (`services/docker-compose.yml`)

```yaml
services:
  postgres:
    image: postgis/postgis:16-3.4-alpine
    container_name: loca-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-loca_user}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-loca_secret_password}
      POSTGRES_DB: ${POSTGRES_DB:-loca_db}
    ports:
      - "${POSTGRES_PORT:-5432}:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-loca_user} -d ${POSTGRES_DB:-loca_db}"]
      interval: 10s
      timeout: 5s
      retries: 5
```

---

## 3. Khả năng không gian địa lý (PostGIS Features)
- Kiểu dữ liệu không gian: `GEOMETRY(Point, 4326)` hoặc `GEOGRAPHY(Point, 4326)`.
- Hàm truy vấn bán kính: `ST_DWithin(location, ST_MakePoint(lon, lat)::geography, radius_in_meters)`.
- Đánh chỉ mục không gian: GiST index trên cột toạ độ (`CREATE INDEX idx_services_location ON services USING GIST (location)`).

---

## 4. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo Docker Compose | Thiết lập PostgreSQL 16 + PostGIS Alpine với persistent volume và healthcheck |
