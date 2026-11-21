# Task160 — Tương tác bản đồ Web

Phạm vi user yêu cầu: tuyến phục vụ trên map chính, focus dịch vụ, xuất hiện lần lượt và icon riêng. Không đổi API/DB hoặc dữ liệu159.

## Thay đổi

- Detail có switch “Hiện tuyến phục vụ trên bản đồ”; mini-map bỏ riêng trong detail, giữ facts số điểm/điểm dừng. Geometry đã công bố được vẽ bằng source/layer riêng trên main map, không gọi Directions hoặc dựng đường thẳng thay. Tắt/chuyển dịch vụ/đóng/chuyển phiên riêng thì clear tuyến; reload style dựng lại layer.
- Chọn dịch vụ ẩn dịch vụ khác cùng hitbox/accessibility, nâng marker được chọn lên z80 (trên marker Bạn z60), popover z81. Bấm ngoài/X/marker đang chọn đều qua clearSelection, phục hồi marker và viewport. Bỏ owner guard ngăn đóng detail. Đóng popup có fade130ms, chọn lại hủy timer; không làm animation trên transform positioning của Goong.
- Marker mới xuất hiện lần lượt45ms, tối đa540msdelay; animation trên inner wrapper, không ảnh hưởng glide. Đổi bộ lọc/từ khóa cũng replay entrance; realtime chỉ cập nhật vị trí không replay. Reduced-motion tắt transition/animation.
- Icon subtype là SVG tĩnh:10 loại phương tiện gồm motorbike/car/cyclo/bus và5 loại đồ ăn; màu vẫn theo category. Ưu tiên vehicleType hồ sơ, fallback slug, unknown dùng icon danh mục. Không nhận SVG do server gửi.

## Kiểm chứng

- Web157 tests đạt, gồm5icon,3geometry và11facts; Webbuild đạt, gitdiffcheck sạch. Không fullAPI vì thay đổi chỉ Web.
- Browser thật với API3157/Web5182 và service159: chọnbus ->1marker visible/7hidden, selectedz80; quan sát6glyph khác nhau trong8dịch vụ, cùng màu xanh cho loại Di chuyển. Initialentrancedelays0–315ms được đọc từDOM. Chi tiết cóswitch, bật thấy route trênmainmap và không cómini-map. [Ảnh](route-main-map.png).
- Browser sau đó báo disabled in Work settings. Chưa kiểm chứng lại thao tác close/outside/toggleoff, filterreplay sau chỉnh cuối hoặc responsive củaswitch. Những phần này có mã/build, không tuyên bố đã nghiệmthu browser. Ảnh là trạng thái đã thấy trước khi quyền bị tắt; không phải bằng chứng cho các thao tác chưa thực hiện.

## File chính

`HomePage.vue`, `GoongMap.vue`, `ServiceDetailBottomPanel.vue`, `ConnectionFacts.vue`, `utils/serving-route.ts`, `utils/service-marker-icon.ts` và tests tương ứng. Không thay taxonomy, trạng thái dịch vụ hay module grants.
