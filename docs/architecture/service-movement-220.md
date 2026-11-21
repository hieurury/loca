# Chuẩn hóa vận hành dịch vụ và điểm dừng — Task220

## Quyết định đã được người dùng duyệt ngày 20/11/2026

- FIXED/MOBILE là loại vị trí. MOBILE có cách vận hành free (Di động), itinerary (Lộ trình), line (Tuyến).
- Lộ trình: nhà cung cấp chọn nhiều điểm định hướng; khách chỉ thấy cờ Xuất phát/Kết thúc, cùng đường đi. Không có trạm phục vụ giữa đường.
- Tuyến: điểm dừng có tên, mô tả, ảnh, hoạt động và thời gian dừng. Điểm định hướng không mặc nhiên là trạm.
- Đường thủy là lựa chọn dựng đường riêng: nối thẳng từng cặp điểm do nhà cung cấp chọn, giữ thứ tự; marker mô phỏng bám đúng đường nối. Không gọi Directions đường bộ hoặc mô tả đây là đường thủy đã được xác minh.
- Du thuyền Ninh Kiều thuộc Lộ trình. Cứu hộ được chọn FIXED/MOBILE theo đối tượng đăng ký; không tự đổi hồ sơ hiện hành.

## Mô hình và tương thích

Giữ cột hiện có; mở rộng connection_details JSONB, không migration. movementPattern nằm trong hồ sơ vận tải; serviceRoute.vehicle cho phép boat bên cạnh car/bike. Giữ waypoints dạng [lng,lat] để không phá các client; thêm waypointIds ổn định song song, stops tham chiếu waypointId và giữ waypointIndex tương thích. Server xác nhận hai tham chiếu khớp nhau. Điểm dừng có id, label, description, imageUrls, activities, dwellSeconds (null = chưa khai báo).

Hồ sơ cũ schemaVersion2 vẫn đọc được và không tự chuyển thành Tuyến chỉ vì có hình học. Khi chỉnh, provider chọn cách vận hành rõ ràng; không tự sinh trạm/ảnh/thời lượng. Mở rộng cùng schemaVersion2 theo cách thêm trường tùy chọn, có movementSchemaVersion1 cho mô hình mới; bộ kiểm tra chỉ bắt ràng buộc mới khi có movementPattern. Không tạo bản sao hình học hoặc kiểu vị trí trong JSONB.

Loại vị trí được chuẩn hóa ở API trên hồ sơ hiệu lực sau khi ghép PATCH. MOBILE luôn base_location=null; tọa độ khởi tạo/hiện tại thuộc presence, không biến thành điểm cơ sở. FIXED phải có điểm đăng ký. Lộ trình/Tuyến bắt buộc MOBILE; Di động không có serviceRoute. Bộ quyền chọn vị trí trả cùng descriptor loại dịch vụ, không dựa vào tên dịch vụ; các loại vận tải hành khách đang đại diện phương tiện chỉ MOBILE, loại hỗn hợp/cứu hộ giữ cả hai. Không tự cấp module hoặc sửa booking.

## Phạm vi triển khai

API validator/resolve route, tạo-sửa-duyệt và descriptor; Web wizard/chọn cách vận hành/editor điểm dừng/hiển thị công khai; Admin preview/giả lập; Flutter form/hiển thị đường và cờ/trạm. Dùng upload ảnh hiện có, duyệt cùng version hồ sơ. Giả lập chỉ qua ADMIN còn hiệu lực, thời gian dừng độc lập trạng thái kinh doanh; pause/resume giữ thời gian chờ còn lại, không bỏ trạm khi tick dài hoặc đường tự giao.

Chỉ thay hồ sơ phát triển được người dùng duyệt qua luồng hồ sơ; không tạo tài khoản, không sửa nguồn credential, không migration/commit/deploy. Không tự bịa đường về bến, giờ xuất chuyến, tên trạm thực tế hoặc ảnh còn thiếu. Không bật lại công cụ giả lập loopback dùng credential owner.

## Kiểm chứng và khôi phục

- Unit/integration cách ly: FIXED/MOBILE khi create/PATCH/approve, cross-field, waypointId, ảnh/giới hạn; boat không gọi Directions, geometry đúng thứ tự, road không fallback đường thẳng.
- Giả lập: published/configured boat bám đường; tuyến dừng đúng thứ tự, đầu/cuối, pause/resume; ADMIN hết hạn dừng.
- Web/Admin builds và regression, Flutter analyzer/widget tests. Quan sát browser desktop/390px và Flutter thiết bị nếu có; ghi rõ giới hạn thiết bị.
- Không thử bằng ghi dữ liệu bền vững vào DB chính. Review diff theo file giữ thay đổi có sẵn; hồ sơ công bố cũ còn nguyên cho tới khi bản mới được duyệt.

## Thiết kế giao diện

Giữ thương hiệu/token hiện có. Câu hỏi chính: dịch vụ đứng tại chỗ hay di chuyển, và nếu di chuyển thì khách nhận biết đường/điểm đón ra sao? Chọn loại vị trí trước cấu hình. Một trình dựng đường, danh sách điểm cùng thứ tự; chỉ Tuyến có biểu mẫu trạm; thông báo đổi loại cần xử lý nháp không hợp lệ, không tự xóa. Cờ xanh/đỏ có nhãn chữ; ảnh lỗi có fallback. Operate, nền đặc, điều khiển tối thiểu44px, bố cục một cột trên390px. Không dựng shell mới.


## Chuẩn hóa dữ liệu phát triển — 21/11/2026

Chuẩn bị snapshot mới bằng `tools/acceptance/service-movement-prepare-220.mjs`: mặc định không gọi Directions cho hai xe du lịch đường bộ, giữ ở danh sách deferred. Đường thủy được dựng với adapter luôn ném lỗi nếu có lời gọi Directions; toàn bộ đường thủy xử lý nội bộ. Cờ `--allow-road-directions` chỉ được dùng sau khi user đồng ý riêng việc gửi các điểm hai xe du lịch tới Goong Directions.

`tools/acceptance/service-movement-apply-220.mjs` mặc định chỉ in kế hoạch; `--apply` tạo các version PENDING mới trong transaction đã rehearsal ROLLBACK, rồi duyệt qua API bằng đúng ADMIN hiện hành. Không đăng nhập owner/không dùng phiên điện thoại. Các bản cũ giữ nguyên; mỗi bản mới có audit chuẩn bị và audit phê duyệt. Script chỉ đọc credential ADMIN cần thiết trong nguồn riêng và không ghi credential vào receipt hoặc log. Không có migration.

Đã áp đủ tám hồ sơ: hai xích lô/hai giao hàng là free; Xe buýt14 là line với22trạm; Du thuyền Ninh Kiều là itinerary/boat với12điểm; hai xe du lịch thành phố1/3 là itinerary/car với8/7điểm, không trạm. Thời lượng0placeholder cũ của bus (Task206 ghi do thiếu thông tin) chuyển thành null, không bịa thời lượng mới. Người dùng đã cho phép gửi điểm hai xe du lịch tới Goong ngày21/11/2026; cả hai được duyệt version3, giữ version2. Tất cả FIXED, đặc biệt Cứu hộ24h, giữ nguyên. Receipt đợt hai `/tmp/loca220-tour-normalize-receipt.json`, đối chiếu hiện hành `/tmp/loca220-final-verification.json`; receipt tạm sáu hồ sơ phiên trước không còn sau khởi động lại môi trường, không dựng lại. Không chép dữ liệu nhạy cảm vào repo.


## Kiểm chứng bổ sung

Đã chạy ca thật giới hạn qua Admin API trên Du thuyền hiện có:12điểm trùng hoàn toàn hình học công bố, đã quan sát vị trí thay đổi và tạm dừng giữ nguyên; dừng mode xác nhận0override tài khoản/dịch vụ, online và trạng thái được trả về ban đầu. Không owner login, tài khoản mới, booking hoặc gọi Directions. Receipt `/tmp/loca220-waterway-live-check.json`; script `tools/acceptance/service-movement-simulation-220.mjs --run` chỉ chạy khi du thuyền đang idle/AVAILABLE và không có phiên giả lập khác.

Sau đợt hai, DB xác nhận14users/13services/12published/0PENDING và8hồ sơ MOBILE chuẩn hóa,8audit chuẩn bị. API công khai trả hình học143/154tọa độ đúng kết quả Directions và8/7điểm khai báo; bản cũ còn APPROVED. Đợt cuối không thay mã nguồn hoặc chạy giả lập; các kiểm thử trước được ghi riêng tại tài liệu review.
