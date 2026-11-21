# Impeccable áp dụng cho LOCA

User yêu cầu áp dụng https://github.com/pbakaus/impeccable vào giao diện. Skill đã cài cục bộ trong `.agents/skills/impeccable`, version metadata4.8.0. Không thêm npm dependency, không đổi lockfile hoặc DB. Các shortcut skill được khám phá ở lượt tiếp theo.

Phạm vi: polish màn bản đồ/chi tiết hiện hành, mode Operate. Giữ Be Vietnam Pro, palette LOCA, map-first và hành vi Task160. Dựa SRS, tokens/style và ảnh browser Task160 `../map-interactions-160/route-main-map.png`, không dựng PRODUCT/DESIGN mới hoặc suy đoán thiếu context.

Launcher context được thử một lần nhưng download engine không hoàn tất; đã dừng. Áp fallback đúng hướng dẫn skill: đọc project context, reference/polish và craft-floor trực tiếp. Chưa có kết quả detector engine; không coi lint/build là visualaudit.

Polish thực hiện:
- Switch tuyến có mô tả liên kết aria-describedby; hover giữ nền phẳng, focus vào đúng hàng.
- Căn track/thumb switch40×24/18px, không làm lệch khỏi khung khi bật.
- Giảm số khoảng cách từ24bold xuống20semibold để tên dịch vụ và thao tác chính rõ hơn; số dùng tabular.
- Panel scroll không cuốn trang/map phía sau khi chạm biên, scrollbar theo tokens.
- Z-index marker được chọn thống nhất token80 thay giá trị50 cũ và override riêng; giữ cao hơn markerBạn60.

Browser hiện báo Local browser use disabled in Work settings. Chưa nghiệmthu thịgiác các thay đổi này hoặc các thao tác Task160 còn thiếu. Không ghi hoàn thành visualpolish khi chưa xem desktop/mobile sáng/tối.

Webbuild và19testsliênquan đạt; gitdiffcheck sạch. Chưa detector/visualQA mới.
