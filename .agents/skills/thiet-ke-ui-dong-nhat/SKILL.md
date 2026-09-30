---
name: thiet-ke-ui-dong-nhat
description: >
  Quy chuẩn bắt buộc khi thiết kế hoặc xây dựng bất kỳ giao diện (UI) nào của dự án — màn hình mobile
  (Flutter) lẫn giao diện web (Vue). Phải dùng skill này bất cứ khi nào agent tạo mới một màn hình,
  component, thẻ (card), nút bấm, form, hoặc chỉnh sửa bố cục/màu sắc/kiểu dáng hiển thị, kể cả khi người
  dùng chỉ yêu cầu "làm giao diện", "thêm màn hình", "sửa layout" mà không nhắc trực tiếp đến design
  system. Mục tiêu: đảm bảo mọi UI trong dự án đồng nhất, tái sử dụng được, không tùy tiện tự chế màu sắc,
  bo góc, đổ bóng, icon hay kích thước riêng lẻ.
---

# Skill: Thiết kế UI đồng nhất

Skill này quy định cách agent phải thiết kế và xây dựng giao diện để toàn bộ dự án có một ngôn ngữ thiết
kế thống nhất, thay vì mỗi màn hình một kiểu tùy hứng.

---

## 1. Luôn tái sử dụng trước khi tạo mới

- Trước khi dựng một UI mới (component, card, form, danh sách, nút...), agent phải kiểm tra xem trong dự
  án đã có component/pattern tương đương chưa (tìm trong thư mục component dùng chung, vd:
  `lib/widgets/` với Flutter, `src/ui/components/` với Vue).
- Nếu đã có component tương đương: tái sử dụng hoặc mở rộng (thêm biến thể/props) thay vì viết lại từ đầu.
- Chỉ tạo component hoàn toàn mới khi không có pattern nào phù hợp có thể tái sử dụng hoặc mở rộng hợp lý.
- Khi tạo component dùng chung mới, đặt đúng vào thư mục component dùng chung (không đặt lẫn trong code
  của một màn hình cụ thể) để các phần khác của dự án có thể tái sử dụng sau này.

---

## 2. Design tokens — định nghĩa một lần, dùng khắp nơi

Mọi giá trị về màu sắc, bo góc, đổ bóng, khoảng cách, typography **không được viết tay (hard-code) rải
rác** trong từng file UI. Tất cả phải được định nghĩa tập trung tại một nơi duy nhất cho từng nền tảng:

- Flutter: một file theme trung tâm (vd: `lib/theme/app_theme.dart`) chứa `ColorScheme`, `TextTheme`,
  `BorderRadius`, `BoxShadow` dùng chung.
- Vue: một file cấu hình theme trung tâm (vd: Tailwind config, hoặc `src/styles/theme.ts` / một
  composable dùng chung như `useDesignTokens.ts`) chứa cùng các nhóm token tương ứng.
- Tài liệu hóa các token này tại `docs/DESIGN_SYSTEM.md` để mọi UI mới tra cứu và tuân theo, cập nhật file
  này ngay khi thêm/sửa token (không dồn lại cập nhật sau).

Cấu trúc tối thiểu của `docs/DESIGN_SYSTEM.md`:

```markdown
## Màu sắc
| Tên token       | Giá trị      | Dùng cho                          |
| --------------- | ------------ | ---------------------------------- |
| color.primary   | #2E7D32      | Hành động chính, nút chính         |
| color.surface   | #FFFFFF      | Nền thẻ/khối                       |
| color.background| #F5F6F8      | Nền màn hình                       |
| color.text      | #1C1C1E      | Chữ chính                          |
| color.text-muted| #6B7280      | Chữ phụ                            |
| color.danger    | #C62828      | Cảnh báo, lỗi                      |

## Bo góc (radius)
| Tên token    | Giá trị | Dùng cho                    |
| ------------ | ------- | ---------------------------- |
| radius.sm    | 6px     | Nút, input                   |
| radius.md    | 10px    | Thẻ, khối nội dung            |
| radius.lg    | 14px    | Modal, bottom sheet           |

## Đổ bóng (elevation)
| Tên token    | Giá trị                                      | Dùng cho        |
| ------------ | --------------------------------------------- | --------------- |
| shadow.sm    | 0 1px 2px rgba(0,0,0,0.06)                    | Thẻ trên nền     |
| shadow.md    | 0 2px 6px rgba(0,0,0,0.08)                    | Thẻ nổi bật hơn  |

## Khoảng cách (spacing)
Theo thang bội số cố định: 4, 8, 12, 16, 24, 32 (px). Không dùng giá trị lẻ ngoài thang này.

## Typography
| Tên token     | Kích thước | Dùng cho          |
| ------------- | ---------- | ------------------ |
| text.title    | 20-22px    | Tiêu đề màn hình    |
| text.heading  | 16-18px    | Tiêu đề mục         |
| text.body     | 14px       | Nội dung chính      |
| text.caption  | 12px       | Chú thích, nhãn phụ |
```

(Giá trị màu/kích thước ở trên chỉ là ví dụ minh họa — khi áp dụng cho dự án cụ thể, chốt bảng token thật
với người dùng rồi ghi cố định vào `docs/DESIGN_SYSTEM.md`, không tự đổi tùy hứng sau đó.)

Quy tắc bắt buộc: agent không được chọn một màu, một bán kính bo góc hay một độ đổ bóng "cho hợp mắt" ngoài
bảng token đã định nghĩa. Nếu thấy cần một biến thể mới, phải thêm token mới vào `docs/DESIGN_SYSTEM.md`
trước, rồi mới dùng — không thêm giá trị rời rạc thẳng vào code UI.

---

## 3. Icon — không dùng emoji hệ thống

- Không dùng emoji Unicode mặc định của hệ điều hành (vd: ✅ ⭐ 🔥 📍) làm icon trong giao diện sản phẩm.
- Dùng icon từ thư viện icon ngoài, đồng nhất giữa các màn hình:
  - Flutter: một bộ icon cố định cho toàn dự án (vd: `phosphor_flutter`, `lucide_icons`, hoặc icon set do
    dự án tự chọn) — chỉ dùng một bộ duy nhất, không trộn nhiều bộ icon có phong cách khác nhau.
  - Vue/Web: tương tự, một thư viện icon cố định (vd: `lucide-vue-next`, `@heroicons/vue`) dùng xuyên suốt.
- Khi cần một icon không có trong bộ đã chọn, tìm icon gần nghĩa nhất trong cùng bộ trước khi cân nhắc icon
  custom (SVG riêng) — icon custom phải cùng phong cách nét (stroke width, độ bo) với bộ icon đang dùng.

---

## 4. Thẻ, khối, khung chứa (card / block / container)

- Bo góc nhỏ và nhẹ nhàng theo token `radius.sm`/`radius.md` — không bo tròn lớn kiểu "viên thuốc" cho
  card/khối nội dung, tránh cảm giác yếu ớt, thiếu chắc chắn.
- Ưu tiên đổ bóng nhẹ (theo token `shadow.sm`/`shadow.md`, blur thấp, độ mờ alpha thấp) để tạo cảm giác nổi
  nhẹ trên nền, thay vì vẽ viền (border) cứng quanh thẻ/khối. Chỉ dùng border khi thật sự cần phân tách rõ
  ràng (vd: trạng thái lỗi, input đang focus) và cũng phải theo token màu đã định nghĩa.

---

## 5. Đồng nhất kích thước và cấu trúc

- Các phần tử cùng vai trò (các card trong một danh sách, các nút trong một nhóm hành động, các item trong
  một grid...) phải có cùng chiều cao, cùng padding, cùng khoảng cách với phần tử xung quanh — không để
  phần tử này cao/thấp/rộng/hẹp hơn phần tử kia một cách không chủ đích.
- Dùng chung một thang khoảng cách (spacing scale) đã định nghĩa ở token, không tự chèn margin/padding số
  lẻ tùy tiện.
- Khi một thành phần gồm nhiều phần tử con (card có ảnh + tiêu đề + mô tả + nút, ví dụ), cấu trúc bố cục
  của thành phần đó phải giữ nguyên xuyên suốt mọi nơi nó xuất hiện — không thay đổi thứ tự, tỉ lệ hay căn
  chỉnh giữa các lần dùng khác nhau.
- Trước khi hoàn tất một UI, agent tự kiểm tra căn chỉnh: các phần tử cùng hàng có thẳng theo trục ngang
  không, các phần tử cùng cột có thẳng theo trục dọc không.

---

## 6. Màu sắc đơn giản, tránh màu mè

- Ưu tiên màu đơn sắc (solid color) hoặc phối màu RGB đơn giản theo bảng token.
- Không dùng gradient nhiều màu, hiệu ứng bóng bảy/kim loại, hoặc phối màu sặc sỡ quá mức cho các thành
  phần giao diện thông thường (nút, thẻ, nền).
- Nếu thật sự cần một điểm nhấn (ví dụ banner quảng bá), gradient/hiệu ứng đặc biệt phải được định nghĩa
  thành token riêng và giới hạn phạm vi dùng rõ ràng, không lan ra các thành phần UI thông thường khác.

---

## 7. Quy trình tóm tắt khi agent dựng một UI mới

1. Kiểm tra component/pattern có sẵn — tái sử dụng nếu có thể (mục 1).
2. Tra `docs/DESIGN_SYSTEM.md` để lấy đúng token màu, bo góc, đổ bóng, spacing, typography, icon set cần dùng.
3. Nếu thiếu token cần thiết, bổ sung vào `docs/DESIGN_SYSTEM.md` trước, thống nhất với người dùng nếu là
   quyết định mới, rồi mới dùng trong code.
4. Dựng UI bằng đúng token đã có — không hard-code giá trị rời rạc.
5. Kiểm tra lại: bo góc nhẹ, ưu tiên đổ bóng thay border, kích thước/căn chỉnh đồng nhất với các phần tử
   cùng vai trò, không dùng emoji hệ thống, màu sắc không lòe loẹt/gradient tùy tiện.
6. Nếu dự án đang áp dụng skill nhật ký công việc, ghi nhận thay đổi token/thành phần dùng chung vào task
   log tương ứng để người/agent sau biết đã có gì thay đổi trong design system.
