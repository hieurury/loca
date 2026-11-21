# Task158 — Tiến độ nghiệm thu bổ sung

Ngày 2026-10-30; chỉ môi trường cách ly Task157. Database hiện tại giữ nguyên.

- API: 202/202 tests, build đạt.
- [Tương thích HTTP](compatibility.json): 24/24; đăng ký/duyệt v1, cập nhật v2 giữ hồ sơ công khai cũ tới khi duyệt, hồ sơ rỗng, ride legacy và cách ly namespace. Capacity ride giữ sau xác nhận gặp mặt, giải phóng khi provider chủ động ready; không thay quy tắc để làm test đạt.
- [Toàn vẹn SQL](integrity.json): hai FK validated; thử profile khác dịch vụ và module không tồn tại bị từ chối, transaction rollback. Migration chỉ áp DB cách ly.
- Browser: Goong tiles, autocomplete và place detail thật; chọn Đại học Cần Thơ và Bến Ninh Kiều, tạo nhu cầu lấy hộ công khai thành công, mở lại phiên thấy hai marker. Không dùng GPS thiết bị và không thực hiện giao dịch thật.
- [Ảnh phiên đã tạo](live-map-collection.png).
- [Sơ đồ khái niệm](../connection-upgrade-158/local-connections-concepts.svg), [StarUML](../../product/CLASS_DIAGRAM.mdj): model cũ nguyên vẹn, model bổ sung có IDs duy nhất và references hợp lệ. Chưa mở render bằng StarUML.

## Kiểm chứng cuối

- [Cạnh tranh taxonomy](taxonomy-concurrency.json): 10/10, dùng HTTP và khóa PostgreSQL thật, quan sát request chờ. Đăng ký thắng trước thì quản trị không thể đổi nghĩa loại đã dùng; quản trị ngừng loại trước thì đăng ký bị từ chối, không để dịch vụ mồ côi; tạo loại và đổi mã danh mục cha được tuần tự hóa.
- [API độc lập](api-invariants.json): 14/14; [PostgreSQL](postgres-invariants.json): 25/25; toàn bộ thay đổi SQL kiểm tra được rollback.
- API202/Web142 tests; API/Web/Admin build đạt. Cảnh báo chunk Goong và import động/tĩnh còn tồn tại; không làm build thất bại.
- [Preflight database hiện tại](current-release-preflight.json): READ ONLY; không profile sai chủ/thiếu, không mã module lạ, schema mới chưa tồn tại. Không chứng minh quyền role API sau migration vì schema chưa được tạo.
- [Preflight cách ly](isolated-release-preflight.json): columns, constraints và indexes khớp [signature](workflow-schema-signature.json); USAGE và từng quyền SELECT/INSERT/UPDATE/DELETE đã kiểm tra với role chạy cách ly.
- [Diễn tập migration](migration-rehearsal.json): restore **schema-only** của database hiện tại sang DB mới trong container cách ly, áp cả hai migration hai lần, giữ nguyên cột bảng public, tạo đúng5bảng và validated2FK. Không sao chép dữ liệu thật trong diễn tập này.
- Migration có lock_timeout5giây/statement_timeout60giây; chạm giới hạn phải dừng và xem xét, không tự tăng timeout hay sửa dữ liệu.

## Điểm dừng triển khai

Phần sửa mã/kiểm tra cạnh tranh đã hoàn tất. Chưa áp migration lên loca_db. [Gói chuyển đổi](../../architecture/connection-rollout-158.md) nêu thứ tự và cách khôi phục.

Đề nghị diễn tập backup đầy đủ: đọc loca_db, tạo archive mã hóa với key riêng, restore vào database mới trong container cách ly, so fingerprint mọi bảng, áp migration trên bản restore và so lại dữ liệu. **Chưa thực hiện**: automatic approval review từ chối vì quyền giữ nguyên DB không đồng nghĩa cho phép sao chép toàn bộ dữ liệu có thể nhạy cảm. Không chạy lại hoặc chuyển sang cách sao chép khác. Cần user duyệt rõ phạm vi sao chép này. Chưa có archive/key/full-data clone được tạo từ thao tác bị từ chối.

GPS vật lý và StarUML render chưa nghiệm thu; không phải bằng chứng lỗi mã và không thay cho kiểm tra trên thiết bị/ứng dụng tương ứng. Mobile giữ tạm dừng, không commit/push/deploy.
