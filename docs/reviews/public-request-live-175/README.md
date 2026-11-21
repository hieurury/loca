# Phiên yêu cầu công khai hai site — 2026-11-01

User yêu cầu thao tác trực tiếp trên hai site với dữ liệu thật: khách Nguyễn Minh Anh tại5173 và Tiệm trái cây tươi68 tại5174. Hai origin cùng app Web, hai phiên đăng nhập có sẵn; không tạo tài khoản hoặc giả token.

Đã click UI: Tạo yêu cầu mới → Ăn uống → Cần2phần trái cây cắt sẵn →10phút → Công khai. Tiệm thấy marker trên map, thu nhỏ để marker ra khỏi navbar, click marker →Gửi đề nghị. Khách thấy1đề nghị, mở danh sách và Chọn dịch vụ. Hai phía vàoACCEPTED. Tiệm và khách lần lượt Xác nhận hoàn tất phiên thử; cùng yêu cầu xuất hiện trong Lịch sử cả hai site.

Mã69bd319f-fdb4-4948-a23e-706c6dba263e. Receipt đọcSQL:COMPLETED,600giây,categoryId có/serviceTypeId không,1offerACCEPTED,2xácnhận,0positions,presenceAVAILABLE. Không giao dịch tài chính hoặc GPSvật lý; hoàn tất là xác nhận của phiên thử phần mềm đã được yêu cầu.

Lỗi phát hiện và sửa trên chính phiên: category demand sau chọnservice dùng nhầm ConnectionNavigation tài xế. PublicRequestSession mới dùng nội dung nhu cầu/provider/trạng thái/xácnhậnhoàntất, không dẫn đường/GPS. Khôi phục phiên giữ tab Đang xử lý. Generic completion giải phóngoccupied/AVAILABLE; directridegiữnguyên chínhsách cũ. Lịch sử/đangxửlý của nhà cung cấp gồm yêu cầu đã chọn chính dịch vụ của họ; tab nhu cầu công khai vẫn chỉ khách tự tạo.

Build Web/API và250APItests/174Webtests đạt. Không migration/schema/dependencychange, không tạo thêmrequest để chụp ảnh. Runtime API3000/session44121,Web5173/session78428 và5174/session84543 chỉ bindloopback. Hai tab đã markDeliverable ở lịch sử hoàn tất.

Ảnh customer-public.png,provider-map-request.png,customer-offer.png ghi luồng đầu. customer-accepted.png/provider-accepted.png ghi UI đã sửa. customer-completed.png/provider-completed.png là kết quả cuối. accepted-wrong-ride-ui.png ghi lỗi trước sửa, không phải kết quả nghiệm thu.
