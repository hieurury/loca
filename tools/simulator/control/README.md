# Công cụ loopback đã ngừng

Từ quyết định Task213 (19/11/2026), vào ứng dụng Admin → **Giả lập thực tế** (`/simulation`), đăng nhập tài khoản ADMIN hiện có. Trang điều khiển tất cả tài khoản/dịch vụ đang có bằng quyền quản trị và nhật ký; không login bằng credential owner, không tạo tài khoản mới.

Các entrypoint độc lập5190/5195 và lệnh ghi cũ đã khóa. Không dùng iframe hoặc khởi động lại chúng để bỏ qua đăng nhập Admin. Mã engine/toán và test cũ chỉ là phần tham chiếu, không là nguồn điều khiển hệ thống hiện hành.

[Thiết kế Admin simulator](../../../docs/architecture/admin-simulation-213.md) · [Bộ tài khoản được giữ](../../../docs/architecture/controlled-test-accounts.md)
