# Hoàn thiện Admin LOCA — Task190

Ngày2026-11-05. User chuyển ưu tiên từ củng cố chung sang Admin, tạm bỏ qua Nodemailer. Giữ phần SMTP đã làm; không cấu hình/gửi mail hoặc mở rộng Web/Mobile trong task này.

## Mục tiêu và nguyên tắc

Quản trị viên thấy đầy đủ khu vực nghiệp vụ, biết việc cần xử lý, đọc thống kê có định nghĩa rõ và thực hiện hành động có quyền/lý do/lịch sử. Giữ API/domain hiện hành; không tự thêm nghiệp vụ tài chính, thu phí, tự xử phạt hoặc migration. Không dùng mock làm dữ liệu thực; fixture chỉ phục vụ QA có nhãn.

## Kết quả rà source trước triển khai

| Khu vực | Đã có trong source | Khiếm khuyết và việc phải hoàn thiện |
|---|---|---|
| Điều hướng | Tổng quan, dịch vụ, người dùng, du lịch, danh mục/module, booking, hai luồng báo cáo, bản đồ, audit | Chưa hiện rõ hàng đợi duyệt mới/bản sửa; nhóm và tên menu chưa nói hết các luồng; mobile cần focus/Escape và trạng thái đang chọn đúng |
| Dashboard | Tổng số services/users, pending, unresolved;5dịch vụ mới chờduyệt | Không có chuỗi thời gian/phân bố và thống kê từng khu vực; pending đếm bảng revision cũ; unresolved gộp3nguồn nhưng link chỉ feedback |
| Dịch vụ | Danh sách/lọc/chi tiết/phê duyệt/từchối/đìnhchỉ, revision và cấu hình | hasPendingRevision trong list đang đọc service_revisions thay vì service_profiles; cần hàng đợi gồm hồ sơ sửa, đối chiếu trước/sau, query lưu trạng thái bộlọc và phântrang |
| Người dùng | Danh sách/chi tiết, khóa/mở, vai trò/vôhiệu hóa | Chưa thống kê trạng thái/xu hướng; cần kiểm chứng quyền tựtácđộng/ADMINcuối, lýdo/confirm và audit qua UI |
| Du lịch | CRUD/publication/categories/import/report | Chưa tổngquan phânbố/địađiểm mới; trải nghiệm import/review lỗi cần đồngbộ; không suy ra tính đúng thực địa từ dữ liệu nhập |
| Danh mục & module | Quản lý category/type/module và grant | Thiếu thốngkê active/inactive/độphủ; form/mối quan hệ cần trìnhbày nhấtquán, kiểm chứng dependency khi tắt/xóa |
| Tiếp nhận/chính sách | capacity/policy/cancellation/restriction/audit | Đang chung màn và có phongcách khác; cần tách rõ giám sát hoạtđộng với cấuhình, không gọi hoàn tất kết nối là hoàn tất chuyến |
| Báo cáo/đánh giá | REQUEST feedback; COLLECTION/PREORDER reports riêng; Du lịch reports riêng | Nhiều nơi xửlý; cần link/badge/phạmvi rõ, thốngkê theo từng nguồn, không coi báo cáo là vi phạm; giữ giảitrình/khángcáo/khôngtựxửphạt |
| Audit | Lịch sử/phântrang/bộlọc và safe metadata | Thiếu thốngkê tácđộng, thốngnhất cách xem chi tiết; không forward raw metadata/secret |
| Bản đồ Admin | Bản đồ dịch vụ | Chưa kiểm chứng đầy đủ các lớp/phạmvi/nhãn riêng tư và trạng thái online mới; không vẽ lịch sử GPS riêng tư |

Các dòng trên là rà source, không phải nghiệm thu runtime.

## Lộ trình và tiêu chí dừng từng đợt

1. **Nền số liệu và điều hướng:** thêm API analytics read-only riêng; overview và thống kê theo menu; phân bố/chuỗi ngày/công việc cần làm; sửa pending profile; mở đầy đủ link các khu vực. Test SQL contract và component, build/API tests; QA desktop/tablet/mobile, lỗi/trống/missing schema. Không migration; thư viện chart chỉ bổ sung khi user yêu cầu (cập nhật bên dưới).
2. **Dịch vụ và kiểm duyệt:** hàng đợi mới/sửa; bộlọc/pagination URL; so sánh công khai–pending; duyệt/từchối/đìnhchỉ/bỏđìnhchỉ và hồsơ bịẩn có lýdo/confirm. API/DBrace cáchly + UI2role, counts/list khớp.
3. **Người dùng và phân loại:** thốngnhất list/detail/forms/confirm; quyền nhạy cảm có lýdo, không gán tácgiả lịch sử; dependency category/type/module báo rõ; test deny/success/stale và audit.
4. **Kết nối và phản hồi:** thốngnhất trạngthái và UX của3nguồn báo cáo; tách tab giám sát/config; thốngkê kết nối theo nghĩa nghiệpvụ, chế tài không tự kếtluận. Kiểmtra quyền/phiênbản/idempotency/appeal với PostgreSQL cáchly và UI.
5. **Du lịch, audit, bản đồ:** chuẩn list/detail/form/import/error-preview; báo cáo địađiểm; timeline audit; các lớp map và online đúng quyền. Không tự nhập dữ liệu bền vững DBchính.
6. **Nghiệm thu đồng bộ:** từng menu có overview phùhợp, hànhđộng/chỉdẫn cụthể; mọi trạng thái loading/error/empty; sáng/tối1440/768/390, keyboard, khôngtràn. Build/test + DB cáchly + vòng UI thực; cậpnhật ma trận bằngchứng và cònthiếu.

## Phác thảo thống kê đợt1

- `GET /admin/analytics?scope=overview|services|users|tourism|catalog|requests|feedback|audit&days=7|30|90`. Guard ADMIN hiện hành. Không thay `/admin/stats` cũ.
- Tổng số và phân bố là snapshot hiện tại, không bị bộlọc thời gian đổi nghĩa. Chuỗi là số bản ghi **được tạo** theo ngày Asia/Ho_Chi_Minh trong7/30/90ngày lịch bao gồm hômnay. Không tính doanhthu, GMV, chuyến hoànthành hoặc lịch sửonline khi không có nguồn đángtin.
- Không cộng service mới và pendingprofile thành2hồsơ khi cùng servicePENDING. Pending revisions mới chỉ tính cho service khôngPENDING/chưaxóa.
- Kiểm tra schema tùychọn bằng to_regclass trước query; thiếu nguồn hiển thị unavailable, không giả số0. Chuỗi lấp ngày trống bằng0 chỉ khi nguồn đã đọc được. Lỗi bấtngờ trảlỗi và UI có retry, không nuốt thành0.
- Query aggregate/thời gian dùng tham số, không kéo danh sách tài khoản/email/GPS/metadata để dựng chart. Không tạo index/schema trong startup. Dùng transaction REPEATABLE READ READ ONLY cho các aggregate cùngsnapshot.
- UI: component analytics dùng chung đặt trước nội dung menu, tổngquan có dashboard riêng; thang0, số/ngày rõ, bảng dữ liệu có thể đọc bằng screenreader. Biểu đồ có định nghĩa và số liệu thật, màu tiết chế; giữ Be Vietnam Pro và palette hiệncó, bordered surfaces khôngshadow.
- Thống kê scope requests gồm booking REQUEST và local sessions tách series, giữ địnhnghĩa hoànthànhriêng. Report sources táchnguồn; tourismreport link đi tourism, localreport đi connection-reports.

## Phạm vi hiện tại

Đang triển khai đợt1. Các đợt2–6 phải nghiệmthu riêng; không coi việc gắn chart là hoànthiện các hànhđộng quảntrị bên dưới. Không commit/push/deploy/migration hoặc thay account/credential.

## Cập nhật triển khai đợt1

APIanalytics và component dùngchung đã bổ sung, pendingprofiles/listqueue sửa; [bằngchứngvàgiới hạn](../reviews/admin-190/README.md). API405/Admin27tests, builds và PostgreSQL cáchly đạt. Source loại hình/module thiếu created_at nên chỉphânbốhiệntại, chưa lịch sử; không tự thêm schema để vẽchart. Đợt1chưanghiệmthutoànruntime/darkmode, tiếp tụctheokếhoạch; đợt2dịchvụ/kiểmduyệtưu tiên kếtiếp.


## Bổ sung được duyệt: thư viện chart, bộ lọc và runtime thật

Ngày 2026-11-05, user yêu cầu thư viện chart ngoài, Dashboard có đường và tròn, thống kê thích hợp theo menu; mở bằng Admin chính, không fixture/tài khoản nghiệm thu. Dùng Apache ECharts 6.1.0, import mô-đun line/pie/bar và SVGRenderer, tải component chart khi cần; ResizeObserver và dispose khi rời trang. Đồng nhất màu chart/chú thích theo theme và tôn trọng reduced motion.

- Dashboard: đường thể hiện số bản ghi được tạo mỗi ngày, doughnut thể hiện phân bố trạng thái của nguồn được chọn. Audit dùng thanh ngang top 10 thao tác và chú thích đủ các nhóm; catalog có KPI và phân bố hiện tại, loại hình/module không dựng lịch sử khi thiếu timestamp. Không diễn giải COMPLETED thành xác nhận hoàn tất chuyến thực địa.
- API giữ read-only snapshot. Ngoài `scope,days`, hỗ trợ `source,state,criteria,from,to,period`. `criteria` là JSON các cặp khóa/giá trị thuộc registry cố định theo nguồn. SQL chỉ dùng biểu thức từ registry và bind toàn bộ giá trị. `from/to` là lịch Việt Nam, phải đủ hai đầu, ngày hợp lệ, từ 1 đến 366 ngày. `period=all` giữ tổng/phân bố toàn thời gian; `period=created` chỉ tính bản ghi tạo trong khoảng ngày. Chuỗi ngày luôn theo khoảng chọn. Chỉ nguồn `source` nhận state/criteria/period; các KPI nguồn còn lại giữ tổng chung. UI phân biệt tổng hiện tại và theo bộ lọc, có áp dụng/đặt lại.
- Tiêu chí: dịch vụ có danh mục/loại hình; tài khoản có vai trò; Du lịch có hoạt động/phân loại (nhiều phân loại không nhân số bản ghi); loại hình có danh mục; local session có PREORDER/COLLECTION; đánh giá có nguồn/số sao; audit có đối tượng. Không thêm lại `place_kind` đã được loại khỏi mô hình Du lịch hiện hành. Trạng thái và thời gian dùng chung khi nguồn có timestamp. Các bộ lọc thống kê độc lập với danh sách bên dưới.
- Danh sách dịch vụ: bổ sung UI danh mục/loại hình và API serviceTypeId; sửa locationType từng bị bỏ qua, theo cùng biểu thức công khai từ presence/vị trí published; trả locationType cho badge. OFFLINE bao gồm thiếu presence; tìm kiếm có số điện thoại như placeholder. Đổi filter đưa về trang 1; chặn response cũ và dọn timer khi unmount.
- Runtime thật: API3000/Admin5174, đăng nhập Admin chính qua UI chuẩn. Không đổi account/credential, không tạo dữ liệu nghiệp vụ test hoặc xóa lịch sử chung. Nguồn feedback.reports/reviews thiếu bảng trong DB hiện tại; hiển thị unavailable, không tự chạy migration. Các hành động ghi/xét duyệt và những đợt còn lại vẫn cần nghiệm thu riêng.

Bằng chứng mới và giới hạn ở [review đợt chart](../reviews/admin-190/README.md#cập-nhật-echarts-và-kiểm-tra-runtime-thật).


## Bổ sung bộ lọc và chuẩn hóa control — 2026-11-06

Theo phản hồi của user, bổ sung bộ lọc danh mục trong loại hình dịch vụ và quan hệ loại hình/chức năng; Du lịch dùng category_id ở server trước phân trang. Báo cáo local bổ sung kind được allowlist/bind trước count/list; đánh giá thêm rating/reviewSource kiểm tra và dùng cùng điều kiện cho tổng/danh sách. Catalog/snapshot cấu hình đặt xe đầy đủ được lọc client, không lọc riêng một trang. Chuẩn thanh lọc có nhãn, select/checkbox phân biệt kích thước, mobile xuống dòng; đổi cha reset lựa chọn con. Không đổi nghiệp vụ hoặc schema. [Ma trận thay đổi và bằng chứng](../reviews/admin-190/filters/README.md).
