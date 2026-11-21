# Danh mục REST routes hiện hành

API không gắn phiên bản trong URL và không có global prefix. Nhóm quản trị dùng `/admin`, Du lịch quản trị dùng `/admin/tourism`; client admin dùng prefix cố định `/admin`, không lấy prefix từ biến môi trường cũ. Chỉ host API được cấu hình theo môi trường.

Danh mục lấy từ các decorator controller trong source, không phải bằng chứng toàn bộ endpoint đã nghiệm thu runtime. Các action booking/moderation hiện có giữ nguyên ngữ nghĩa và tên; đợt này chuẩn hóa prefix, không thiết kế lại nghiệp vụ. WebSocket không thuộc danh sách HTTP này.

| Method | Route | Controller |
|---|---|---|
| GET | `/admin/stats` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/dashboard/stats` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/services` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/services/:id` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/services/:id/moderation-events` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/admin/services/:id/approve` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/admin/services/:id/reject` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/admin/services/:id/suspend` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/admin/services/:id/unsuspend` | `apps/api/src/admin/admin.controller.ts` |
| DELETE | `/admin/services/:id` | `apps/api/src/admin/admin.controller.ts` |
| PATCH | `/admin/services/:id/status` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/users` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/users/:id` | `apps/api/src/admin/admin.controller.ts` |
| PATCH | `/admin/users/:id/lock` | `apps/api/src/admin/admin.controller.ts` |
| PATCH | `/admin/users/:id/unlock` | `apps/api/src/admin/admin.controller.ts` |
| DELETE | `/admin/users/:id` | `apps/api/src/admin/admin.controller.ts` |
| PATCH | `/admin/users/:id/role` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/categories` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/categories/:id` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/admin/categories` | `apps/api/src/admin/admin.controller.ts` |
| PATCH | `/admin/categories/:id` | `apps/api/src/admin/admin.controller.ts` |
| DELETE | `/admin/categories/:id` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/service-types` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/service-types/:id` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/admin/service-types` | `apps/api/src/admin/admin.controller.ts` |
| PATCH | `/admin/service-types/:id` | `apps/api/src/admin/admin.controller.ts` |
| DELETE | `/admin/service-types/:id` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/config-modules` | `apps/api/src/admin/admin.controller.ts` |
| GET | `/admin/config-modules/:id` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/admin/config-modules` | `apps/api/src/admin/admin.controller.ts` |
| PATCH | `/admin/config-modules/:id` | `apps/api/src/admin/admin.controller.ts` |
| DELETE | `/admin/config-modules/:id` | `apps/api/src/admin/admin.controller.ts` |
| POST | `/auth/register` | `apps/api/src/auth/auth.controller.ts` |
| POST | `/auth/login` | `apps/api/src/auth/auth.controller.ts` |
| POST | `/auth/refresh` | `apps/api/src/auth/auth.controller.ts` |
| POST | `/auth/logout` | `apps/api/src/auth/auth.controller.ts` |
| GET | `/auth/me` | `apps/api/src/auth/auth.controller.ts` |
| PATCH | `/auth/profile` | `apps/api/src/auth/auth.controller.ts` |
| POST | `/auth/change-password` | `apps/api/src/auth/auth.controller.ts` |
| POST | `/auth/verify-email` | `apps/api/src/auth/auth.controller.ts` |
| POST | `/auth/forgot-password` | `apps/api/src/auth/auth.controller.ts` |
| POST | `/auth/reset-password` | `apps/api/src/auth/auth.controller.ts` |
| GET | `/service-connections/capabilities` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/service-connections/services` | `apps/api/src/connections/connections.controller.ts` |
| POST | `/service-connections/services/:id/modules` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/service-connections/mine` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/service-connections/discovery` | `apps/api/src/connections/connections.controller.ts` |
| POST | `/service-connections/commands` | `apps/api/src/connections/connections.controller.ts` |
| POST | `/service-connections/reports` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/service-connections/reports/mine` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/service-connections/admin/reports` | `apps/api/src/connections/connections.controller.ts` |
| POST | `/service-connections/reports/:id/actions` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/service-connections/:id/positions` | `apps/api/src/connections/connections.controller.ts` |
| POST | `/service-connections/:id/position` | `apps/api/src/connections/connections.controller.ts` |
| POST | `/service-connections/:id/stop-position` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/service-connections/:id` | `apps/api/src/connections/connections.controller.ts` |
| GET | `/ping` | `apps/api/src/health/health.controller.ts` |
| GET | `/map` | `apps/api/src/map/map.controller.ts` |
| GET | `/directions` | `apps/api/src/map/map.controller.ts` |
| GET | `/geocode/reverse` | `apps/api/src/map/map.controller.ts` |
| GET | `/geocode/forward` | `apps/api/src/map/map.controller.ts` |
| GET | `/places/autocomplete` | `apps/api/src/map/map.controller.ts` |
| GET | `/places/detail` | `apps/api/src/map/map.controller.ts` |
| POST | `/connections/admin/assess` | `apps/api/src/service-requests/booking.controller.ts` |
| POST | `/connections/admin/restrictions/:id/revoke` | `apps/api/src/service-requests/booking.controller.ts` |
| POST | `/connections/admin/policy` | `apps/api/src/service-requests/booking.controller.ts` |
| GET | `/connections/configuration` | `apps/api/src/service-requests/booking.controller.ts` |
| POST | `/connections/services/:id/configuration` | `apps/api/src/service-requests/booking.controller.ts` |
| GET | `/connections` | `apps/api/src/service-requests/booking.controller.ts` |
| GET | `/connections/:id/positions` | `apps/api/src/service-requests/booking.controller.ts` |
| POST | `/connections/commands` | `apps/api/src/service-requests/booking.controller.ts` |
| GET | `/services/categories` | `apps/api/src/services/services.controller.ts` |
| GET | `/services/types` | `apps/api/src/services/services.controller.ts` |
| GET | `/services/nearby` | `apps/api/src/services/services.controller.ts` |
| GET | `/services/search` | `apps/api/src/services/services.controller.ts` |
| POST | `/services` | `apps/api/src/services/services.controller.ts` |
| GET | `/services/my` | `apps/api/src/services/services.controller.ts` |
| GET | `/services/:id` | `apps/api/src/services/services.controller.ts` |
| PATCH | `/services/:id` | `apps/api/src/services/services.controller.ts` |
| PATCH | `/services/:id/status` | `apps/api/src/services/services.controller.ts` |
| PATCH | `/services/:id/operating-status` | `apps/api/src/services/services.controller.ts` |
| POST | `/services/presence/heartbeat` | `apps/api/src/services/services.controller.ts` |
| PATCH | `/services/:id/presence` | `apps/api/src/services/services.controller.ts` |
| DELETE | `/services/:id` | `apps/api/src/services/services.controller.ts` |
| GET | `/services/:id/revisions` | `apps/api/src/services/services.controller.ts` |
| GET | `/services/:id/profiles` | `apps/api/src/services/services.controller.ts` |
| DELETE | `/services/:id/revisions/:revisionId` | `apps/api/src/services/services.controller.ts` |
| DELETE | `/services/:id/profiles/:profileId` | `apps/api/src/services/services.controller.ts` |
| POST | `/services/:id/approve` | `apps/api/src/services/services.controller.ts` |
| POST | `/services/:id/reject` | `apps/api/src/services/services.controller.ts` |
| POST | `/services/:id/revisions/:revisionId/approve` | `apps/api/src/services/services.controller.ts` |
| POST | `/services/:id/profiles/:profileId/approve` | `apps/api/src/services/services.controller.ts` |
| POST | `/services/:id/revisions/:revisionId/reject` | `apps/api/src/services/services.controller.ts` |
| POST | `/services/:id/profiles/:profileId/reject` | `apps/api/src/services/services.controller.ts` |
| GET | `/admin/tourism/categories` | `apps/api/src/tourism/tourism.controller.ts` |
| POST | `/admin/tourism/categories` | `apps/api/src/tourism/tourism.controller.ts` |
| PATCH | `/admin/tourism/categories/:id` | `apps/api/src/tourism/tourism.controller.ts` |
| GET | `/admin/tourism/places` | `apps/api/src/tourism/tourism.controller.ts` |
| GET | `/admin/tourism/places/:id` | `apps/api/src/tourism/tourism.controller.ts` |
| POST | `/admin/tourism/places` | `apps/api/src/tourism/tourism.controller.ts` |
| PUT | `/admin/tourism/places/:id` | `apps/api/src/tourism/tourism.controller.ts` |
| PATCH | `/admin/tourism/places/:id/publication` | `apps/api/src/tourism/tourism.controller.ts` |
| POST | `/upload/image` | `apps/api/src/upload/upload.controller.ts` |

Bảng gốc Task169 có **102 route HTTP**, không trùng cặp method/path tại thời điểm kiểm kê; không dùng con số này làm tổng route runtime hiện tại. Các đoạn lịch sử trong tài liệu/task cũ có thể giữ URL tại thời điểm ghi nhận.


## Bổ sung Task180 — phản hồi và quản trị

| Method | Route | Quyền và dữ liệu chính |
| --- | --- | --- |
| GET | `/feedback/capabilities` | Tài khoản active; trạng thái schema |
| GET | `/feedback/mine` | Người tham gia; page/limit và sourceKind/sourceId tùy chọn |
| GET | `/feedback/admin` | ADMIN active; page/limit/q/status/hidden |
| GET | `/feedback/services/:id/reviews` | Công khai, chỉ dịch vụ hợp lệ; page/limit, không lộ reviewer |
| POST | `/feedback/reviews` | Khách đủ điều kiện; sourceKind/sourceId/rating/comment và idempotency-key |
| POST | `/feedback/reports` | Người tham gia REQUEST; reason/statement/evidence và idempotency-key |
| POST | `/feedback/reports/:id/actions` | Bên liên quan hoặc ADMIN độc lập; type/expectedVersion/statement/outcome và idempotency-key |
| POST | `/feedback/reviews/:id/moderation` | ADMIN độc lập; hidden/expectedHidden/reason |
| GET | `/admin/audit-logs` | ADMIN; page/limit/action/targetType, metadata có allowlist |
| PATCH | `/admin/service-types/:id/modules/:moduleId` | ADMIN; isEnabled/expectedEnabled/reason, chỉ liên kết có sẵn |

`PATCH /admin/users/:id/role` nay yêu cầu `reason`, nhận thêm `expectedRole` để phát hiện thay đổi cạnh tranh. `DELETE /admin/users/:id` yêu cầu JSON body `{reason}`, chỉ xóa mềm USER. Các thao tác được kiểm tra lại quyền trong transaction và ghi audit. Chi tiết: [thiết kế phản hồi/Admin](feedback-admin.md). Danh mục này phản ánh source, chưa xác nhận schema mới hoặc HTTP trên DB thật.

## Bổ sung Task189 — 2026-11-05

`POST /auth/resend-verification`: gửi lại mã cho tài khoản chờ xác thực. Public, payload email (cùng validation với forgot-password), có giới hạn Redis theo IP/email; không làm ACTIVE tài khoản đã bị khóa hoặc vô hiệu hóa. Các route auth còn lại giữ đường dẫn và payload; gửi mail qua Nodemailer SMTP. [Cấu hình và giới hạn](../api/email.md).

## Admin analytics — Task190

- GET /admin/analytics?scope=overview|services|users|tourism|catalog|requests|feedback|audit&days=7|30|90: ADMIN, aggregate read-only; tổnghiệntại, phânbố và chuỗingàytạomới theoAsia/Ho_Chi_Minh. Nguồnthiếuschemareturnavailablefalse/totalnull; loại/modulekhôngtimestamponlydistribution.
- GET /admin/services bổ sung review=pending: dịchvụPENDING hoặc có service_profilePENDING, kết hợp bộlọccũ. [Thiếtkếvàđịnhnghĩasốliệu](admin-completion-plan-190.md).
