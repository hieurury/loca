# La bàn điều hướng cự ly gần trên Android

Khi chọn Đường đi dưới 100 m, Flutter mở màn hình điều hướng cự ly gần riêng, mũi tên lớn ở giữa, tên đích và khoảng cách. Có thể trở lại bản đồ tuyến đường hoặc dừng chỉ đường. Khi đang xem bản đồ với tuyến xuất phát từ người dùng và đi vào dưới 100 m, có nút mở lại màn la bàn. Khoảng cách kiểm tra không làm tròn. Dòng khoảng cách trên thẻ là đường thẳng; quãng đường/ETA từ Directions vẫn thuộc tuyến trên bản đồ.

`near_approach.dart` tính bearing trực tiếp từ tọa độ người dùng tới tọa độ mục tiêu, rồi trừ heading đầu điện thoại và chuẩn hóa chênh lệch về vòng ±180°. Chuyển qua Bắc không làm mũi tên xoay một vòng dài. Điểm cuối polyline bám đường không thay thế tọa độ đích. Với dịch vụ di động, thẻ và cờ đích đọc cùng vị trí mới nhất trong kết quả nearby; cập nhật mũi tên không gọi Directions. Mất đích trong kết quả hoặc không tải được nearby mới trong 15 giây sẽ ngừng mũi tên. Đây là kiểm tra độ mới của kết quả đọc, chưa phải đo tuổi riêng của mẫu GPS nhà cung cấp.

`CompassSensor.kt` dùng Android rotation vector qua EventChannel `loca/compass`. Heading tính theo cạnh trên màn hình, đổi hệ trục khi xoay màn hình và bù lệch Bắc từ bằng GeomagneticField tại vị trí bắt đầu đọc. Cảm biến phát tối đa 10 mẫu/giây, ngừng khi app ra nền hoặc đóng chỉ đường. Không thêm package. Cách đổi hệ trục dựa trên [Android SensorManager](https://developer.android.com/reference/android/hardware/SensorManager) và [position sensors](https://developer.android.com/develop/sensors-and-location/sensors/sensors_position).

Điều kiện mũi tên:

- Vị trí nguồn GPS, sai số hữu hạn 0–20 m, tuổi tối đa 60 giây, không nằm quá 5 giây trong tương lai.
- Hướng la bàn mới trong 3 giây, sai số tối đa 20°, chất lượng cảm biến tối thiểu MEDIUM; không dùng hướng di chuyển GPS làm hướng đầu điện thoại. Máy dựng gần thẳng đứng khiến hình chiếu cạnh trên không xác định sẽ ngừng mũi tên.
- Trong bán kính `max(5 m, sai số GPS)`, thẻ thông báo đang trong vùng sai số, không hiển thị hướng bất ổn hoặc tự tuyên bố đã tới. Không kết thúc booking hay xác nhận bàn giao.

Thiếu chất lượng vẫn giữ bản đồ/tuyến và hướng dẫn lấy vị trí hoặc hiệu chỉnh la bàn. Chỉ đăng ký cảm biến khi trong 100 m. Hủy tuyến xóa cả mục tiêu, bỏ đăng ký cảm biến và không cho response tuyến cũ khôi phục UI. Tuyến theo dõi phương tiện của khách không được hiểu là chỉ đường xuất phát từ chính khách.

Nguồn cảm biến hiện chỉ nối Android. iOS/Web giữ bản đồ, không có mũi tên la bàn thiết bị trong thay đổi này. Vị trí mô phỏng không được gắn nhãn GPS hoặc dùng để qua điều kiện bàn giao.

Kiểm thử và giới hạn nghiệm thu: [Task211](../../task/TASK_22.md), [review](../reviews/compass-211/README.md).

Task212 bổ sung nguồn GPS owner duy nhất và màn la bàn riêng. FIXED theo tọa độ đăng ký; MOBILE theo GPS của phiên chủ tài khoản, không dùng tọa độ dịch vụ làm điểm xuất phát của chủ. Xem [nguồn vị trí](account-session-location.md).
