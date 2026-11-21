# Du lịch — quyết định dữ liệu hiện hành

## Mô hình được duyệt

Sáu bảng TOURISM_PLACE, TOURISM_PLACE_PROFILE, TOURISM_CATEGORY, TOURISM_PLACE_CATEGORY, TOURISM_MEDIA và TOURISM_PLACE_REPORT. USER hiện có là tham chiếu duy nhất sang phân hệ cũ. Không liên kết SERVICE. Profile bắt buộc 1–1, place_id đồng thời PK/FK; tạo cùng transaction. Admin sửa trực tiếp, không revision/snapshot, nguồn, import batch/item hoặc lịch sử nhập.

## Hợp đồng GeoJSON

Danh sách trả FeatureCollection, chi tiết trả Feature. id là ID địa điểm; geometry là Point WGS84 [longitude, latitude]. properties gồm name, alternative_names, categories, address, administrative_area, summary, description, opening_hours, admission, phone, email, website, visit_notes, operation_status, recognition, media và verification công khai. boundary/entrance_location là geometry phụ. Không có version_no, sources hoặc revision ID. Không trả created_by/updated_by/verified_by nội bộ, báo cáo hay dữ liệu xem trước. DRAFT/HIDDEN không xuất công khai.

## Nhập và cập nhật

CSV/XLSX/GeoJSON/JSON ánh xạ về cùng dữ liệu chuẩn, không phụ thuộc tỉnh. Kiểm tra hệ tọa độ, định dạng, trùng và quyền ảnh trước xem trước. Dữ liệu xem trước tạm thời; xác nhận tái kiểm tra và ghi transaction, không lưu bảng nhập. Tạo mới DRAFT; cập nhật trực tiếp bản hiện hành có kiểm tra updated_at để tránh ghi đè cạnh tranh. Thiếu trường không tự xóa. Không khẳng định nhập lại luôn idempotent nếu không có ID ổn định: phải đối chiếu ID LOCA hoặc xử lý ứng viên trùng trước áp dụng.

Unique(place_id,category_id), một profile/điểm và tối đa một ảnh bìa/điểm. PUBLISHED bắt buộc location, name, category. Sửa point/profile/media/category nhất quán. Báo cáo chỉ tham chiếu place, không lưu nội dung điểm khi gửi; admin phải đối chiếu hồ sơ hiện tại và bằng chứng người gửi. Không thể khôi phục nội dung cũ từ mô hình này; sửa sai bằng cập nhật trực tiếp đã xác minh.

## Tác động và thứ tự

Chỉ thay tài liệu trong bước 1, không runtime/DB/migration/dependency. Các lớp và quan hệ ngoài TOURISM được bảo toàn. Các hình/schema đề xuất revision trước đây giữ như bản cũ, tài liệu hiện hành chỉ trỏ sơ đồ profile. Thứ tự tiếp theo: schema/API và quyền quản trị → nhập file → GeoJSON/UI Du lịch mặc định → báo cáo/nghiệm thu. Chỉ triển khai khi sang bước tương ứng; không tự apply migration.

## Bàn giao bước API quản trị

Hợp đồng route, validation và giới hạn kiểm chứng tại [API quản trị Du lịch](tourism-admin-api.md). SQL được chuẩn bị riêng; không chạy tự động ở startup.
