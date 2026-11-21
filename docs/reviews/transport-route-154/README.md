# Tuyến phục vụ Di chuyển

2026-10-27, Task154 — hoàn thành phạm vi development.

## Thay đổi

- Khu vực phục vụ có hai tab Nhập thủ công / Tạo tuyến đường. Tab tuyến mở bản đồ, chọn2–8điểm theo thứ tự và phương tiện bike/car; bấm Dựng tuyến để gọi Directions từng chặng. Có xóa điểm cuối, xóa tất cả; thay điểm/phương tiện loại bỏ geometry cũ. Không nối thẳng giả khi API thất bại. Lỗi hiện trực tiếp; chặn tiếp tục nếu tuyến chưa dựng. Đưa thông báo validation ra ngoài bước cuối để các bước trước cũng thấy lỗi.
- ServiceRouteMap phục vụ editor/preview/customer; admin có ServiceRoutePreview đọc tuyến trong từng version. Bản đồ read-only chỉ vẽ geometry đã lưu, không tự tính lại hoặc sửa tuyến.
- connection_details transport thêm serviceAreaMode/serviceRoute trong snapshotv2 hiện có, không thêm bảng/migration/lớp. Server validate điểm/vehicle, bỏ geometry/measures client và gọi MapService Directions/cache để dựng lại trước lưu. Tối đa8điểm/30.000tọađộ/3.000km; ảnh hưởng kiểm duyệt/public projection giữ nguyên. Product và kiến trúc đã đồng bộ.

## Bằng chứng

- API85tests/5files, Web107tests/12files đạt; API/Web/Admin builds đạt. Cảnh báo bundle lớn/dynamic import Goong dùng chung hiện có. Diff check đạt.
- CUA editor thật: chọn tab tuyến, đặt3điểm trên map Hà Nội mặc định, dựng tuyến6,9km theo đường thực tế; xóa điểm cuối làm geometry mất hiệu lực và giữ draft2điểm/chặn sang vị trí. Không lưu bản nháp UI này. [Ảnh editor](route-editor.png).
- Directions live minh họa Cần Thơ trả200/polyline.7kiểm tra HTTP thật: login provider/admin, gửi tuyến trên đúng mẫu152Di chuyển, server thay fake client geometry bằng25tọađộAPI/1.077m; pending không public; admin approve; public trảLineString đã duyệt. Receipt chỉ thống kê tại /tmp/loca-route154-receipt.json. Session API đã logout. Không thay các dịch vụ khác/tài khoản/quyền/module.
- Customer UI thật mở marker→chi tiết, có bản đồ tuyến1,1km/2điểm; [ảnh](customer-route.png). Admin nhận profile geometry được kiểm tra qua HTTP; chưa xem trực tiếp bản đồ admin trong phiên này.

## Giới hạn

Chưa nghiệm thu tạo tuyến trên thiết bị vật lý, toànchuỗi gửi/duyệt qua clickUI hoặc tải lớn. Editor quan sát desktop; chưa đo responsive mới của tuyến ở390/768 trong phiên này. API quota/error được kiểm tra tự động, không cố tình gây429 lên upstream thật. Không migration/env/dependency/production/mobile/commit/push. Push commit10bd3ca trước đó vẫn bị auto-review chặn; yêu cầu hiện tại không cấp lại quyền push.
