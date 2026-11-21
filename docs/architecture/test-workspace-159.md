# Tài khoản nghiệm thu, tuyến và điều khiển mô phỏng

## Quyết định và ranh giới

Xe buýt tiếp tục là loại hình trong Di chuyển, đúng SRS hiện hành. Taxonomy mô tả dịch vụ thuộc loại nào; tuyến mô tả phạm vi/hướng phục vụ của một phiên bản hồ sơ. Xe buýt và xe du lịch có thể dùng cùng cấu hình tuyến, không cần tạo danh mục riêng chỉ vì có điểm dừng.

Tách khái niệm đường đi với trạm phù hợp với [GTFS Schedule Reference](https://gtfs.org/documentation/schedule/reference/): shapes mô tả chuỗi điểm theo đường xe chạy, stops là địa điểm dừng, stop_times gắn điểm dừng với chuyến theo thứ tự/thời gian. LOCA chỉ tham khảo sự phân biệt này; hiện không triển khai đầy đủ GTFS, lịch chuyến hoặc nhập dữ liệu trạm chính thức.

## Cấu hình hiện hành

`serviceRoute.waypoints`:2–64điểm `[lng,lat]` theo thứ tự. Geometry vẫn dựng ở server từ Goong Directions. Không nhận geometry do client tự khai làm nguồn tin cậy. Xe buýt14 giữ22điểm, hai xe du lịch giữ8/7điểm; các điểm không bị cắt để vừa giới hạn8 cũ.

`serviceRoute.stops` tùy chọn, mặc định rỗng: `{waypointIndex,label?,dwellSeconds?}`. Chỉ số nguyên, không trùng, nằm trong dãy điểm; nhãn tối đa120ký tự, thời gian dừng0–600giây. Không có trường `verified`; client không được tự xác nhận trạm. Xóa điểm cuối bỏ metadata của chính điểm đó, giữ liên kết còn lại. Chỉnh metadata không phá geometry. Các trang Web/Admin gọi đây là điểm dừng tự khai báo.

Hướng mở rộng khi có dữ liệu thực địa: quản lý `Station/StopPlace` độc lập với tên/mã/vị trí/nguồn/xác minh; tuyến có danh sách `RouteStop` tham chiếu station và thứ tự; `Trip/StopTime` chỉ bổ sung khi thật sự cần lịch chuyến. Không nâng điểm định hướng hiện tại thành trạm đã xác minh hoặc tạo các bảng chưa cần dùng. Trước hỗ trợ chèn/sắp xếp điểm tùy ý, thêm định danh điểm ổn định hoặc ánh xạ lại index trong một thao tác.

## Mô phỏng độc lập

Các đoạn Di động của hai xích lô chỉ nằm trong kịch bản mô phỏng, không đưa thành tuyến phục vụ. Vị trí các cửa hàng/khách giữ theo bảng người dùng. Mọi stop ban đầu rỗng vì chưa có điểm nào được user đánh dấu là trạm.

`tools/simulator/control` là công cụ loopback riêng, không gắn với luồng mua/đặt dịch vụ. UI chọn một người/xe, Chạy/Tạm dừng/Tiếp tục/Dừng, tốc độ và trạng thái phát. Chạy hết một lượt thì hoàn tất, không tự đảo polyline hoặc bịa chặng về. Dừng giữ vị trí cuối, chờ request đang phát. Không tự thay activity/capacity/module grant, nhận/hủy/xác nhận yêu cầu.

Directions qua API backend; chỉ vẽ đường khi có kết quả thật. Khởi tạo các chặng theo thứ tự, cache5phút và nhịp220ms; trình biên tập/resolve hồ sơ có khoảng250ms giữa chặng, seed prewarm350ms. Các nhịp này giảm burst, không đảm bảo quota tổng nhiều client hoặc tránh giới hạn60request/phút/IP. Khi quota lỗi, dừng và báo lỗi; không tăng quota, không chạy hàng loạt hoặc dựng đường thẳng thay. Điểm bám đường có thể khác điểm người dùng cung cấp; các điểm gốc vẫn được giữ và engine từ chối lệch quá giới hạn.

Customer không có phiên ACCEPTED không được báo như đã phát GPS: engine báo chưa có bên nhận, không tăng lượt gửi. Presence thành công nhưng private position thất bại phải hiển thị lỗi một phần và giữ đúng điểm đã gửi. Simulation gate backend vẫn được tôn trọng; không đổi nguồn thành GPS để vượt gate.

## An toàn và vận hành

Serverbind127.0.0.1, Host/Origin allowlist, token CSRF theo phiên, body allowlist và tài nguyên static whitelist. State không trả email/password/token đăng nhập. REST key không đi vào control; Maptiles client key chỉ qua API map như ứng dụng chính. File riêng0600, thư mục0700 ngoài Git; instance159 dùng `~/.local/share/loca-test-workspaces/task159/` để không phụ thuộc/tmp. Task157 cũ giữ riêng, không đọc hoặc đổi credentials cũ để khôi phục.

Seed dùng normal auth/register/service/admin approve API, nhận mật khẩu từ attachment riêng; public plan/receipt không chứa mật khẩu hoặc email. Vai trò Admin chỉ gán cho hàng Admin người dùng yêu cầu. Bản xem trước5191 chỉ đọc public plan và khóa mutations, không chứng minh đã có dịch vụ hoặc đường Goong.

Reset và rollout tách biệt: [reset plan](../reviews/test-workspace-159/reset-plan.md) mới là chuẩn bị; [gate158](connection-rollout-158.md) vẫn chưa được duyệt. Không suy diễn việc tạo10account cách ly thành đã xóa, backup hoặc thay đổiDBhiện tại.

Vị trí khách trong Web DEV được cấu hình bằng `VITE_DEV_CUSTOMER_LAT/LNG` do launcher `connections-web.mjs web --instance=159` đọc từ public account plan, không từ email hoặc env file. Chỉ có hiệu lực DEV, nhãn GPS mô phỏng; production luôn dùng thiết bị. Không cấu hình giữ fallback cũ; thiếu/sai một tọa độ thì không dùng điểm khác thay thế. Provider vẫn lấy vị trí dịch vụ chính chủ.
