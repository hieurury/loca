> **Bản thiết kế cũ:** nội dung kiểm chứng bên dưới được ghi trước khi người dùng yêu cầu đổi sang bản đồ full màn hình/khối nổi. Không dùng các ảnh và 35 tests này để nghiệm thu bản UI mới. Xem [bản xem trước mới](PREVIEW.md).

# Mobile sync 181 — kiểm chứng

## Phạm vi đã triển khai
- Flutter hiện có, một map giữ sống khi đổi lớp/tìm kiếm/chọn địa điểm.
- Header liền khối: nhận diện, tìm kiếm, lớp Du lịch/Dịch vụ/Cả hai, công cụ bản đồ. Thanh điều hướng gắn với khung nội dung.
- Dưới 700px: bản đồ ở trên, một khung danh sách/chi tiết/yêu cầu ở dưới. Từ 700px: map và panel 400px cạnh nhau, cùng cạnh ngoài.
- Du lịch lấy GeoJSON thật, ảnh/credit, danh mục, chi tiết, giá vé/lịch nếu có, chỉ đường và gửi báo thông tin cần sửa.
- Yêu cầu công khai dùng requestCategories và categoryId; ba tab Của tôi/Đang xử lý/Lịch sử; tách discovery khỏi lịch sử cá nhân, giữ lệnh booking và expectedStatus.
- Thực đơn trong chi tiết dịch vụ, chọn số lượng → kiểm tra → gửi. Kiểm tra enabledModules từ backend trước khi tạo; retry giữ cùng key/payload/thời gian nhận. Quán tiếp nhận/từ chối/sẵn sàng, khách hủy có lý do. Đặt món nằm trong cùng tab xử lý/lịch sử.
- Phản hồi trong tài khoản dùng capabilities trước khi tải mine; quyền đánh giá/báo cáo lấy từ server, có phân trang và key retry.
- Không migration, không sửa API/DB/.env/dependency/lockfile. Các thay đổi Mobile đã có trước phiên được giữ.

## Kiểm tra tự động
- flutter analyze --no-pub: không lỗi/cảnh báo.
- flutter test --no-pub: 35 tests đạt (29 có sẵn, 6 mới); gồm retry key+payload, capability đặt món, schema phản hồi chưa có, lịch sử đúng user, GeoJSON và 320px tối/chữ lớn.
- flutter build web --no-pub: đạt.
- git diff --check: đạt trong phạm vi chỉnh sửa.
- Cache build Flutter cũ thiếu đăng ký MapLibre Web; flutter clean và pub get offline tái sinh plugin, dependency/lockfile không đổi.

## Browser QA
- Preview: http://localhost:5186, API http://localhost:3000. API hiện có được khởi chạy phục vụ test, thêm origin preview qua biến runtime; không sửa file cấu hình.
- Dữ liệu thật: Bến Ninh Kiều, Chùa Nam Nhã, Đình Bình Thủy. Dịch vụ đang online trong phạm vi ban đầu: 0, hiển thị đúng trạng thái trống.
- Đã quan sát Goong/ảnh thật/chi tiết, lọc Di tích lịch sử 2 kết quả, tìm Nam Nhã còn 1, đổi lớp giữ bản đồ.
- Đã sửa lỗi quan sát: đăng ký plugin cũ, ảnh thiếu CORS cho canvas (dùng HTML image fallback), camera bị panel che, tỉ lệ marker Web, màu icon navigation và vị trí cuộn khi chuyển nội dung.
- IAB được dùng thay inspector DOM của Taste: Flutter render canvas/platform views; không tuyên bố đo typography DOM bằng inspector. Ảnh từng viewport nằm cùng thư mục.

## Hướng thiết kế và đánh giá
- Achromatic ledger, seed 624004588; không redraw. Giữ Roboto/màu LOCA, chrome chủ yếu trung tính; bản đồ Cần Thơ và ảnh địa điểm là nhận diện.
- Câu hỏi đầu màn hình: quanh đây có địa điểm/dịch vụ nào? Khối lớn là map, sau đó danh sách thật và thao tác chọn.
- Cạnh ngoài thẳng hàng, danh sách là các hàng chung nền; không chia chức năng cùng loại thành nhiều card nổi.
- Số lượng tính từ danh sách đã lọc, không có dữ liệu demo trong app. Zero là 0 và có bước tiếp theo.
- Hạn chế: bản đồ có nhiều POI màu từ Goong; palette bản đồ giữ theo provider. Trạng thái không có dịch vụ giữ khung thay vì dựng dữ liệu.

## Giới hạn nghiệm thu và phần chưa đồng bộ
- Chưa nghiệm thu hai tài khoản thật từ Flutter cho đặt xe/public/đặt món; phần lệnh mới kiểm tra với HTTP mock, không dùng kết quả này thay bằng chứng giao dịch thật.
- Không tạo đơn/báo cáo giả trên DB chính. Chưa GPS thiết bị vật lý, push OS, restore đăng nhập qua lần khởi động ứng dụng.
- Feedback backend ở Task180 chưa được phép áp schema: UI có gate nhưng chưa xác nhận thao tác thật với DB.
- Chưa chuyển toàn bộ form đăng ký/sửa hồ sơ dịch vụ chuyên biệt của Web, luồng COLLECTION/giao nhận, phản hồi/kháng cáo báo cáo và lịch sử báo cáo du lịch sang Mobile. Không tuyên bố Mobile đã tương đương toàn bộ Web/Admin.
- Task181 giữ Đang làm cho đến khi các phần còn lại và nghiệm thu hai role được hoàn tất.

## Ảnh hiện có của hệ thống
- Bến Ninh Kiều: NDS at Vietnamese Wikipedia; CC BY-SA 3.0; nguồn https://commons.wikimedia.org/wiki/File:B%E1%BA%BFn_Ninh_Ki%E1%BB%81u,_C%E1%BA%A7n_Th%C6%A1_02.jpg. Credit hiển thị trong chi tiết Mobile.
- Chùa Nam Nhã: Thuydaonguyen; CC BY 3.0; nguồn https://commons.wikimedia.org/wiki/File:Ch%C3%B9a_Nam_Nh%C3%A3.jpg. Credit hiển thị trong chi tiết Mobile.
- Đình Bình Thủy: Bùi Thụy Đào Nguyên; Public domain (author release); nguồn https://commons.wikimedia.org/wiki/File:%C4%90%C3%ACnh_B%C3%ACnh_Th%E1%BB%A7y%2C_C%E1%BA%A7n_Th%C6%A1.jpg. Credit hiển thị trong chi tiết Mobile.
