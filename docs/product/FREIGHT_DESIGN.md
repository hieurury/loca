# Thiết kế — Danh mục Vận chuyển

Ngày: 2026-11-03. Người dùng đã duyệt tạm thời dữ liệu mô tả và cách triển khai. Các trường/giới hạn là cơ sở triển khai tiếp, chưa là bằng chứng chức năng đã được xây dựng. Không thay thế SRS, đặc tả chức năng hoặc từ điển lớp đã duyệt.

## 1. Mục tiêu và ranh giới

Giúp khách tìm đúng người/dịch vụ chở hàng, xem năng lực, giới hạn nhận hàng và liên hệ hoặc tạo nhu cầu lấy–giao hộ. Di chuyển dành cho hành khách; Vận chuyển dành cho hàng hóa và đồ đạc. Hình thức phương tiện không quyết định danh mục: xe máy chở khách thuộc Di chuyển, xe máy giao kiện thuộc Vận chuyển.

Giữ ba loại hình chính: Giao hàng / Chuyển phát; Chở hàng; Chuyển nhà / Chuyển trọ. Không tạo một danh mục con cho từng loại xe. Hàng dễ vỡ, hàng lạnh, hàng cồng kềnh là đặc tính năng lực, không tự trở thành loại hình độc lập.

Một hồ sơ chọn một loại hình chính và nhiều năng lực phụ. Một chủ có thể đăng ký nhiều hồ sơ nếu thực sự cung cấp các loại hình khác nhau; không tự nhân bản hồ sơ để tăng hiển thị. Giai đoạn đầu chỉ quản lý hồ sơ và kết nối, không mặc định quản lý toàn hành trình giao hàng, kho, thanh toán hay quyết toán thu hộ.

## 2. Quản trị cấu hình

Quản trị xác định các lựa chọn chuẩn, thứ tự, trạng thái sử dụng và quy tắc bắt buộc theo loại hình. Chủ dịch vụ khai báo năng lực thực tế trong giới hạn đó. Có mẫu thông tin không đồng nghĩa được cấp quyền nhận yêu cầu; quyền chức năng và trạng thái duyệt là độc lập.

| Nhóm cấu hình | Nội dung quản trị |
| --- | --- |
| Phân loại | Ba loại hình chính, tên/mô tả và thứ tự; ngừng sử dụng vẫn giữ liên kết lịch sử |
| Phương tiện | Xe máy, xe ba bánh chở hàng, ô tô chở hàng, xe tải, xe van, tàu/thuyền, khác; nhãn khác phải có mô tả |
| Loại hàng | Tài liệu, kiện đóng gói, thực phẩm đóng gói, đồ gia dụng, nội thất, máy móc, nông sản, khác |
| Đặc tính | Dễ vỡ, cồng kềnh, giữ lạnh; mỗi đặc tính có điều kiện và hướng dẫn khai báo |
| Hỗ trợ | Bốc xếp, đóng gói, tháo/lắp, mang lên tầng, xe nâng/bàn nâng; chọn hỗ trợ mới mở trường liên quan |
| Địa bàn | Danh sách địa giới có mã và phiên bản; phạm vi nội khu vực, liên khu vực hoặc tuyến nhận–giao |
| Giá | Các đơn vị được dùng theo loại hình; tiền tệ VND; phụ phí có mã, đơn vị và điều kiện |
| Kiểm duyệt | Trường bắt buộc/có điều kiện, giới hạn, nội dung công khai/riêng tư, phiên bản mẫu |

Không cho người đăng ký tự tạo mã phân loại, tự gắn nhãn đã xác minh hoặc tự bật chức năng chưa được cấp. Lựa chọn đã ngừng dùng không nhận hồ sơ mới nhưng vẫn đọc được trong bản cũ.

## 3. Trường chung người cung cấp đăng ký

B = bắt buộc; ĐK = bắt buộc khi điều kiện tương ứng được chọn; T = tùy chọn. Các giới hạn dưới đây là đề xuất.

| Trường | Mức | Kiểu, chuẩn hóa và ý nghĩa hiển thị |
| --- | --- | --- |
| Tên dịch vụ | B | Văn bản 3–120 ký tự, bỏ khoảng trắng thừa; không dùng như mã định danh |
| Loại hình chính | B | Chọn một trong ba loại hình chuẩn |
| Loại hình cụ thể | T | Tối đa 200 ký tự, ví dụ “Chở đồ trọ bằng xe ba bánh”; không thay loại hình chuẩn |
| Giới thiệu | B | 20–2000 ký tự; mô tả cách nhận hàng, tránh lặp danh sách trường |
| Ảnh đại diện/ảnh dịch vụ | T | Ảnh thực tế, có thứ tự; không có ảnh dùng biểu tượng mặc định |
| Liên hệ công khai | B | Ít nhất một phương thức liên hệ theo quy tắc chung của hệ thống; khai báo rõ sẽ công khai |
| Điểm đặt dịch vụ | B | Địa chỉ hiển thị và tọa độ cơ sở/điểm xuất phát; tách khỏi vị trí đang hoạt động |
| Hình thức hoạt động | B | Lưu động / điểm nhận cố định / kết hợp; điểm cố định cần giờ và cách nhận hàng |
| Khu vực nhận hàng | B | Tập mã địa giới hoặc vùng có cấu trúc; không chỉ dùng đoạn mô tả tự do |
| Khu vực giao hàng | B | Khai báo riêng; không suy ra từ khu vực nhận hoặc vị trí hiện tại |
| Phạm vi hành trình | B | Nội khu vực / liên khu vực / tuyến cụ thể; tuyến ghi rõ hai đầu và chiều phục vụ |
| Lịch phục vụ | B | Ngày trong tuần và khung giờ địa phương; chọn 24 giờ hoặc lịch hẹn riêng có nghĩa rõ |
| Cách nhận việc | B | Ngay / đặt hẹn / cả hai; thông tin năng lực không tự cấp quyền chức năng |
| Thời gian cần báo trước | ĐK | Số phút không âm, bắt buộc nếu chỉ nhận đặt hẹn |
| Phương tiện/năng lực | B | Ít nhất một cấu hình phương tiện–giới hạn nhận hàng, xem phần 4 |
| Hàng nhận và hàng không nhận | B | Chọn loại hàng; danh sách ngoại lệ và ghi chú rõ, không để trống thành “nhận mọi hàng” |
| Ngôn ngữ | T | Tập lựa chọn chuẩn; không chọn không có nghĩa không phục vụ tiếng Việt |
| Lưu ý | T | Tối đa 1000 ký tự, không thay các giới hạn định lượng |

## 4. Cấu hình phương tiện và tải hàng

Mỗi cấu hình gắn một loại phương tiện với giới hạn của chính nó; không lấy tải của xe lớn gán cho mọi xe trong hồ sơ.

| Trường | Mức | Quy tắc |
| --- | --- | --- |
| Loại phương tiện | B | Chọn mã chuẩn, “khác” có tên 3–100 ký tự |
| Mô tả phương tiện | T | Ví dụ thùng kín, mui bạt, thùng giữ nhiệt |
| Tải hàng tối đa mỗi chuyến | B | Số dương, lưu kg, hiển thị kg/tấn; đây là mức dịch vụ nhận, không là xác nhận tải trọng pháp lý |
| Khối lượng tối đa mỗi kiện | ĐK | Bắt buộc cho Giao hàng/Chuyển phát; không vượt tải mỗi chuyến |
| Kích thước tối đa mỗi kiện | ĐK | Dài × rộng × cao, số dương theo cm; Giao hàng chọn có giới hạn hoặc cần kiểm tra trước |
| Kích thước lọt lòng | T | Dài × rộng × cao theo cm; nếu nhập phải đủ ba chiều |
| Thể tích nhận tối đa | T | m³, số dương; không đồng nhất với thể tích hình học hoặc suy ra tải kg |
| Số kiện tối đa | T | Số nguyên dương; trống nghĩa chưa công bố, không phải vô hạn |
| Thiết bị/hỗ trợ | T | Tập lựa chọn chuẩn; ghi rõ đã gồm trong giá hay tính thêm |
| Giữ lạnh | ĐK | Khi chọn nhận hàng lạnh: khoảng nhiệt độ °C và mô tả thiết bị; min ≤ max; là tự khai báo |
| Điều kiện đặc biệt | ĐK | Nhận hàng dễ vỡ/cồng kềnh phải mô tả cách bảo vệ hoặc yêu cầu đóng gói |

Không công khai giấy tờ cá nhân, biển số hay dữ liệu xác minh nội bộ trong hồ sơ mặc định. Nếu cần quy trình xác minh, thiết kế riêng quyền xem và thời hạn lưu.

## 5. Trường riêng cho từng loại hình

| Loại hình | Bắt buộc bổ sung | Tùy chọn/có điều kiện | Tóm tắt cho khách |
| --- | --- | --- | --- |
| Giao hàng / Chuyển phát | Loại kiện nhận; giới hạn mỗi kiện; cách lấy/nhận tại điểm; phạm vi giao | Giao hẹn giờ, nhiều điểm, giao lại; nhận hàng giữ lạnh mở bộ trường lạnh | Ví dụ “Xe máy · tối đa 15 kg/kiện · lấy tận nơi” |
| Chở hàng | Cấu hình phương tiện và tải/chuyến; hàng nguyên chuyến hay ghép chuyến; khu vực hai đầu | Kích thước thùng, thể tích, tuyến thường chạy, bốc xếp, hạn chế đường vào | Ví dụ “Xe tải · nhận đến 1 tấn/chuyến · nội khu vực” |
| Chuyển nhà / Chuyển trọ | Phạm vi chuyển (trọ/nhà/văn phòng); vận chuyển đơn thuần hay gói hỗ trợ; cách khảo sát/báo giá | Số người hỗ trợ nếu có bốc xếp; đóng gói, tháo lắp, mang lên tầng, thiết bị nặng | Ví dụ “Chuyển trọ · có bốc xếp · khảo sát báo giá” |

Số tầng, thang máy, đồ cần chuyển và địa chỉ nhận/giao thực tế thuộc từng nhu cầu của khách, không phải giá trị cố định của nhà cung cấp. “Có hỗ trợ” không đồng nghĩa đã bao gồm chi phí.

## 6. Giá và điều kiện phục vụ

Chủ dịch vụ chọn “Liên hệ báo giá” hoặc “Có giá tham khảo”. Giá tham khảo phải có số tiền/khoảng tiền, đơn vị và điều kiện áp dụng; từ ≤ đến, số không âm, ghi tiền VND. Không ghi 0 để thay cho chưa biết giá.

- Giao hàng: theo chuyến, km, kiện hoặc kg. Có thể ghi phí tối thiểu và số km/kg/kiện đã gồm.
- Chở hàng: theo chuyến, km, giờ, tấn hoặc m³; gắn đúng cấu hình phương tiện và nguyên/ghép chuyến.
- Chuyển nhà: theo chuyến, giờ hoặc gói; gói phải ghi phạm vi đã gồm, đồ/nhân lực và điều kiện khảo sát.
- Phụ phí: chờ, bốc xếp, đóng gói, lên tầng, quãng đường thêm, cầu đường; mỗi dòng có đơn vị và điều kiện. Chưa có số tiền ghi “thỏa thuận”, không giả tổng phí.

Không tự tính giá cuối cùng khi thiếu quãng đường, quy đổi khối lượng/thể tích hoặc dữ liệu khảo sát. Thời gian nhận/giao dự kiến chỉ là thông tin tham khảo, không là cam kết tự sinh từ khoảng cách bản đồ.

Thu hộ, ứng tiền, bảo hiểm và bồi thường chưa là chức năng mặc định của mẫu này. Nếu cần công bố năng lực thu hộ về sau phải có trường giới hạn, điều kiện và nội dung thỏa thuận riêng; không dùng nhãn thu hộ để ngụ ý hệ thống xử lý tiền hoặc đảm bảo bồi thường.

## 7. Dữ liệu từng nhu cầu của khách

Tách khỏi hồ sơ dịch vụ và chỉ chia sẻ theo quyền của phiên kết nối.

| Nhóm | Khai báo |
| --- | --- |
| Điểm lấy–giao | Địa chỉ và tọa độ hai đầu; người liên hệ tại từng điểm chỉ chia sẻ khi cần, không lên marker công khai |
| Hàng hóa | Mô tả, loại hàng, số kiện; khối lượng/kích thước nếu biết; “chưa rõ” khác với 0, dịch vụ cần kiểm tra lại |
| Thời gian | Nhận ngay hoặc khoảng hẹn, dự kiến thời gian giao nếu người gửi yêu cầu |
| Điều kiện | Dễ vỡ/lạnh/cồng kềnh, tầng/thang máy, lối vào, nhân lực/đóng gói cần hỗ trợ |
| Chi phí | Ngân sách tùy chọn; phí do hai bên thỏa thuận, không tự ghi là đã thanh toán |
| Bằng chứng tùy chọn | Ảnh hàng thực tế, tránh giấy tờ/địa chỉ riêng trên ảnh công khai |

Hai bên xác nhận kết nối không đồng nghĩa hàng đã được giao tới người nhận. LOCA hỗ trợ xác nhận điểm lấy–giao, nội dung nhu cầu và đề nghị của dịch vụ trước khi hai bên kết nối. Sau kết nối, hai bên tự thực hiện dịch vụ và có trao đổi riêng đến khi shipper báo đã giao. Việc đối chiếu vị trí hỗ trợ kiểm tra mốc bàn giao.

Mỗi bên có thể kết thúc phiên kết nối kèm lý do; thao tác này dừng trao đổi/chia sẻ vị trí của phiên, không tự hủy thỏa thuận dịch vụ hoặc xác nhận giao thành công. Phản ánh được xem xét độc lập, không tự xác định bên vi phạm. Tài xế có kết nối đang phục vụ được ghi nhận Bận, ngừng nhận mới; sau khi phiên đóng, hệ thống khôi phục trạng thái sẵn sàng nếu trạng thái bận do phiên này đặt và tài xế chưa đổi trạng thái phục vụ.

Shipper báo đã lấy hàng rồi đã giao hàng. Khi shipper báo đã giao, kênh trao đổi đóng, shipper có thể nhận việc mới và đơn tiếp tục ở Đang xử lý. Đơn vào Lịch sử khi khách xác nhận đã nhận hoặc khi hệ thống tự hoàn tất sau thời hạn xác nhận do Admin cấu hình (mặc định 72 giờ) nếu khách chưa phản ánh. Hệ thống đối chiếu GPS lúc báo lấy và báo giao, không yêu cầu ảnh. Trên web, thanh thao tác dưới chi tiết luôn có lối vào chat và hiển thị nút tiến độ theo vai trò.

Admin cấu hình hạn phản hồi yêu cầu lấy–giao hộ trực tiếp và ba lựa chọn thời hạn công khai. Mặc định hạn trực tiếp là 60 giây và các lựa chọn công khai là 5, 10 hoặc 15 phút kể từ lúc đăng. Hết hạn chỉ kết thúc tìm kiếm; không có giới hạn giao hàng tự sinh sau kết nối. Thời gian và giá dịch vụ thực tế do hai bên thỏa thuận.

## 8. Chuẩn hóa, kiểm duyệt và hiển thị

- Lưu mã lựa chọn ổn định, tách nhãn tiếng Việt; tập chọn không trùng, không nhận mã ngoài cấu hình. Chuẩn Unicode, trim văn bản; độ dài đo nhất quán cả hai phía.
- Trống/null là chưa khai báo, false là không hỗ trợ, 0 là số lượng thật nếu trường cho phép; không tự gộp ba nghĩa. Số phải hữu hạn, phạm vi do cấu hình kiểm soát, đơn vị hiển thị khác vẫn quy về đơn vị chuẩn.
- Lưu phiên bản mẫu cùng phiên bản hồ sơ. Bản sửa chờ duyệt không thay dữ liệu đang công khai. Đổi tên danh mục không đổi định danh, đổi loại hình phải xác thực lại trường có điều kiện.
- Hồ sơ cũ còn đọc được; không tự chuyển số ghế thành tải hàng, không gán giá trị tải giả hoặc gán quyền lấy–giao hộ.
- Thẻ bản đồ: tên, loại hình, phương tiện/tải nổi bật, trạng thái online/phục vụ, phạm vi và giá tham khảo. Không cố nhét mọi năng lực lên marker.
- Chi tiết: giới thiệu → năng lực/giới hạn → khu vực/lịch → giá/phụ phí → điều kiện → liên hệ/yêu cầu. Nhãn “tự khai báo” cho tải, thiết bị, điều kiện; chỉ hiện xác minh khi có bằng chứng và thẩm quyền.
- Bộ lọc: loại hình, loại phương tiện, tải đáp ứng, khu vực nhận/giao, hỗ trợ. Dữ liệu thiếu không mặc nhiên đáp ứng điều kiện lọc định lượng; vẫn có thể xem khi không lọc.

## 9. Các quyết định cần duyệt

1. Giữ ba loại hình chính và đặt tên hiển thị “Vận chuyển”.
2. Dùng mẫu riêng cho hàng hóa; giữ tương thích hồ sơ cũ; bảng bắt buộc/có điều kiện ở trên.
3. Công bố năng lực, giá tham khảo và kết nối trước; chưa mở quản lý đơn giao/tiền thu hộ/thanh toán.
4. Các giới hạn độ dài, đơn vị giá và lựa chọn phương tiện là đề xuất; chốt trước triển khai.
5. Danh mục dịch vụ ngoài phạm vi được ngừng công bố, không xóa dữ liệu/lịch sử; Du lịch độc lập không nằm trong thao tác dọn này.

## Điều chỉnh được duyệt — 2026-11-03
- Đặt trực tiếp từ đối tượng dịch vụ mở khung riêng, cố định nhà cung cấp. Đăng tìm shipper khởi tạo từ mục yêu cầu chung; tiến độ và lịch sử cả hai hình thức vẫn được lưu chung.
- Giao hàng gồm ba bước: địa điểm, hàng hóa, xác nhận. Hai địa điểm có địa chỉ chữ và tọa độ, nhập tìm kiếm hoặc chọn/kéo ghim trên bản đồ.
- Hồ sơ vận chuyển có biểu phí gồm Giá cơ bản, Số km tương ứng và Giá vượt số km tương ứng. Nhập đủ ba trường; số km phải dương, giá không âm. Phí tham khảo bằng giá cơ bản cộng phần km lấy–giao vượt ngưỡng nhân đơn giá vượt. Phần km lẻ tính theo tỷ lệ, tiền làm tròn đến đồng. Chặng dịch vụ đến lấy được thể hiện riêng, chưa tính vào biểu phí này.
- Từng trường có hướng dẫn ngắn qua dấu hỏi; ví dụ nghiệp vụ dành cho tài liệu hỗ trợ sau này.
- Shipper đủ điều kiện xem địa điểm và ước tính tuyến trước khi nhận; không công khai danh tính khách hoặc đề nghị cạnh tranh. Tuyến gồm dịch vụ→lấy và lấy→giao khi có vị trí dịch vụ được phép chia sẻ.
- Yêu cầu giao hàng gửi trực tiếp hết hạn sau 60 giây kể từ lúc tạo với lý do “Dịch vụ không phản hồi”. Yêu cầu công khai hết hạn theo thời lượng khách chọn và hiển thị lý do “Hết thời hạn công khai”. Đã nhận việc thì không bị bộ đếm này hủy.

## Khởi tạo từ tuyến đường — 2026-11-04
Người dùng bấm một chặng đường đang hiển thị để chọn; viền chặng sáng lên và popover cho mở Yêu cầu dịch vụ, rồi chọn Di chuyển hoặc Vận chuyển. Mỗi loại mở sidebar tương ứng, không tự gán dịch vụ từ tuyến. Hai đầu chặng làm dữ liệu khởi tạo; vị trí hiện tại ưu tiên làm điểm đón cho di chuyển hoặc điểm nhận cho vận chuyển. Khi chưa có vị trí hiện tại, giữ hai đầu chặng. Người dùng chỉnh và xác nhận trước khi gửi; tiến độ/lịch sử vẫn lưu chung.

## Trình bày trên mobile — 2026-11-04
Giữ cùng nghiệp vụ và thông tin cần thiết với bản đồ web. Thao tác được chia theo bước, hành động chính đi cùng trạng thái. Bản đồ vẫn dùng để chọn/chỉnh vị trí; phần phụ như tổng hành trình và ghi chú dài có thể mở rộng. Khi mở panel đặt dịch vụ, các khung khám phá khác thu lại. Yêu cầu đã gửi vẫn xuất hiện trong mục yêu cầu chung; biểu phí sửa từ tài khoản chủ dịch vụ đi qua kiểm duyệt hiện hành.


### Kênh trao đổi theo kết nối

Chỉ hai thành viên đã kết nối được trao đổi trong kênh riêng của phiên. Kết thúc kết nối đóng quyền gửi và xem lịch sử chat của thành viên; chỉ ADMIN được xem lại lịch sử để quản trị và xử lý phản ánh. Không cho tiếp tục chat bằng cách giữ màn hình cũ; phản ánh vẫn là quy trình riêng. Nội dung thỏa thuận và lý do kết thúc vẫn được xem theo quyền của kết nối.

Giao diện có khu vực chat/lưu ý riêng, thông báo tin chưa đọc và làm mới trạng thái. Khi phiên kết thúc, đóng kênh và cập nhật danh sách yêu cầu. Thông báo phân biệt tin nhắn, yêu cầu, đề nghị, kết nối, kết thúc, từ chối/hủy, sẵn sàng, cần xử lý và cập nhật khác bằng nhãn và định dạng phù hợp.


## Làm rõ giá và ghi chú — 2026-11-11

Giá tham khảo của lấy–giao hộ sử dụng biểu phí đã cấu hình trong hồ sơ shipper và quãng đường lấy–giao; vẫn hiển thị trước và sau kết nối, cùng giá cơ bản/số km áp dụng và đơn giá vượt ngưỡng. Ví dụ biểu phí 15.000đ cho 4 km đầu thì chuyến 4 km có giá tham khảo 15.000đ. Đây không phải xác nhận thanh toán hoặc tổng tiền đã gồm các khoản phát sinh.

Ghi chú của khách/dịch vụ được trình bày tách biệt với giá. Nội dung như “Có phí gửi xe, xíu anh tip thêm” chỉ là ghi chú trao đổi; không được gắn nhãn “Điều kiện đã thống nhất”, không tự cộng vào giá tham khảo hoặc coi là cam kết thanh toán. Nếu ghi chú của hai bên khác nhau thì giữ cả hai và chỉ rõ nguồn.


## Quyết định thay thế về tiếp nhận — 2026-11-11

Theo yêu cầu mới của người dùng: khi shipper nhận kết nối, tự ngừng nhận mới; khi kết nối kết thúc, tự khôi phục tiếp nhận. Quy tắc này thay bước chủ động sẵn sàng sau đóng ở Task192. Không tự bật online hoặc ghi đè trạng thái tạm dừng/offline do chủ dịch vụ chọn. Cờ bận của phiên đã kết thúc không được chặn yêu cầu mới.


## Yêu cầu công khai trước kết nối — 2026-11-19

- Chủ yêu cầu vận chuyển được sửa nội dung, ghi chú và hai địa điểm khi yêu cầu còn công khai, chưa có kết nối và còn hiệu lực. Cả điểm lấy và điểm giao đều bắt buộc. Sửa giữ nguyên thời hạn công khai; các đề nghị theo nội dung cũ hết hiệu lực, dịch vụ cần gửi đề nghị mới.
- Hủy yêu cầu chưa kết nối chỉ cần xác nhận, không bắt buộc lý do. Sau kết nối, kết thúc vẫn cần lý do theo quy tắc hiện hành.
- Bản đồ hiển thị bong bóng nội dung công khai tại điểm lấy cho chủ yêu cầu và dịch vụ đủ quyền khám phá. Đóng bảng chi tiết không ẩn bong bóng; hết hạn, hủy hoặc kết nối thì ngừng hiển thị. Không đưa điểm giao, ghi chú hoặc danh tính riêng vào bong bóng.
- Di chuyển chỉ bắt buộc điểm đón; điểm đến tùy chọn và được bỏ trước khi gửi. Khởi tạo từ tuyến đường vẫn điền sẵn điểm đến để người dùng kiểm tra, không biến nó thành trường bắt buộc.
