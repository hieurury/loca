# Du lịch — API quản trị, bước 2

## Phạm vi

Module `apps/api/src/tourism/` dùng DataSource transaction giống phân hệ kết nối hiện có, không dùng synchronize hoặc tự chạy SQL. Migration chuẩn bị tại `apps/api/src/database/migrations/20261031_tourism.sql`: đúng 6 bảng Du lịch đã duyệt, không có revision, source record hoặc lịch sử nhập. Bảng report được chuẩn bị về cấu trúc; API báo cáo thuộc bước sau.

Mọi route dưới đây yêu cầu JWT và role ADMIN qua guard; service kiểm tra lại role ADMIN, status ACTIVE, deleted_at IS NULL trong database. USER/Guest không có quyền ghi. Chưa có giao diện, chức năng nhập file hoặc API khám phá công khai ở bước này.

## Route

Prefix: `/admin/tourism`. API REST không gắn phiên bản trong URL.

| Method | Route | Chức năng |
|---|---|---|
| GET | /categories | Danh sách phân loại, gồm đang/ngừng hoạt động |
| POST | /categories | Tạo phân loại |
| PATCH | /categories/:id | Sửa tên/mã/mô tả hoặc ngừng hoạt động; cần expected_updated_at |
| GET | /places | Danh sách phân trang, lọc/tìm kiếm |
| GET | /places/:id | Hồ sơ địa điểm, phân loại và ảnh |
| POST | /places | Tạo địa điểm + profile cùng transaction, trạng thái DRAFT |
| PUT | /places/:id | Thay toàn bộ profile và bộ phân loại/ảnh, giữ ID địa điểm |
| PATCH | /places/:id/publication | PUBLISHED hoặc HIDDEN; đối chiếu thời điểm sửa |

Không có endpoint DELETE. API quản trị trả object hồ sơ và metadata nội bộ cho admin; các trường không gian bên trong profile là GeoJSON geometry. API khám phá công khai FeatureCollection/Feature theo hợp đồng đã duyệt sẽ được thực hiện ở bước phục vụ bản đồ; không được coi response quản trị là response công khai.

## Input và output

Tạo địa điểm: `{profile, category_ids?, media?}`. Profile có các trường theo từ điển; `name` bắt buộc, `location` có thể null khi nháp. Mọi trường chưa hỗ trợ đều bị từ chối. Tạo thành DRAFT; công khai phải có Point, tên và ít nhất một phân loại.

PUT cần `{expected_updated_at, profile, category_ids, media}`. Đây là thay thế đầy đủ, không phải merge PATCH: các trường profile tùy chọn bỏ qua được xóa về null/mảng rỗng; category_ids và media bắt buộc hiện diện để tránh xóa ngầm do thiếu collection. Nhập file ở bước sau phải merge trường hiện hành trước khi sử dụng thao tác thay thế, không lấy thiếu cột làm lệnh xóa.

expected_updated_at là timestamp từ response mới nhất, ISO UTC có ba chữ số milliseconds. Xung đột trả 409; thời điểm mới tăng ít nhất một millisecond sau mỗi lần lưu. Mốc này chỉ chống ghi đè cạnh tranh, không tạo hệ thống phiên bản/lưu nội dung cũ.

Media mới không gửi id; ảnh hiện có gửi đúng id thuộc địa điểm. Ảnh bỏ khỏi danh sách bị gỡ trong transaction. Không cho đưa ID ảnh địa điểm khác vào. Tối đa một ảnh bìa, bắt buộc căn cứ sử dụng và URL http/https. Không thực hiện tải URL server-side. Ảnh giữ lại bảo toàn created_by/created_at.

Xác minh mới thuộc admin hiện tại; không được giả mạo người xác minh khác. Bản xác minh của admin khác chỉ được giữ lại nguyên nội dung nếu đã có trong profile hiện hành.

Danh sách: `page` mặc định 1, `limit` mặc định 20, tối đa 100; `q`, `publication_status`, `category_id`, `bbox=west,south,east,north`. Tìm tên có dấu như dữ liệu hiện hành, chưa hỗ trợ tìm không dấu. bbox chưa hỗ trợ qua đường đổi ngày. Response `{items,total,page,limit}`; đây là API quản trị, có thể thấy nháp/ẩn.

Category POST: `{code,name,description?,is_active?}`; code chữ thường/số và dấu gạch ngang. PATCH nhận các trường này và expected_updated_at. Phân loại đã ngừng được giữ ở địa điểm đang dùng nhưng không gán mới. Không có thao tác xóa.

Publication: `{publication_status:'PUBLISHED'|'HIDDEN',expected_updated_at,hidden_reason?}`. HIDDEN bắt buộc lý do; PUBLISHED xóa hidden_reason. Sửa profile của điểm đang PUBLISHED không được bỏ tọa độ/phân loại; admin phải ẩn trước nếu muốn lưu thông tin chưa đủ.

## Ràng buộc và lỗi

- Profile dùng place_id đồng thời PK/FK. Constraint trigger deferred buộc mỗi place có profile ở cuối transaction; kiểm tra cả parent cũ/mới khi thay liên kết. Không thêm bảng lịch sử.
- Spatial columns có SRID 4326; Point theo kinh/vĩ độ. Boundary Polygon/MultiPolygon có vòng khép kín; PostgreSQL/PostGIS kiểm tra topology khi lưu. Các cấu trúc lịch, giá, hành chính, công nhận và xác minh được validation chặt ở API.
- Unique category code, khóa ghép địa điểm–phân loại, unique ảnh bìa. FK user/place/category không cascade mất dữ liệu cũ.
- Ghi profile, phân loại, ảnh, publication và metadata trong transaction. Khóa place trước sửa; khóa phân loại để tránh race ngừng hoạt động khi gán.
- 400: input/tham chiếu/điều kiện công khai sai; 403: không phải ADMIN ACTIVE; 404: không có địa điểm/phân loại; 409: stale timestamp, trùng mã hoặc cạnh tranh cập nhật; 503: schema chưa áp. Lỗi DB đã biết được chuyển thông báo chung, không trả câu SQL cho client.

## Kiểm chứng và giới hạn

- API build đạt; 26 test Du lịch đạt (validation, tọa độ/ranh giới, giờ/giá, trường không hỗ trợ, stale update, quyền ADMIN, thiếu schema, công khai, media và phân loại).
- Toàn bộ 240 test API/16 file đạt. Lần đầu sandbox chặn socket HTTP của test có sẵn; chạy lại ngoài sandbox với quyền được cấp đạt. Không sửa test có sẵn để né lỗi môi trường.
- Các test service dùng transaction/query giả lập, chưa chứng minh SQL chạy được hoặc rollback trên PostgreSQL thật. Chưa chạy migration vào database hiện tại hoặc database cách ly, chưa nghiệm thu HTTP end-to-end với JWT/DB thật. Chưa tuyên bố hoàn thành vận hành.

## Bước nghiệm thu tiếp theo

Chuẩn bị PostgreSQL/PostGIS cách ly được cho phép; áp migration chỉ vào database đó, dùng user fixtures không sao chép dữ liệu nhạy cảm. Kiểm tra tạo/sửa/profile1–1, deferred constraint, publish/hide, rollback media/category sai, mã trùng, competing updates, USER/Guest bị từ chối, đọc lại sau restart. Chỉ sau nghiệm thu và phê duyệt môi trường đích mới áp vào DB hiện tại. Không tự chạy migration từ thao tác build hoặc khởi động app.
