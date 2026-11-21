# Công việc 151–160

## Task151 — Làm mới giao diện Web theo Taste Skill

- Nhận/cập nhật: 2026-10-26, Asia/Ho_Chi_Minh. Loại STANDARD, hoàn thành phạm vi UI. Người dùng yêu cầu tạm dừng mobile; không sửa mobile trong task này.
- Phạm vi: Web UI, palette/font/style; giữ Vue/Tailwind và mọi luồng/API hiện hành. Bảo toàn diff có sẵn, không refactor nghiệp vụ/DB/dependency.
- Inventory: bản đồ CầnThơ, marker địa phương, taxonomy dịch vụ, nearby distance/status, owner/customer, Direct/Public, route preview, auth/profile. Màn chính trả lời dịch vụ nào gần đây và kết nối thế nào; bản đồ là đặc trưng, không thêm dashboard/KPI giả.
- Taste app-screen: accent-ladder, seed584359778; chuyển màu library sang xanh lục biển LOCA do yêu cầu chọn lại palette phù hợp bản đồ. DM Sans400/500/600/700 cục bộ, hỗ trợ Việt; giấy phép OFL kèm tài nguyên. Thay surface/radius/hierarchy/component, giữ bố cục chức năng.
- Chỉnh: style.css tokens toàn Web/light-dark, map-workspace.css surface/navigation/category/result/detail/controls, navbar brand/title, Auth heading/form, index langvi/preload font/theme-color. Chưa sửa logic.
- Build đầy đủ và98tests/11files đạt. Cảnh báo bundle lớn có sẵn, không mở rộng code-split trong task UI. Taste lint ban đầu có false-positive example.com ở hướng dẫn email; đã đổi ví dụ tiếng Việt; shadows của map overlay cần đánh giá đúng vì thực sự nổi.
- Kiểm tra thị giác còn chặn: Taste inspector không tìm Chrome hệ thống; CUA báo local browser disabled in Work settings. Không cài browser hoặc truy cập vòng qua giới hạn. Đã đề nghị người dùng bật quyền browser; chưa coi screenshot/desktop/mobile/dark UI đạt.
- Bước tiếp: kiểm tra font/glyph/contrast/link/diff và lint cuối; khi browser được bật, nghiệm thu kích thước1440/768/390, search/filter/result/detail/auth/theme. Không tuyên bố toàn bộ Web hoàn thiện khi chưa quan sát.

### Tiếp tục sau reset

- Browser đã dùng được, đã khởi động lại Vite5173 và API3000 sau reset; không sửa env/DB/migration.
- DM Sans tải từ Google Fonts lẫn bản đầy đủ thiếu glyph Việt theo bảng cmap. Đổi có lý do sang Be Vietnam Pro400/500/600/700 từ kho Google Fonts chính thức, đóng gói local/OFL. Kiểm tra các chữ Việt đại diện ở4weights đạt; không giữ asset DM Sans vừa thêm.
- Đã quan sát desktop1440, tablet768, mobile390; screenshot docs/reviews/web-design-151. Font computed đúng, document width không tràn trên390px. Goong/dịch vụ thật hiển thị; search GrabBike ra1kết quả và clear về2; menu mobile/drawer/popup/chi tiết/sáng-tối đạt phạm vi UI. Không submit booking hoặc auth, không đăng xuất tài khoản hiện có.
- Form auth có gap do hai form cùng đo chiều cao grid; sửa display của form inactive để form đang chọn content-size, giữ state và nghiệp vụ. Đã quan sát login/register390px có đủ trường/CTA, sáng/tối.
- Chưa có ảnh before hợp lệ (lúc đầu browser bị tắt), không bịa so sánh pixel before/after. Taste inspector CLI thiếu Chrome; thay bằng CUA screenshots và DOM measurements ở3widths.

### Kết thúc

- Build cuối/98tests/11files/diff check đạt, Taste lint0FAIL/22WARN shadows của overlay/focus/legacy được ghi rõ. Contrast6cặp token đạt>=4.5:1. Kiểm tra liên kết local và font resources đạt.
- [Báo cáo/ảnh](../docs/reviews/web-design-151/README.md) ghi thay đổi, lý do đổi font, kiểm chứng1440/768/390 và giới hạn. Đã reset viewport, giữ tab Web với danh sách; auth QA tab đã đóng. Chưa nghiệm thu mọi màn khác hoặc submit booking/auth; không tuyên bố toàn bộ sản phẩm hoàn tất.


## Task152 — Thử nghiệm cấu hình kết nối Di chuyển/Ăn uống

- Nhận2026-10-26, loại ARCHITECTURAL, đang làm. Phạm vi user duyệt: provider đăng ký, customer tiếp cận, admin theo dõi/kiểm duyệt trên Web/API/Admin. Mobile giữ tạm dừng.
- Đã đối chiếu product: cấu trúc taxonomy/modules có sẵn; một số định hướng đặt món/capacity rộng hơn thử nghiệm được duyệt, không kích hoạt các chức năng đó. Bổ sung hồ sơ kết nối nhẹ theo loại, không tự bỏ quy tắc booking hiện hành.
- [Phân tích/phác thảo](../docs/architecture/local-connection-pilot.md). Schema dự kiến thêm một JSONB theo profile version; chưa chạy migration. Cần phép user trước DB dev; không đổi env/secret.
- Checklist: API validation/persistence/projection/ACL; provider type-first/form/edit; customer reviewed details/contact; admin profiles/history/review; tests/build/UI ba vai trò và giới hạn.

### Tiến độ triển khai và điểm dừng

- Đã thêm validator/schema JSONB theo SERVICE_PROFILE, projection public/owner, form type-first hai nhóm, component thông tin phục vụ cho customer/admin và so sánh phiên bản. Không cấp module giao dịch từ metadata; đăng ký mobile không tự công khai GPS.
- Admin sửa route profiles sang /services và payload rejectionReason, tải lỗi lịch sử hiện rõ. API lấy publishedProfileId cho so sánh.
- API/Web/Admin build đạt; API57tests/4files, Web102tests/12files; diff check đạt. CUA đã xem form hai nhóm/desktop390/768; chưa submit dữ liệu thật. [Báo cáo/ảnh](../docs/reviews/local-connection-152/README.md).
- DB preflight: loca_db,7profiles, chưa có connection_details. Migration additive đã chuẩn bị, chưa chạy/chưa có phản hồi cho phép. API source cần schema mới; chưa nghiệm thu runtime đầy đủ. Không tuyên bố hoàn thành toàn trình.
- Bước tiếp sau phép migration DB dev: kiểm tra số liệu trước/sau, chạy riêng SQL mới; nghiệm thu provider→admin→customer hai nhóm, sửa pending/reject/resubmit, giữ mobile tạm dừng.

### Triển khai được duyệt và nghiệm thu

- Người dùng cho phép triển khai sau giải thích tác động sơ đồ. Migration DB dev đã áp dụng; trước/sau7profile cũ nguyên vẹn, details mặc định rỗng. Không đổi tài khoản/quyền/module cũ.
- 32 kiểm tra HTTP thật qua provider/admin/customer đạt cả2nhóm. Hai mẫu [Mẫu đánh giá152] giữ để đánh giá, không sẵn sàng/không giao dịch. Receipt /tmp/loca-pilot152-receipt.json chỉ chứa ID/kết quả.
- Sửa đồng bộ kiểm duyệt profile với bản sao legacy PENDING khácUUID;2kiểm tra live xác nhận hết pending giả.57APItests/buildAPI đạt;102Webtests/buildWeb chạy lại sau nút Trang liên hệ đạt, Adminbuild trước đó đạt. Diff check sạch.
- CLASS_DIAGRAM.mdj thêm connection_details:JSON và attributeview, giữ21lớp/quan hệ; CLASS_DICTIONARY bảng đồng bộ. Kiểm tra JSON/IDs/refs đạt; chưa renderStarUML.
- Đã quan sát UI admin lịch sử/bản công khai và UI customer marker/detail/facts/linkwebsite. Providerform đã quan sát, submit/reject/approve nghiệm thuHTTP, chưa bấm toàn chuỗiUI. Không GPSthật/mobile/production. [Báo cáo và ảnh](../docs/reviews/local-connection-152/README.md).
- Hoàn thành phạm vi pilot có thể đánh giá trên development; không coi toàn bộ sản phẩm hoặc mobile hoàn tất.

## Task153 — Form cấu hình riêng Ăn uống/Di chuyển

- Nhận2026-10-26, đang làm; user yêu cầu menu có giá/ảnh/icon mặc định, lịch ngày+khung giờ, nút hình thức/ngôn ngữ và cấu hình độc lập từng danh mục.
- Dùng Taste app-screen cùng style LOCA hiện có, tập trung menu và chọn dữ liệu thay textbox chung. [Quyết định](../docs/architecture/local-connection-pilot.md): JSON snapshot version2, không thêm bảng/migration; giữ kiểm duyệt và tương thích v1. Không sửa mobile.

### Kết quả Task153

- Hoàn thành phạm vi development. Component FoodProfileForm/TransportProfileForm riêng; dùng chung ScheduleLanguages; menu upload/icon mặc định/per-itemprice, lịch/ngôn ngữ/nút chọn, preview/customer/admin đồng bộ. JSONv2 theo profile, không thêm bảng/migration/lớp/quan hệ. ProductSRS/dictionary/functional và kiến trúc đồng bộ theo yêu cầu mới.
- 73APItests/105Webtests,3builds và diff check đạt.19kiểm traHTTP thật gồm uploadảnh/v2pending→approve→public/crosscategory; chỉ cập nhật2mẫu Task152, giữ trạng thái không sẵn sàng. CUA form thêm/xóamón/chọn ngày giờ/ngôn ngữ/đổiloại và admin/customer dữ liệuv2 đạt;1440/768/390không tràn. [Báo cáo/ảnh](../docs/reviews/category-config-153/README.md).
- Chưa filepickerUI, chưa click toànchuỗi submit/approveUI; upload/lưu/duyệt nghiệm thuHTTP. Mobile giữ tạm dừng. Không deploy/env/DBschema/dependency/commit/push.

## Task154 — Khu vực phục vụ Di chuyển bằng tuyến thực

- Nhận2026-10-27, đang làm. Hai tab nhập thủ công/tạo tuyến, chọn điểm map và Directions API; lưu/duyệt tuyến cùng profile. [Phác thảo](../docs/architecture/local-connection-pilot.md). Không migration/mobile.

### Kết quả Task154

- Hoàn thành phạm vi development: khu vực manual/route, tối đa8điểm/xe máy-ôtô, Directions từng chặng, xóa điểm/tuyến; invalidate geometry/chặn chuyển bước khi chưa dựng. Server dựng lại geometry quaMapService trước lưu; snapshotprofile, không migration/bảng/lớp.
- API85tests/Web107tests/3builds/diff đạt. CUA dựng thật3điểm6,9km và invalidate;7HTTP thật lưu/duyệt/public tuyếnCầnThơ1.077m/25tọađộ trên mẫu152. CustomerUI thấy tuyếnmini; chưa adminmapUI/390/768/GPSthiếtbị, xem [báo cáo](../docs/reviews/transport-route-154/README.md).
- ProductSRS/functional/dictionary và kiến trúc đồng bộ. Không sửa dịch vụ khác/quyền/module/env/mobile, không migration/commit/push. Lưu ý commit10bd3ca chưa push vì auto-review; không coi đã lênGitHub.

### Task154 — bổ sung tìm địa chỉ/GPS trên editor

- Theo yêu cầu tiếp: ServiceRouteMap thêm ô tìm địa chỉ debounce350ms/gợiý/place detail, GPS theo nút bấm, marker vị trí tạm và Thêm vào tuyến; không tự sửa điểm/tuyến. Bỏ kết quả request cũ khi đổi truy vấn/unmount, giữ giới hạn8điểm.
- CUA thật: tìm Đại họcCầnThơ, chọn gợiý và thêm thành điểm1 trên map đạt; GPS trả lỗi trình duyệt được hiển thị rõ, chưa GPS thành công thật. Webbuild/107tests/diff đạt; không thay DB/API/mobile. Ảnh /tmp/loca-route-gps-search.png. Chú dẫn nguyên văn người dùng vẫn dưới editor.

### Task154 — tự vẽ khi chọn điểm

- Editor tự gọi Directions khi có>=2điểm/sau đổi điểm hoặc phương tiện; debounce200ms, bỏ kết quả cũ, dùng lại chặng để giảm quota. Có thể chọn/xóa trong lúc tính; chặn tiếp tục đến khi có tuyến mới hợp lệ. Không tự fitcamera, lỗi có nút Thử tính lại tuyến. Webbuild/107tests/diff đạt; CUA chọn3điểm liên tiếp đã quan sát trạng thái đangtính.
- CUA cuối: ba điểm tự hiện tuyến5,6km theo API, không bấm nút dựng; xóa điểm cuối tự cập nhật còn2điểm3,1km bằng chặng cache. Ảnh /tmp/loca-route-auto.png. Không gửi/lưu form hoặc thay hồ sơ thật trong lượt này.

## Task155 — Nhóm Ăn uống rộng và loại hình cụ thể

- Nhận2026-10-27. Gom4lựa chọn đăng ký, custombusinessType tại bước chọnloại; bảo toàn typeID/hồsơcũ, không migration. [Quyết định](../docs/architecture/local-connection-pilot.md).

### Kết quả Task155

- Hoàn thành phạm vi trang đăng ký:4nhóm rộng từ taxonomy đang hoạt động, ô loại hình cụ thể tùy chọn≤200ký tự ngay bướcchọnloại. APIvalidatefoodv2, preview/customer/admin trìnhbày businessType cùng version. GiữID/slug/hồsơcũ; không xóa/bất hoạt hoặc gom dữ liệu DB, không migration.
- Web110tests/13files/API52tests2files liên quan/3builds/diff đạt. CUA thấy4nhóm, chọnQuánăn và nhập HủtiếuNamVanggiađình; ảnh /tmp/loca-food-business-type.png. Chưa gửi hồ sơ thật với businessType trong lượt này; không mobile/commit/push.

### Task155 bổ sung — Di chuyển (2026-10-27)

- Theo yêu cầu tiếp tục tương tự: gom UI đăng ký thành Chở khách, Vận chuyển hàng hóa, Cho thuê phương tiện; thêm loại hình cụ thể tùy chọn≤200ký tự. Giữ typeID cũ, cấu hình giá/phương tiện/tuyến và kiểm duyệt phiên bản. API/Web/Admin nhận và trình bày trường này cho transport; không migration.
- Web112tests/14files, API52tests/2files liên quan và build cả3app đạt; diff kiểm tra sạch. CUA xác nhận ba nhóm và nhập loại hình cụ thể tại bước1; ảnh /tmp/loca-transport-business-type.png. Chưa submit hồ sơ mới/toàn chuỗi duyệt trong lượt này; không commit/push.

## Task156 — Tách Di chuyển và Vận tải

- Nhận 2026-10-27. Người dùng yêu cầu Di chuyển gồm Xe ôm/Taxi/Xe buýt/Xe dịch vụ/Tàu thuyền; Vận tải tập trung shipping. Xác định tác động SERVICE_CATEGORY/SERVICE_TYPE, không thêm lớp/quan hệ. Đã phản ánh yêu cầu được duyệt trong tài liệu sản phẩm và quyết định kiến trúc.
- Đã chuẩn bị hai category/tám type riêng, catalog Web/Admin và form/API tương thích; giữ nhóm cũ cho hồ sơ cũ. Thêm phương tiện bus/electric/cyclo/boat/truck; Vận tải ẩn số khách; tàu thuyền khai báo hành trình văn bản, API từ chối route đường bộ.
- Migration additive đã chuẩn bị: apps/api/src/database/migrations/20261027_split_mobility_freight.sql. Chưa áp dụng theo AGENTS.md; không đổi hồ sơ, UUID cũ, module, tài khoản hoặc schema.
- Kiểm tra: API57tests/2files/build đạt; Web113tests/15files/build và Adminbuild đạt; diff sạch. Nhóm gộp vẫn là fallback trước khi đủ hai danh mục mới trong DB. Chưa kiểm chứng UI danh mục mới vì DB chưa có bản ghi. Bước tiếp: người dùng cho phép áp dụng scriptdevelopment, kiểm số bản ghi/hồ sơ cũ và UI ba vai trò. Không commit/push.

### Kết quả Task156 — đã áp dụng theo phép người dùng

- 2026-10-27 người dùng cho phép tạo danh mục/cấu hình. Script transaction COMMIT, INSERT2category/8type. API GET categories xác nhận di-chuyen5type/van-tai3type. Checksum toàn bộ hàng services/service_profiles và số service_type_modules trước/sau trùng nhau.
- CUA xác nhận màn chọn3nhóm, Di chuyển5loại/Vận tải3loại; chọn tàu thuyền tự mặc định boat, tab route đường bộ bị khóa và có hướng dẫn hành trình văn bản. Vận tải có truck, không số khách. Dữ liệu điền QA chỉ trên form, không submit.
- Hoàn thành phạm vi development. Web113tests/15files/build sau sửa defaults đạt; API57tests/2files và build3app đã đạt. Diff sạch. [Bằng chứng](../docs/reviews/mobility-freight-156/README.md). Chưa thực hiện toàn chuỗi submit/duyệt/public với hồ sơ mới trong lượt này; chưa mobile/deploy/commit/push. Legacy không tự tái phân loại.

## Task157 — Quy hoạch và nâng cấp kiến trúc kết nối theo từng bước

- Nhận2026-10-29/cập nhật2026-10-30, Asia/Ho_Chi_Minh. Loại ARCHITECTURAL. Trạng thái: Hoàn thành phạm vi source và nghiệm thu cách ly; chưa rollout database hiện tại.
- Người dùng duyệt lập kế hoạch rồi triển khai lần lượt, mong muốn xem kết quả cuối; báo khi có quyết định mới hoặc quyền cần thiết. Bảo toàn thay đổi Task151–156; mobile tiếp tục tạm dừng.
- Phạm vi: taxonomy/mẫu hồ sơ/module; đặt trước nhẹ; khách tự thuê lấy–giao hộ bằng phiên riêng; báo cáo/giải trình/kháng cáo. Không thương mại điện tử/tồn kho/xử lý tiền hoặc bắt xác nhận mọi giai đoạn. Không tự chạy migration/commit/push/deploy.
- Khác baseline đã báo người dùng trước sửa: hiện ride chỉ kết nối gặp nhau; các workflow mới cần nghĩa kết thúc riêng và bổ sung đặc tả.
- Phác thảo/tác động, P1–P6 và tiêu chí: [connection-upgrade-plan](../docs/architecture/connection-upgrade-plan.md).
- Checklist: P1 quy hoạch/spec; P2 nền catalog/schema/quyền; P3 đặt trước; P4 lấy hộ; P5 phản ánh/kháng cáo; P6 UI/tích hợp/kiểm chứng.
- Kiểm chứng mới: chưa chạy. Chưa coi lịch sử test Task156 là bằng chứng Task157.

### Tiến độ Task157 — source đã triển khai, chưa rollout

- P1: kế hoạch/ranh giới đã ghi, SRS/functional/dictionary bổ sung nội dung được duyệt; không dựng lại lịch sử hay sửa mobile.
- P2: API-first taxonomy, presentation catalog dùng chung Web/Admin, profile kind/version registry và legacy compatibility; parent-active filter và guard đổi type/category đã dùng. Không tự cấp module. Guard ở application, mapping schema chưa quản trị bằng DB; hardening FK/race taxonomy để đợt schema riêng.
- P3/P4: module backend mới có durable SQL, PREORDER/READY riêng, COLLECTION direct/public/offer/rút/chọn, điều kiện snapshot, trao đổi riêng, location provider opt-in TTL30s; không GPS khách/tồn kho/tiền hoặc quán điều phối ba bên.
- P5: report/respond/decision/appeal/review; member/admin ACL, không tự chế tài. Report mới chưa nhận ride legacy IDs; lịch sử ride cũ giữ nguyên.
- P6: Web workspace/chọn menu/điểm map/owner opt-in/notification polling và admin review; Vue renderer tests gọi domain backend thật. Review độc lập đã tìm và sửa lộ private endpoints/competing offers qua response/event và command prototype500.
- Kiểm tra mới: API198/198tests15files; Web134/134tests19files; API/Web/Adminbuild đạt; sau chỉnh UI cuối61test2files và Webbuild đạt; diffcheck và8localdoclinks đạt. API tests ban đầu bị sandbox bindEPERM, chạy lại quyền bind tạm đạt, không sửa test để né lỗi. Mock429 trong test backoff không phải probeGoong thật.
- CUA: guest thật; fixture component thật customerREADY/form menu15k-qty2-time/send, provideraccept→READY, Adminappeal/history. Desktop sáng/tối,390px và tablet768 đo không tràn ngang. Map/địa chỉ trong fixture không xác minh Goong thật; chưa GPS/DB/toànchuỗi thật. [Báo cáo/ảnh](../docs/reviews/connection-upgrade-157/README.md).
- Migration additive20261029 tạo schema5bảng được chuẩn bị, CHƯA chạy. Smoke script syntax/help đạt, CHƯA chạyAPI thật; không tự tạo fixture quyền/tài khoản hoặc chỉnh services/profile cũ. Chưa commit/push/deploy.
- Trạng thái vẫn Đang làm: cần phép migration và môi trường nghiệm thu cách ly trước rollout; tiếp theo preflight/backup phù hợp/apply/smoke/UI thật, đồng bộ MDJ khi mô hình nghiệm thu được chốt. Không tuyên bố P1–P6 đã hoàn tất toàn trình.

### Phê duyệt nghiệm thu cách ly

- Người dùng chọn rõ: “Môi trường cách ly, giữ nguyên database hiện tại (khuyến nghị)”. Được phép tạo database/runtime/tài khoản/dịch vụ thử riêng và áp dụng migration ở đó; không mở rộng phép sang database development hiện tại.
- Đang chuẩn bị container Task157 riêng, API3157, Web5182/Admin5183, không đọc/copy .env hoặc credentials hiện có. Bằng chứng runtime sẽ ghi riêng sau khi chạy; không coi phép đã nhận là nghiệm thu đã đạt.


### Kết quả Task157 — nghiệm thu cách ly được duyệt2026-10-30

- Môi trường riêng Task157 PostGIS55457/Redis56357/API3157; Web5182/5184 và Admin5183. Migration chỉ apply DB mới, không truy cập/chỉnh loca_db/.env/quyền người dùng thật. Script serve-only không seed/migrate lại.
- HTTP21/SQL25/API độc lập14 kiểm tra thật đạt; full Web142tests20files, API198tests15files (lần đầy đủ gần nhất), buildAPI/Web/Admin cuối đạt. SQL mới siết UNKNOWN/null trước apply. Review độc lập sửa notifier lặp và actor-stale response,16tests liên quan đạt.
- CUA thật đăng nhập3vai trò: menu15k×2/time30phút → quánaccept/READY → kháchnotification/message; báo cáo→giải trình→decision→appeal→CLOSED. Lấy hộ APIseed2điểm tổng hợp→UIoffer/chọnterms30k+20k→pickedup/delivered/confirm. Không tiền/GPS/giao hàng thật.
- [Bằng chứng/ảnh/giới hạn](../docs/reviews/connection-upgrade-157/README.md), receipts an toàn trong reportfolder; credentials chỉ/tmp file0600. Không claim Goong/GPS vật lý hoặc tạo shippingmap toàn trình, không rolloutproduction/DBhiện tại, không commit/push/mobile.
- Hoàn thành phạm vi source và nghiệm thu cách ly đã được duyệt. Bước có thể chọn tiếp: nghiệm thu Goong/GPS và hardening/MDJ/rollout hiện tại theo phạm vi riêng; không tự thực hiện ngoài phép cách ly.


## Task158 — Nghiệm thu tương thích, bản đồ và gia cố toàn vẹn kết nối

- Nhận/cập nhật: 2026-10-30. Trạng thái: Đang làm. Phân loại: ARCHITECTURAL.
- User duyệt tiếp bước 1–3; môi trường dữ liệu chỉ cách ly Task157, không rollout database hiện tại. Mobile giữ tạm dừng.
- Mục tiêu: nghiệm thu tạo yêu cầu lấy hộ qua bản đồ; kiểm tra ride cũ và đăng ký/duyệt profile v1/v2; đồng bộ sơ đồ lớp, khắc phục race taxonomy và ràng buộc dữ liệu.
- Phác thảo: giữ nguyên ranh giới đặt trước/lấy hộ độc lập; khóa category/type theo cùng thứ tự trong transaction đăng ký và quản trị để kiểm tra tham chiếu không đua với đăng ký; migration bổ sung kiểm soát published profile cùng dịch vụ và mã module, có preflight trước áp dụng. Sơ đồ bổ sung khái niệm vào mô hình hiện có, bảo toàn lớp/layout cũ.
- Tác động/rủi ro: khóa có thể tăng thời gian chờ khi đổi taxonomy, cần test cạnh tranh; FK mới có thể gặp dữ liệu cũ không hợp lệ nên không tự sửa dữ liệu hoặc chạy trên DB hiện tại. Không đổi hợp đồng ride hoặc bắt buộc GPS khách hàng.
- Kiểm chứng: unit/integration phù hợp, HTTP/Postgres cách ly, kiểm tra ID/ref MDJ và browser bản đồ khi nguồn Goong khả dụng. Không tuyên bố GPS vật lý từ tọa độ mô phỏng.
- Tiến độ: kiểm tra lại runtime và phân công review tương thích/API/sơ đồ.

- Task158 cập nhật: Goong thật và tạo nhu cầu lấy hộ qua UI đạt, ảnh ở docs/reviews/connection-followup-158; tương thích24/24, API198/198/build, SQL3kiểm tra đạt. FK mới chỉ ápDBcáchly; MDJ IDs/refs/baseline kiểm tra đạt. Chưa chốt: concurrency taxonomy nhiều transaction và rà đầy đủ đường cập nhật; GPS vật lý/StarUMLrender chưa nghiệm thu.

- Task158 cập nhật cuối2026-10-30: source hardening và concurrency thật10/10 đạt; API202/Web142 tests, build3app, tương thích24/APIinvariants14/SQLinvariants25 và schema-rehearsal6 đạt. Preflight DBhiện tại chỉ đọc không dữ liệu sai. Gói chuyển đổi docs/architecture/connection-rollout-158.md đã chuẩn bị. Chưa rollout: auto-review từ chối full-data backup/clone vì quyền giữDB không bao gồm sao chép dữ liệu nhạy cảm; chưa tạo archive/key/clone từ lệnh bị từ chối, không bypass. Cần user duyệt fullbackup+restore cáchly và sau nghiệmthu mới applyDBhiện tại; Task158 còn Đang làm tại gate này, mobile dừng.


## Task159 — Bộ tài khoản nghiệm thu và điều khiển mô phỏng mới

- Nhận/cập nhật2026-10-30; Hoàn thành phạm vi chuẩn bị và nghiệm thu cách ly; ARCHITECTURAL. User yêu cầu chuẩn bị10tài khoản từ bảng đính kèm, giữ đúng tọa độ/thứ tự tuyến, reset tài khoản cũ sau khi xác định tác động, làm lại control mô phỏng dễ dùng.
- Hai email sai cấu trúc đang chờ xác nhận; mật khẩu chỉ đọc trong bộ nhớ/file private, không đưa vào repo/report/UIcontrol. Chưa xóa hoặc tạo account trênDBhiện tại.
- Đối chiếu sản phẩm: xe buýt vẫn là Di chuyển; tuyến là cấu hình hồ sơ dùng chung. Giới hạn8điểm không đáp ứng22điểm của Xe buýt14: mở rộng2–64và metadata điểm dừng tự khai báo, không giả định waypoint là trạm thật. Không thêm danh mục hoặc trạm đã xác minh.
- Phác thảo: optional route.stops theo waypointIndex/label/dwellSeconds; routegeometry vẫn dựng từDirections. Đường di động xích lô là scenario mô phỏng riêng, không lưu thành tuyến phục vụ. Bộ control loopback riêng, configprivate, UI không credentials, chọnxe/Chạy/Tạm dừng/Dừng/tốcđộ/map/trạng thái. CSRF+Origin, không autoaccept/confirm/ready, không chỉnhactivity/capacity.
- Tác động: schema JSONv2 additive, legacy profile vẫn đọc; thêm stopmetadata cần validator/editor/preview thống nhất. Nhiều chặng tăngDirectionsrequest nên không tự chạy mọixe/lặprequest khi quota lỗi.
- Kiểm chứng dự kiến: validator/route/engine/server tests, buildAPI/Web/Admin, browserdesktop/tablet/mobile, seed và phát vị trí thật trênisolated. ResetDBhiện tại cần scope/backup cụ thể và phép migration158 vẫn chưa được duyệt.

- Task159 cập nhật: đã khởi tạo10 tài khoản theo bảng trên môi trường159 mới cách ly (API3157/PG55459/Redis56359), email sửa đúng xác nhận, seed chạy lại không trùng. Một bootstrap admin kỹ thuật riêng; chưa tạo8dịch vụ trong pha accounts-only. Route2–64/optionalstops và DEV vị trí khách đúng tọa độ đã triển khai. API214/Web148tests, build3app, engine/server16+seed5tests đạt; preview5191 desktop/tablet/mobile không tràn, chọnbus đủ22điểm. Report docs/reviews/test-workspace-159/README.md. Chờ xác nhận mới nạp2keyGoong: auto-review từ chối đọc.env dù có dẫn phép cũ; không bypass. DBhiện tại chỉ đọc counts/FK, chưa backup/reset/rollout158; SQLreset mới review+ROLLBACK. Cấu hình riêng159 lưu owner-only ngoàiGit tại ~/.local/share/loca-test-workspaces/task159, không còn phụ thuộc/tmp.

- Task159 hoàn thành phạm vi chuẩn bị + nghiệm thu cách ly2026-10-30: user cấp lại quyền2keyGoong, đã tạo/duyệt đủ8dịch vụ và10account theo bảng, đúng8/7/22điểm/3tọađộ cửa hàng. Control thật5190 và Web5182/API3157 chạy;18 kiểm tra control/API/Postgres đạt, quan sát Goong/marker/tiến độ thật ở3widths. Lỗi source/layer bản đồ lúc tải đầu đã sửa và quan sát lại. Xe khác đang được điều khiển không bị dừng; testactor02 đã dừng. Report159 có receipts/ảnh. Không reset/rolloutDBhiện tại, không coi Goongapproval là phép backup/xóa; Task158 còn gate riêng.


## Task160 — Tuyến trên bản đồ chính và tương tác marker

- Nhận2026-10-30; STANDARD; Đang làm. User duyệt4điều chỉnh Web: toggle tuyến phục vụ trên map chính thay mini-map detail; chọn dịch vụ ẩn các dịch vụ khác/nổi cao nhất; bấm ngoài/đóng đóng popover; marker xuất hiện lần lượt và icon riêng theo loại cùng màu danh mục.
- Không đổi nghiệp vụ/API/DB. Giữ lớp tuyến phục vụ độc lập với dẫn đường/booking, chỉ dùng geometry đã duyệt; đóng/chuyển dịch vụ tắt tuyến. Tôn trọng reduced-motion; realtimeposition không kích hoạt lại hiệu ứng.
- Phạm vi source: GoongMap/HomePage/ServiceDetail/ConnectionFacts và helpericon/geometry, giữ dirty trước đó. Kiểm tra Webtests/build và browser với dữ liệu159 cách ly.

- Task160 source4điều chỉnh đã triển khai: toggle route mainmap,focushide/z80,popupfade,stagger/reducedmotion,subtypeicons. Web157tests/build đạt; browserrouteon/focus1visible7hidden/icon6glyph vàdelayinitialđãxem, ảnh reportmap-interactions-160. BrowserbịdisabledWorksettings trước nghiệmthuclose/outside/filterreplay/responsivecuối nên taskcònĐanglàm phần kiểmchứng này; không DB/APIchanges.
