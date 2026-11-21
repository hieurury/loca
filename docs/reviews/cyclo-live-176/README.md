# Demo yêu cầu Di chuyển với xích lô — 2026-11-01

Mở thêm Web5175, đăng nhập qua form bằng tài khoản Xích lô chú tư đã được user chuẩn bị. Giữ hai site5173khách và5174tiệm hiện có. Web5175 chỉ bind127.0.0.1; API49831 bổ sung đúng origin localhost5175 cùng5173/5174 qua biến runtime CORS_ORIGINS, không sửa.env hoặc wildcard.

Thao tác UI: Khách tạo nhu cầu danh mục Di chuyển, nội dung Cần xích lô đón tại Đại học Cần Thơ, đi Bến Ninh Kiều,10phút. Xích lô thấy marker, click→Gửi đề nghị; khách chọn đề nghị Xích lô chú tư. Hai phíaACCEPTED, rồi lần lượt xác nhận hoàn tất phiên thử. Cùng dòng lịch sửCOMPLETED ở5173/5175.

Receipt74ecf937-9f2e-46bc-9a66-a5327f01870d:600giây,1offerACCEPTED,2xácnhận,0positions,serviceAVAILABLE. Đây là demo luồng yêu cầu/kết nối, không giả lập xe chạy GPS hay xác nhận một chuyến đi thực tế.

Không sửa source/schema/DBtrực tiếp; mọi create/offer/select/confirm bằng browserUI vàSQLchỉđọc receipt. Không chạy lại fullbuild/test vì không đổi source. Ba tab được giữ mở, khách/xíchlô ởLịchsử. Runtime Web5175/session7127,API49831,Web5173/5174 giữ nguyên78428/84543.
