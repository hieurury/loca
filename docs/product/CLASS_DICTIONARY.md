# LOCA — Đặc tả lớp và dữ liệu

## Quy ước đọc

- `PK`: định danh chính; `FK`: trường liên kết; `?`: dữ liệu có thể vắng mặt khi nghiệp vụ cho phép.
- Ràng buộc mô tả ý nghĩa nghiệp vụ, không quy định cách cài đặt trên một hệ quản trị dữ liệu cụ thể.
- Các giá trị enum chỉ được xem là tập giá trị chính thức khi có nguồn trong mô hình/tài liệu; các tập chưa được chỉ rõ được ghi **Cần xác nhận**.

## I. Danh tính, bảo mật và quản lý người dùng

USER là thực thể trung tâm. USER.id liên kết USER_SECURITY.user_id và USER_PROFILE.user_id theo quan hệ một–một; một USER có thể gắn nhiều thiết bị và nhiều hạn chế theo thời gian.

### USER

**Mục đích:** Định danh, tình trạng và phân quyền tài khoản của người tham gia LOCA.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`email`|`varchar`|Email liên hệ và xác thực tài khoản; không trùng giữa các tài khoản.|
|3|`role`|`varchar`|Quyền hạn đăng nhập.|
|4|`email_verified_at`|`Date`|Thời điểm xảy ra email verified.|
|5|`created_at`|`Date`|Thời điểm tạo dữ liệu.|
|6|`updated_at`|`Date`|Thời điểm cập nhật gần nhất.|
|7|`deleted_at`|`Date`|Thời điểm xóa mềm (nếu có); không phải xóa vật lý.|
|8|`status`|`varchar`|Trạng thái hiện hành; ý nghĩa từng trạng thái được xác định tại mục giá trị cho phép.|

**Liên kết và phối hợp:** USER.id → USER_SECURITY.user_id (1–0..1); USER.id → USER_PROFILE.user_id (1–0..1); USER.id → SERVICE.owner_id (1–0..*).

**Giá trị cho phép và ý nghĩa:**

- `role`: USER: tài khoản thường, có thể vừa dùng vừa cung cấp dịch vụ; ADMIN: có quyền quản trị theo phân quyền.
- `status`: ACTIVE: tài khoản đang hoạt động; LOCKED: bị khóa do quản trị/vi phạm; PENDING_VERIFICATION: chưa hoàn tất xác minh; DEACTIVATED: chủ động ngừng tài khoản.

**Quy tắc:** Email là duy nhất; role phân quyền đăng nhập, còn quyền cung cấp dịch vụ được xác lập bằng quan hệ sở hữu SERVICE.

### USER_SECURITY

**Mục đích:** Lưu thông tin xác thực, kiểm soát đăng nhập và khóa bảo mật; tách khỏi dữ liệu hồ sơ công khai.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`user_id`|`varchar`|Tham chiếu USER.id.|
|2|`password_hash`|`varchar`|Giá trị băm mật khẩu, không được công khai.|
|3|`failed_login_count`|`int`|Số lần đăng nhập không hợp lệ liên tiếp; không âm.|
|4|`locked_until`|`Date`|Mốc kết thúc khóa tạm thời; bỏ trống khi không áp dụng.|
|5|`locked_reason`|`varchar`|Lý do khóa tài khoản.|
|6|`locked_by`|`varchar`|Định danh người quản trị thực hiện khóa.|
|7|`last_login_at`|`Date`|Thời điểm xảy ra last login.|
|8|`password_changed_at`|`Date`|Thời điểm xảy ra password changed.|

**Liên kết và phối hợp:** USER_SECURITY.user_id → USER.id; USER_SECURITY.locked_by → USER.id (quản trị viên, nếu có).

### USER_PROFILE

**Mục đích:** Lưu thông tin cá nhân được hiển thị/được phép chia sẻ của tài khoản.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`user_id`|`varchar`|Tham chiếu USER.id.|
|2|`full_name`|`varchar`|Họ tên người dùng.|
|3|`avatar_url`|`varchar`|Đường dẫn ảnh đại diện.|
|4|`background_url`|`varchar`|Đường dẫn ảnh bìa.|
|5|`gender`|`varchar`|Thông tin gender phục vụ lưu thông tin cá nhân được hiển thị/được phép chia sẻ của tài khoản.|
|6|`phone`|`varchar`|Số điện thoại liên hệ.|
|7|`updated_at`|`Date`|Thời điểm cập nhật gần nhất.|

**Liên kết và phối hợp:** USER_PROFILE.user_id → USER.id.

**Giá trị cho phép và ý nghĩa:**

- `gender`: MALE: nam; FEMALE: nữ (hai giá trị được nêu trong đặc tả ban đầu; việc hỗ trợ giá trị khác là quyết định cần duyệt).

### USER_DEVICE

**Mục đích:** Ghi nhận thiết bị hoặc kênh nhận thông báo gắn với người dùng.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`user_id`|`varchar`|Tham chiếu USER.id.|
|3|`fcm_token`|`varchar`|Mã nhận thông báo của thiết bị; cần được bảo vệ.|
|4|`platform`|`varchar`|Nền tảng của thiết bị.|
|5|`is_active`|`boolean`|Cho biết bản ghi còn được phép sử dụng hay không.|
|6|`last_seen_at`|`Date`|Thời điểm xảy ra last seen.|

**Liên kết và phối hợp:** USER_DEVICE.user_id → USER.id (một tài khoản có thể có nhiều dòng lịch sử thiết bị).

**Cần xác nhận:** Tập giá trị hợp lệ và ý nghĩa chuyển trạng thái của `platform` chưa được định nghĩa đầy đủ trong nguồn tài liệu đang sử dụng. Không suy đoán enum.

### USER_RESTRICTION

**Mục đích:** Lưu hạn chế nghiệp vụ có thời hạn do vi phạm hoặc hành vi lạm dụng.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`user_id`|`varchar`|Tham chiếu USER.id.|
|3|`type`|`varchar`|Thông tin type phục vụ lưu hạn chế nghiệp vụ có thời hạn do vi phạm hoặc hành vi lạm dụng.|
|4|`level`|`int`|Thông tin level phục vụ lưu hạn chế nghiệp vụ có thời hạn do vi phạm hoặc hành vi lạm dụng.|
|5|`reason`|`varchar`|Giải thích nguyên nhân nghiệp vụ.|
|6|`source_cancellation_id`|`varchar`|Định danh tham chiếu đối tượng source cancellation.|
|7|`starts_at`|`Date`|Thời điểm xảy ra starts.|
|8|`ends_at`|`Date`|Thời điểm xảy ra ends.|
|9|`created_at`|`Date`|Thời điểm tạo dữ liệu.|

**Liên kết và phối hợp:** USER_RESTRICTION.user_id → USER.id; source_cancellation_id → REQUEST_CANCELLATION.id nếu chế tài phát sinh từ hủy.

**Cần xác nhận:** Tập giá trị hợp lệ và ý nghĩa chuyển trạng thái của `type` chưa được định nghĩa đầy đủ trong nguồn tài liệu đang sử dụng. Không suy đoán enum.

**Quy tắc bổ sung:** Chỉ vi phạm hợp lệ mới được tính vào ngưỡng chế tài; hủy trước ghép nối và hết hạn tự nhiên không bị phạt. Hủy sau ghép nối được xem xét theo điều kiện, không mặc nhiên là vi phạm. Mạng/GPS lỗi, provider không phản hồi hoặc sự cố khách quan không tự động bị phạt. Chỉ áp dụng hoặc đề xuất hạn chế theo chính sách đã duyệt khi đạt ngưỡng; ngưỡng, cửa sổ đếm, loại chế tài và cách đếm chưa xác định, không tự đặt giá trị.

**Quy tắc vận hành:** Hạn chế cần đúng module/hành động bị tác động; không mặc nhiên khóa toàn bộ USER. Người thực hiện hủy không nhất thiết là người chịu trách nhiệm vi phạm. Đánh giá vi phạm tách biệt với sự kiện hủy; hạn chế phải theo phạm vi module/hành động phù hợp, không mặc nhiên khóa toàn bộ tài khoản chỉ vì chức năng booking bị hạn chế.

## II. Danh mục và khả năng dịch vụ

Một SERVICE_CATEGORY phân loại nhiều SERVICE_TYPE; SERVICE_TYPE_MODULE nối SERVICE_TYPE với CONFIG_MODULE để xác định chức năng nào hợp lệ với từng loại hình.

### SERVICE_CATEGORY

**Mục đích:** Phân nhóm cấp cao của dịch vụ, làm cơ sở khám phá và quản trị danh mục.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`slug`|`varchar`|Tên định danh ngắn gọn dùng để phân loại.|
|3|`name`|`varchar`|Tên hiển thị.|
|4|`description`|`varchar`|Nội dung giới thiệu.|
|5|`is_active`|`boolean`|Cho biết bản ghi còn được phép sử dụng hay không.|
|6|`sort_order`|`int`|Thứ tự trình bày.|

**Liên kết và phối hợp:** Độc lập hoặc được tham chiếu bởi các nhóm liên quan.

### SERVICE_TYPE

**Mục đích:** Định nghĩa loại hình cụ thể, thuộc đúng một danh mục dịch vụ.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`category_id`|`varchar`|Tham chiếu SERVICE_CATEGORY.id.|
|3|`slug`|`varchar`|Tên định danh ngắn gọn dùng để phân loại.|
|4|`name`|`varchar`|Tên hiển thị.|
|5|`description`|`varchar`|Nội dung giới thiệu.|
|6|`is_active`|`boolean`|Cho biết bản ghi còn được phép sử dụng hay không.|
|7|`sort_order`|`int`|Thứ tự trình bày.|

**Liên kết và phối hợp:** SERVICE_TYPE.category_id → SERVICE_CATEGORY.id.

### CONFIG_MODULE

**Mục đích:** Danh mục chức năng có thể được hệ thống cung cấp cho các loại dịch vụ.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`code`|`varchar`|Mã nhận diện chức năng.|
|3|`name`|`varchar`|Tên hiển thị.|
|4|`description`|`varchar`|Nội dung giới thiệu.|
|5|`is_active`|`boolean`|Cho biết bản ghi còn được phép sử dụng hay không.|
|6|`sort_order`|`int`|Thứ tự trình bày.|

**Liên kết và phối hợp:** Độc lập hoặc được tham chiếu bởi các nhóm liên quan.

### SERVICE_TYPE_MODULE

**Mục đích:** Quan hệ nhiều–nhiều quy định một loại dịch vụ được dùng module nào.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`service_type_id`|`varchar`|Tham chiếu SERVICE_TYPE.id của loại hình dịch vụ.|
|2|`config_module_id`|`varchar`|Định danh tham chiếu đối tượng config module.|
|3|`is_enabled`|`boolean`|Thông tin is enabled phục vụ quan hệ nhiều–nhiều quy định một loại dịch vụ được dùng module nào.|

**Liên kết và phối hợp:** service_type_id → SERVICE_TYPE.id; config_module_id → CONFIG_MODULE.id; khóa kết hợp của hai trường bảo đảm không trùng cặp.

## III. Dịch vụ, hồ sơ và hoạt động

SERVICE đại diện dịch vụ thuộc một USER; SERVICE_PROFILE lưu phiên bản nội dung đăng ký/duyệt; SERVICE_PRESENCE duy trì tình trạng vận hành và GPS; SERVICE_MODERATION_EVENT ghi tác động đình chỉ/gỡ đình chỉ.

### SERVICE

**Mục đích:** Định danh và quyền sở hữu dịch vụ, quản lý vòng đời và trạng thái đình chỉ.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`owner_id`|`varchar`|Tham chiếu đến USER.id của người sở hữu dịch vụ.|
|3|`service_type_id`|`varchar`|Tham chiếu SERVICE_TYPE.id của loại hình dịch vụ.|
|4|`published_profile_id`|`varchar`|Tham chiếu phiên bản SERVICE_PROFILE được công khai.|
|5|`created_at`|`Date`|Thời điểm tạo dữ liệu.|
|6|`updated_at`|`Date`|Thời điểm cập nhật gần nhất.|
|7|`deleted_at`|`Date`|Thời điểm xóa mềm (nếu có); không phải xóa vật lý.|
|8|`suspended_until`|`Date`|Thời điểm hết đình chỉ, nếu đình chỉ có kỳ hạn.|
|9|`suspended_at`|`Date`|Thời điểm bắt đầu đình chỉ.|

**Liên kết và phối hợp:** SERVICE.owner_id → USER.id; SERVICE.service_type_id → SERVICE_TYPE.id; published_profile_id → SERVICE_PROFILE.id (phải cùng dịch vụ).

**Quy tắc:** Một chủ sở hữu có thể tạo nhiều dịch vụ; mỗi dịch vụ thuộc đúng một loại hình; tình trạng đình chỉ không thay thế trạng thái vận hành.

### SERVICE_PROFILE

**Mục đích:** Lưu từng phiên bản thông tin dịch vụ phục vụ gửi duyệt và công bố.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`service_id`|`varchar`|Tham chiếu SERVICE.id.|
|3|`version_no`|`int`|Thông tin version no phục vụ lưu từng phiên bản thông tin dịch vụ phục vụ gửi duyệt và công bố.|
|4|`name`|`varchar`|Tên hiển thị.|
|5|`description`|`varchar`|Nội dung giới thiệu.|
|6|`avatar_url`|`varchar`|Đường dẫn ảnh đại diện.|
|7|`background_url`|`varchar`|Đường dẫn ảnh bìa.|
|8|`phone`|`varchar`|Số điện thoại liên hệ.|
|9|`website`|`varchar`|Thông tin website phục vụ lưu từng phiên bản thông tin dịch vụ phục vụ gửi duyệt và công bố.|
|10|`address`|`varchar`|Địa chỉ mô tả bằng chữ; không thay thế tọa độ.|
|11|`base_location`|`Point`|Tọa độ ghim cho dịch vụ cố định, hoặc không có với dịch vụ di động theo thiết kế.|
|12|`status`|`varchar`|Trạng thái hiện hành; ý nghĩa từng trạng thái được xác định tại mục giá trị cho phép.|
|13|`rejection_reason`|`varchar`|Giải thích lý do hồ sơ bị từ chối.|
|14|`reviewed_by`|`varchar`|Tham chiếu USER.id của người thực hiện xét duyệt.|
|15|`reviewed_at`|`Date`|Thời điểm ra quyết định xét duyệt.|
|16|`created_at`|`Date`|Thời điểm tạo dữ liệu.|
|17|`connection_details`|`JSON`|Thông tin phục vụ theo loại dịch vụ, thuộc phiên bản được kiểm duyệt; mặc định rỗng, không cấp quyền chức năng.|

**Liên kết và phối hợp:** SERVICE_PROFILE.service_id → SERVICE.id; reviewed_by → USER.id khi có quyết định xét duyệt.

**Giá trị cho phép và ý nghĩa:**

- `status`: PENDING: hồ sơ chờ xét duyệt; APPROVED: được chấp thuận và đủ điều kiện công bố; REJECTED: bị từ chối kèm lý do; CANCELLED: người gửi rút hồ sơ.

**Quy tắc:** Hồ sơ PENDING/REJECTED không thay thế nội dung đã được công bố; quyết định duyệt gắn người duyệt, thời điểm và lý do nếu từ chối.

### SERVICE_PRESENCE

**Mục đích:** Trạng thái sẵn sàng và dữ liệu vị trí hoạt động hiện thời của dịch vụ.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`service_id`|`varchar`|Tham chiếu SERVICE.id.|
|2|`status`|`varchar`|Trạng thái hiện hành; ý nghĩa từng trạng thái được xác định tại mục giá trị cho phép.|
|3|`paused_until`|`Date`|Mốc dự kiến kết thúc tạm dừng.|
|4|`location_sharing_enabled`|`boolean`|Thông tin location sharing enabled phục vụ trạng thái sẵn sàng và dữ liệu vị trí hoạt động hiện thời của dịch vụ.|
|5|`live_location`|`Point`|Tọa độ hoạt động hiện tại của dịch vụ khi cho phép chia sẻ.|
|6|`location_accuracy_m`|`double`|Sai số ước lượng vị trí, tính bằng mét.|
|7|`location_updated_at`|`Date`|Thời điểm có dữ liệu vị trí mới nhất; khác thời điểm chỉnh sửa trạng thái.|
|8|`updated_at`|`Date`|Thời điểm cập nhật gần nhất.|

**Liên kết và phối hợp:** SERVICE_PRESENCE.service_id → SERVICE.id (1–0..1).

**Giá trị cho phép và ý nghĩa:**

- `status`: AVAILABLE: sẵn sàng nhận yêu cầu trong sức chứa; BUSY: Ăn uống đông đúc vẫn nhận khi còn sức chứa và báo khách phải chờ, Di chuyển/vận tải đang bận không nhận mới; PAUSED: vẫn online nhưng tạm dừng nhận mới, có thể đặt paused_until; OFFLINE: không trực tuyến công khai, không đồng nghĩa bị khóa hoặc thu hồi duyệt. Dịch vụ mới và lần đầu duyệt mặc định OFFLINE.

**Quy tắc:** AVAILABLE/BUSY/PAUSED/OFFLINE là trạng thái vận hành, độc lập với việc hồ sơ được phê duyệt hay dịch vụ bị đình chỉ. Marker công khai đòi hỏi tín hiệu online còn hiệu lực cùng với lựa chọn bật trực tuyến của chủ dịch vụ. Đăng xuất tắt online; chạy nền chỉ duy trì online khi còn tín hiệu. Hết hạn không thay đổi quyền duyệt, vị trí đã lưu hoặc hủy yêu cầu đang xử lý.

**Quy tắc:** Dữ liệu GPS cần được đánh giá theo thời điểm và độ chính xác trước khi dùng để chỉ đường.

**Quy tắc bổ sung:** Trạng thái hiện diện không thay thế phép kiểm tra capacity tại lúc booking. Capacity thuộc module/loại dịch vụ và năng lực SERVICE, không theo chủ sở hữu; request/offer đang chờ không mặc nhiên chiếm capacity. Không tự thêm thuộc tính hoặc lớp cấu hình capacity.

**Quy tắc vận hành:** Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ. Khả dụng vận hành, mức capacity đang sử dụng và khả năng nhận booking mới là ba khái niệm liên quan nhưng khác nhau. BUSY không mặc nhiên tương đương đúng một booking. Dịch vụ hỗ trợ đồng thời nhiều booking không trở nên không khả dụng toàn bộ chỉ vì có một booking; không cố định capacity bằng 1 cho mọi dịch vụ.

### SERVICE_MODERATION_EVENT

**Mục đích:** Ghi nhật ký quyết định đình chỉ/gỡ đình chỉ đối với dịch vụ.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`service_id`|`varchar`|Tham chiếu SERVICE.id.|
|3|`action`|`varchar`|Thông tin action phục vụ ghi nhật ký quyết định đình chỉ/gỡ đình chỉ đối với dịch vụ.|
|4|`reason`|`varchar`|Giải thích nguyên nhân nghiệp vụ.|
|5|`suspended_until`|`Date`|Thời điểm hết đình chỉ, nếu đình chỉ có kỳ hạn.|
|6|`acted_by`|`varchar`|Thông tin acted by phục vụ ghi nhật ký quyết định đình chỉ/gỡ đình chỉ đối với dịch vụ.|
|7|`created_at`|`Date`|Thời điểm tạo dữ liệu.|

**Liên kết và phối hợp:** SERVICE_MODERATION_EVENT.service_id → SERVICE.id; acted_by → USER.id.

**Giá trị cho phép và ý nghĩa:**

- `action`: SUSPENDED: áp dụng đình chỉ; UNSUSPENDED: gỡ đình chỉ trước hạn hoặc sau khi xử lý.

## IV. Yêu cầu, kết nối và hậu kiểm

SERVICE_REQUEST giữ yêu cầu gốc, các lớp REQUEST_* bổ sung địa điểm, đề nghị, xác nhận và hủy; SERVICE_REVIEW phản ánh trải nghiệm, NOTIFICATION gửi thông tin đến người liên quan.

### SERVICE_REQUEST

**Mục đích:** Yêu cầu kết nối dùng chung cho Direct Request và Public Request, từ phát sinh đến kết thúc phiên kết nối. Public Request tạo SERVICE_REQUEST ngay từ đầu, không có đối tượng nhu cầu công khai riêng.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`requester_id`|`varchar`|Định danh tham chiếu đối tượng requester.|
|3|`service_type_id`|`varchar`|Tham chiếu SERVICE_TYPE.id của loại hình dịch vụ.|
|4|`visibility`|`varchar`|Thông tin visibility phục vụ yêu cầu kết nối giữa khách và nhà cung cấp, từ phát sinh đến khi kết thúc.|
|5|`service_id`|`varchar`|Tham chiếu SERVICE.id; có thể NULL khi Public Request chưa lựa chọn dịch vụ. Direct Request gắn dịch vụ cụ thể từ khi tạo.|
|6|`status`|`varchar`|Trạng thái hiện hành; ý nghĩa từng trạng thái được xác định tại mục giá trị cho phép.|
|7|`note`|`varchar`|Nội dung nhu cầu khách nhập; bắt buộc với Public Request, tối đa 1000 ký tự.|
|8|`expires_at`|`Date`|Thời điểm hết hiệu lực yêu cầu/đề nghị.|
|9|`created_at`|`Date`|Thời điểm tạo dữ liệu.|
|10|`updated_at`|`Date`|Thời điểm cập nhật gần nhất.|
|11|`location_mode`|`varchar`|Thông tin location mode phục vụ yêu cầu kết nối giữa khách và nhà cung cấp, từ phát sinh đến khi kết thúc.|

**Tiến độ thực hiện yêu cầu công khai:** `progress` (varchar, tùy chọn) ghi READY khi quán xác nhận chuẩn bị xong, ARRIVED khi tài xế xác nhận đến điểm đón; `progress_at` (Date, tùy chọn) ghi thời điểm xác nhận đầu tiên. Chỉ chủ dịch vụ đã được chọn cập nhật khi yêu cầu đang thực hiện. Tiến độ độc lập với trạng thái kết thúc và không giải phóng capacity. Yêu cầu công khai theo danh mục kết thúc sau hai xác nhận hoàn tất; quy tắc gặp nhau/giữ BUSY của Ride Hailing trực tiếp bên dưới giữ phạm vi riêng.

**Liên kết và phối hợp:** requester_id → USER.id; service_id → SERVICE.id khi đã xác định dịch vụ. SERVICE_REQUEST.id → REQUEST_LOCATION.request_id; SERVICE_REQUEST.id → REQUEST_OFFER.request_id (nhiều đề nghị cho Public Request); SERVICE_REQUEST.id → REQUEST_BOOKING.request_id (tối đa một booking).

**Từ chối trực tiếp:** SERVICE_REQUEST lưu lý do từ chối do nhà cung cấp nhập và thời điểm từ chối. Lý do bắt buộc, tối đa 1000 ký tự; chỉ bên có quyền xem yêu cầu được nhận nội dung này.

**Quy tắc:** Chỉ một offer có thể dẫn đến booking thành công cho một Public Request. COMPLETED là kết thúc phiên kết nối sau hai xác nhận gặp nhau, không phải hoàn thành chuyến vận chuyển.

**Cần xác nhận:** Tập giá trị hợp lệ và ý nghĩa chuyển trạng thái của `status` chưa được định nghĩa đầy đủ trong nguồn tài liệu đang sử dụng. Không suy đoán enum.

**Quy tắc bổ sung:** requester_id là USER đăng nhập và đủ điều kiện, không dùng Guest Session. Direct gắn dịch vụ từ đầu và phản hồi trong 30 giây; không bắt buộc tạo offer. Public để service_id NULL trước lựa chọn, có thời hạn khách chọn trong giới hạn hệ thống. Thời hạn bắt đầu khi hệ thống chấp nhận tạo, expires_at là giới hạn tìm kiếm; hết hạn trước ghép nối thì ngừng nhận/chọn offer, không tạo booking mới, thu hồi chia sẻ theo phiên và không phạt. Offer không gia hạn request. Hạn tìm kiếm không tự hủy booking đã xác lập. Chỉ một offer dẫn tới booking thành công. Request đang chờ không mặc nhiên chiếm capacity.

**Quy tắc vận hành:** Vòng đời dừng ở tìm kiếm, ghép nối và kết nối; Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ.

### REQUEST_LOCATION

**Mục đích:** Thông tin địa điểm liên quan đến yêu cầu, tách khỏi vị trí công khai của dịch vụ.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`request_id`|`varchar`|Tham chiếu SERVICE_REQUEST.id.|
|2|`location`|`Point`|Thông tin location phục vụ thông tin địa điểm liên quan đến yêu cầu, tách khỏi vị trí công khai của dịch vụ.|
|3|`accuracy_m`|`double`|Thông tin accuracy m phục vụ thông tin địa điểm liên quan đến yêu cầu, tách khỏi vị trí công khai của dịch vụ.|
|4|`updated_at`|`Date`|Thời điểm cập nhật gần nhất.|

**Liên kết và phối hợp:** request_id → SERVICE_REQUEST.id; biểu diễn điểm đón/điểm liên quan đến yêu cầu.

### REQUEST_OFFER

**Mục đích:** Đề nghị của provider gửi cho Public Request, gắn một SERVICE_REQUEST và một dịch vụ cụ thể của provider.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`request_id`|`varchar`|Tham chiếu SERVICE_REQUEST.id.|
|3|`service_id`|`varchar`|Tham chiếu SERVICE.id.|
|4|`status`|`varchar`|Trạng thái hiện hành; ý nghĩa từng trạng thái được xác định tại mục giá trị cho phép.|
|5|`message`|`varchar`|Thông tin message phục vụ đề nghị ghép nối từ phía đáp ứng yêu cầu, phục vụ luồng hai chiều.|
|6|`expires_at`|`Date`|Thời điểm hết hiệu lực yêu cầu/đề nghị.|
|7|`created_at`|`Date`|Thời điểm tạo dữ liệu.|
|8|`responded_at`|`Date`|Thời điểm xảy ra responded.|

**Liên kết và phối hợp:** request_id → SERVICE_REQUEST.id; service_id → SERVICE.id. Một Public Request có thể nhận nhiều offer, nhưng chỉ một offer dẫn đến booking thành công. Khách chọn offer hợp lệ sau kiểm tra sẽ xác lập booking mà không cần provider xác nhận thêm.

**Cần xác nhận:** Tập giá trị hợp lệ và ý nghĩa chuyển trạng thái của `status` chưa được định nghĩa đầy đủ trong nguồn tài liệu đang sử dụng. Không suy đoán enum.

**Quy tắc bổ sung:** Provider đăng nhập gửi đề nghị cho request công khai bằng dịch vụ có quyền vận hành; gửi offer không tạo booking và không mặc nhiên chiếm capacity. Khách tự chọn; khi chọn hợp lệ, kiểm tra lại request/offer và capacity rồi xác lập booking, không cần provider xác nhận thêm. Offer được lưu để xem lại khi khách quay lại trong thời gian hiệu lực. expires_at = MIN(created_at cộng offer_timeout, request.expires_at); chưa có timeout cụ thể được duyệt. Hết hạn request hoặc offer thì không được chọn/tạo booking, không tự phạt. Sau ghép nối/hủy, offer chưa chọn mất khả năng lựa chọn.

### REQUEST_BOOKING

**Mục đích:** Kết quả ghép nối của Direct Request hoặc Public Request; lưu estimate và hai phía xác nhận gặp nhau. Mỗi SERVICE_REQUEST có tối đa một REQUEST_BOOKING.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`request_id`|`varchar`|Tham chiếu SERVICE_REQUEST.id.|
|2|`estimated_distance_m`|`double`|Thông tin estimated distance m phục vụ dữ liệu của phiên ghép nối/đặt phương tiện và hai phía xác nhận gặp nhau.|
|3|`estimated_duration_s`|`int`|Thông tin estimated duration s phục vụ dữ liệu của phiên ghép nối/đặt phương tiện và hai phía xác nhận gặp nhau.|
|4|`customer_arrival_confirmed_at`|`Date`|Thời điểm xảy ra customer arrival confirmed.|
|5|`provider_arrival_confirmed_at`|`Date`|Thời điểm xảy ra provider arrival confirmed.|
|6|`accepted_at`|`Date`|Thời điểm xảy ra accepted.|
|7|`completed_at`|`Date`|Thời điểm xảy ra completed.|

**Liên kết và phối hợp:** request_id → SERVICE_REQUEST.id; quan hệ từ request tới booking là 1–0..1. Không thêm status cho REQUEST_BOOKING; các mốc xác nhận mô tả tiến trình gặp nhau.

**Quy tắc:** Việc xác nhận gặp nhau phải phân biệt xác nhận từ hai phía; chưa đủ hai xác nhận thì chưa hoàn tất kết nối.

**Quy tắc bổ sung:** Booking hợp lệ sử dụng capacity của SERVICE theo module/loại hình, kiểm tra lại tại thời điểm tạo; không cố định giới hạn theo owner_id. Public tạo booking khi khách chọn offer hợp lệ mà không cần provider xác nhận thêm; không tạo từ thao tác gửi offer. accepted_at lưu thời điểm xác lập; hai mốc xác nhận phải hợp lệ mới ghi completed_at. Kết thúc tìm kiếm và không chọn offer khác sau ghép nối. Hạn tìm kiếm không tự hủy booking; quyền chia sẻ chuyển sang phiên riêng. COMPLETED chỉ kết thúc quá trình kết nối/gặp nhau, không hoàn thành chuyến xe.

**Quy tắc vận hành:** completed_at là thời điểm kết nối/gặp nhau hoàn tất, không phải kết thúc phục vụ. Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ.

### REQUEST_CANCELLATION

**Mục đích:** Sự kiện hủy một yêu cầu, bên thực hiện và căn cứ đánh giá vi phạm.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`request_id`|`varchar`|Tham chiếu SERVICE_REQUEST.id.|
|3|`cancelled_by`|`varchar`|Thông tin cancelled by phục vụ sự kiện hủy một yêu cầu, bên thực hiện và căn cứ đánh giá vi phạm.|
|4|`side`|`varchar`|Thông tin side phục vụ sự kiện hủy một yêu cầu, bên thực hiện và căn cứ đánh giá vi phạm.|
|5|`stage`|`varchar`|Thông tin stage phục vụ sự kiện hủy một yêu cầu, bên thực hiện và căn cứ đánh giá vi phạm.|
|6|`reason_code`|`varchar`|Mã phân loại nguyên nhân hủy.|
|7|`reason`|`varchar`|Giải thích nguyên nhân nghiệp vụ.|
|8|`is_penalized`|`boolean`|Cho biết sự kiện hủy đã dẫn tới áp dụng chế tài hay chưa.|
|9|`created_at`|`Date`|Thời điểm tạo dữ liệu.|

**Liên kết và phối hợp:** request_id → SERVICE_REQUEST.id; cancelled_by → USER.id nếu có tài khoản.

**Cần xác nhận:** Tập giá trị hợp lệ và ý nghĩa chuyển trạng thái của `stage`, `side`, `reason_code` chưa được định nghĩa đầy đủ trong nguồn tài liệu đang sử dụng. Không suy đoán enum.

**Quy tắc bổ sung:** Khách hủy trước ghép nối không bị phạt, offer chưa chọn mất hiệu lực và không được tạo booking sau hủy. Sau ghép nối phải ghi sự kiện hủy, người hủy, thời điểm và lý do; kết thúc phiên và thu hồi quyền chia sẻ riêng. created_at ghi thời điểm sự kiện hủy được ghi nhận theo quy tắc thời gian hệ thống; không tự bổ sung thuộc tính mới. Không mặc định mọi sự kiện hủy là vi phạm; is_penalized không thay thế điều kiện đánh giá vi phạm. Cách lưu hủy trước ghép nối và phân loại side/stage/reason_code chưa được chốt. Không thêm status.

**Quy tắc vận hành:** Người thực hiện hủy không nhất thiết là người chịu trách nhiệm vi phạm. Đánh giá vi phạm tách biệt với sự kiện hủy; hạn chế phải theo phạm vi module/hành động phù hợp, không mặc nhiên khóa toàn bộ tài khoản chỉ vì chức năng booking bị hạn chế.

### SERVICE_REVIEW

**Mục đích:** Đánh giá do người dùng gửi trực tiếp cho dịch vụ hoặc sau một phiên đã hoàn tất.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|Phiên liên quan|Tùy chọn|Có giá trị đối với đánh giá gửi từ phiên.|
|3|`service_id`|`varchar`|Tham chiếu SERVICE.id.|
|4|`reviewer_id`|`varchar`|Định danh tham chiếu đối tượng reviewer.|
|5|`rating`|`int`|Điểm đánh giá của người dùng.|
|6|`comment`|`varchar`|Nội dung đánh giá.|
|7|`created_at`|`Date`|Thời điểm tạo dữ liệu.|

**Liên kết và phối hợp:** service_id → SERVICE.id; reviewer_id → USER.id. Mỗi người dùng có một đánh giá cho mỗi dịch vụ của người khác và có thể sửa đánh giá đã gửi. Đánh giá từ phiên vẫn gắn với phiên tương ứng.

### NOTIFICATION

**Mục đích:** Thông điệp gửi tới tài khoản nhằm cập nhật sự kiện hay trạng thái yêu cầu.

|STT|Thuộc tính|Kiểu dữ liệu|Vai trò / ràng buộc|
|---|---|---|---|
|1|`id`|`varchar`|Mã định danh duy nhất của bản ghi.|
|2|`user_id`|`varchar`|Tham chiếu USER.id.|
|3|`type`|`varchar`|Thông tin type phục vụ thông điệp gửi tới tài khoản nhằm cập nhật sự kiện hay trạng thái yêu cầu.|
|4|`request_id`|`varchar`|Tham chiếu SERVICE_REQUEST.id.|
|5|`title`|`varchar`|Thông tin title phục vụ thông điệp gửi tới tài khoản nhằm cập nhật sự kiện hay trạng thái yêu cầu.|
|6|`is_read`|`boolean`|Cho biết người nhận đã đọc thông báo.|
|7|`created_at`|`Date`|Thời điểm tạo dữ liệu.|

**Liên kết và phối hợp:** user_id → USER.id; request_id → SERVICE_REQUEST.id khi thông báo gắn yêu cầu.

**Cần xác nhận:** Tập giá trị hợp lệ và ý nghĩa chuyển trạng thái của `type` chưa được định nghĩa đầy đủ trong nguồn tài liệu đang sử dụng. Không suy đoán enum.

## Những quyết định nghiệp vụ cần xác nhận

1. SERVICE_REQUEST.status và REQUEST_OFFER.status cần tập giá trị và bảng chuyển trạng thái chính thức; các phân loại REQUEST_CANCELLATION, USER_DEVICE, NOTIFICATION còn cần xác nhận. Không thêm status cho REQUEST_BOOKING hoặc REQUEST_CANCELLATION.
2. Cần xác nhận cấu trúc lưu capacity theo module/loại dịch vụ và cấu hình riêng SERVICE, quyền override và tham số trong giới hạn hệ thống.
3. Ràng buộc về số lần đánh giá, thời hạn vị trí, mốc phạt và giá trị điểm đánh giá cần được chốt riêng.

### Bổ sung hồ sơ kết nối địa phương (Di chuyển/Ăn uống)

SERVICE_PROFILE mang nhóm thông tin phục vụ độc lập theo loại: ngôn ngữ lựa chọn, lịch gồm ngày trong tuần và một khung giờ chung, lưu ý văn bản. Di chuyển có loại/mô tả phương tiện, số khách, khu vực và khoảng giá theo đơn vị. Ăn uống có danh sách món (tên, giá tùy chọn, ảnh tùy chọn, mô tả ngắn) và hình thức dùng tại chỗ/mang đi; món không ảnh dùng biểu tượng mặc định, chưa có giá hiển thị liên hệ giá. Danh sách món thuộc nội dung phiên bản hồ sơ, chưa có vòng đời quản lý món độc lập. Thông tin không bắt buộc nếu không có; thuộc chính phiên bản được kiểm duyệt, không là cấu hình quyền module hoặc capacity. SERVICE_TYPE tiếp tục thuộc một danh mục; không thay quan hệ sở hữu/kiểm duyệt.

Thông tin Di chuyển trong SERVICE_PROFILE có thể mô tả khu vực bằng văn bản hoặc tuyến phục vụ: các điểm theo thứ tự, phương tiện tính tuyến, đường thực tế và chiều dài tham khảo. Tuyến thuộc chính phiên bản hồ sơ, chưa là đối tượng quản lý chuyến đi độc lập; không thêm lớp hoặc thay các quan hệ hiện hành.

Thông tin Ăn uống trong SERVICE_PROFILE có thêm mô tả loại hình cụ thể do nhà cung cấp tự nhập; đây là nội dung hồ sơ được kiểm duyệt, không phải lớp danh mục mới hoặc quyền chức năng.

Thông tin Di chuyển trong SERVICE_PROFILE cũng có mô tả loại hình cụ thể do nhà cung cấp tự nhập, theo cùng quy tắc kiểm duyệt và giới hạn như Ăn uống; không thêm lớp hoặc quan hệ.

Di chuyển và Vận tải là hai bản ghi SERVICE_CATEGORY riêng, phân biệt hành khách và hàng hóa; mỗi nhóm có các SERVICE_TYPE riêng. Không thêm lớp hoặc quan hệ; SERVICE_PROFILE vẫn chứa cấu hình và loại hình tự mô tả theo phiên bản.

## Bổ sung khái niệm kết nối địa phương

Các khái niệm sau mở rộng kết nối đặt trước/lấy hộ; không thay SERVICE_REQUEST/REQUEST_BOOKING của Ride Hailing.

| Khái niệm | Vai trò và quan hệ |
|---|---|
| Mẫu hồ sơ dịch vụ | Quy định nhóm thông tin và phiên bản cho nhiều loại hình tương thích; độc lập tên danh mục, không cấp quyền chức năng |
| Phiên kết nối địa phương | Thuộc khách; có mục tiêu đặt trước hoặc lấy hộ, nội dung mong muốn, phiên bản và bên phục vụ khi xác lập |
| Đề nghị nhận việc | Thuộc một phiên lấy hộ, do một dịch vụ đủ quyền gửi; giữ điều kiện đề nghị và kết quả lựa chọn |
| Sự kiện kết nối | Thuộc một phiên, giữ người thực hiện, thời điểm và nội dung xác nhận; không phải bằng chứng thanh toán/giao hàng đã được xác minh |
| Báo cáo kết nối | Tham chiếu phiên, bên báo và bên bị báo; giữ nội dung, bằng chứng, giải trình, quyết định và kháng cáo |

Đặt trước sẵn sàng nhận chỉ kết thúc chờ chuẩn bị. Liên kết từ lấy hộ đến đặt trước là tùy chọn, chỉ dùng tham chiếu yêu cầu của chính khách; không kéo theo thành viên hoặc quyền vị trí của phiên kia. Báo cáo không tự sinh vi phạm hoặc chế tài. Không thêm khái niệm tồn kho, giỏ hàng, thanh toán hay đối soát.


Tuyến phục vụ trong SERVICE_PROFILE phân biệt điểm định hướng với điểm dừng tự khai báo. Điểm dừng gắn với vị trí trong dãy điểm của tuyến, có thể có tên và thời gian dừng; không mang trạng thái đã được xác minh bởi hệ thống. Các điểm định hướng còn lại chỉ xác định hướng đi. Việc duyệt phiên bản hồ sơ không thay thế xác minh trạm thực tế.


## Phân hệ Du lịch — địa điểm độc lập

Du lịch có 6 bảng riêng, chỉ tham chiếu USER hiện có; không liên kết SERVICE. TOURISM_PLACE_PROFILE có quan hệ bắt buộc 1–1 với TOURISM_PLACE, dùng place_id làm PK đồng thời FK. Admin sửa và lưu trực tiếp, không lưu nội dung cũ, bảng phiên bản, bản ghi nguồn hoặc lịch sử nhập dữ liệu. Dấu ? biểu thị tùy chọn; dữ liệu cấu trúc bên trong thuộc tính không tạo thêm bảng.

### TOURISM_PLACE

| Thuộc tính | Kiểu | Vai trò / ràng buộc |
|---|---|---|
| `id` | `String` | PK; Thông tin của bản ghi |
| `publication_status` | `String` | DRAFT / PUBLISHED / HIDDEN |
| `created_by` | `String` | FK USER; USER có quyền ADMIN tại thời điểm tạo |
| `updated_by` | `String` | FK USER; USER có quyền ADMIN tại thời điểm sửa |
| `created_at` | `DateTime` | Thời điểm tạo |
| `updated_at` | `DateTime` | Thời điểm sửa gần nhất |
| `hidden_reason` | `String?` | Bắt buộc khi HIDDEN |

### TOURISM_PLACE_PROFILE

| Thuộc tính | Kiểu | Vai trò / ràng buộc |
|---|---|---|
| `place_id` | `String` | PK, FK TOURISM_PLACE; Thông tin hiện hành của địa điểm |
| `name` | `String` | Tên không rỗng |
| `alternative_names` | `String[]` | Thông tin hiện hành của địa điểm |
| `location` | `Point?` | WGS84; bắt buộc khi công khai |
| `boundary` | `Geometry?` | Thông tin hiện hành của địa điểm |
| `entrance_location` | `Point?` | Thông tin hiện hành của địa điểm |
| `address_original` | `String?` | Địa chỉ nguyên bản nếu có |
| `address` | `String?` | Thông tin hiện hành của địa điểm |
| `administrative_area` | `AdministrativeArea?` | Thông tin hiện hành của địa điểm |
| `summary` | `String?` | Thông tin hiện hành của địa điểm |
| `description` | `String?` | Thông tin hiện hành của địa điểm |
| `opening_hours` | `OpeningHours[]` | Thông tin hiện hành của địa điểm |
| `admission` | `AdmissionInfo?` | Thông tin hiện hành của địa điểm |
| `phone` | `String?` | Thông tin hiện hành của địa điểm |
| `email` | `String?` | Thông tin hiện hành của địa điểm |
| `website` | `String?` | Thông tin hiện hành của địa điểm |
| `visit_notes` | `String?` | Thông tin hiện hành của địa điểm |
| `operation_status` | `String` | UNKNOWN / OPEN / TEMPORARILY_CLOSED / CLOSED |
| `recognition` | `Recognition[]` | Thông tin hiện hành của địa điểm |
| `verification` | `Verification[]` | Xác minh hiện tại theo trường; không lưu phiên bản |

### TOURISM_CATEGORY

| Thuộc tính | Kiểu | Vai trò / ràng buộc |
|---|---|---|
| `id` | `String` | PK; Thông tin của bản ghi |
| `code` | `String` | UNIQUE; Thông tin của bản ghi |
| `name` | `String` | Tên không rỗng |
| `description` | `String?` | Thông tin của bản ghi |
| `is_active` | `Boolean` | Thông tin của bản ghi |
| `created_by` | `String` | FK USER; USER có quyền ADMIN tại thời điểm tạo |
| `updated_by` | `String` | FK USER; USER có quyền ADMIN tại thời điểm sửa |
| `created_at` | `DateTime` | Thời điểm tạo |
| `updated_at` | `DateTime` | Thời điểm sửa gần nhất |

### TOURISM_PLACE_CATEGORY

| Thuộc tính | Kiểu | Vai trò / ràng buộc |
|---|---|---|
| `place_id` | `String` | PK, FK TOURISM_PLACE; Thông tin của bản ghi |
| `category_id` | `String` | PK, FK TOURISM_CATEGORY; Thông tin của bản ghi |

### TOURISM_MEDIA

| Thuộc tính | Kiểu | Vai trò / ràng buộc |
|---|---|---|
| `id` | `String` | PK; Thông tin của bản ghi |
| `place_id` | `String` | FK TOURISM_PLACE; Thông tin của bản ghi |
| `url` | `String` | Thông tin của bản ghi |
| `caption` | `String?` | Thông tin của bản ghi |
| `credit` | `String?` | Thông tin của bản ghi |
| `usage_rights` | `String` | Căn cứ sử dụng ảnh |
| `source_url` | `String?` | Thông tin của bản ghi |
| `sort_order` | `Integer` | Thứ tự không âm |
| `is_cover` | `Boolean` | Tối đa một ảnh bìa mỗi địa điểm |
| `created_by` | `String` | FK USER; USER có quyền ADMIN tại thời điểm tạo |
| `created_at` | `DateTime` | Thời điểm tạo |

### TOURISM_PLACE_REPORT

| Thuộc tính | Kiểu | Vai trò / ràng buộc |
|---|---|---|
| `id` | `String` | PK; Thông tin của bản ghi |
| `place_id` | `String` | FK TOURISM_PLACE; Thông tin của bản ghi |
| `reporter_id` | `String` | FK USER; USER gửi báo cáo |
| `reason` | `String` | WRONG_LOCATION / WRONG_INFORMATION / CLOSED / DUPLICATE / INAPPROPRIATE_MEDIA / OTHER |
| `description` | `String` | Thông tin của bản ghi |
| `suggested_location` | `Point?` | Thông tin của bản ghi |
| `evidence` | `ReportEvidence[]` | Thông tin của bản ghi |
| `status` | `String` | PENDING / IN_REVIEW / RESOLVED / DISMISSED |
| `assigned_to` | `String?` | FK USER; ADMIN xử lý; bắt buộc khi kết thúc |
| `resolution_note` | `String?` | Bắt buộc khi kết thúc báo cáo |
| `created_at` | `DateTime` | Thời điểm tạo |
| `updated_at` | `DateTime` | Thời điểm sửa gần nhất |
| `resolved_at` | `DateTime?` | Thời điểm kết thúc báo cáo |

### Kiểu giá trị cấu trúc du lịch

Các kiểu dưới đây là giá trị nằm trong thuộc tính, không phải bảng hay lớp định danh độc lập. String là chuỗi Unicode; DateTime là thời điểm có múi giờ; Point và Geometry dùng WGS84 với thứ tự kinh độ, vĩ độ. Mảng rỗng biểu thị chưa có dữ liệu, không chứng minh miễn phí hoặc mở cả ngày.

| Kiểu | Thành phần đầy đủ |
|---|---|
| AdministrativeArea | country_code:String; units:AdministrativeUnit[]; reference_version:String? |
| AdministrativeUnit | level:String; code:String?; name:String |
| OpeningHours | timezone:String (IANA); weekdays:Integer[] (1–7); opens_at:Time?; closes_at:Time?; is_closed:Boolean; valid_from:Date?; valid_to:Date?; note:String? |
| AdmissionInfo | kind:UNKNOWN/FREE/PAID; minimum_amount:Decimal?; maximum_amount:Decimal?; currency:String?; note:String?; verified_at:DateTime? |
| Recognition | title:String; authority:String; reference:String; issued_on:Date? |
| Verification | field_name:String; verified_by:String (FK USER, ADMIN); verified_at:DateTime; evidence_reference:String; note:String? |
| ReportEvidence | kind:IMAGE/URL; reference:String; caption:String? |

### Quan hệ du lịch

| Đầu A | Bội số A | Đầu B | Bội số B | Vai trò |
|---|---|---|---|---|
| TOURISM_PLACE | 1 | TOURISM_PLACE_PROFILE | 1 | place_id |
| TOURISM_PLACE | 1 | TOURISM_PLACE_CATEGORY | 0..* | place_id |
| TOURISM_CATEGORY | 1 | TOURISM_PLACE_CATEGORY | 0..* | category_id |
| TOURISM_PLACE | 1 | TOURISM_MEDIA | 0..* | place_id |
| TOURISM_PLACE | 1 | TOURISM_PLACE_REPORT | 0..* | place_id |
| USER | 1 | TOURISM_PLACE | 0..* | created_by |
| USER | 1 | TOURISM_PLACE | 0..* | updated_by |
| USER | 1 | TOURISM_CATEGORY | 0..* | created_by |
| USER | 1 | TOURISM_CATEGORY | 0..* | updated_by |
| USER | 1 | TOURISM_MEDIA | 0..* | created_by |
| USER | 1 | TOURISM_PLACE_REPORT | 0..* | reporter_id |
| USER | 0..1 | TOURISM_PLACE_REPORT | 0..* | assigned_to |

### Toàn vẹn và vòng đời

- Tạo địa điểm và profile trong cùng hành động; không tồn tại địa điểm thiếu profile hoặc hai profile cùng địa điểm. Sửa trực tiếp không sinh bản sao nội dung cũ. created_by/created_at không đổi khi sửa; updated_by/updated_at ghi người và thời điểm sửa gần nhất.
- DRAFT chưa công khai; PUBLISHED có tên, loại hợp lệ, tọa độ và ít nhất một phân loại; HIDDEN bị loại khỏi mọi truy vấn công khai và có lý do. Trạng thái vận hành độc lập trạng thái công khai. Nháp có thể thiếu tọa độ và phân loại.
- Lưu profile, phân loại và ảnh nhất quán; sửa một điểm PUBLISHED phải giữ đủ điều kiện hoặc admin chủ động ẩn. Không có bản nháp song song cho địa điểm đang công khai. Dùng thời điểm cập nhật gần nhất để phát hiện sửa đồng thời, yêu cầu đối chiếu khi dữ liệu đã đổi.
- TOURISM_PLACE_CATEGORY có khóa kết hợp (place_id, category_id). Phân loại ngừng hoạt động không xóa liên kết đang dùng; mã phân loại là duy nhất. Ảnh thuộc địa điểm, tối đa một ảnh bìa, có căn cứ sử dụng.
- Nhập file kiểm tra, chuẩn hóa, hiển thị lỗi/trùng và quyết định tạo/sửa/bỏ qua trước lưu. Không có bảng lưu nguồn, lần nhập hoặc từng dòng. Dữ liệu xem trước chỉ tạm thời trong phiên thao tác; xác nhận dùng đúng nội dung đã kiểm tra. Thiếu trường không tự xóa dữ liệu hiện hành. Nhập lại phải kiểm tra trùng, không coi nguồn ngoài là chân lý.
- Chỉ ADMIN tạo/sửa/công khai/ẩn và quản lý phân loại; USER chỉ báo cáo điểm hiện có. USER tham chiếu được bảo toàn định danh khi tài khoản ngừng hoạt động. Verification.verified_by tham chiếu USER có quyền ADMIN tại lúc xác minh, chỉ giữ xác minh hiện tại.
- Báo cáo tham chiếu trực tiếp địa điểm; không lưu snapshot hoặc revision. Người xử lý đối chiếu nội dung hiện hành và mô tả/bằng chứng người gửi. PENDING → IN_REVIEW → RESOLVED hoặc DISMISSED; có thể kết thúc từ PENDING sau xác minh. Kết thúc cần assigned_to, resolution_note và resolved_at. RESOLVED không bắt buộc sửa nếu vấn đề đã được xử lý.
- suggested_location chỉ dùng với WRONG_LOCATION; ảnh báo cáo không tự trở thành ảnh công khai. Chỉ người gửi và ADMIN xem báo cáo; người gửi không thấy danh tính nội bộ người xử lý. Báo cáo không tự sửa điểm hoặc sinh chế tài.
- Điểm thiếu thông tin không được suy diễn miễn phí, mở cả ngày hoặc được công nhận. Nguồn ngoài lỗi/biến mất không tự ẩn điểm. Chỉ ẩn, không cung cấp chức năng xóa lịch sử hoặc xóa vật lý địa điểm trong phạm vi này.


## Kết nối lấy–giao hộ — phạm vi hỗ trợ tiếp cận

Kết nối lấy–giao hộ liên kết khách, dịch vụ vận chuyển, hai địa điểm và nội dung thỏa thuận được chấp nhận. Trao đổi riêng và lý do kết thúc thuộc ngữ cảnh kết nối; kết thúc không chứng minh giao thành công hoặc tự hủy thỏa thuận dịch vụ. Trạng thái khả dụng của tài xế độc lập với việc khách kết thúc: Bận ngừng tiếp nhận, tài xế chủ động khôi phục sẵn sàng sau kết thúc. Phản ánh liên kết đối tác và phiên, được xem xét riêng, không tự tạo vi phạm. Không bổ sung trách nhiệm quản lý hành trình hoặc chứng cứ giao bắt buộc.


### Kênh trao đổi theo kết nối

Chỉ hai thành viên đã kết nối được trao đổi trong kênh riêng của phiên. Kết thúc kết nối đóng quyền gửi và xem lịch sử chat của thành viên; chỉ ADMIN được xem lại lịch sử để quản trị và xử lý phản ánh. Không cho tiếp tục chat bằng cách giữ màn hình cũ; phản ánh vẫn là quy trình riêng. Nội dung thỏa thuận và lý do kết thúc vẫn được xem theo quyền của kết nối.

Giao diện có khu vực chat/lưu ý riêng, thông báo tin chưa đọc và làm mới trạng thái. Khi phiên kết thúc, đóng kênh và cập nhật danh sách yêu cầu. Thông báo phân biệt tin nhắn, yêu cầu, đề nghị, kết nối, kết thúc, từ chối/hủy, sẵn sàng, cần xử lý và cập nhật khác bằng nhãn và định dạng phù hợp.


## Bổ sung nghiệp vụ Sửa chữa & Cứu hộ

- SERVICE_CATEGORY bổ sung Sửa chữa & Cứu hộ; sáu SERVICE_TYPE thuộc danh mục này, phân biệt gia dụng, điện lạnh/điều hòa, điện nước, sửa/bảo dưỡng xe, vá lốp lưu động và cứu hộ phương tiện.
- CONFIG_MODULE có khả năng hỗ trợ kỹ thuật riêng; SERVICE_TYPE_MODULE quy định loại hình được dùng, SERVICE bật tiếp nhận trong quyền được cấp.
- SERVICE_PROFILE lưu chuyên môn tự mô tả, lịch, ngôn ngữ, lưu ý và khả năng tiếp nhận đồng thời được duyệt. Không bắt buộc thông tin phương tiện đối với sửa chữa gia dụng.
- SERVICE_REQUEST vẫn dùng chung Direct/Public. Nội dung sự cố bắt buộc. REQUEST_LOCATION biểu diễn một điểm gặp có ý nghĩa Điểm đến hỗ trợ — chỗ khách cần phục vụ; dùng chung cấu trúc vị trí không làm thay đổi ý nghĩa nghiệp vụ thành điểm đón. Người hỗ trợ xác nhận ARRIVED khi đã đến chỗ khách.
- REQUEST_BOOKING giữ quy tắc ghép nối duy nhất, hai xác nhận gặp nhau và khả năng phục vụ như luồng kết nối tương ứng. Kết thúc kết nối không đại diện nghiệm thu sửa chữa hoặc bảo hành.

Không thêm lớp hoặc quan hệ sở hữu/kiểm duyệt; sơ đồ lớp hiện hành giữ nguyên cấu trúc.


### Thông tin vận hành trong hồ sơ dịch vụ

Hồ sơ dịch vụ giữ loại vị trí Cố định/Di động và, với dịch vụ Di động, cách vận hành Di động/Lộ trình/Tuyến. Địa điểm liên hệ, điểm đầu/cuối và vị trí phương tiện hiện tại có ý nghĩa khác nhau. Các điểm định hướng xác định đường đi, không mặc nhiên là điểm dừng.

Một điểm dừng thuộc một lần ghé trên tuyến, có định danh ổn định, liên kết điểm định hướng, tên, mô tả, ảnh nhận diện, hoạt động phục vụ và thời gian dừng tùy chọn. Tuyến có thể ghé lại cùng địa điểm ở các thứ tự khác nhau. Các thông tin này thuộc phiên bản hồ sơ được kiểm duyệt, chưa là danh mục trạm được xác minh dùng chung. Lộ trình giữ các điểm định hướng nhưng chỉ công khai dấu đầu/cuối và đường đi; đường thủy nối điểm theo khai báo của đơn vị cung cấp.
