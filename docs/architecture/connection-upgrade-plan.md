# Nâng cấp kiến trúc kết nối LOCA

Ngày quyết định: 2026-10-29 (Asia/Ho_Chi_Minh). Task157. Trạng thái: hoàn thành source và nghiệm thu cách ly2026-10-30; chưa rollout DB hiện tại.

## Ranh giới được duyệt

LOCA rút ngắn khám phá, gửi nhu cầu, phản hồi và kết nối; không quản lý thương mại điện tử, tồn kho, thanh toán, đối soát hoặc bảo đảm giao nhận. Menu và giá là tham khảo. Các bên tự thỏa thuận; không khuyến khích trả trước, không xác minh chuyển khoản ngoài nền tảng. Không xây quy trình ba bên quán–khách–shipper; khách tự thuê lấy hộ bằng phiên riêng. Mobile tiếp tục tạm dừng.

Khác baseline: ride-hailing chỉ hoàn tất kết nối gặp nhau; đặt trước kết thúc chờ khi quán báo chuẩn bị xong, không suy đã nhận/đã trả tiền; lấy hộ có điểm lấy/giao và kết thúc theo kết quả riêng. Báo cáo là ngoại lệ, không giám sát mọi giai đoạn, không tự phạt từ cáo buộc/GPS/mất mạng. Cần giải trình và kháng cáo.

## Thiết kế tác động trước sửa

- Taxonomy category→type giữ UUID/slug và hồ sơ cũ. Mẫu hồ sơ dùng chung theo profile kind có version, có nhóm trường điều kiện; không dùng tên hiển thị làm quyền/module.
- Catalog API sở hữu taxonomy và module khả dụng. UI giữ presentation/renderer, có fallback; không hard-code danh mục được phép từ catalog tĩnh. Giữ giới hạn module nghiệp vụ chưa triển khai bằng capability riêng, không che dữ liệu taxonomy.
- Mapping type–module là quyền khả dụng, không phải mặc định đăng ký. Không tự cấp quyền cho type mới. Loại/category/module ngừng hoạt động không cho tạo yêu cầu mới; lịch sử giữ nguyên.
- Type đã được dùng không được chuyển category/đổi slug âm thầm. Published profile cần thuộc đúng service và APPROVED; bảo vệ SQL/transaction phù hợp trước rollout schema.
- Đặt trước: người đăng nhập gửi snapshot mong muốn (món tham khảo/số lượng mong muốn/giờ nhận/ghi chú), quán nhận/từ chối, quán báo READY. Không GPS khách, không tồn kho, không bắt xác nhận nhận hàng. READY chỉ là lời xác nhận chuẩn bị, không bằng chứng giao/tiền.
- Lấy hộ: request riêng, khách chọn provider, điều kiện lấy/giao/ứng tiền do hai bên chốt; chỉ một assignment hiện hành. Không tự tạo khi đặt trước READY. Không sửa nghĩa COMPLETED ride-hailing.
- Báo cáo: liên kết phiên, chứng cứ người dùng chủ động cung cấp và event log; bị cáo buộc được giải trình, quyết định quản trị có lý do và quyền kháng cáo. Không kết luận vi phạm tự động. Không bật GPS dự phòng tranh chấp.
- Nền dùng chung: actor/participant ACL, immutable snapshot/event, optimistic concurrency/idempotency, notification; state machine riêng theo nghiệp vụ. Không xây engine workflow tổng quát, không tách microservice.

## Kế hoạch và tiêu chí nghiệm thu

| Bước | Phạm vi | Tiêu chí |
|---|---|---|
| P1 | Quy hoạch, đồng bộ yêu cầu và task | Quyết định, tác động, tương thích, điểm dừng rõ |
| P2 | Catalog/schema/quyền và bảo vệ thay đổi taxonomy | Regression v1/v2, category inactive, taxonomy mới, quyền không tự bật; API/Web/Admin build |
| P3 | Đặt trước nhẹ | ACL khách/quán, nhận/từ chối/READY, history snapshot, reconnect/idempotency; không GPS/tiền/tồn kho |
| P4 | Lấy–giao hộ riêng | Hai điểm, đồng thuận điều kiện, assign race, hủy trước/sau lấy và reconnect; không đổi ride lifecycle |
| P5 | Báo cáo/giải trình/kháng cáo | Quyền truy cập, audit decision, không tự chế tài; hạn chế đúng phạm vi khi có quyết định |
| P6 | UI, tích hợp, nghiệm thu và bàn giao | Các vai trò, desktop/mobile Web/light-dark, API thật trong môi trường được phép; ghi rõ phần chưa rollout |

P3–P5 có thể chuẩn bị code/schema/test trước; không chạy migration khi chưa được phép. Các bảng/columns mới không được tự tạo lúc startup. Tính năng chưa có schema phải trả lỗi khả dụng rõ ràng, không fallback in-memory hoặc báo thành công giả.

## Kiểm chứng và khôi phục

Bảo toàn diff Task151–156, không reset/clean/commit. Không sửa .env, dependency, lockfile, dữ liệu người dùng hoặc quyền module hiện có. Git diff là kiểm soát source. Migration additive được review riêng; chỉ sau phép rõ ràng mới preflight/backup phù hợp/apply và nghiệm thu DB. Hồ sơ v1/v2 tiếp tục đọc. Trước runtime rollout, kiểm tra API/Web/Admin và luồng ride hiện có; trước bật UI chức năng mới phải có persistence/ACL hoàn chỉnh. Nếu chưa được phép migration, bàn giao source đã kiểm tra cùng phạm vi chưa hoạt động, không tuyên bố nghiệm thu runtime.

## Tiến độ

- P1: đã lập phác thảo; đối chiếu và cập nhật đặc tả đang làm.
- P2–P6: chưa nghiệm thu.

## Kết quả source và giới hạn nghiệm thu

- P1 đã cập nhật quyết định sản phẩm và khái niệm, bảo toàn các phần lịch sử.
- P2 đã thống nhất presentation catalog Web/Admin, API-first registration/fallback generic và metadata profileKind/version, chặn đổi mã/phân loại đã dùng ở application layer; không tự cấp module. Chưa có mapping schema quản trị bằng DB hoặc ràng buộc taxonomy chống mọi race; published-profile/module FK cũ cần đợt hardening schema riêng sau rà dữ liệu.
- P3–P5 đã có API/domain/persistence, migration additive được chuẩn bị; đặt trước/READY, lấy hộ direct/public/offer/rút/chọn, trao đổi riêng, chia sẻ vị trí provider tùy chọn, báo cáo/giải trình/quyết định/kháng cáo. Báo cáo hiện chỉ dành phiên mới, không nhận ID ride legacy. Không tự chế tài.
- P6 đã có Web workspace, menu tham khảo, chọn điểm map, owner opt-in, thông báo trong ứng dụng bằng polling, Admin review và Vue/domain contract tests. UI fixtures cách ly dùng component thật, không thay nghiệm thu DB/API/Goong/GPS thật.
- Không có push nền ngoài ứng dụng, gateway realtime mới, auto-expiry hoặc xử lý tiền. Danh sách API có giới hạn, chưa phân trang/radar chi tiết. Không tuyên bố tải production hoặc toàn sản phẩm hoàn tất.
- Điểm dừng rollout: migration chưa được phép/chưa áp dụng; khi thiếu schema API trả unavailable503, UI không mở nghiệp vụ. Script nghiệm thu cách ly đã chuẩn bị, chưa chạy HTTP thật.

Hợp đồng kỹ thuật: [local-connections-api](local-connections-api.md). Bằng chứng/ảnh và phần còn lại: [review Task157](../reviews/connection-upgrade-157/README.md).


## Kết quả nghiệm thu cách ly2026-10-30

Đã nhận phép và apply vào database Task157 riêng, giữ nguyên database hiện tại. P1–P5 source cùng UI P6 đã qua198API/142Webtests và build3app; HTTP21 + SQL25 + API độc lập14 đạt. UI thật đặt trước hai bánh/READY/thông báo/trao đổi, báo cáo–giải trình–kháng cáo và shipper offer→chọn→lấy→giao→xác nhận đã kiểm tra. Phần tạo lấy hộ bằng map/Goong và GPS vật lý chưa kiểm chứng vì không dùng credentials thực. Đây là kết quả phạm vi nghiệm thu cách ly, không phải xác nhận toàn sản phẩm hoặc production. Xem report để phân biệt bằng chứng fixture và live.
