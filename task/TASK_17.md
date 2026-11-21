# TASK_17 — Công việc161–170

## Task161 — Áp dụng Impeccable cho giao diện

- Nhận2026-10-30; STANDARD; Đang làm phần nghiệmthu thịgiác. User yêu cầu repo pbakaus/impeccable.
- Cài projectskill bằng skill-installer chuẩn vào.agents/skills/impeccable, không npmdependency/lockfile/DB. Đã đọcskill/referencepolish/craft-floor và context LOCA hiện có; skilllaunchercontext không hoàn tấtdownloadengine, đãdừngvàfallbackđọccontexttrựctiếp đúnghướngdẫn.
- Polish hẹp cho detailmap: switchaccessibility/track/thumb/hoverfocus, paneloverscroll/scrollbar, khoảngcáchbớtápđảo, thốngnhấttokenzselected80. Không redesignidentityhoặcthaynghiệpvụ.
- Report docs/reviews/impeccable-161/README.md. BrowserbịdisabledWorksettings nên chưanghiệmthudesktop/mobilethemed; tiếp tụcTask160/161khibrowserkhảdụng.

## Task162 — Chuyển đổi DB chính và test đặt trước hai site

- Nhận/cập nhật2026-10-30; STANDARD; Hoàn thành phạm vi rollout schema và bài test đặt trước local chính. User duyệt rõ backup/restore, apply migration và chạy hai site sau khi được báo blocker.
- Backup mã hóa/key riêng ngoài repo, restore full-data container không mạng;32bảng cũ khớp fingerprint trước/sau diễn tập và apply. Hai migration29/30 đã áp `loca_db`; schema signature/quyền đúng, role API thực tế trùng role migration. Không reset hoặc thay tài khoản cũ.
- APIbuild đạt; API3000, khách5173/cửa hàng5174 chạy. Tạo một khách QA162 auth chuẩn vì credential khách121 không còn hợp lệ; owner hiện có bật order_food bằng UI trong grant sẵn có.
- UI hai phía thật: tạo2bánh30phút→PENDING→ACCEPTED→trao đổi riêng→READY, thông báo yêu cầu/chấp nhận và tải lại bền. Stale version bị chặn rồi refresh/retry đạt. SQL READY/v5/5events/0positions. Không thu tiền, nhận hàng vật lý hoặc chia sẻ GPS.
- Source script mới tools/acceptance/main-rollout-162.mjs; report/receipt/ảnh docs/reviews/main-preorder-162. Hai tab giữ mở. Chưa test shipping/ride toàn bộ trên DB chính; mobile dừng, không remote production deploy.

## Task163 — Đặt trước trực tiếp trên bản đồ chính

- Nhận/cập nhật2026-10-30; STANDARD; Hoàn thành phạm vi đặt trước trên bản đồ chính. User yêu cầu nghiệm thu giao diện chính như đặt xe, không trang kết nối riêng.
- Đối chiếu Functional Specifications “Kết nối đặt trước”: giữ nghiệp vụ menu tham khảo/thỏa thuận/READY/khôngGPS. Thay đổi điểm vào và UI, không đổi yêu cầu sản phẩm hoặc schema.
- Phác thảo: nút Đặt trước trong chi tiết cửa hàng mở panel bản đồ; danh sách và tiếp nhận cho quán, thông báo mở phiên ngay trên Home; API/schema chính đã rollout162, không fixture/harness/copyQA.
- Bảo toàn ride và chế độ độc quyền khi đang nối chuyến. Component MapPreorderPanel riêng, không nhúng trang nghiệm thu vào map. UI thật5173/5174: chọn marker/menu→2cơm→accept→traođổi2phía→READY; tựđồngbộ/thôngbáoHome/tảilạigiữphiên. Nhánh1Búncá→hủycólýdo→quánthấyCANCELLED cũngđạt. SQLREADYv5/5events/0positions.390pxkhôngtràn, panelđặtxevẫnmởđược. Build/typecheck và157Webtests đạt; report/ảnh docs/reviews/map-preorder-163. Chưa shipping/tấtcảoffline/GPSthật; khôngDBchanges.

## Task164 — Tổ chức lại chi tiết dịch vụ và đặt món

- Nhận/cập nhật2026-10-30; STANDARD; Hoàn thành phạm vi UI và nghiệm thu hai phía. User duyệt thay đổi UI: tab dịch vụ toàn danh mục, preview3món/menu riêng/CTA tại thực đơn; chọn số lượng trực tiếp, bước kiểm tra riêng, bỏ nội dung tự nhập và chat; quán danh sách active/history, chi tiết món/ảnh, từ chối rõ/nhập lý do.
- Đối chiếu FS đặt trước: giữ PENDING/ACCEPTED/READY và không stock/payment/GPS; READY vào lịch sử vì đã kết thúc chờ. Chat chỉ tạm ẩn khỏi luồng chính, không xóa dữ liệu chat cũ. Không migration hay thay tài khoản.
- Dùng MenuDishList dùng chung, menu-display normalize/ảnh an toàn; giữ cơ chế idempotency/epoch/version của163. Bản xem yêu cầu dùng snapshot tên/số lượng, ảnh/mô tả bổ sung từ menu công bố hiện hành.

- Task164 kết quả: UIthật preview/menu→cộngtrừ→bướcchốt; quándanhsáchkhôngautoopen, chi tiếtmón/ghi chú, rejectred+lýdo→REJECTEDv2 và nhận→làmxong→READYv3;0positions. PhiênuserACCEPTEDv2giữnguyên. TabDi chuyển/theme tối/390/768/desktop đãxem; build/typecheck/164tests/diffđạt. Report docs/reviews/preorder-ui-164/README.md. KhôngDB/migration/dependencychange; chatẩnkhôngxóalịchsử.

## Task165 — Đồng bộ đúng danh sách dịch vụ và demo tiệm trái cây

- Nhận/cập nhật2026-10-31; STANDARD; Hoàn thành phạm vi đồng bộ và demo. User gửi bảng mới và yêu cầu chỉ giữ đúng8dịch vụ, đúng10tài khoản/mật khẩu; loại dịch vụ thừa và demo khách/tiệm trái cây trên UI chính. Một subagent được user yêu cầu đã soạn đúng8mô tả/menu tự nhiên, không thêm tên dịch vụ hoặc ảnh.
- Kế hoạch: đối chiếu/backup→xác thực10account→tạo hoặc chỉnh8profile quaAPI/duyệt/đúngtọađộ/tuyến→xóa mềm ngoài allowlist→đăng nhập2site và demo. Không resetdatabase, xóa lịch sử, thêm tài khoản QA hoặc đổi taxonomy.
- Backup mã hóa mới đã kiểm chứng giải mã/pg_restore list, lưu riêng ngoài repo; chưa chạy migration. Đã khởi động API3000 theo runtime hiện có.
- Đã đăng ký/đối chiếu đúng10tài khoản từ bảng mới, bcrypt và auth/login chuẩn xác minh ID/role/mật khẩu; thông tin riêng tại ~/.local/share/loca-acceptance-accounts/task165/progress.json (0600). Hai email typo dùng sửa đã được user duyệt trước. Không in/lưu mật khẩu trong repo.
- Chưa tạo dịch vụ đầu tiên: API400 vì bắt buộc phone hoặc website; bảng không cung cấp liên hệ. Auto-review từ chối tự gán example.com công khai cho8dịch vụ do chưa có phép rõ, không bypass; đã hỏi user cung cấp liên hệ thật hoặc duyệt cụ thể website mẫu. Chưa ghi website mẫu hoặc xóa mềm dịch vụ cũ. Script chỉ cho tiếp tục với contact-file hoặc cờdemo liên hệ sau user duyệt.
- Files: tools/acceptance/reconcile-services-165.mjs; docs/reviews/service-reconcile-165/service-copy.json từ subagent. Còn gate thông tin liên hệ, hoàn tất8dịch vụ/kiểm traallowlist và demo tiệm trái cây.

- Task165 kết quả: user đã duyệt rõ điện thoại tự đặt/website mẫu; dùng8sốđầu000/2example.com. Đãpublishđúng8dịchvụ đúngtên/chủ/tọađộ,3tuyến8/7/22;4dịchvụthừaxóamềmquaAdminAPI.10accountbảngloginđúng, privatecredential0600ngoàiGit. DemoUIchínhkhách/tiệmtráicây chọn2ổivà1thậpcẩm→nhận→READYv3/3events/0positions; tiệmlịchsử1. Report/receipt/ảnh docs/reviews/service-reconcile-165. Khôngmigration/resetlịchsử/dependency; haiWeb5173/5174/API3000chạy. Gatecontactđãgiảiquyết, khônghỏilạikhi tiếp tục.


## Task166 — Thiết kế sản phẩm Du lịch và hình UML

- Nhận/cập nhật 2026-10-31; ARCHITECTURAL; Hoàn thành phạm vi thiết kế tài liệu và xuất hình.
- User duyệt cập nhật thiết kế và yêu cầu hai hình đầy đủ: lớp du lịch nối bảng cũ liên quan, use case theo tác nhân. Phác thảo trước sửa: du lịch độc lập SERVICE, USER là liên kết cũ; chỉ ADMIN thêm/sửa/nhập/công khai, USER báo cáo điểm hiện có; Du lịch là mặc định.
- Bảo toàn dirty files sẵn có; bổ sung SRS, từ điển, Functional Specifications, README và model TOURISM trong MDJ; không sửa lớp/quan hệ cũ. Đặc tả UC-DL01–12, đầy đủ thuộc tính, kiểu cấu trúc, trạng thái, bội số và quy tắc nhập/cập nhật.
- Tạo docs/product/TOURISM_DESIGN.md, diagrams/tourism-classes.png và tourism-use-cases.png; nguồn PlantUML/schema đi kèm. docs/architecture/tourism-data-design.md ghi hợp đồng GeoJSON và phân tích tác động.
- Kiểm tra: ID/ref MDJ, bảo toàn các ID cũ, đồng bộ thuộc tính schema/MDJ/từ điển, link tài liệu và git diff check; quan sát PNG. Không full build vì chỉ tài liệu. Chưa mở trực tiếp StarUML; không xác nhận runtime/schema DB. Không migration, dependency, env, commit/push/deploy.


## Task167 — Đồng bộ thiết kế Du lịch theo profile 1–1

- Nhận/cập nhật 2026-10-31; ARCHITECTURAL; Hoàn thành bước 1 theo yêu cầu làm từng bước.
- User duyệt sơ đồ tourism-classes-profile: sáu bảng Du lịch, profile bắt buộc 1–1, sửa trực tiếp; bỏ revision/source/import batch/item và UC xem lịch sử. Phác thảo tác động trước sửa; chỉ đồng bộ product/developer/UML, không chuyển sang runtime.
- Sửa phần Du lịch trong SRS, Class Dictionary, Functional Specifications, README, TOURISM_DESIGN và tourism-data-design. TOURISM trong MDJ khớp schema profile; tách association created_by/updated_by thành hai vai trò FK. UC-DL01–11 và ảnh/source use case được đồng bộ. Các hình đề xuất cũ giữ nguyên và được đánh dấu không dùng triển khai tại README.
- Kiểm tra: so sánh snapshot trước thao tác xác nhận mọi model ngoài TOURISM nguyên vẹn; ID duy nhất, tham chiếu MDJ hợp lệ, 6 bảng và toàn bộ trường khớp sơ đồ được duyệt; liên kết/anchor, UC và git diff check. PNG UC đã xem lại; chưa mở trực tiếp StarUML. Không build ứng dụng vì chỉ tài liệu, không migration/API/UI/DB/env/dependency/commit.
- Bước tiếp theo: thiết kế và triển khai schema/API quản trị trong phạm vi bước 2; không tự apply migration từ phép đồng bộ tài liệu.


## Task168 — Schema và API quản trị Du lịch

- Nhận/cập nhật 2026-10-31; ARCHITECTURAL; Hoàn thành phần source và test tự động, chưa hoàn thành nghiệm thu PostgreSQL/runtime thật.
- Tiếp bước 2 theo user, phác thảo từ Task167: 6 bảng, profile1–1, ADMIN ghi trực tiếp; không revision/source/import history. Không triển khai UI/nhập file/báo cáo ở bước này, không tự apply migration.
- Thêm migration 20261031_tourism.sql, module/controller/service/validation/spec trong apps/api/src/tourism; app.module.ts chỉ thêm TourismModule và giữ ConnectionsModule có sẵn. API quản trị tạo/sửa/profile/media/category, list/filter/detail, publish/hide, kiểm tra ADMIN ACTIVE, timestamp cạnh tranh, transaction và safe DB errors.
- Database constraints được chuẩn bị gồm FK/unique, 1–1 deferred, điều kiện PUBLISHED, GeoJSON/PostGIS và báo cáo. SQL chưa chạy, không coi unit test là bằng chứng DB.
- Kiểm tra: build API đạt; 26 test Du lịch; toàn bộ API240/16files đạt sau chạy ngoài sandbox được cấp quyền do sandbox chặn HTTP socket EPERM. Review diff/check và documentation links đạt. Không sửa dependency/lockfile/env/DB, không commit/push/deploy. Không nghiệm thu HTTP/JWT/SQL thật; API du lịch trả503 khi chưa schema.
- Bàn giao tại docs/architecture/tourism-admin-api.md. Bước tiếp: nghiệm thu migration/API bằng PostgreSQL/PostGIS cách ly được phép; chưa apply vào DB hiện tại. API công khai FeatureCollection/Feature, UI và import/report workflow chưa triển khai.


## Task169 — Rà toàn bộ HTTP routes và bỏ prefix phiên bản

- Nhận/cập nhật2026-10-31; STANDARD; Hoàn thành source và kiểm tra tĩnh/build/test. User yêu cầu API REST không phiên bản, bỏ api/v1 và rà tất cả routes.
- Đổi controller Du lịch thành admin/tourism, AdminController thành admin. Đồng bộ admin client prefix cố định /admin để cấu hình cũ không kéo URL về v1; bỏ biến prefix trong .env.example (không đọc/sửa .env thật). Giữ host API cấu hình theo môi trường.
- Cập nhật các script gọi admin API: account-seed159, connections-web, dev-accounts-smoke, reconcile165 và taxonomy-concurrency. Không chạy các script tạo/xóa/đổi dữ liệu này.
- Đồng bộ tài liệu route đang dùng trong backend-api/functional-specifications và tourism-admin-api. Giữ các hàng lịch sử ngày cũ. Tạo docs/architecture/rest-routes.md từ decorator controller:102route, không trùng method/path, không version prefix. Không đổi nghiệp vụ booking/moderation hoặc thiết kế lại action endpoints.
- Kiểm tra: scan source API/admin/web/mobile/tools không còn api/v1/VITE_API_ADMIN_PREFIX; API/adminbuild và API240tests đạt; node --check5script và gitdiffcheck đạt. Chưa nghiệm thu đăng nhập/admin UI runtime hoặc toàn bộ endpoint với DB thật. Không DB/migration/env thật/dependency/lockfile/commit/push/deploy.

## Task170 — Du lịch vận hành trên bản đồ chính

- Nhận/cập nhật2026-10-31; ARCHITECTURAL; Đang làm. User yêu cầu kết quả chạy trên hệ thống bản đồ thật, không demo/test interface.
- Phác thảo: root Du lịch dùng GoongMap hiện có và API GeoJSON; Dịch vụ chuyển /services, giữ luồng kết nối. ADMIN có trang /tourism trong admin chính; nhập CSV/XLSX/JSON/GeoJSON có xem trước và báo cáo có phân quyền. Không thêm bảng ngoài6bảng đã duyệt.
- Source: public places/categories/FeatureCollection, báo cáo user/admin, import preview/apply transaction; TourismPage web/admin và location picker. Ba app build đã đạt lượt đầu,31testDu lịch đạt; bản đồ Goong thật đã quan sát trong browser. Chưa nghiệm thu toàn trình vì schema chưa áp.
- Runtime chính đã mở lại API3000/session88062, Web5173/session30073, Admin5174/session44501. Không đổi .env/credential. Read-only DB xác nhận loca_db chưa có tourism_places.
- Đã gửi câu hỏi quyền apply migration20261031_tourism vào loca_db và nạp điểm thực tế; đang chờ, không coi mong muốn chung là phép tự migration (AGENTS). Tiếp tục phần source/tests/QA không phụ thuộc DB trong lúc chờ.
