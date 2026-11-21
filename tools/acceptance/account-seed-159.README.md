# Khởi tạo tài khoản kiểm thử Task159

`account-seed-159.mjs` mặc định chỉ tạo kế hoạch đã loại bỏ email và mật khẩu. Các lệnh ghi dữ liệu cần cờ rõ ràng và chỉ nhận container cách ly đúng nhãn. Công cụ không reset hoặc seed database hiện tại.

```bash
node tools/acceptance/account-seed-159.mjs --normalize-known-email-typos
node tools/acceptance/account-seed-159.mjs --run-isolated --instance=159 --accounts-only --normalize-known-email-typos
node tools/acceptance/account-seed-159.mjs --run-isolated --instance=159 --normalize-known-email-typos
```

Hai email được sửa chỉ khi có cờ `--normalize-known-email-typos`, sau xác nhận của người dùng. Mật khẩu được đọc trực tiếp từ tài liệu riêng, không in ra hoặc đưa vào kế hoạch/receipt trong repository.

## Trạng thái riêng bền vững

Instance159 dùng thư mục theo tài khoản máy đang chạy:

- `~/.local/share/loca-test-workspaces/task159/runtime.json`: cấu hình runtime cách ly và tài khoản quản trị bootstrap, do công cụ runtime quản lý.
- `~/.local/share/loca-test-workspaces/task159/accounts.json`: tiến độ seed, thông tin tài khoản riêng và ID đã tạo.
- `~/.local/share/loca-test-workspaces/task159/simulator.json`: cấu hình riêng của bộ điều khiển mô phỏng, chỉ có khách và8provider, không có admin.

Thư mục được tạo với quyền0700; file accounts/simulator được ghi với quyền0600. Runtime helper phải duy trì quyền0600 cho runtime.json. Không đưa ba file này vào Git, log, bản chụp giao diện hoặc tài liệu công khai.

Không tự đọc lại trạng thái `/tmp` hoặc đăng ký lại tài khoản khi thiếu file bền vững. Nếu đã tạo tài khoản nhưng trạng thái còn ở `/tmp`, người vận hành cần kiểm tra scope/instance và chuyển file riêng một lần trước khi chạy lại; công cụ không tự sao chép, xóa, sửa mật khẩu hoặc gắn tài khoản trùng email vào tiến độ mới.

Instance157 vẫn giữ đường dẫn cũ để tương thích: runtime `/tmp/loca-task157-isolated.json`, tiến độ `/tmp/loca-task159-seed.json`, simulator `/tmp/loca-task159-simulator.json`. Không dùng các file đó cho instance159.

## Các pha và kiểm chứng

`--accounts-only` tạo/xác thực đủ10 tài khoản và cấp vai trò Admin cho tài khoản được chỉ định; không gọi Directions hoặc tạo dịch vụ trong pha này. Pha đầy đủ tạo và duyệt8dịch vụ, giữ tọa độ/đúng thứ tự8,7,22điểm tuyến. Hai đoạn xích lô chỉ là đường mô phỏng (`motion`), không công bố như tuyến phục vụ. Không tự giả định waypoint là trạm, vì vậy `stops` ban đầu rỗng.

Directions thật được chuẩn bị từng chặng với nhịp giới hạn; lỗi Goong làm dừng pha dịch vụ, không dựng đường thẳng thay thế hoặc cắt tuyến. Công cụ không tự bật trạng thái hoạt động, grant module, nhận đặt xe hoặc khởi chạy mô phỏng.

Receipt an toàn nằm tại `docs/reviews/test-workspace-159/isolated-accounts.json` hoặc `isolated-seed.json`. Chạy kiểm tra parser/đường dẫn mà không đọc credentials hoặc ghi database:

```bash
node tools/acceptance/account-seed-159.test.mjs
```

Sau pha dịch vụ, nghiệm thu control thật trên actor đang idle/stopped/completed, không can thiệp xe đang chạy:

```bash
node tools/acceptance/control-live-159.mjs --run-isolated --actor=actor-02
```

Bài kiểm tra tạo chuyển động/vị trí trong môi trường159 rồi dừng đúng actor của bài kiểm tra; không đổi availability, nhận chuyến hoặc dừng xe khác. Không chạy đồng thời thao tác tay trên cùng actor.
