# Task190 — Admin, đợt1 ngày2026-11-05

[Kế hoạch6đợt và ma trận menu](../../architecture/admin-completion-plan-190.md). User ưu tiên Admin, tạm gác Nodemailer; không cấu hình hoặc gửi mail trong task này.

## Đã triển khai

- AdminAnalyticsService và GET /admin/analytics dưới guardADMIN hiện hành, scope allowlist/range7/30/90, snapshot REPEATABLE READ READ ONLY. Aggregate SQL không lấy credential, email, GPS hoặc metadata để dựng chart.
- Component AdminAnalytics dùng chung ở tổngquan và list menu services/users/tourism/catalog/booking/feedback/connection-reports/audit. Tổng snapshot và chuỗi tạo mới theo ngày ViệtNam tách nghĩa; bảng dữ liệu và phân bố trạng thái, link đến nguồn. Có loading/error/retry/unavailable/zero và giữ snapshot cũ khi refresh lỗi. Loại hình/module không có created_at chỉ hiển thị phân bố, không giả chuỗi0.
- Sửa pendingRequests từ service_revisions cũ sang service_profiles đangPENDING của services chưaxóa/khôngPENDING, tránh đếm profile mới hai lần. List hasPendingRevision cũng lấy service_profiles.
- GET /admin/services?review=pending + sidebar Hàng đợi xét duyệt và dashboard pending list mở cả dịch vụ mới/bản sửa. DTO allowlist pending, không thay quyền phêduyệt. Sửa tiêuđề riêng cho queue, reset approvalfilter/page khi đổi route. Dashboard report tổng gộp3nguồn dẫn xuống phần nguồn thay vì coi tổng đó là riêng feedback.
- Giữ thiết kế incumbent Operate: Be Vietnam Pro, palette và shell phẳng cósẵn; phân bố trung tính/chuỗi1màu; compactsource selector4cột desktop/2mobile. Không thêm chartdependency hoặc migration.

## Bằng chứng

- API405/405 tests; buildAPI đạt.4testanalytics mới và dashboardreports regression kiểm tra schema/range/snapshot/ngày/pending.
- Admin27/27 tests và build đạt;3testcomponent thêm trong sharedWebrunner. Test chỉ chứngminh contract và state, không toàn AdminE2E.
- PostgreSQL dùngmộtlần: `node tools/acceptance/auth-transactions-189.mjs --admin-analytics`; aggregates, chuỗingày7/30, khôngđếmtrùngpending, source thiếu schema, loại/modulekhôngtimestamp đạt. Kèm auth/feedback suite cũ đạt. Container tựdọn và báoremoved. Không dùngDBchính hoặc migration thực.
- CUApreview5196 chỉđọc, token/identitygiả, khôngbackend: dashboard1440, menu mobile390 và mởusers/thốngkêriêng, chọn7ngày; DOMcanvas390 khôngtràn(scrollWidth=clientWidth385); tablet768đãchuyển và lưuảnh. Không gọi fixturecounts là dữliệuthật; userlistfixturetrống không phải countsDB.
- [Dashboard desktop](dashboard-1440.jpg), [Thống kê Người dùng390](users-390.jpg), [Tablet768](users-768.jpg). Dashboardảnhtrước sửa compactselector cuối: source/render banđầu có2hàng sốlớn, đã thu gọn để chart lêncao; AX sau đổi đã thấy compactlabels. Không coi ảnhcũ là pixelQA cuối.
- Browserpreview kếtthúc(SIGTERM143) khiến chụplại cuốibịconnectionrefused; CUA chặn tranglỗidataURL, không vượt chặn. Chưa nghiệmthu lạisáng/tối/toànbộmenutrênruntimeAPIthật. Impeccablelauncherkhôngchạy(permissiondenied), đã đọc skill/craftfloor/ngữcảnhsource trực tiếp. Taste lint0FAIL/1WARN dấu—đểchỉthiếudữliệu, khôngthaybằng0. Không chạyinspect.mjs tựđộng, khôngghiđạt.
- Diffcheck và script syntax đạt. Dirtysourcecósẵnđượcbảotoàn. Không commit/push/deploy/migration/.env/DBchính/dependency.

## Còn lại và bước tiếp

Đợt1 source/API đã có; cần tiếp tục QA runtime thật, bộlọc từngmenu và darkmode. Đợt2 bắt đầu dịchvụ/kiểmduyệt: queuefilter/newvsrevision, URLpagination, comparison pending/public, duyệt/từchối/đìnhchỉ với quyền/lýdo/stale/audit và nghiệmthu hairolecáchly. Các đợt3–6 chưa hoàn tất. Stats phảnánh bản ghi/trạngthái hiện tại, không doanhthu hoặc chứngnhận hoànthànhchuyến; các bước đã được mô tả trong kế hoạch.


## Cập nhật ECharts và kiểm tra runtime thật

Ngày 2026-11-05, theo yêu cầu mới của user. Phần này bổ sung bằng chứng thật, thay cho giới hạn fixture ở đợt trước; không coi các ảnh preview cũ là DB thật.

- Cài ECharts 6.1.0 trong Admin (package/lockfile), component AdminChart mô-đun line/pie/bar + SVGRenderer, lazy load, resize/dispose, reduced motion, tooltip richText và màu sáng/tối dùng chung với legend. Dashboard có đường + doughnut; audit dùng thanh ngang; menu còn lại có tổng/phân bố/chuỗi ngày phù hợp. Khoảng một ngày có điểm dữ liệu hiển thị rõ.
- Bộ lọc: state + các tiêu chí theo nguồn có thể phối hợp, preset7/30/90 hoặc ngày tùy chọn tối đa366. Cho phép chọn tổng/phân bố toàn thời gian hoặc bản ghi tạo trong khoảng chọn; không trộn nghĩa với biểu đồ đường. Giá trị bind SQL; scope/source/dimension/ngày được xác thực trước truy vấn. Bộ lọc thống kê độc lập với bộ lọc danh sách.
- Sửa dịch vụ: API trước đó bỏ qua locationType; đã áp dụng biểu thức giống projection công khai và trả badge đúng, OFFLINE gồm thiếu presence. UI thêm danh mục/loại hình, API serviceTypeId, search điện thoại, reset trang khi đổi lọc và ngăn kết quả request cũ đè dữ liệu mới.
- **Kiểm tra cuối:** build API/Admin đạt, API Admin60/60 tests (7file), Admin28/28 tests (4file). Có test chống SQL injection/tiêu chí chéo nguồn/ngày sai, phối hợp state+criteria/reset, và filter dịch vụ trước phân trang. Build còn cảnh báo chunk chart ~546kB minified (~187kB gzip) và Goong ~741kB; chart đã tách lazy component. Không ghi đây là kiểm thử tải/production.
- **CUA runtime thật:** đăng nhập bằng Admin chính từ bảng do user kiểm soát; không dùng account nghiệm thu, fake token hoặc fixture server. Dashboard đọc 9 dịch vụ/11 tài khoản/3 địa điểm tại thời điểm kiểm tra. Hai chart SVG thực đã render; 1440/768/390 không tràn ngang, chart co theo chiều rộng và xếp dọc khi hẹp. Đã xem tooltip, sáng/tối và xác minh màu nét chuyển theo theme. Viewport/theme đã trả về trạng thái trước QA; tab Admin thật giữ mở cho user, API/Admin giữ chạy.
- **Các đối chiếu bộ lọc thật:** catalog13 loại hình →5 khi chọn Di chuyển; dịch vụ Di chuyển + Xe dịch vụ + Di động trả4; Du lịch3 địa điểm →2 với Di tích lịch sử (không nhân bản theo quan hệ phân loại); ngày31/10/2026 + chỉ bản ghi tạo trong khoảng trả8 bản ghi/1ngày, so với tổng9. Audit tải55 thao tác và mở được biểu đồ thanh. Các con số là snapshot lúc kiểm tra, có thể thay đổi theo thao tác user.
- **Giới hạn runtime:** feedback.reports/reviews chưa có bảng, nên trạng thái unavailable là đúng; tổng báo cáo toàn hệ thống giữ unknown khi chưa đủ nguồn. Không tự migration. Không kiểm thử ghi, phê duyệt, chế tài, import hoặc hai vai trò trong lần kiểm tra này; Task190 và các đợt2–6 còn tiếp tục.
- **Dữ liệu và an toàn:** không tạo tài khoản/hồ sơ/kết nối/báo cáo nghiệp vụ test trong phiên này; không có dữ liệu test mới cần dọn. Tests bổ sung chỉ dùng mock/in-memory, không chạm DB chính. Đăng nhập chỉ tạo phiên xác thực bình thường được user yêu cầu. Không xóa hoặc gán lại lịch sử/tài khoản cũ, không sửa .env/migration/commit/deploy. Ảnh desktop cắt phần sidebar chứa email; không ghi credential hoặc danh sách tài khoản vào chứng cứ.

Ảnh dữ liệu thật:

- [Dashboard1440](dashboard-real-1440.png), [vùng chart1440](dashboard-real-charts-1440.png), [ảnh chart gọn](chart-preview-real.png).
- [Dashboard390](dashboard-real-390.png), [chart tối768](dashboard-real-dark-768.png).


## Bộ lọc và bố cục control — 2026-11-06

Đã bổ sung bộ lọc danh mục/loại hình/chức năng, Du lịch, báo cáo/đánh giá và cấu hình tiếp nhận; sửa checkbox bị áp chiều rộng ô tìm kiếm và chuẩn hóa select/nhóm lọc. [Chi tiết, ảnh thật và giới hạn](filters/README.md). BuildAPI/Admin đạt; Admin31/API106tests liên quan đạt. Không tạo dữ liệu nghiệp vụ test, không migration; Task190 vẫn đang làm các phần còn lại.
