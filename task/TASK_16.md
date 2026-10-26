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
