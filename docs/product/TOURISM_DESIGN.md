# Du lịch — thiết kế sản phẩm và đặc tả use case

## Phạm vi và tác nhân

LOCA quản lý địa điểm du lịch trên phạm vi nhiều địa phương bằng một chuẩn dữ liệu thống nhất. Du lịch và Dịch vụ độc lập hoàn toàn về đối tượng nghiệp vụ. Navigation có Bản đồ và Danh mục. Bản đồ mặc định hiển thị cả địa điểm du lịch và dịch vụ; bộ lọc Cả hai / Danh mục / Dịch vụ chọn lớp hiển thị. Trang Danh mục dạng thẻ được thực hiện ở bước sau.

Guest khám phá công khai. USER kế thừa khả năng khám phá, gửi và theo dõi báo cáo của mình. ADMIN kế thừa khả năng USER và quản trị du lịch. Chủ dịch vụ tham gia với tư cách USER, không được thêm quyền du lịch từ sở hữu dịch vụ. File và cổng dữ liệu là đầu vào do ADMIN tiếp nhận, không phải tác nhân tự công khai dữ liệu. USER không được tạo địa điểm hoặc sửa trực tiếp.

## Hình và nguồn chỉnh sửa

- [Sơ đồ lớp đầy đủ thuộc tính](diagrams/tourism-classes-profile.png); [nguồn PlantUML](diagrams/tourism-classes-profile.puml).
- [Sơ đồ use case](diagrams/tourism-use-cases.png); [nguồn PlantUML](diagrams/tourism-use-cases.puml).
- Mô hình TOURISM trong [StarUML](CLASS_DIAGRAM.mdj) bổ sung các lớp, thuộc tính và quan hệ; không thay mô hình cũ.
- [Từ điển lớp](CLASS_DICTIONARY.md#phân-hệ-du-lịch--địa-điểm-độc-lập) chứa định nghĩa đầy đủ các trường và kiểu giá trị. Sơ đồ chỉ đưa USER hiện có và những bảng du lịch trực tiếp tham gia.

## Giao diện bản đồ dùng chung

Một workspace giữ nguyên bản đồ và góc nhìn khi chuyển Du lịch/Dịch vụ/Cả hai. Chỉ đổi lớp marker, bộ lọc và nội dung phù hợp; không tải lại nền bản đồ vì đổi lớp. Chi tiết địa điểm ưu tiên ảnh thật, tên/địa chỉ, thông tin tham quan, giới thiệu và hành động chỉ đường. Không đưa nguồn tham khảo/geocode vào nội dung người xem; chú thích tác giả và giấy phép ảnh chỉ phục vụ quyền sử dụng ảnh.

## Ma trận quyền

| Nhóm chức năng | Guest | USER | ADMIN |
|---|---|---|---|
| Khám phá, tìm kiếm/lọc, xem giới thiệu, chỉ đường | Có | Có | Có |
| Gửi và xem báo cáo của mình | Không | Có | Có |
| Tạo/sửa điểm, nạp dữ liệu, công khai/ẩn | Không | Không | Có |
| Quản lý phân loại và xử lý báo cáo | Không | Không | Có |

## Chuẩn dữ liệu và tiếp nhận

Tên, loại đối tượng, tọa độ và ít nhất một phân loại là điều kiện công khai. Nội dung khác được bổ sung theo nguồn; dùng giá trị chưa rõ, không suy diễn miễn phí hoặc mở cả ngày. Địa chỉ gốc được bảo toàn; địa chỉ chuẩn hóa và đơn vị hành chính có phiên bản không phụ thuộc tên tỉnh của tệp nguồn.

Mọi đầu vào ánh xạ về cùng tập trường của profile, phân loại và ảnh địa điểm. Nguồn cung cấp bằng chứng cho các trường, không quyết định mô hình chuẩn. ADMIN nhập tay và nhập file có cùng điều kiện công khai. Dữ liệu nguồn được dùng trong thao tác đối chiếu, không lưu bảng nguồn hoặc nhật ký nhập. Profile 1–1 sửa và lưu trực tiếp, không lưu nội dung trước đó. Bản ghi thiếu tọa độ hoặc giới thiệu tổng quan một vùng không tự sinh marker. Có thể bổ sung dữ liệu cho địa phương không có tệp bằng nhập tay có nguồn.

Vị trí đại diện và điểm vào được phân biệt; ranh giới chỉ có khi đã biết. Giờ mở cửa có quy tắc qua ngày, ngày hiệu lực và múi giờ địa phương; khoảng giá có đơn vị tiền tệ, min không lớn hơn max. FREE cần xác minh; UNKNOWN không có giá khẳng định. Nguồn ảnh có căn cứ sử dụng trước công khai. Không thu thập thông tin liên hệ riêng tư không cần thiết.

## Use case theo tác nhân

### UC-DL01 — Khám phá bản đồ du lịch

- **Tác nhân:** Guest, USER, ADMIN.
- **Tiền điều kiện:** Không cần đăng nhập.
- **Luồng chính:** Mở hệ thống hoặc chọn Du lịch; xem địa điểm công khai theo vùng bản đồ; di chuyển/phóng to bản đồ; cập nhật kết quả.
- **Ngoại lệ:** Không có kết quả: hiển thị trạng thái rỗng; lỗi tải cho phép thử lại, không giả định dữ liệu đã bị xóa.
- **Hậu điều kiện và nghiệm thu:** Chỉ địa điểm PUBLISHED xuất hiện; Cả hai lớp là mặc định. Một bản đồ dùng chung cho Du lịch, Dịch vụ hoặc cả hai lớp khi người dùng chủ động chọn; marker phân biệt bằng hình dạng/biểu tượng.

### UC-DL02 — Tìm kiếm và lọc địa điểm

- **Tác nhân:** Guest, USER, ADMIN.
- **Tiền điều kiện:** Đang ở Du lịch.
- **Luồng chính:** Nhập tên hoặc chọn khu vực, loại điểm và phân loại; hệ thống kết hợp điều kiện; chọn kết quả.
- **Ngoại lệ:** Không khớp: gợi ý xóa bộ lọc; dữ liệu thiếu không được coi là giá trị khẳng định.
- **Hậu điều kiện và nghiệm thu:** Tìm kiếm trên dữ liệu công khai; kết quả bản đồ và danh sách thống nhất.

### UC-DL03 — Xem giới thiệu địa điểm

- **Tác nhân:** Guest, USER, ADMIN.
- **Tiền điều kiện:** Địa điểm đang công khai.
- **Luồng chính:** Chọn địa điểm; xem tên, ảnh, mô tả, địa chỉ, vị trí, thông tin tham quan, ngày xác minh khi có.
- **Ngoại lệ:** Địa điểm vừa ẩn: không trả nội dung công khai; trường thiếu hiển thị chưa có thông tin.
- **Hậu điều kiện và nghiệm thu:** Không lộ địa điểm nháp, báo cáo riêng hoặc dữ liệu xem trước nhập file.

### UC-DL04 — Xem chỉ đường

- **Tác nhân:** Guest, USER, ADMIN.
- **Tiền điều kiện:** Có địa điểm công khai và điểm xuất phát do khách chọn hoặc cho phép định vị.
- **Luồng chính:** Chọn chỉ đường; dùng điểm vào nếu có, nếu không dùng tọa độ đại diện; trình bày đích và kết quả chỉ đường.
- **Ngoại lệ:** Từ chối GPS: cho chọn điểm xuất phát; không có tuyến đường bộ/địa điểm trên sông: báo chưa hỗ trợ tuyến phù hợp, không dựng đường giả.
- **Hậu điều kiện và nghiệm thu:** Không tạo booking, không liên kết dịch vụ và không lưu lịch sử vị trí người xem trong mô hình du lịch.

### UC-DL05 — Báo cáo sai sót địa điểm

- **Tác nhân:** USER, ADMIN với tư cách người xem.
- **Tiền điều kiện:** Đăng nhập, tài khoản đủ điều kiện; địa điểm công khai.
- **Luồng chính:** Chọn Báo cáo; chọn lý do; nhập mô tả và bằng chứng tùy chọn; nếu sai vị trí có thể ghim đề xuất; gửi; hệ thống lưu báo cáo gắn với địa điểm hiện có.
- **Ngoại lệ:** Guest được yêu cầu đăng nhập; dữ liệu không hợp lệ được chỉ lỗi; gửi lặp do retry không tạo bản trùng; địa điểm đã ẩn thì từ chối gửi mới.
- **Hậu điều kiện và nghiệm thu:** Tạo PENDING; báo cáo không sửa hay thêm địa điểm; bảo vệ quyền xem và giới hạn tần suất gửi.

### UC-DL06 — Theo dõi báo cáo của mình

- **Tác nhân:** USER, ADMIN với tư cách người gửi.
- **Tiền điều kiện:** Đăng nhập và là người gửi.
- **Luồng chính:** Mở báo cáo của tôi; xem nội dung đã gửi, trạng thái và kết quả xử lý công khai cho người gửi.
- **Ngoại lệ:** Không có báo cáo: trạng thái rỗng; truy cập báo cáo người khác bị từ chối.
- **Hậu điều kiện và nghiệm thu:** Không lộ danh tính nội bộ người xử lý, dữ liệu thô hoặc báo cáo của người khác.

### UC-DL07 — Tạo và cập nhật địa điểm

- **Tác nhân:** ADMIN.
- **Tiền điều kiện:** Đăng nhập quyền ADMIN.
- **Luồng chính:** Nhập tên, loại, tọa độ, phân loại và các thông tin có nguồn; kiểm tra ứng viên trùng; tạo địa điểm và profile 1–1 hoặc sửa trực tiếp profile hiện có; lưu thay đổi.
- **Ngoại lệ:** Thiếu tọa độ được lưu nháp; dữ liệu sai bị từ chối; dữ liệu đã được admin khác sửa phải tải lại/đối chiếu; trùng không tự gộp.
- **Hậu điều kiện và nghiệm thu:** ID địa điểm ổn định; profile cập nhật trực tiếp, không lưu nội dung cũ; sửa điểm đang công khai phải giữ đủ điều kiện công khai.

### UC-DL08 — Nhập dữ liệu hàng loạt

- **Tác nhân:** ADMIN.
- **Tiền điều kiện:** Đăng nhập quyền ADMIN; tệp định dạng được hỗ trợ.
- **Luồng chính:** Nạp CSV/XLSX/GeoJSON/JSON; khai báo nguồn và hệ tọa độ; ánh xạ cột; chuẩn hóa; xem lỗi và ứng viên trùng từng dòng; chọn tạo/sửa/bỏ qua; xác nhận áp dụng.
- **Ngoại lệ:** Hệ tọa độ không rõ: không đoán; dòng lỗi phải sửa hoặc bỏ qua; dữ liệu đích đã đổi: kiểm tra lại; lỗi áp dụng không để lại nửa lần nhập.
- **Hậu điều kiện và nghiệm thu:** Tạo mới thành nháp; cập nhật trực tiếp điểm đã chọn với đầy đủ điều kiện công khai nếu đang PUBLISHED. Kiểm tra trùng khi nhập lại; không lưu bảng nguồn, lần nhập hoặc từng dòng. Xem trước/ánh xạ chỉ tạm thời; không ép mọi nguồn theo cấu trúc của một tỉnh.

### UC-DL09 — Công khai và ẩn địa điểm

- **Tác nhân:** ADMIN.
- **Tiền điều kiện:** Đăng nhập ADMIN; có địa điểm và profile hợp lệ.
- **Luồng chính:** Xem trước; kiểm tra tên, tọa độ, phân loại, nội dung/ảnh có quyền dùng; công khai hồ sơ hiện hành hoặc ẩn với lý do.
- **Ngoại lệ:** Thiếu điều kiện công khai: chỉ lỗi; cạnh tranh cập nhật: đối chiếu thời điểm cập nhật; nguồn ngoài lỗi không tự ẩn.
- **Hậu điều kiện và nghiệm thu:** Công khai nguyên tử; ẩn loại khỏi mọi truy vấn công khai; tái công khai phải qua kiểm tra; không xóa vật lý địa điểm.

### UC-DL10 — Quản lý phân loại du lịch

- **Tác nhân:** ADMIN.
- **Tiền điều kiện:** Đăng nhập ADMIN.
- **Luồng chính:** Tạo mã và tên phân loại, chỉnh tên/mô tả hoặc ngừng cho chọn mới; hệ thống kiểm tra mã duy nhất.
- **Ngoại lệ:** Mã trùng bị từ chối; loại đã được dùng không bị xóa mất tham chiếu.
- **Hậu điều kiện và nghiệm thu:** Phân loại dùng toàn hệ thống, độc lập danh mục dịch vụ; liên kết phân loại hiện có được bảo toàn.

### UC-DL11 — Xử lý báo cáo địa điểm

- **Tác nhân:** ADMIN.
- **Tiền điều kiện:** Đăng nhập ADMIN; báo cáo chưa kết thúc.
- **Luồng chính:** Xem báo cáo, nhận xử lý, đối chiếu nội dung/bằng chứng và hồ sơ hiện tại; sửa địa điểm nếu cần qua UC-DL07/09; ghi quyết định và kết thúc.
- **Ngoại lệ:** Báo cáo sai/không đủ căn cứ: DISMISSED có lý do; thông tin đã được sửa: RESOLVED kèm giải thích; hai admin xử lý cạnh tranh phải kiểm tra trạng thái.
- **Hậu điều kiện và nghiệm thu:** Ghi admin xử lý, kết quả và thời điểm; người gửi xem được kết quả; không tự xử phạt hay công khai bằng chứng.

## Quan hệ UML use case

USER chuyên biệt hóa Guest; ADMIN chuyên biệt hóa USER. Đây là kế thừa khả năng tương tác, không tạo thêm role đăng nhập. UC-DL05 mở rộng UC-DL03 tại thao tác Báo cáo khi đã đăng nhập. Các UC quản trị độc lập; xử lý báo cáo chỉ gọi sửa/công khai khi cần, không bắt buộc include. Tìm kiếm, chỉ đường không bị mô hình hóa là bước bắt buộc của mọi lần xem bản đồ.

## Tiêu chí nghiệm thu xuyên suốt

1. Cùng dữ liệu nhập tay và file tạo cùng cấu trúc và cùng điều kiện công khai; không có nhánh nghiệp vụ riêng từng tỉnh.
2. USER/Guest không thể thêm hoặc sửa trực tiếp; báo cáo không tác động bản đang công khai.
3. Tệp nạp lặp, dòng lỗi, bản trùng, xung đột cập nhật, ảnh chưa có quyền dùng và nguồn hết truy cập được xử lý rõ.
4. Dữ liệu công khai chỉ lấy hồ sơ hiện hành của điểm PUBLISHED; nháp và HIDDEN không rò qua tìm kiếm/chi tiết.
5. Admin tạo/sửa gần nhất được ghi nhận; không lưu phiên bản cũ, nguồn hoặc lịch sử nhập. Người gửi chỉ xem báo cáo của mình.
6. Bản đồ mặc định hiển thị cả hai lớp; Dịch vụ và Du lịch độc lập dữ liệu nhưng dùng chung bản đồ, navigation và công cụ; đổi lớp không tạo lại bản đồ. Không thêm quan hệ liên kết địa điểm–dịch vụ.

### Phân loại du lịch hiện hành

Địa điểm có một hoặc nhiều danh mục: Khu du lịch, Khu sinh thái, Di tích lịch sử, Khu vực văn hóa. Đây là cách phân loại duy nhất; không chia thêm tầng Điểm tham quan/Khu du lịch. Bộ lọc dùng nút có biểu tượng cùng kiểu với Dịch vụ, có Tất cả để xóa điều kiện.
